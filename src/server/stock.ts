import "server-only";
import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { GetCommand, QueryCommand, TransactWriteCommand, type QueryCommandInput } from "@aws-sdk/lib-dynamodb";
import { movementSchema, stockAdjustmentSchema, type Movement, type StockAdjustment, type StockAdjustmentInput } from "../lib/schemas/movement";
import { productSchema, skuSchema } from "../lib/schemas/product";
import { usernameSchema } from "../lib/schemas/user";
import { ApiError } from "./api-errors";
import { loadConfig } from "./config";
import { createDynamoDBClient } from "./dynamodb";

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

// The caller supplies the authenticated actor, separately from the request body.
export async function adjustStock(sku: string, input: StockAdjustmentInput, actor: string): Promise<Movement> {
  const key = skuSchema.safeParse(sku);
  if (!key.success) throw new ApiError(400, "INVALID_SKU", "Enter a valid SKU.");
  const request = stockAdjustmentSchema.safeParse(input);
  if (!request.success) throw new ApiError(400, "INVALID_MOVEMENT", "Enter valid stock adjustment details.");
  const details = request.data;
  const changedMessage = details.type === "count"
    ? "The product changed. Refresh and recount before saving."
    : "The product changed. Refresh and try again.";
  const username = usernameSchema.parse(actor);
  const config = loadConfig();
  const client = createDynamoDBClient();

  async function findMovement() {
    const result = await client.send(new GetCommand({
      TableName: config.movementsTable,
      Key: { sku: key.data, operationId: details.operationId },
      ConsistentRead: true
    }));
    return result.Item ? movementSchema.parse(result.Item) : null;
  }

  try {
    const existing = await findMovement();
    if (existing) return matchMovement(existing, details, username);

    const result = await client.send(new GetCommand({
      TableName: config.productsTable,
      Key: { sku: key.data },
      ConsistentRead: true
    }));
    if (!result.Item) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    const product = productSchema.parse(result.Item);
    if (!product.active) {
      throw new ApiError(409, "PRODUCT_ARCHIVED", "Restore the product before adjusting stock.");
    }
    if (product.version !== details.expectedVersion) {
      throw new ApiError(409, "PRODUCT_CHANGED", changedMessage);
    }

    const afterQuantity = details.type === "count"
      ? details.countedQuantity
      : product.quantity + (details.type === "receive" ? details.quantity : -details.quantity);
    const delta = afterQuantity - product.quantity;
    if (afterQuantity < 0) {
      throw new ApiError(409, "INSUFFICIENT_STOCK", "There is not enough stock for this issue.");
    }
    if (!Number.isSafeInteger(afterQuantity)) {
      throw new ApiError(400, "STOCK_LIMIT", "The resulting quantity is too large.");
    }
    const nextVersion = product.version + 1;
    if (!Number.isSafeInteger(nextVersion)) {
      throw new ApiError(409, "VERSION_LIMIT", "The product version limit has been reached.");
    }
    const now = new Date().toISOString();
    const movement = movementSchema.parse({
      ...details,
      sku: product.sku,
      actor: username,
      createdAt: now,
      delta,
      beforeQuantity: product.quantity,
      afterQuantity
    });

    await client.send(new TransactWriteCommand({
      TransactItems: [
        { Update: {
          TableName: config.productsTable,
          Key: { sku: product.sku },
          UpdateExpression: "SET quantity = :after, #version = :next, updatedAt = :now",
          ConditionExpression: "#active = :active AND #version = :version AND quantity = :before",
          ExpressionAttributeNames: { "#active": "active", "#version": "version" },
          ExpressionAttributeValues: {
            ":after": afterQuantity, ":next": nextVersion, ":now": now,
            ":active": true, ":version": product.version, ":before": product.quantity
          }
        } },
        { Put: {
          TableName: config.movementsTable,
          Item: movement,
          ConditionExpression: "attribute_not_exists(sku)"
        } }
      ]
    }));
    return movement;
  } catch (error) {
    if (!(error instanceof ApiError) || error.code === "PRODUCT_CHANGED") {
      // A failed response can still follow a committed write.
      const existing = await findMovement().catch(() => null);
      if (existing) return matchMovement(existing, details, username);
    }
    if (error instanceof TransactionCanceledException) {
      if (error.CancellationReasons?.[1]?.Code === "ConditionalCheckFailed") {
        throw new ApiError(409, "OPERATION_EXISTS", "This stock operation has already been recorded.");
      }
      if (error.CancellationReasons?.some(reason => reason.Code === "ConditionalCheckFailed" || reason.Code === "TransactionConflict")) {
        throw new ApiError(409, "PRODUCT_CHANGED", changedMessage);
      }
    }
    throw error;
  } finally {
    client.destroy();
  }
}

function matchMovement(movement: Movement, details: StockAdjustment, username: string): Movement {
  const sameQuantity = details.type === "count"
    ? movement.type === "count" && movement.countedQuantity === details.countedQuantity
    : movement.type !== "count" && movement.quantity === details.quantity;
  if (movement.actor !== username || movement.type !== details.type
      || !sameQuantity || movement.expectedVersion !== details.expectedVersion
      || movement.reason !== details.reason || movement.notes !== details.notes) {
    throw new ApiError(409, "OPERATION_MISMATCH", "This operation ID was used for a different request.");
  }
  return movement;
}
