import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { DynamoDBClient, ListTablesCommand } from "@aws-sdk/client-dynamodb";

const macDocker = "/Applications/Docker.app/Contents/Resources/bin/docker";
const macCompose = "/Applications/Docker.app/Contents/Resources/cli-plugins/docker-compose";
const docker = process.platform === "darwin" && existsSync(macDocker) ? macDocker : "docker";

function compose(args) {
  const normal = spawnSync(docker, ["compose", ...args], { stdio: "inherit" });
  if (normal.status === 0) return;
  if (process.platform === "darwin" && existsSync(macCompose)) {
    const fallback = spawnSync(macCompose, args, { stdio: "inherit" });
    if (fallback.status === 0) return;
  }
  throw new Error("Docker Compose failed. Check that Docker Desktop is running.");
}

async function waitForDatabase() {
  const client = new DynamoDBClient({
    region: "us-east-1",
    endpoint: "http://127.0.0.1:8001",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
    maxAttempts: 1
  });
  try {
    for (let attempt = 0; attempt < 30; attempt++) {
      try {
        await client.send(new ListTablesCommand({ Limit: 1 }), { abortSignal: AbortSignal.timeout(1000) });
        console.log("DynamoDB Local is ready on 127.0.0.1:8001.");
        return;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
    throw new Error("DynamoDB Local did not become ready within 30 seconds.");
  } finally {
    client.destroy();
  }
}

const action = process.argv[2];
try {
  if (action === "start") {
    compose(["up", "-d", "dynamodb"]);
    await waitForDatabase();
  } else if (action === "stop") {
    compose(["down"]);
  } else if (action === "status") {
    compose(["ps"]);
  } else {
    throw new Error("Use start, stop or status.");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
