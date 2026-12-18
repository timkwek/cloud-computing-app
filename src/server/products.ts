import "server-only";
import { ScanCommand, type ScanCommandInput } from "@aws-sdk/lib-dynamodb";
import { productSchema, type Product } from "../lib/schemas/product";
import { loadConfig } from "./config";
import { createDynamoDBClient } from "./dynamodb";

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
