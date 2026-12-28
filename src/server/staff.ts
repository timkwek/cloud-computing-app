import "server-only";
import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import { GetCommand, PutCommand, ScanCommand, UpdateCommand, type ScanCommandInput } from "@aws-sdk/lib-dynamodb";
import { publicUserSchema, usernameSchema, userSchema, type CreateStaff, type UpdateStaff, type User } from "../lib/schemas/user";
import { ApiError } from "./api-errors";
import { loadConfig } from "./config";
import { createDynamoDBClient } from "./dynamodb";
import { hashPassword } from "./passwords";

function publicAccount(user: User) {
  return publicUserSchema.parse({
    username: user.username, role: user.role, active: user.active, version: user.version ?? 1
  });
}

export async function listStaff() {
  const client = createDynamoDBClient();
  const users = [];
  let lastKey: ScanCommandInput["ExclusiveStartKey"];
  try {
    do {
      const page = await client.send(new ScanCommand({
        TableName: loadConfig().usersTable, ConsistentRead: true,
        Limit: 25, ExclusiveStartKey: lastKey
      }));
      for (const item of page.Items ?? []) users.push(publicAccount(userSchema.parse(item)));
      lastKey = page.LastEvaluatedKey;
    } while (lastKey);
    return users.sort((a, b) => a.username.localeCompare(b.username));
  } finally {
    client.destroy();
  }
}

export async function createStaff(input: CreateStaff) {
  if (input.username === "admin") {
    throw new ApiError(403, "ACCOUNT_PROTECTED", "The administrator account cannot be changed here.");
  }
  const user = userSchema.parse({
    username: input.username, role: input.role, active: true, version: 1,
    passwordHash: await hashPassword(input.password)
  });
  const client = createDynamoDBClient();
  try {
    await client.send(new PutCommand({
      TableName: loadConfig().usersTable, Item: user,
      ConditionExpression: "attribute_not_exists(username)"
    }));
    return publicAccount(user);
  } catch (error) {
    if (error instanceof ConditionalCheckFailedException) {
      throw new ApiError(409, "USERNAME_EXISTS", "An account with this username already exists.");
    }
    throw error;
  } finally {
    client.destroy();
  }
}

export async function updateStaff(username: string, input: UpdateStaff) {
  const key = usernameSchema.safeParse(username);
  if (!key.success) throw new ApiError(400, "INVALID_USERNAME", "Enter a valid username.");
  if (key.data === "admin") {
    throw new ApiError(403, "ACCOUNT_PROTECTED", "The administrator account cannot be changed here.");
  }
  const client = createDynamoDBClient();
  const table = loadConfig().usersTable;
  try {
    const current = await client.send(new GetCommand({
      TableName: table, Key: { username: key.data }, ConsistentRead: true
    }));
    if (!current.Item) throw new ApiError(404, "ACCOUNT_NOT_FOUND", "Staff account not found.");
    const user = userSchema.parse(current.Item);
    if (user.role === "admin") {
      throw new ApiError(403, "ACCOUNT_PROTECTED", "Administrator accounts cannot be changed here.");
    }
    if ((user.version ?? 1) !== input.expectedVersion) {
      throw new ApiError(409, "ACCOUNT_CHANGED", "The account changed. Refresh and try again.");
    }
    if (!Number.isSafeInteger(input.expectedVersion + 1)) {
      throw new ApiError(409, "VERSION_LIMIT", "The account version limit has been reached.");
    }
    const result = await client.send(new UpdateCommand({
      TableName: table, Key: { username: key.data },
      UpdateExpression: "SET #role = :role, #active = :active, #version = :next",
      ConditionExpression: "#role = :beforeRole AND #active = :beforeActive AND "
        + (user.version === undefined ? "attribute_not_exists(#version)" : "#version = :version"),
      ExpressionAttributeNames: { "#role": "role", "#active": "active", "#version": "version" },
      ExpressionAttributeValues: {
        ":role": input.role ?? user.role, ":active": input.active ?? user.active,
        ":beforeRole": user.role, ":beforeActive": user.active, ":next": input.expectedVersion + 1,
        ...(user.version === undefined ? {} : { ":version": input.expectedVersion })
      },
      ReturnValues: "ALL_NEW"
    }));
    return publicAccount(userSchema.parse(result.Attributes));
  } catch (error) {
    if (error instanceof ConditionalCheckFailedException) {
      throw new ApiError(409, "ACCOUNT_CHANGED", "The account changed. Refresh and try again.");
    }
    throw error;
  } finally {
    client.destroy();
  }
}
