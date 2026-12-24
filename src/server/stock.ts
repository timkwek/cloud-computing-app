import "server-only";
import { QueryCommand, type QueryCommandInput } from "@aws-sdk/lib-dynamodb";
import { movementSchema, type Movement, type StockAdjustmentInput } from "../lib/schemas/movement";
import { skuSchema } from "../lib/schemas/product";
import { ApiError } from "./api-errors";
import { loadConfig } from "./config";
import { createDynamoDBClient } from "./dynamodb";
import { adjustStock as applyStockAdjustment } from "./stock-operations";

export async function listStockMovements(sku: string): Promise<Movement[]> {
  const key = skuSchema.safeParse(sku);
  if (!key.success) throw new ApiError(400, "INVALID_SKU", "Enter a valid SKU.");
  const client = createDynamoDBClient();
  const movements: Movement[] = [];
  let lastKey: QueryCommandInput["ExclusiveStartKey"];

  try {
    do {
      const page = await client.send(new QueryCommand({
        TableName: loadConfig().movementsTable,
        KeyConditionExpression: "sku = :sku",
        ExpressionAttributeValues: { ":sku": key.data },
        ConsistentRead: true,
        Limit: 25,
        ExclusiveStartKey: lastKey
      }));
      for (const item of page.Items ?? []) movements.push(movementSchema.parse(item));
      lastKey = page.LastEvaluatedKey;
    } while (lastKey);

    return movements.sort((a, b) =>
      Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.operationId.localeCompare(b.operationId)
    );
  } finally {
    client.destroy();
  }
}

export async function adjustStock(sku: string, input: StockAdjustmentInput, actor: string): Promise<Movement> {
  const config = loadConfig();
  const client = createDynamoDBClient();
  try {
    return await applyStockAdjustment(client, config, sku, input, actor);
  } finally {
    client.destroy();
  }
}
