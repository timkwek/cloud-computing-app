import { localDatabase } from "./lib/local-database.mjs";
import { CreateTableCommand, DescribeTableCommand } from "@aws-sdk/client-dynamodb";

function tableDefinition(name, partitionKey, sortKey) {
  const keys = [{ AttributeName: partitionKey, KeyType: "HASH" }];
  if (sortKey) keys.push({ AttributeName: sortKey, KeyType: "RANGE" });

  return {
    TableName: name,
    BillingMode: "PAY_PER_REQUEST",
    KeySchema: keys,
    AttributeDefinitions: keys.map((key) => ({
      AttributeName: key.AttributeName,
      AttributeType: "S"
    }))
  };
}

async function describeTable(client, name) {
  try {
    const result = await client.send(
      new DescribeTableCommand({ TableName: name }),
      { abortSignal: AbortSignal.timeout(5000) }
    );
    return result.Table;
  } catch (error) {
    if (error.name === "ResourceNotFoundException") return undefined;
    throw error;
  }
}

function checkTableKeys(definition, table) {
  const actualKeys = table.KeySchema ?? [];
  let matches = actualKeys.length === definition.KeySchema.length;

  for (const expected of definition.KeySchema) {
    const key = actualKeys.find((key) => key.KeyType === expected.KeyType);
    const attribute = table.AttributeDefinitions?.find(
      (attribute) => attribute.AttributeName === expected.AttributeName
    );
    if (key?.AttributeName !== expected.AttributeName || attribute?.AttributeType !== "S") {
      matches = false;
    }
  }

  if (!matches) {
    throw new Error(`Table ${definition.TableName} has incompatible keys. Review its schema or choose a different local name. Existing records have not been changed.`);
  }
}

async function initialiseTables(client, config) {
  const tables = [
    tableDefinition(config.usersTable, "username"),
    tableDefinition(config.productsTable, "sku"),
    tableDefinition(config.movementsTable, "sku", "operationId")
  ];

  // Check all existing tables before creating missing ones.
  for (const definition of tables) {
    const table = await describeTable(client, definition.TableName);
    if (table) checkTableKeys(definition, table);
  }

  for (const definition of tables) {
    let table = await describeTable(client, definition.TableName);
    const existed = Boolean(table);
    if (!table) {
      try {
        await client.send(new CreateTableCommand(definition), {
          abortSignal: AbortSignal.timeout(5000)
        });
      } catch (error) {
        if (error.name !== "ResourceInUseException") throw error;
      }
    }

    for (let attempt = 0; attempt < 30; attempt++) {
      table = await describeTable(client, definition.TableName);
      if (table) {
        checkTableKeys(definition, table);
        if (table.TableStatus === "ACTIVE") break;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    if (table?.TableStatus !== "ACTIVE") {
      throw new Error(`Table ${definition.TableName} did not become active.`);
    }
    console.log(`${existed ? "Verified" : "Created"} ${definition.TableName}`);
  }
}

let client;
try {
  const database = localDatabase();
  client = database.client;
  await initialiseTables(client, database.config);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  client?.destroy();
}
