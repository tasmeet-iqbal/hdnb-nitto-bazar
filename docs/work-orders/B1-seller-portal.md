# Work order B1: seller portal

You own `public/seller/**`. Read: `docs/build_contract.md`, `docs/api-contract.md`. Copy structural patterns (login flow, common.js usage, table/card classes) from the approved buyer app (`public/buyer/`) and A2's shared css, but hit the SELLER quality bar: desktop, workmanlike, table-heavy, functional. English UI. This surface should feel like a tool the company under-invested in: competent, dense, unlovely. Do not add polish the buyer app has.

Layout: full-width desktop page, `.nb-topbar` with wordmark + "Seller Center" + logged-in seller name, left nav (Orders / Products / Payouts), `?screen=` deep links (orders, products, payouts).

1. **Orders**: table of incoming orders (id, items summary, value, payment method, placed time, status pill). Actions per row by state: Accept (placed), Mark handed over (seller_accepted). Post then refetch. `data-testid="seller-accept-order"`, `seller-handover-order`.
2. **Products** (the P3 prop): paginated table (24/page) of the seller's products: name, price, stock_qty, stock updated (relative vs FROZEN_NOW). ONE action: Edit stock, opening a modal for THAT row only (current qty, input, Save). No bulk select, no inline edit, no import, nothing. The modal round-trip must feel like work. Search box. `seller-edit-stock`, `seller-save-stock`.
3. **Payouts** (the P5 prop): pending bucket (delivered orders awaiting payout: count + net amount), then a table of monthly payouts: period, gross, commission, deductions, net, requested, settled, days-to-settle (bold when > 4). A plain line above the table: "Average settlement this period: X days". No charts here; the dullness is the point.

Acceptance: live pass against the server with the demo seller (accept + handover a placed order; edit one stock value and see stock_last_updated_at change; payouts render seeded history). Zero console errors, testids, lint clean, no dashes/emojis. 1366x768 and 1920x1080.
