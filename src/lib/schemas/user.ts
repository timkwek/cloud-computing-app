import { z } from "zod";

export const userRoleSchema = z.enum(["viewer", "manager", "admin"]);
export const usernameSchema = z.string().trim().toLowerCase().min(1).max(64)
  .regex(/^[a-z0-9._-]+$/, "Use letters, numbers, dots, underscores or hyphens.");
const accountVersionSchema = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
export const staffRoleSchema = z.enum(["viewer", "manager"]);

export const userSchema = z.strictObject({
  username: usernameSchema,
  passwordHash: z.string().min(1),
  role: userRoleSchema,
  active: z.boolean(),
  version: accountVersionSchema.optional()
});

// Safe for responses. Password hashes stay in server-side records.
export const publicUserSchema = userSchema.omit({ passwordHash: true });

export const createStaffSchema = z.strictObject({
  username: usernameSchema,
  password: z.string().min(8, "Use at least 8 characters.").max(1024),
  role: staffRoleSchema
});

export const updateStaffSchema = z.strictObject({
  expectedVersion: accountVersionSchema,
  role: staffRoleSchema.optional(),
  active: z.boolean().optional()
}).refine(input => input.role !== undefined || input.active !== undefined, {
  message: "Provide a role or account status."
});

export type UserRole = z.infer<typeof userRoleSchema>;
export type User = z.infer<typeof userSchema>;
export type PublicUser = z.infer<typeof publicUserSchema>;
export type CreateStaff = z.infer<typeof createStaffSchema>;
export type UpdateStaff = z.infer<typeof updateStaffSchema>;
