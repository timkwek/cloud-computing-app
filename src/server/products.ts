import "server-only";
import { GetCommand, PutCommand, ScanCommand, type ScanCommandInput } from "@aws-sdk/lib-dynamodb";
import { productSchema, skuSchema, type CreateProduct, type Product } from "../lib/schemas/product";
import { ApiError } from "./api-errors";
import { loadConfig } from "./config";
import { createDynamoDBClient } from "./dynamodb";

export async function getProduct(sku: string): Promise<Product | null> {
  const key = skuSchema.safeParse(sku);
  if (!key.success) {
    throw new ApiError(400, "INVALID_SKU", "Enter a valid SKU.");
  }
  const client = createDynamoDBClient();

  try {
    const result = await client.send(new GetCommand({
      TableName: loadConfig().productsTable,
      Key: { sku: key.data },
      ConsistentRead: true
    }));
    return result.Item ? productSchema.parse(result.Item) : null;
  } finally {
    client.destroy();
  }
}

export async function createProduct(input: CreateProduct): Promise<Product> {
  const now = new Date().toISOString();
  const product = productSchema.parse({
    ...input,
    quantity: 0,
    active: true,
    version: 1,
    createdAt: now,
    updatedAt: now
  });
  const client = createDynamoDBClient();

  try {
    await client.send(new PutCommand({
      TableName: loadConfig().productsTable,
      Item: product,
      ConditionExpression: "attribute_not_exists(sku)"
    }));
    return product;
  } catch (error) {
    if (error instanceof Error && error.name === "ConditionalCheckFailedException") {
      throw new ApiError(409, "SKU_EXISTS", "A product with this SKU already exists.");
    }
    throw error;
  } finally {
    client.destroy();
  }
}

export async function listActiveProducts(): Promise<Product[]> {
  const client = createDynamoDBClient();
  const products: Product[] = [];
  let lastKey: ScanCommandInput["ExclusiveStartKey"];

  try {
    const tableName = loadConfig().productsTable;
    do {
      const page = await client.send(new ScanCommand({
        TableName: tableName,
        FilterExpression: "#active = :active",
        ExpressionAttributeNames: { "#active": "active" },
        ExpressionAttributeValues: { ":active": true },
        ConsistentRead: true,
        Limit: 25,
        ExclusiveStartKey: lastKey
      }));

      for (const item of page.Items ?? []) {
        products.push(productSchema.parse(item));
      }
      lastKey = page.LastEvaluatedKey;
    } while (lastKey);

    return products.sort((a, b) => a.sku.localeCompare(b.sku));
  } finally {
    client.destroy();
  }
}
