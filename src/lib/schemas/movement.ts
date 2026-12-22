import { z } from "zod";
import { skuSchema, stockQuantitySchema } from "./product.ts";
import { usernameSchema } from "./user.ts";

export const receiveReasonSchema = z.enum([
  "supplier_delivery", "customer_return", "opening_stock", "other"
]);
export const issueReasonSchema = z.enum(["sale", "damage", "loss_theft", "other"]);
export const countReasonSchema = z.enum(["routine_stocktake", "discrepancy_correction", "audit", "other"]);

const requestFields = {
  operationId: z.uuid().toLowerCase(),
  expectedVersion: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  notes: z.string().trim().max(500).default("")
};

const receiveFields = {
  ...requestFields,
  type: z.literal("receive"),
  quantity: stockQuantitySchema.positive(),
  reason: receiveReasonSchema
};
const issueFields = {
  ...requestFields,
  type: z.literal("issue"),
  quantity: stockQuantitySchema.positive(),
  reason: issueReasonSchema
};
const countFields = {
  ...requestFields,
  type: z.literal("count"),
  countedQuantity: stockQuantitySchema,
  reason: countReasonSchema
};

export const stockAdjustmentSchema = z.discriminatedUnion("type", [
  z.strictObject(receiveFields),
  z.strictObject(issueFields),
  z.strictObject(countFields)
]);

// Keep the request details so a retry can be matched to its original movement.
const recordFields = {
  sku: skuSchema,
  actor: usernameSchema,
  createdAt: z.iso.datetime(),
  delta: z.number().int().min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER),
  beforeQuantity: stockQuantitySchema,
  afterQuantity: stockQuantitySchema
};

export const movementSchema = z.discriminatedUnion("type", [
  z.strictObject({ ...receiveFields, ...recordFields }),
  z.strictObject({ ...issueFields, ...recordFields }),
  z.strictObject({ ...countFields, ...recordFields })
]).refine((movement) => {
  const delta = movement.type === "count"
    ? movement.countedQuantity - movement.beforeQuantity
    : movement.type === "receive" ? movement.quantity : -movement.quantity;
  return movement.delta === delta && movement.afterQuantity - movement.beforeQuantity === delta;
}, { message: "Movement quantities do not match." });

export type StockAdjustmentInput = z.input<typeof stockAdjustmentSchema>;
export type StockAdjustment = z.infer<typeof stockAdjustmentSchema>;
export type Movement = z.infer<typeof movementSchema>;
