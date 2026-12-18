import { DescribeTableCommand } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import { localDatabase } from "./lib/local-database.mjs";
import { hashPassword } from "../src/server/passwords.ts";
import { userSchema } from "../src/lib/schemas/user.ts";
import { productSchema } from "../src/lib/schemas/product.ts";

const accounts = [
  { username: "manager1", role: "manager", passwordSetting: "SEED_MANAGER_PASSWORD" },
  { username: "manager2", role: "manager", passwordSetting: "SEED_MANAGER_PASSWORD" },
  { username: "viewer1", role: "viewer", passwordSetting: "SEED_VIEWER_PASSWORD" },
  { username: "viewer2", role: "viewer", passwordSetting: "SEED_VIEWER_PASSWORD" },
  { username: "admin", role: "admin", passwordSetting: "SEED_ADMIN_PASSWORD" }
];

const designs = [
  {
    productCode: "TEE001", name: "Cotton Crew Neck Tee", category: "T-Shirts",
    colour: "Black", colourCode: "BLK", sizes: ["S", "M"], retailPriceSen: 4990
  },
  {
    productCode: "LIN001", name: "Linen Blend Shirt", category: "Shirts",
    colour: "Sand", colourCode: "SND", sizes: ["M", "L"], retailPriceSen: 9990
  },
  {
    productCode: "CHN001", name: "Relaxed Chinos", category: "Trousers",
    colour: "Navy", colourCode: "NVY", sizes: ["L", "XL"], retailPriceSen: 12990
  }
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

  const now = new Date().toISOString();
  for (const design of designs) {
    for (const size of design.sizes) {
      const product = productSchema.parse({
        sku: `${design.productCode}-${design.colourCode}-${size}`,
        productCode: design.productCode,
        name: design.name,
        category: design.category,
        department: "Unisex",
        colour: design.colour,
        size,
        retailPriceSen: design.retailPriceSen,
        quantity: 0,
        lowStockThreshold: 5,
        active: true,
        version: 1,
        createdAt: now,
        updatedAt: now
      });
      await insertIfMissing(document, config.productsTable, "sku", product);
    }
  }
  console.log("Local seed complete.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  client?.destroy();
}
