# Work order B2: ops console

You own `public/ops/**`. Read: `docs/build_contract.md`, `docs/api-contract.md`. This is the LEAST designed surface in the whole platform: dense tables, minimal chrome, internal-tool grey, 13px. Deliberately utilitarian; resist making it nice. English UI. Copy the login/common.js patterns from `public/buyer/` and shared css.

Layout: slim topbar "Nitto Ops" + persona, tab strip (Orders / Payout reconciliation / Tickets), `?screen=` deep links (orders, payouts, tickets).

1. **Orders**: filterable table (status filter defaulting to handed_over): id, buyer area, seller, value, payment, status, time. Row action for handed_over: "Assign rider" opening an inline row-expansion (not a pretty modal): select of active agents in the order's city + Assign button. `ops-assign-agent`, `ops-confirm-assign`.
2. **Payout reconciliation** (the P5 prop): per-seller rows: seller, delivered order count, order value total, collected payments total, commission, deductions, computed net, and a "Mark reconciled" button that creates the payout row. The screen must read as manual work: many columns, small text, one seller at a time. A counter top-right: "3,000 sellers to reconcile this period". `ops-reconcile-seller`.
3. **Tickets**: table: id, category (plain text chip, neutral), created, order id, handle time, excerpt of body. The 25 verbatim artifact tickets sort first and show full body on row click (plain expansion). Category filter. Pagination.

Acceptance: live pass (assign a rider to the demo order and see status move to assigned; reconciliation renders; tickets list shows verbatim tickets first once B7 lands, generated ones meanwhile). Zero console errors, testids (`ops-*`), lint clean. 1366x768 and 1920x1080.
