# API Contract

Express on port 4173, serves `public/` statically and `/api/*` as JSON. One writable DB connection (`server/db.js`, WAL) plus one readOnly connection for the console. Node built-in `node:sqlite` (DatabaseSync), NOT better-sqlite3. All timestamps written by the server use FROZEN_NOW from `server/clock.js`. Errors: `{error: string, ...detail}` with 4xx/5xx.

## Session and meta

- `GET /api/meta` -> `{now, analysis_month: '2026-06', demo_ids: {buyer: 999001, seller: 999002, rider: 999003}}`
- `POST /api/session {persona: 'buyer'|'seller'|'ops'|'rider'}` -> sets `persona` cookie to the fixed demo id. `GET /api/session` echoes. No passwords (login screens are visual props; the login button calls this).

## Buyer

- `GET /api/products?category=&search=&page=` -> 24 per page: id, name, name_bn, category, price, stock_qty, image, seller_name
- `GET /api/products/:id` -> adds stock_last_updated_at (staleness prop), seller info, reviews (the seeded artifact reviews attach to featured products)
- `POST /api/promo/validate {code}` -> `{valid, discount_amount}` (only NEWUSER50 valid, 50 BDT)
- `POST /api/orders {items: [{product_id, qty}], payment_method, address, promo_code?}` -> validates stock, computes item_total from live prices, decrements stock_qty, inserts order (status 'placed', placed_at FROZEN_NOW, delivery_fee 60, meta '{"demo":1}') + payments row (prepaid: collected at placement; COD: pending). Returns full order.
- `GET /api/my/orders` -> session buyer's orders. `GET /api/orders/:id` -> order + status timeline + delivery attempts. No map anywhere (P7's point).

## Seller (session seller's rows only; 403 otherwise)

- `GET /api/seller/orders?status=placed|seller_accepted`
- `POST /api/seller/orders/:id/accept`, `POST /api/seller/orders/:id/handover`
- `GET /api/seller/products?page=&search=` -> paginated, includes stock_last_updated_at
- `PATCH /api/seller/products/:id/stock {stock_qty}` -> ONE SKU per call by design (P3 friction). Sets stock_last_updated_at = FROZEN_NOW.
- `GET /api/seller/payouts` -> monthly payout rows (period, gross, commission, deductions, net, settlement_days) + pending bucket (delivered demo orders not yet paid out)

## Ops

- `GET /api/ops/orders?status=handed_over` (default) or any status
- `GET /api/ops/agents?city=` -> active agents
- `POST /api/ops/orders/:id/assign {agent_id}` -> creates deliveries row (attempt_no 1, assigned_at FROZEN_NOW, cost 60)
- `GET /api/ops/payouts/manual` -> per-seller reconciliation rows: delivered order totals vs collected payments vs deductions (the P5 prop)
- `POST /api/ops/payouts {seller_id, order_ids}` -> demo payout row
- `GET /api/ops/tickets?category=&page=` -> verbatim artifact tickets sort first (they have meta flag), then generated

## Rider (session rider's rows only)

- `GET /api/rider/deliveries?active=1`
- `POST /api/rider/deliveries/:id/pickup`
- `POST /api/rider/deliveries/:id/deliver` -> outcome 'delivered', attempted_at FROZEN_NOW; COD payment -> status 'collected', collected_at FROZEN_NOW

## Order state machine (`server/orderStateMachine.js`, single module, used by all routes)

| Transition | Persona | Guard |
|---|---|---|
| placed -> seller_accepted | seller | owns order, status exact |
| seller_accepted -> handed_over | seller | same |
| handed_over -> assigned | ops | agent exists and active; creates delivery attempt 1 |
| assigned -> picked_up | rider | delivery belongs to session rider |
| picked_up -> delivered | rider | same; side effects above |

Wrong state -> 409 `{error: 'invalid_transition', current_status}`. Wrong owner -> 403.

## Dashboard

- `GET /api/dashboard/summary` -> the 6 June KPIs (orders, GMV, AOV, cancel rate, avg settlement days, tickets). SQL imported from `shared/verification-catalog.js` (V01, V02, V03, V09, V36, V49), never re-written.
- `GET /api/dashboard/funnel` -> June: checkout_viewed 58800, address_entered 54200, payment_selected 51900, order_placed 50000
- `GET /api/dashboard/trends` -> `{months: [...6], orders: [], gmv: [], aov: [], cancel_rate: [], settlement_days: [], tickets: []}`

## SQL console

- `POST /api/console/query {sql}` -> runs on the readOnly connection (writes fail at SQLite level with SQLITE_READONLY). Iterate max 200 rows. Returns `{columns, rows, truncated, elapsed_ms}`. SQLite error message returned verbatim in `{error}` with 400.
- `GET /api/console/presets` -> the verification catalog (id, label, sql).

## Reset

- `POST /api/admin/reset`: set global resetting flag (middleware returns 503 while set), close BOTH connections, delete live.db + -wal + -shm, copyFileSync pristine -> live, reopen connections, clear flag. Retry unlink/copy on EBUSY/EPERM up to 5 times with 200ms backoff (Windows locks). `npm start` copies pristine to live if live is missing, and refuses to boot if verify has not passed for the current pristine build.

## Frontend conventions

- Every actionable element: `data-testid` (kebab-case: `buyer-add-to-cart`, `seller-accept-order`, `ops-assign-agent`, `hub-tile-buyer`, `login-enter`).
- `?nomotion=1` on any page disables all transitions/animations (CSS class on html root).
- Pages fetch fresh state after every POST (no optimistic UI).
- Deep-link params: each surface accepts `?screen=` (e.g. buyer/index.html?screen=checkout, console/index.html?preset=V08, seller/index.html?screen=stock). Slides link to these in a second tab.
- Persona pages check the session cookie; if absent, show the fake login (pre-filled, one click calls POST /api/session then continues).
