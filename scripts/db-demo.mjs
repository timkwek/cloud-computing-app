import { DynamoDBDocumentClient, GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { localDatabase } from "./lib/local-database.mjs";
import { demoProducts } from "./data/demo-catalogue.mjs";
import { productSchema } from "../src/lib/schemas/product.ts";
import { movementSchema, stockAdjustmentSchema } from "../src/lib/schemas/movement.ts";
import { adjustStock } from "../src/server/stock-operations.ts";

const actor = "demo-seed";
const note = "Synthetic demo data";
const operationId = step => `d3074000-0000-4000-8000-${String(step).padStart(12, "0")}`;

async function readProduct(document, table, sku) {
  const result = await document.send(new GetCommand({ TableName: table, Key: { sku }, ConsistentRead: true }));
  if (!result.Item) throw new Error(`Missing ${sku}. Run npm run db:seed first.`);
  return productSchema.parse(result.Item);
}

async function history(document, table, sku) {
  const items = [];
  let cursor;
  do {
    const result = await document.send(new QueryCommand({
      TableName: table, KeyConditionExpression: "sku = :sku",
      ExpressionAttributeValues: { ":sku": sku }, ConsistentRead: true, ExclusiveStartKey: cursor
    }));
    items.push(...(result.Items ?? []).map(item => movementSchema.parse(item)));
    cursor = result.LastEvaluatedKey;
  } while (cursor);
  return items.sort((a, b) => a.expectedVersion - b.expectedVersion);
}

function verifyBalance(product, movements) {
  let balance = 0;
  for (const movement of movements) {
    if (movement.beforeQuantity !== balance) throw new Error(`History does not balance for ${product.sku}.`);
    balance = movement.afterQuantity;
  }
  if (balance !== product.quantity) throw new Error(`Stock does not match history for ${product.sku}.`);
}

let client;
try {
  const database = localDatabase();
  client = database.client;
  const { config } = database;
  const document = DynamoDBDocumentClient.from(client);
  const catalogue = demoProducts();

  // Check the existing data before generating any movements.
  for (const { sku } of catalogue) {
    verifyBalance(await readProduct(document, config.productsTable, sku), await history(document, config.movementsTable, sku));
  }

  for (const [index, { sku }] of catalogue.entries()) {
    let product = await readProduct(document, config.productsTable, sku);
    if (!product.active) { console.log(`Skipped ${sku} (archived)`); continue; }

    for (let step = 0; step < 3; step++) {
      const id = operationId(step);
      const existing = await document.send(new GetCommand({
        TableName: config.movementsTable, Key: { sku, operationId: id }, ConsistentRead: true
      }));
      let request;
      if (existing.Item) {
        const movement = movementSchema.parse(existing.Item);
        if (movement.actor !== actor || !movement.notes.startsWith(note)) {
          throw new Error(`Demo operation ID is already used by another request for ${sku}.`);
        }
        request = stockAdjustmentSchema.parse({
          operationId: movement.operationId, expectedVersion: movement.expectedVersion,
          type: movement.type, reason: movement.reason, notes: movement.notes,
          ...(movement.type === "count" ? { countedQuantity: movement.countedQuantity } : { quantity: movement.quantity })
        });
      } else {
        product = await readProduct(document, config.productsTable, sku);
        const common = { operationId: id, expectedVersion: product.version, notes: `${note}. Step ${step + 1}.` };
        if (step === 0) {
          const previous = await history(document, config.movementsTable, sku);
          request = { ...common, type: "receive", quantity: 12 + (index % 5) * 3, reason: previous.length ? "supplier_delivery" : "opening_stock" };
        } else if (step === 1 && product.quantity > 0) {
          let quantity = Math.min(2 + index % 3, product.quantity);
          if (index % 4 === 0) quantity = product.quantity;
          else if (index % 4 === 1) quantity = Math.max(1, product.quantity - 3);
          request = { ...common, type: "issue", quantity, reason: "sale" };
        } else {
          let correction = 0;
          if (index % 4 > 1) {
            if (index % 5 === 0) correction = 1;
            else if (index % 5 === 1 && product.quantity > 0) correction = -1;
          }
          request = { ...common, type: "count", countedQuantity: product.quantity + correction, reason: "routine_stocktake" };
        }
      }
      await adjustStock(document, config, sku, request, actor);
    }

    product = await readProduct(document, config.productsTable, sku);
    verifyBalance(product, await history(document, config.movementsTable, sku));
    console.log(`Verified ${sku}: ${product.quantity} units`);
  }
  console.log("Local synthetic demo history complete. Reruns preserve recorded operations.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  client?.destroy();
}
