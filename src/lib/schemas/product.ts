import { z } from "zod";

export const skuSchema = z.string().trim().toUpperCase().min(1).max(64)
  .regex(/^[A-Z0-9_-]+$/, "Use letters, numbers, underscores or hyphens.");
export const sizeSchema = z.enum(["XS", "S", "M", "L", "XL"]);
export const stockQuantitySchema = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);

export const productFiltersSchema = z.strictObject({
  search: z.string().trim().max(120).default(""),
  stock: z.enum(["all", "low"]).default("all"),
  status: z.enum(["active", "archived"]).optional()
});

const productFields = {
  sku: skuSchema,
  productCode: skuSchema,
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).default(""),
  category: z.string().trim().min(1).max(64),
  department: z.string().trim().min(1).max(64),
  colour: z.string().trim().min(1).max(64),
  size: sizeSchema,
  lowStockThreshold: stockQuantitySchema.default(5),
  retailPriceSen: stockQuantitySchema.optional()
};

// Stock, timestamps, version and image references are assigned by the server.
export const createProductSchema = z.strictObject(productFields);
export const productSchema = z.strictObject({
  ...productFields,
  quantity: stockQuantitySchema,
  imageKey: z.string().min(1).optional(),
  active: z.boolean(),
  version: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime()
});

export const updateProductSchema = z.strictObject({
  productCode: productFields.productCode.optional(),
  colour: productFields.colour.optional(),
  size: productFields.size.optional(),
  expectedVersion: productSchema.shape.version,
  name: productFields.name.optional(),
  description: productFields.description.unwrap().optional(),
  category: productFields.category.optional(),
  department: productFields.department.optional(),
  lowStockThreshold: stockQuantitySchema.optional(),
  retailPriceSen: stockQuantitySchema.nullable().optional()
}).refine(input => Object.values(input).filter(value => value !== undefined).length > 1, {
  message: "Provide at least one field to update."
});

export const productStatusSchema = z.strictObject({
  active: z.boolean(),
  expectedVersion: productSchema.shape.version
});

export type CreateProductInput = z.input<typeof createProductSchema>;
export type CreateProduct = z.infer<typeof createProductSchema>;
export type Product = z.infer<typeof productSchema>;
export type ProductSize = z.infer<typeof sizeSchema>;
export type ProductFilters = z.infer<typeof productFiltersSchema>;
export type UpdateProduct = z.infer<typeof updateProductSchema>;
export type ProductStatus = z.infer<typeof productStatusSchema>;
