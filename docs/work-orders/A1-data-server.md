# Work order A1: data engine + server

You own: `package.json`, `server/**`, `seed/**`, `shared/verification-catalog.js`, the generated DBs. Read first: `docs/numbers.md` (your spec, follow it to the digit), `docs/api-contract.md`, `docs/build_contract.md`, `docs/featured.md`. The original narrative spec is `../class3_build_spec.md` (one level above the app dir) if you need story context.

## Stack

- `npm init -y`, install `express` only. Node's built-in `node:sqlite` (DatabaseSync) for ALL DB work. It prints an ExperimentalWarning: suppress with `--no-warnings=ExperimentalWarning` in the npm scripts.
- npm scripts: `seed` (node seed/seed.js), `verify` (node seed/verify.js), `start` (node server/server.js), `test` (placeholder for now).

## Schema

Implement spec section 8 (see numbers.md and the original spec) as SQLite DDL in `seed/schema.sql`: users, sellers, products, orders, order_items, payments, deliveries, delivery_agents, seller_payouts, events, support_tickets, app_reviews, campaigns, corporate_partners. TEXT ISO timestamps, INTEGER money, `meta` TEXT (JSON string) where the spec has jsonb. Add `products.image` TEXT NULL and `products.name_bn` TEXT NULL (see featured.md). Keep column names exactly as the spec lists them.

## Seed engine

Follow numbers.md sections 1-13 exactly. Structure:
- `seed/constants.js`: every count table from numbers.md as frozen objects, plus SCALE (default 1) and PRNG seed 20260601.
- `seed/util.js`: mulberry32, shuffle, sampleExact, int(lo,hi), apportion (largest remainder), sumConstrainedFill(rows, target, lo, hi) implementing the bounded residual redistribution.
- `seed/seed.js`: group-Z arithmetic self-checks FIRST (throw before any insert if constants are inconsistent), then build in this order: schema -> campaigns + corporate_partners -> sellers (with churn plan) -> delivery_agents -> products (sku_count exact per seller; featured manifest ids 1-16 first) -> users (month cohorts, corporate pool, campaign pool) -> months m1..m6 (orders -> order_items -> payments -> deliveries -> events -> tickets), with April/May cohort plans precomputed -> seller_payouts (aggregating real delivered orders) -> app_reviews placeholders (B7 replaces bodies later; seed 20 rows with short neutral bodies and the skew described in numbers.md) -> demo personas + 4 in-flight July orders -> indexes -> ANALYZE + VACUUM -> verify -> copy pristine to live.
- Performance budget: under 120 seconds hard. Use the pragmas, prepared statements, 50k-row transactions from numbers.md section 13. Print per-phase timing.

## Verification

- `shared/verification-catalog.js`: module exporting the V01-V60 array `{id, label, sql, expected, tol}` with REAL runnable SQL (numbers.md section 14 gives measure and expected; you write the SQL). Also export `kpiIds` = [V01, V02, V03, V09, V36, V49] for the dashboard.
- `seed/verify.js`: runs all entries against a DB path (default pristine), prints an aligned pass/fail table with actual vs expected, exits 1 on any failure. On success writes `data/verify.ok` containing the pristine file's mtime.

## Server

Implement `docs/api-contract.md` completely: express static on `public/`, all routes, state machine module, clock module, session cookie, dashboard endpoints importing catalog SQL, console endpoints on a readOnly second connection with 200-row cap, reset with close-copy-reopen + EBUSY retry + 503 middleware. Port 4173. `npm start` refuses to boot (clear message) if `data/verify.ok` is missing or older than the pristine DB.

## Acceptance (all must pass before you finish)

1. `npm run seed` completes < 120s and ends with verify 60/60 green.
2. `npm start` boots; `curl localhost:4173/api/meta` returns FROZEN_NOW.
3. Happy path by curl: login buyer -> POST /api/orders (featured product) -> login seller -> accept -> handover -> login ops -> assign -> login rider -> pickup -> deliver -> buyer order shows delivered -> seller pending payout includes it.
4. Re-run `node seed/verify.js` against live.db AFTER the curl demo: still 60/60 (demo writes must not move any figure).
5. POST /api/admin/reset succeeds, live.db restored, demo order gone. Repeat reset 5 times in a loop: no EBUSY failures.
6. `POST /api/console/query` with `UPDATE orders SET status='x'` returns a 400 (readonly), with `SELECT COUNT(*) FROM orders` returns 206600.
7. No em/en dashes, no emojis, no `new Date()` outside clock.js, no `Math.random()` (self-grep).

Report: timings, DB file size, any deviation from the contracts (deviations must be listed, not silent).
