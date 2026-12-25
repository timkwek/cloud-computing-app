import { DescribeTableCommand } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, GetCommand } from "@aws-sdk/lib-dynamodb";
import { demoProducts } from "./data/demo-catalogue.mjs";
import { localDatabase } from "./lib/local-database.mjs";
import { hashPassword } from "../src/server/passwords.ts";
import { userSchema } from "../src/lib/schemas/user.ts";
import { insertProduct } from "../src/server/product-variants.ts";
import { productSchema } from "../src/lib/schemas/product.ts";

const accounts = [
  { username: "manager1", role: "manager", passwordSetting: "SEED_MANAGER_PASSWORD" },
  { username: "manager2", role: "manager", passwordSetting: "SEED_MANAGER_PASSWORD" },
  { username: "viewer1", role: "viewer", passwordSetting: "SEED_VIEWER_PASSWORD" },
  { username: "viewer2", role: "viewer", passwordSetting: "SEED_VIEWER_PASSWORD" },
  { username: "admin", role: "admin", passwordSetting: "SEED_ADMIN_PASSWORD" }
];

async function insertIfMissing(document, table, key, item) {
  try {
    await document.send(new PutCommand({
      TableName: table,
      Item: item,
      ConditionExpression: "attribute_not_exists(#key)",
      ExpressionAttributeNames: { "#key": key }
    }), { abortSignal: AbortSignal.timeout(5000) });
    console.log(`Created ${item[key]}`);
  } catch (error) {
    if (error.name !== "ConditionalCheckFailedException") throw error;
    console.log(`Skipped ${item[key]} (already exists)`);
  }
}

let client;
try {
  const database = localDatabase();
  client = database.client;
  const { config } = database;
  const document = DynamoDBDocumentClient.from(client);

  const products = demoProducts().map(product => productSchema.parse(product));
  const skus = new Set(products.map(product => product.sku));
  if (products.length > 100 || skus.size !== products.length) {
    throw new Error("Demo catalogue must have unique SKUs and at most 100 variants.");
  }

  for (const account of accounts) {
    if (!process.env[account.passwordSetting]) {
      throw new Error(`Set ${account.passwordSetting} in .env.local before seeding.`);
    }
  }

  for (const table of [config.usersTable, config.productsTable, config.movementsTable]) {
    await client.send(new DescribeTableCommand({ TableName: table }), {
      abortSignal: AbortSignal.timeout(5000)
    });
  }

  for (const account of accounts) {
    const user = userSchema.parse({
      username: account.username,
      role: account.role,
      active: true,
      passwordHash: await hashPassword(process.env[account.passwordSetting])
    });
    await insertIfMissing(document, config.usersTable, "username", user);
  }

  for (const product of products) {
    const existing = await document.send(new GetCommand({
      TableName: config.productsTable, Key: { sku: product.sku }, ConsistentRead: true
    }));
    if (existing.Item) {
      console.log(`Skipped ${product.sku} (already exists)`);
      continue;
    }
    await insertProduct(document, config.productsTable, product);
    console.log(`Created ${product.sku}`);
  }
  console.log("Local seed complete.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  client?.destroy();
}
