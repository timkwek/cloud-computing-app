import "server-only";
import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { usernameSchema, userSchema, type PublicUser, type UserRole } from "../lib/schemas/user";
import { ApiError } from "./api-errors";
import { loadConfig } from "./config";
import { createDynamoDBClient } from "./dynamodb";
import { getSession } from "./session";

export async function getCurrentUser(): Promise<PublicUser | null> {
  const session = await getSession();
  const username = usernameSchema.safeParse(session.username);
  if (!username.success || typeof session.expiresAt !== "number" || session.expiresAt <= Date.now()) {
    return null;
  }

  const client = createDynamoDBClient();
  try {
    // Always check the current role and active status.
    const result = await client.send(new GetCommand({
      TableName: loadConfig().usersTable,
      Key: { username: username.data },
      ConsistentRead: true
    }));
    if (!result.Item) return null;

    const user = userSchema.parse(result.Item);
    if (!user.active) return null;
    return { username: user.username, role: user.role, active: user.active };
  } finally {
    client.destroy();
  }
}

export async function requireUser(allowedRoles?: UserRole[]): Promise<PublicUser> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Please sign in to continue.");
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission to do this.");
  }
  return user;
}
