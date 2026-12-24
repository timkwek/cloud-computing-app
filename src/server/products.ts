import "server-only";
import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { GetCommand, PutCommand, ScanCommand, TransactWriteCommand, type DynamoDBDocumentClient, type ScanCommandInput } from "@aws-sdk/lib-dynamodb";
import { productSchema, skuSchema, type CreateProduct, type Product, type ProductFilters } from "../lib/schemas/product";
import { ApiError } from "./api-errors";
import { loadConfig } from "./config";
import { createDynamoDBClient } from "./dynamodb";

async function getImageGroup(client: DynamoDBDocumentClient, product: Pick<Product, "productCode" | "colour">) {
  const variants: Product[] = [];
  let lastKey: ScanCommandInput["ExclusiveStartKey"];
  do {
    const page = await client.send(new ScanCommand({
      TableName: loadConfig().productsTable,
      FilterExpression: "productCode = :code",
      ExpressionAttributeValues: { ":code": product.productCode },
      ConsistentRead: true,
      ExclusiveStartKey: lastKey
    }));
    for (const item of page.Items ?? []) {
      const variant = productSchema.parse(item);
      if (variant.colour.trim().toLowerCase() === product.colour.trim().toLowerCase()) {
        variants.push(variant);
      }
    }
    lastKey = page.LastEvaluatedKey;
  } while (lastKey);
  return variants.sort((a, b) => a.sku.localeCompare(b.sku));
}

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
    const variants = await getImageGroup(client, product);
    if (variants.some(variant => variant.sku === product.sku)) {
      throw new ApiError(409, "SKU_EXISTS", "A product with this SKU already exists.");
    }
    const sharedImage = variants.find(variant => variant.imageKey)?.imageKey;
    if (sharedImage) product.imageKey = sharedImage;
    const put = {
      TableName: loadConfig().productsTable,
      Item: product,
      ConditionExpression: "attribute_not_exists(sku)"
    };
    if (variants.length === 0) {
      await client.send(new PutCommand(put));
    } else {
      const first = variants[0];
      await client.send(new TransactWriteCommand({
        TransactItems: [
          { Put: put },
          { Update: {
            TableName: loadConfig().productsTable,
            Key: { sku: first.sku },
            UpdateExpression: "SET #version = :next, updatedAt = :now",
            ConditionExpression: "#version = :version",
            ExpressionAttributeNames: { "#version": "version" },
            ExpressionAttributeValues: {
              ":version": first.version, ":next": first.version + 1, ":now": now
            }
          } }
        ]
      }));
    }
    return product;
  } catch (error) {
    if (error instanceof TransactionCanceledException) {
      if (error.CancellationReasons?.[0]?.Code === "ConditionalCheckFailed") {
        throw new ApiError(409, "SKU_EXISTS", "A product with this SKU already exists.");
      }
      if (error.CancellationReasons?.some(reason => reason.Code === "ConditionalCheckFailed" || reason.Code === "TransactionConflict")) {
        throw new ApiError(409, "PRODUCT_CHANGED", "Product variants changed. Refresh and try again.");
      }
    }
    if (error instanceof Error && error.name === "ConditionalCheckFailedException") {
      throw new ApiError(409, "SKU_EXISTS", "A product with this SKU already exists.");
    }
    throw error;
  } finally {
    client.destroy();
  }
}

export async function setProductImage(product: Product, imageKey: string): Promise<void> {
  const client = createDynamoDBClient();
  try {
    const variants = await getImageGroup(client, product);
    const current = variants.find(variant => variant.sku === product.sku);
    if (!current?.active || current.version !== product.version) {
      throw new ApiError(409, "PRODUCT_CHANGED", "The product changed. Refresh and try again.");
    }
    const now = new Date().toISOString();
    await client.send(new TransactWriteCommand({
      TransactItems: variants.map(variant => ({
        Update: {
          TableName: loadConfig().productsTable,
          Key: { sku: variant.sku },
          UpdateExpression: "SET imageKey = :image, #version = :next, updatedAt = :now",
          ConditionExpression: "#version = :version",
          ExpressionAttributeNames: { "#version": "version" },
          ExpressionAttributeValues: {
            ":image": imageKey, ":version": variant.version, ":next": variant.version + 1, ":now": now
          }
        }
      }))
    }));
  } catch (error) {
    if (error instanceof TransactionCanceledException) {
      if (error.CancellationReasons?.some(reason => reason.Code === "ConditionalCheckFailed" || reason.Code === "TransactionConflict")) {
        throw new ApiError(409, "PRODUCT_CHANGED", "Product variants changed. Refresh and try again.");
      }
    }
    throw error;
  } finally {
    client.destroy();
  }
}

export async function listActiveProducts(filters: ProductFilters = { search: "", stock: "all" }): Promise<Product[]> {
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

    const search = filters.search.toLowerCase();
    return products.filter(product => {
      const matchesSearch = product.sku.toLowerCase().includes(search) || product.name.toLowerCase().includes(search);
      const matchesStock = filters.stock !== "low" || product.quantity <= product.lowStockThreshold;
      return matchesSearch && matchesStock;
    }).sort((a, b) => a.sku.localeCompare(b.sku));
  } finally {
    client.destroy();
  }
}
