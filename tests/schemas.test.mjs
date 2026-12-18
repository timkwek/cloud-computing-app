import assert from "node:assert/strict";
import test from "node:test";
import { createProductSchema } from "../src/lib/schemas/product.ts";
import { userSchema } from "../src/lib/schemas/user.ts";
import { requireLocalDatabase } from "../src/server/database-config.ts";

const product = {
  sku: " tee-blk-m ", productCode: "tee", name: "Cotton Tee",
  category: "T-Shirts", department: "Unisex", colour: "Black", size: "M"
};

test("product creation normalises SKUs and rejects invalid stock input", () => {
  const parsed = createProductSchema.parse(product);
  assert.equal(parsed.sku, "TEE-BLK-M");
  assert.equal(parsed.lowStockThreshold, 5);
  assert.equal(createProductSchema.safeParse({ ...product, quantity: 10 }).success, false);
  assert.equal(createProductSchema.safeParse({ ...product, size: "XXL" }).success, false);
  assert.equal(createProductSchema.safeParse({ ...product, lowStockThreshold: 1.5 }).success, false);
});

test("users have normalised usernames and one of the three application roles", () => {
  const user = { username: " TIM ", role: "manager", passwordHash: "stored-hash", active: true };
  assert.equal(userSchema.parse(user).username, "tim");
  assert.equal(userSchema.safeParse({ ...user, role: "owner" }).success, false);
});

test("local setup refuses remote endpoints, AWS mode and production table names", () => {
  const env = {
    DATA_MODE: "local", AWS_REGION: "us-east-1", DYNAMODB_ENDPOINT: "http://127.0.0.1:8001",
    USERS_TABLE: "clout-users-local", PRODUCTS_TABLE: "clout-products-local", MOVEMENTS_TABLE: "clout-movements-local"
  };
  assert.equal(requireLocalDatabase(env).productsTable, "clout-products-local");
  assert.throws(() => requireLocalDatabase({ ...env, DATA_MODE: "aws" }));
  assert.throws(() => requireLocalDatabase({ ...env, DYNAMODB_ENDPOINT: "https://example.com" }));
  assert.throws(() => requireLocalDatabase({ ...env, PRODUCTS_TABLE: "clout-products-production" }));
});
