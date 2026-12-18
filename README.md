# CLOUT Inventory

An internal inventory application for a hypothetical apparel retailer. The application uses Next.js on port 8000 and DynamoDB Local in Docker during development. AWS integration follows in a later milestone.

## Requirements

- Node.js 24.11.1 and npm. Use `.nvmrc` where a Node version manager is available.
- Docker Desktop with Docker Compose. Use Linux containers on Windows.

## Local setup

1. Start Docker Desktop and wait until its engine reports that it is running.
2. Run `npm ci`.
3. Copy `.env.example` to `.env.local`. The placeholders work for M0. Set private values when authentication is added.
4. Run `npm run db:start`. The first run downloads the pinned DynamoDB Local image. Its data persists in a Docker volume.
5. Run `npm run dev` in another terminal.
6. Open `http://localhost:8000`. `http://localhost:8000/health` returns HTTP 200.

Run `npm run db:status` to inspect the container. Stop Next.js with Ctrl+C, then run `npm run db:stop`. This preserves database data. Start the database again with `npm run db:start`.

On macOS, the database script can find Docker Desktop's CLI even if the terminal PATH is not configured. On Windows, make sure `docker` and `docker compose` work in PowerShell after Docker Desktop starts.

Development and production builds currently use Webpack. The default Turbopack production build stalled during M0 verification on this Mac. Webpack compiled and built the app successfully. This can be revisited if the team wants to use Turbopack later.

## Current milestone

M0 provides the project shell, Docker Compose and health route. The inventory page is a placeholder. Database tables, sign-in and product APIs arrive in M1. The health route checks the Node.js service. It does not probe DynamoDB.

For production, run `npm ci`, `npm run build`, and `npm run start`. The app listens on port 8000. Set `DATA_MODE=aws`, the AWS Region and table names on EC2. Do not set `DYNAMODB_ENDPOINT` in AWS mode. The AWS SDK then uses the EC2 instance profile.

