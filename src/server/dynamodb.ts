import "server-only";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { loadConfig } from "@/server/config";

export function createDynamoDBClient() {
  const config = loadConfig();
  const client = new DynamoDBClient({
    region: config.awsRegion,
    endpoint: config.dynamoEndpoint,
    credentials: config.dataMode === "local" ? { accessKeyId: "local", secretAccessKey: "local" } : undefined
  });
  return DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true }
  });
}
