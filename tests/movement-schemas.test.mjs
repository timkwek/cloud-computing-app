import assert from "node:assert/strict";
import test from "node:test";
import { stockAdjustmentSchema } from "../src/lib/schemas/movement.ts";

const receipt = {
  operationId: "550e8400-e29b-41d4-a716-446655440000",
  expectedVersion: 1,
  type: "receive",
  quantity: 5,
  reason: "opening_stock"
};

test("stock requests normalise notes and keep reasons specific to the operation", () => {
  assert.equal(stockAdjustmentSchema.parse(receipt).notes, "");
  assert.equal(stockAdjustmentSchema.parse({ ...receipt, notes: " Delivery checked " }).notes, "Delivery checked");
  assert.equal(stockAdjustmentSchema.safeParse({ ...receipt, type: "issue", reason: "sale" }).success, true);
  assert.equal(stockAdjustmentSchema.safeParse({ ...receipt, type: "issue" }).success, false);
});

test("stock requests reject invalid quantities, identifiers and server-owned fields", () => {
  for (const quantity of [0, -1, 1.5, "5", Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(stockAdjustmentSchema.safeParse({ ...receipt, quantity }).success, false);
  }
  for (const change of [
    { operationId: "not-a-uuid" }, { expectedVersion: 0 }, { expectedVersion: undefined },
    { notes: "x".repeat(501) }, { actor: "manager1" }, { beforeQuantity: 0 }, { delta: 5 }
  ]) {
    assert.equal(stockAdjustmentSchema.safeParse({ ...receipt, ...change }).success, false);
  }
});

