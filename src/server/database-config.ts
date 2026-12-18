// Shared by the server and Node setup scripts. No credentials are read here.
export function loadDatabaseConfig(env: NodeJS.ProcessEnv = process.env) {
  const dataMode = env.DATA_MODE ?? "local";
  if (dataMode !== "local" && dataMode !== "aws") {
    throw new Error("DATA_MODE must be local or aws.");
  }
  const required = (name: string) => {
    const value = env[name]?.trim();
    if (!value) throw new Error(`Missing ${name}.`);
    return value;
  };
  const names = ["USERS_TABLE", "PRODUCTS_TABLE", "MOVEMENTS_TABLE"] as const;
  const tables = names.map((name) => {
    const value = required(name);
    if (!/^[a-zA-Z0-9_.-]{3,255}$/.test(value)) {
      throw new Error(`Invalid DynamoDB table name in ${name}.`);
    }
    return value;
  });
  if (new Set(tables).size !== tables.length) throw new Error("Table names must be distinct.");
  const dynamoEndpoint = dataMode === "local" ? required("DYNAMODB_ENDPOINT") : undefined;
  if (dynamoEndpoint && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(dynamoEndpoint)) {
    throw new Error("Local DynamoDB endpoint must use loopback HTTP.");
  }
  if (dataMode === "aws" && env.DYNAMODB_ENDPOINT) {
    throw new Error("AWS mode cannot override the DynamoDB endpoint.");
  }
  return {
    dataMode,
    awsRegion: required("AWS_REGION"),
    usersTable: tables[0],
    productsTable: tables[1],
    movementsTable: tables[2],
    dynamoEndpoint
  } as const;
}

export function requireLocalDatabase(env: NodeJS.ProcessEnv = process.env) {
  const config = loadDatabaseConfig(env);
  if (config.dataMode !== "local") throw new Error("Database setup only supports DATA_MODE=local.");
  for (const table of [config.usersTable, config.productsTable, config.movementsTable]) {
    if (!table.endsWith("-local")) throw new Error("Setup table names must end in -local.");
  }
  return config;
}
