import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { z } from "zod";
import { usernameSchema, userSchema } from "@/lib/schemas/user";
import { ApiError, apiErrorResponse } from "@/server/api-errors";
import { loadConfig } from "@/server/config";
import { requireCsrf } from "@/server/csrf";
import { createDynamoDBClient } from "@/server/dynamodb";
import { allowLoginAttempt } from "@/server/login-limit";
import { verifyPassword } from "@/server/passwords";
import { createSession } from "@/server/session";

const loginSchema = z.strictObject({
  username: usernameSchema,
  password: z.string().min(1).max(1024)
});

// Unknown accounts still go through the password check.
const dummyHash = `scrypt-v1:${"0".repeat(32)}:${"0".repeat(128)}`;

export async function POST(request: Request) {
  try {
    await requireCsrf(request);
    if (request.headers.get("Content-Type")?.split(";")[0].trim() !== "application/json") {
      throw new ApiError(400, "INVALID_REQUEST", "Send a JSON request.");
    }

    let body;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "INVALID_REQUEST", "Send a valid JSON request.");
    }
    const input = loginSchema.safeParse(body);
    if (!input.success) {
      throw new ApiError(400, "INVALID_REQUEST", "Enter a valid username and password.");
    }
    const { username, password } = input.data;
    if (!allowLoginAttempt(username)) {
      throw new ApiError(429, "RATE_LIMITED", "Too many sign-in attempts. Please try again later.");
    }

    const client = createDynamoDBClient();
    let user;
    try {
      const result = await client.send(new GetCommand({
        TableName: loadConfig().usersTable,
        Key: { username },
        ConsistentRead: true
      }));
      user = result.Item ? userSchema.parse(result.Item) : null;
    } finally {
      client.destroy();
    }

    const matches = await verifyPassword(password, user?.passwordHash ?? dummyHash);
    if (!user || !user.active || !matches) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Username or password is incorrect.");
    }

    const csrfToken = await createSession(user.username);
    return Response.json({
      user: { username: user.username, role: user.role, active: user.active },
      csrfToken
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
