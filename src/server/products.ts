import "server-only";
import { ConditionalCheckFailedException, TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { GetCommand, ScanCommand, TransactWriteCommand, UpdateCommand, type ScanCommandInput } from "@aws-sdk/lib-dynamodb";
import { productSchema, productStatusSchema, skuSchema, updateProductSchema, type CreateProduct, type Product, type ProductFilters, type ProductStatus, type UpdateProduct } from "../lib/schemas/product";
import { ApiError } from "./api-errors";
import { loadConfig } from "./config";
import { createDynamoDBClient } from "./dynamodb";
import { catalogueGuard, checkVariant, getImageGroup, insertProduct } from "./product-variants";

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

export async function updateProduct(sku: string, input: UpdateProduct): Promise<Product> {
  const key = skuSchema.safeParse(sku);
  if (!key.success) throw new ApiError(400, "INVALID_SKU", "Enter a valid SKU.");
  const request = updateProductSchema.safeParse(input);
  if (!request.success) throw new ApiError(400, "INVALID_PRODUCT", "Enter valid product details.");
  const { expectedVersion, ...changes } = request.data;
  const client = createDynamoDBClient();
  const table = loadConfig().productsTable;

  try {
    const guard = await catalogueGuard(client, table);
    const current = await client.send(new GetCommand({
      TableName: table, Key: { sku: key.data }, ConsistentRead: true
    }));
    if (!current.Item) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    const product = productSchema.parse(current.Item);
    if (product.version !== expectedVersion) {
      throw new ApiError(409, "PRODUCT_CHANGED", "The product changed. Refresh and try again.");
    }
    if (!Number.isSafeInteger(expectedVersion + 1)) {
      throw new ApiError(409, "VERSION_LIMIT", "The product version limit has been reached.");
    }

    const fields: Record<string, unknown> = { ...product };
    for (const [field, value] of Object.entries(changes)) {
      if (value !== undefined) fields[field] = value;
    }
    if (fields.retailPriceSen === null) delete fields.retailPriceSen;
    const updated = productSchema.parse({
      ...fields, version: expectedVersion + 1, updatedAt: new Date().toISOString()
    });
    const variants = await getImageGroup(client, table, updated);
    checkVariant(variants, updated);
    const groupChanged = updated.productCode !== product.productCode
      || updated.colour.toLowerCase() !== product.colour.toLowerCase();
    if (groupChanged) {
      const imageKey = variants.find(variant => variant.sku !== product.sku && variant.imageKey)?.imageKey;
      if (imageKey) updated.imageKey = imageKey;
      else delete updated.imageKey;
    }
    await client.send(new TransactWriteCommand({ TransactItems: [
      { Put: {
        TableName: table, Item: updated, ConditionExpression: "#version = :version",
        ExpressionAttributeNames: { "#version": "version" },
        ExpressionAttributeValues: { ":version": expectedVersion }
      } },
      guard
    ] }));
    return updated;
  } catch (error) {
    if (error instanceof TransactionCanceledException
        && error.CancellationReasons?.some(reason => reason.Code === "ConditionalCheckFailed" || reason.Code === "TransactionConflict")) {
      throw new ApiError(409, "PRODUCT_CHANGED", "The product changed. Refresh and try again.");
    }
    throw error;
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
    return await insertProduct(client, loadConfig().productsTable, product);
  } catch (error) {
    if (error instanceof TransactionCanceledException) {
      if (error.CancellationReasons?.[0]?.Code === "ConditionalCheckFailed") {
        throw new ApiError(409, "SKU_EXISTS", "A product with this SKU already exists.");
      }
      if (error.CancellationReasons?.some(reason => reason.Code === "ConditionalCheckFailed" || reason.Code === "TransactionConflict")) {
        throw new ApiError(409, "PRODUCT_CHANGED", "Product variants changed. Refresh and try again.");
      }
    }
    throw error;
  } finally {
    client.destroy();
  }
}

export async function setProductImage(product: Product, imageKey: string): Promise<void> {
  const client = createDynamoDBClient();
  try {
    const table = loadConfig().productsTable;
    const guard = await catalogueGuard(client, table);
    const variants = await getImageGroup(client, table, product);
    const current = variants.find(variant => variant.sku === product.sku);
    if (!current?.active || current.version !== product.version) {
      throw new ApiError(409, "PRODUCT_CHANGED", "The product changed. Refresh and try again.");
    }
    const now = new Date().toISOString();
    await client.send(new TransactWriteCommand({
      TransactItems: [...variants.map(variant => ({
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
      })), guard]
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

export async function setProductStatus(sku: string, input: ProductStatus): Promise<Product> {
  const key = skuSchema.safeParse(sku);
  if (!key.success) throw new ApiError(400, "INVALID_SKU", "Enter a valid SKU.");
  const request = productStatusSchema.safeParse(input);
  if (!request.success) throw new ApiError(400, "INVALID_STATUS", "Provide a status and current product version.");
  const { active, expectedVersion } = request.data;
  const client = createDynamoDBClient();
  const table = loadConfig().productsTable;

  try {
    const current = await client.send(new GetCommand({
      TableName: table, Key: { sku: key.data }, ConsistentRead: true
    }));
    if (!current.Item) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    const product = productSchema.parse(current.Item);
    if (product.version !== expectedVersion || product.active === active) {
      throw new ApiError(409, "PRODUCT_CHANGED", "The product changed. Refresh and try again.");
    }
    if (!active && product.quantity !== 0) {
      throw new ApiError(409, "STOCK_REMAINING", "Only products with zero stock can be archived.");
    }
    if (!Number.isSafeInteger(expectedVersion + 1)) {
      throw new ApiError(409, "VERSION_LIMIT", "The product version limit has been reached.");
    }
    const result = await client.send(new UpdateCommand({
      TableName: table, Key: { sku: key.data },
      UpdateExpression: "SET #active = :active, #version = :next, updatedAt = :now",
      ConditionExpression: "#active = :before AND #version = :version" + (!active ? " AND quantity = :zero" : ""),
      ExpressionAttributeNames: { "#active": "active", "#version": "version" },
      ExpressionAttributeValues: {
        ":active": active, ":before": !active, ":version": expectedVersion,
        ":next": expectedVersion + 1, ":now": new Date().toISOString(),
        ...(!active ? { ":zero": 0 } : {})
      },
      ReturnValues: "ALL_NEW"
    }));
    return productSchema.parse(result.Attributes);
  } catch (error) {
    if (error instanceof ConditionalCheckFailedException) {
      throw new ApiError(409, "PRODUCT_CHANGED", "The product changed. Refresh and try again.");
    }
    throw error;
  } finally {
    client.destroy();
  }
}

export async function listProducts(filters: ProductFilters = { search: "", stock: "all" }): Promise<Product[]> {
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
        ExpressionAttributeValues: { ":active": filters.status !== "archived" },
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
