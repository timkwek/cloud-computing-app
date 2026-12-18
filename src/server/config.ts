import "server-only";

export type AppConfig = {
  dataMode: "local" | "aws";
  appOrigin: string;
  awsRegion: string;
  usersTable: string;
  productsTable: string;
  movementsTable: string;
  dynamoEndpoint?: string;
  imageBucket?: string;
};

export function loadConfig(): AppConfig {
  const mode = process.env.DATA_MODE ?? "local";
  if (mode !== "local" && mode !== "aws") throw new Error("DATA_MODE must be local or aws.");
  const required = (name: string) => {
    const value = process.env[name]?.trim();
    if (!value) throw new Error(`Missing ${name}.`);
    return value;
  };
  const endpoint = mode === "local" ? required("DYNAMODB_ENDPOINT") : undefined;
  if (endpoint && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(endpoint)) {
    throw new Error("Local DynamoDB endpoint must use loopback HTTP.");
  }
  if (mode === "aws" && process.env.DYNAMODB_ENDPOINT) {
    throw new Error("AWS mode cannot override the DynamoDB endpoint.");
  }
  return {
    dataMode: mode,
    appOrigin: required("APP_ORIGIN"),
    awsRegion: required("AWS_REGION"),
    usersTable: required("USERS_TABLE"),
    productsTable: required("PRODUCTS_TABLE"),
    movementsTable: required("MOVEMENTS_TABLE"),
    dynamoEndpoint: endpoint,
    imageBucket: process.env.IMAGE_BUCKET
  };
}
