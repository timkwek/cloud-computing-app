import "server-only";
import { loadDatabaseConfig } from "./database-config";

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
  const database = loadDatabaseConfig();
  const required = (name: string) => {
    const value = process.env[name]?.trim();
    if (!value) throw new Error(`Missing ${name}.`);
    return value;
  };
  return {
    ...database,
    appOrigin: required("APP_ORIGIN"),
    imageBucket: process.env.IMAGE_BUCKET
  };
}
