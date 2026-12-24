# CLOUT Inventory

Inventory management for a fictional apparel retailer, built with Next.js, TypeScript and DynamoDB.

## Features

- Staff sign-in with viewer, stock manager and admin roles.
- Inventory grouped by design, with a separate SKU and stock balance for each colour and size.
- Manager-only product creation with SKU suggestions and validation.
- Stock receipts, issues and physical counts, with per-SKU movement history.
- Product details with private photos and manager upload controls. JPEG/PNG images up to 2 MiB are shared across sizes of the same design and colour.

## Run locally

1. Install Node.js 24 and Docker Desktop. Start Docker Desktop.
2. Open a terminal in the project folder and run `npm ci`.
3. Copy `.env.example` to `.env.local`. Set `SESSION_SECRET` to a random string of at least 32 characters and choose values for `SEED_MANAGER_PASSWORD`, `SEED_VIEWER_PASSWORD` and `SEED_ADMIN_PASSWORD`. Keep the other local settings as supplied.
4. Run these commands in order.

   ```sh
   npm run db:start
   npm run db:init
   npm run db:seed
   npm run dev
   ```

5. Open [localhost:8000](http://localhost:8000).

## Demo accounts

- `manager1` and `manager2` use `SEED_MANAGER_PASSWORD`.
- `viewer1` and `viewer2` use `SEED_VIEWER_PASSWORD`.
- `admin` uses `SEED_ADMIN_PASSWORD`.
- Seeding creates 20 designs with 80 zero-stock SKUs. Reruns preserve existing accounts and products.
- After seeding, run `npm run db:demo` for synthetic stock and history, including low-stock and out-of-stock examples. Reruns preserve generated movements.

To stop, press Ctrl+C in the app terminal, then run `npm run db:stop`. Database records and local uploads are kept on your machine.
