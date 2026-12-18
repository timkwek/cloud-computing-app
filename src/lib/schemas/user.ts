import { z } from "zod";

export const userRoleSchema = z.enum(["viewer", "manager", "admin"]);
export const usernameSchema = z.string().trim().toLowerCase().min(1).max(64)
  .regex(/^[a-z0-9._-]+$/, "Use letters, numbers, dots, underscores or hyphens.");

export const userSchema = z.strictObject({
  username: usernameSchema,
  passwordHash: z.string().min(1),
  role: userRoleSchema,
  active: z.boolean()
});

// Safe for responses. Password hashes stay in server-side records.
export const publicUserSchema = userSchema.omit({ passwordHash: true });

export type UserRole = z.infer<typeof userRoleSchema>;
export type User = z.infer<typeof userSchema>;
export type PublicUser = z.infer<typeof publicUserSchema>;
