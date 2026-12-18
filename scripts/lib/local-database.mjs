import nextEnv from "@next/env";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { requireLocalDatabase } from "../../src/server/database-config.ts";

export function localDatabase() {
  nextEnv.loadEnvConfig(process.cwd(), true);
  const config = requireLocalDatabase();
  const client = new DynamoDBClient({
    region: config.awsRegion,
    endpoint: config.dynamoEndpoint,
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
    maxAttempts: 1
  });
  return { client, config };
}
