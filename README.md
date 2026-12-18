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
5. Run `npm run db:init` to create the local tables. Rerunning this command verifies existing keys and preserves records.
6. Run `npm run dev` in another terminal.
7. Open `http://localhost:8000`. `http://localhost:8000/health` returns HTTP 200.

Run `npm run db:status` to inspect the container. Stop Next.js with Ctrl+C, then run `npm run db:stop`. This preserves database data. Start the database again with `npm run db:start`.

On macOS, the database script can find Docker Desktop's CLI even if the terminal PATH is not configured. On Windows, make sure `docker` and `docker compose` work in PowerShell after Docker Desktop starts.

Development and production builds currently use Webpack. The default Turbopack production build stalled during M0 verification on this Mac. Webpack compiled and built the app successfully. This can be revisited if the team wants to use Turbopack later.

## Current milestone

M0 provides the project shell, Docker Compose and health route. M1 point 1 adds shared user/product validation and local table initialisation. The inventory page is a placeholder. Accounts, sign-in and product APIs follow in later M1 steps. The health route checks the Node.js service. It does not probe DynamoDB.

## Local database and validation

The setup scripts load `.env.local` with Next.js environment rules. Shell environment variables take precedence. Create this file from `.env.example` first. Setup uses dummy credentials and refuses AWS mode, remote database endpoints and table names without a `-local` suffix. All three names must differ.

| Table setting | String partition key | String sort key |
|---|---|---|
| `USERS_TABLE` | username | — |
| `PRODUCTS_TABLE` | sku | — |
| `MOVEMENTS_TABLE` | sku | operationId |

If an existing table has incompatible keys, setup fails without replacing it. Review the schema or choose different local table names.

Schemas normalise usernames to lowercase and SKUs/product codes to uppercase. Identifiers support letters, numbers, underscores and hyphens, with dots also allowed in usernames. Sizes are XS, S, M, L and XL. Stock and thresholds use non-negative whole units. The default threshold is five. Optional `retailPriceSen` stores MYR as integer sen, so RM 49.90 is 4990. Product creation rejects fields assigned by the server, including quantity, version and timestamps.

Run `npm test` for three small validation and configuration checks. To check setup, start the database and run `npm run db:init` twice. The second run should verify all three tables. To check that tables persist, run `npm run db:stop`, `npm run db:start` and `npm run db:init` again.

For production, run `npm ci`, `npm run build`, and `npm run start`. The app listens on port 8000. Set `DATA_MODE=aws`, the AWS Region and table names on EC2. Do not set `DYNAMODB_ENDPOINT` in AWS mode. The AWS SDK then uses the EC2 instance profile.

