import { GetCommand, ScanCommand, TransactWriteCommand, type DynamoDBDocumentClient, type ScanCommandInput } from "@aws-sdk/lib-dynamodb";
import { productSchema, type Product } from "../lib/schemas/product.ts";
import { ApiError } from "./api-errors.ts";

export const catalogueKey = "~catalogue";

export async function catalogueGuard(client: DynamoDBDocumentClient, table: string) {
  const result = await client.send(new GetCommand({
    TableName: table, Key: { sku: catalogueKey }, ConsistentRead: true
  }));
  const revision = result.Item?.revision ?? 0;
  if (!Number.isSafeInteger(revision + 1)) throw new Error("Catalogue revision limit reached.");
  return { Update: {
    TableName: table, Key: { sku: catalogueKey },
    UpdateExpression: "SET revision = :next",
    ConditionExpression: result.Item ? "revision = :revision" : "attribute_not_exists(sku)",
    ExpressionAttributeValues: result.Item ? { ":revision": revision, ":next": revision + 1 } : { ":next": 1 }
  } };
}

export async function getImageGroup(
  client: DynamoDBDocumentClient, table: string, product: Pick<Product, "productCode" | "colour">
): Promise<Product[]> {
  const variants: Product[] = [];
  let lastKey: ScanCommandInput["ExclusiveStartKey"];
  do {
    const page = await client.send(new ScanCommand({
      TableName: table, FilterExpression: "productCode = :code",
      ExpressionAttributeValues: { ":code": product.productCode },
      ConsistentRead: true, ExclusiveStartKey: lastKey
    }));
    for (const item of page.Items ?? []) {
      const variant = productSchema.parse(item);
      if (variant.colour.trim().toLowerCase() === product.colour.trim().toLowerCase()) variants.push(variant);
    }
    lastKey = page.LastEvaluatedKey;
  } while (lastKey);
  return variants.sort((a, b) => a.sku.localeCompare(b.sku));
}

export function checkVariant(variants: Product[], product: Product) {
  if (variants.some(variant => variant.sku !== product.sku && variant.size === product.size)) {
    throw new ApiError(409, "VARIANT_EXISTS", "A variant with this product code, colour and size already exists.");
  }
}

export async function imageIsReferenced(client: DynamoDBDocumentClient, table: string, imageKey: string) {
  let cursor: ScanCommandInput["ExclusiveStartKey"];
  do {
    const page = await client.send(new ScanCommand({
      TableName: table, FilterExpression: "imageKey = :image",
      ExpressionAttributeValues: { ":image": imageKey }, ConsistentRead: true, ExclusiveStartKey: cursor
    }));
    if (page.Items?.length) return true;
    cursor = page.LastEvaluatedKey;
  } while (cursor);
  return false;
}

export async function insertProduct(client: DynamoDBDocumentClient, table: string, input: Product): Promise<Product> {
  const product = productSchema.parse(input);
  // Read the revision before scanning, so a changed group invalidates the write.
  const guard = await catalogueGuard(client, table);
  const variants = await getImageGroup(client, table, product);
  if (variants.some(variant => variant.sku === product.sku)) {
    throw new ApiError(409, "SKU_EXISTS", "A product with this SKU already exists.");
  }
  checkVariant(variants, product);
  const imageKey = variants.find(variant => variant.imageKey)?.imageKey;
  if (imageKey) product.imageKey = imageKey;
  await client.send(new TransactWriteCommand({ TransactItems: [
    { Put: { TableName: table, Item: product, ConditionExpression: "attribute_not_exists(sku)" } },
    guard
  ] }));
  return product;
}
