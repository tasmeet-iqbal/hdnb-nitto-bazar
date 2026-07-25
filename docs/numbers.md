# Nitto Bazar: Locked Numbers and Seed Design

Single source of truth for every figure in the sandbox. Every count here is a hardcoded integer constant in `seed/constants.js`. Percentages are ASSERTED from counts, never used to compute counts. If a number here disagrees with anything else, this file wins (it implements `class3_build_spec.md` section 4 plus the three signed-off fixes).

## 1. Calendar and clock

- Seeded months: Jan 2026 (m1) through Jun 2026 (m6). Analysis month = June 2026 (`placed_at >= '2026-06-01' AND placed_at < '2026-07-01'`).
- FROZEN_NOW = `2026-07-25 10:00:00`. Served by `server/clock.js` and `GET /api/meta`. No `new Date()` in any data path anywhere in the codebase (lint enforces).
- Moving FROZEN_NOW means moving three things with it, or V22 breaks: `recentStock()` in `seed/seed.js`, the two July in-flight `doy` ranges below it, and the hardcoded 7-day window in V22 (`shared/verification-catalog.js`). V22 counts stock updates in the week ending at FROZEN_NOW.
- All demo writes timestamp at FROZEN_NOW (July), so they are structurally invisible to every June-filtered figure.
- Timestamps: TEXT ISO `YYYY-MM-DD HH:MM:SS`. Money: INTEGER BDT.

## 2. Monthly volumes (~18% MoM growth)

| Month | Orders | Seller cancels | Tickets | Active sellers (month end) |
|---|---|---|---|---|
| m1 Jan | 21,900 | 1,100 | 9,636 | 1,100 |
| m2 Feb | 25,800 | 1,350 | 11,352 | 1,420 |
| m3 Mar | 30,500 | 1,700 | 13,420 | 1,780 |
| m4 Apr | 36,000 | 2,400 | 15,840 | 2,180 |
| m5 May | 42,400 | 2,900 | 18,656 | 2,600 |
| m6 Jun | 50,000 | 3,400 | 22,000 | 3,000 |
| Total | 206,600 | | 90,904 | |

Hard-asserted: m6 everything, m4 (reorder cohort), m1 seller count and settlement average, 206,600 total. m2/m3/m5 assert growth trend only (each MoM ratio 1.18 +-0.005).

## 3. June allocation matrix (all exact integers)

| Dimension | Cells |
|---|---|
| Seller band | >100 SKUs: 15,000 orders, 2,100 cancels (14.0%). 20-100 SKUs: 22,500 orders, 1,150 cancels (5.1%). <20 SKUs: 12,500 orders, 150 cancels (1.2%). Total cancels 3,400 = 6.8% |
| Value band (all orders) | <400: 15,000. 400-499: 16,000. >=500: 19,000 |
| Value band within the 3,400 cancels | 1,020 / 1,088 / 1,292 |
| Payment | COD 35,000 / prepaid 15,000 (independent of all other dimensions) |
| Buyer type (disjoint) | campaign-eligible new: 30,000. corporate repeat: 9,200. other repeat: 10,800 |
| Promo applied | 1,260, subset of (eligible AND not cancelled), promo_code NEWUSER50, discount_amount 50 |
| Two-attempt deliveries | 7,000, subset of the 46,600 delivered |

Seeded June orders are only `delivered` (46,600) or `cancelled` (3,400). In-flight states come from 6 seeded July demo orders plus live demo writes.

## 4. GMV and pricing (exact-sum arithmetic)

Band means: B1 (<400) mean 310, B2 (400-499) mean 438.75, B3 (>=500) mean 570.
Check: 15,000 x 310 + 16,000 x 438.75 + 19,000 x 570 = 22,500,000. AOV = 450.0 exactly.

Six strata with FORCED integer sums of `item_total`:

| Stratum | Count | Forced SUM(item_total) |
|---|---|---|
| B1 cancelled | 1,020 | 316,200 |
| B1 delivered | 13,980 | 4,333,800 |
| B2 cancelled | 1,088 | 477,360 |
| B2 delivered | 14,912 | 6,542,640 |
| B3 cancelled | 1,292 | 736,440 |
| B3 delivered | 17,708 | 10,093,560 |

Cancelled GMV = 1,530,000 exactly (3,400 x 450). Delivered GMV = 20,970,000 exactly. GMV and AOV are defined on `item_total`; `discount_amount` is separate and never subtracted.
Per-stratum fill: sample from a band-shaped integer distribution (B1 triangular on [120,399] mode 350; B2 uniform [400,499]; B3 500 plus decaying tail on [500,1200]), then bounded residual redistribution in PRNG-shuffled row order until the stratum sum is exact (add sign(D) x min(|D|, headroom to band edge) per row).
`order_items`: 1-3 rows per order whose qty x unit_price integer-partitions item_total exactly, each part >= 50.

## 5. P1 promo funnel (June, subset-chained, exact)

Eligibility is real: the 30,000 eligible users have `users.campaign_id` = NEWUSER50 campaign id, created in June, `is_first_order = 1` on their order.

| Event | Count | Construction |
|---|---|---|
| checkout_viewed | 30,000 | all eligible sessions |
| promo_field_focused | 2,700 | sample of the 30,000 |
| promo_code_entered | 1,890 | sample of the 2,700 |
| promo_applied | 1,260 | the promo-applied order slots (subset of the 1,890) |
| promo_invalid_error | 630 | the remaining 1,890 - 1,260 |

One event per stage per session. Non-eligible sessions get zero promo events. Campaign row: NEWUSER50, spend 1,200,000, cost per redemption = round(1,200,000 / 1,260) = 952.

## 6. Bulk events (~2.09M total)

Per order session (all months): product_viewed x3-5 (avg 4), add_to_cart x1-2 (avg 1.4), checkout_viewed, address_entered, payment_selected, order_placed. ~9.4 x 206,600 ~ 1.94M, plus ~150k abandonment sessions.
June dashboard funnel EXACT: checkout_viewed 58,800 -> address_entered 54,200 -> payment_selected 51,900 -> order_placed 50,000 (order_placed count must equal June order rows).
`events.meta` NULL on bulk events; only funnel events carry `{"campaign":"NEWUSER50"}`.

## 7. P5 payouts and churn

One `seller_payouts` row per seller per month. `requested_at` = period end, `settled_at` = requested_at + settlement_days.

- m6, active sellers only (3,000 rows): FORCED SUM(settlement_days) = 15,600 (avg 5.2 exact). Exactly 1,890 rows with value >= 5 (the ">4 days" cohort, 63.0%), 1,110 rows <= 4. Fill: <=4 group sums to 3,700 over values {2,3,4}; >4 group sums to 11,900 over values {5,6,7,8}; largest-remainder then +-1 compensating adjustments.
- m1 (1,100 rows): FORCED SUM = 3,410 (avg 3.1 exact). m2-m5 interpolate 3.5 / 3.9 / 4.3 / 4.8 (trend only).
- Churn: `churned_at` NULL means active; COUNT(active) = 3,000 exactly. Sellers churned in June ALSO get June payout rows: 233 churned from the >4d cohort (233 / 2,123 = 11.0% at 1 decimal) and 34 from the <=4d cohort (34 / 1,144 = 3.0%). These are the ONLY two figures asserted with tolerance 0.1 instead of exact.
- `gross_amount` aggregates the seller's actual delivered orders that month; commission = round(0.15 x gross). Payouts reconcile with orders for free.
- `reconciliation_type`: exactly 90% auto / 10% exception per month among active sellers (m6: 2,700 / 300).
- Seller counts: 250 generic sellers >100 SKUs plus the 240-SKU demo seller (999002) = 251 big-band sellers. AVG(sku_count) = 240.0 exact: the 250 generic sum to 60,000 via compensating pairs and the demo carries exactly the band average, so (60,000 + 240) / 251 = 240.0. 1,249 sellers 20-100, 1,500 sellers <20. Total ever seeded ~3,800 (3,000 active + ~800 churned). `products` rows match sku_count exactly (~100k products).
- Stock staleness prop: exactly 1,050 big-band products have `stock_last_updated_at` within 7 days before FROZEN_NOW (1,050 / 250 = 4.2 SKUs per week; divisor is a hardcoded 250). Budget: 1,030 sampled from the 250 generic big sellers + 4 fresh demo bulk products + 16 fresh demo featured products = 1,050. All other big-band products get dates weeks to months old.

## 8. P3 reorder cohorts (cohort month = April)

- Treatment: all 2,400 April seller-cancels go to 2,400 DISTINCT buyers (none corporate), one April order each. Exactly 984 get a follow-up order 3-25 days later (41.0%). The other 1,416 are embargoed: no order ever again.
- Baseline: the 33,600 non-cancelled April orders spread over exactly 30,000 distinct buyers: 3,600 buyers have 2 April orders within 30 days (auto reorderers), 26,400 have 1. Of the singles, exactly 18,000 get a follow-up 5-29 days later. Reorder = (3,600 + 18,000) / 30,000 = 72.0% exact. The 8,400 non-reordering singles are embargoed from May entirely.
- Query contract: treatment = distinct users with a seller-cancelled April order, reorder = EXISTS another order within 30 days after the cancelled one. Baseline = distinct users with >=1 April order and zero April seller-cancels, index = first April order.

## 9. P6 corporate partnership

- Postcodes '1212', '1213', '1230' are reserved EXCLUSIVELY for exactly 25,000 users with `corporate_partner_id` = 1, created m1-m3.
- Exactly 7,750 are active (their June orders are the 9,200; deterministic split: 1,450 users x 2 orders + 6,300 users x 1 order). 7,750 / 25,000 = 31.0%.
- The other 17,250 have `first_order_at` NULL and zero orders ever.
- One `corporate_partners` row: 25,000 employees, 15% discount, cap 100, signed late May. NO discounts seeded: the partnership is a pitch, not launched. The +24,000 / 68 BDT / net-negative numbers live only in the Marketing proposal document.

## 10. P7 deliveries

- Exactly 7,000 delivered June orders have: attempt 1 outcome 'failed', failure_reason 'buyer_not_available', cost 60; attempt 2 outcome 'delivered', next day, cost 60. Redelivery cost = 420,000 exact.
- All other delivered orders: one attempt, outcome 'delivered', cost 60, failure_reason NULL. Cancelled orders: no delivery rows.
- Earlier months trend two-attempt share 10% -> 14%.

## 11. P8 tickets

June: exactly 22,000 rows.

| category | count |
|---|---|
| where_is_my_order | 6,820 |
| billing_dispute | 5,940 |
| return_refund | 4,840 |
| cancellation_complaint | 2,400 |
| delivery_fee_complaint | 1,500 |
| other | 500 |

FORCED sums: handle_time_minutes total 165,000 (avg 7.5 exact, integers 3-15), tabs_opened total 92,400 (avg 4.2 exact, integers 2-8). FTE math for the case doc: 165,000 / 60 / 160 = 17.2 FTE (160 working hours per FTE per month, the locked divisor).
Earlier months: 0.44 tickets per order, same category shape, sums unforced. The 25 hand-written verbatim tickets are June rows with real bodies, categories skewed to cancellations and delivery fees.

## 12. Other seeded entities

- delivery_agents: 1,200 active. Exactly 450 created in June with onboarded_via 'field_office'. onboarding_days jittered 5-12. A small share of historical agents may be inactive.
- P4 cost figures (6 FTE, 35,000 each, 120,000 rent, 733 per onboarding, 62/24/14 time split) are NARRATIVE: they live in the Ops proposal document and case doc, not the DB (only the 450/month count is queryable, V44).
- Cities: Dhaka, Chattogram, Sylhet, Khulna, Rajshahi. Dhaka-weighted (~55/15/10/10/10).
- users total ~175k. Buyers reused across months for repeat realism, subject to embargo lists in section 8.
- Demo personas (fixed ids, pinned to non-asserted cohorts): buyer 999001 (non-corporate, non-campaign postcode 1207), seller 999002 (big band, 240-SKU catalog: 16 featured plus 4 recently restocked, the rest stale), rider 999003. 6 in-flight July orders seeded so queues look alive (4 on the demo seller, 2 placed by the demo buyer).

## 13. PRNG, rounding, idempotency, performance

- PRNG: mulberry32, fixed seed 20260601, one global instance, consumed phase by phase in documented order. Helpers in `seed/util.js`: shuffle, sampleExact(set, n), int(lo, hi), apportion(total, weights) using largest-remainder. No Math.random() anywhere (lint enforces).
- No rounding at generation time: every split above is already an exact integer. round() only for commission and inside verification SQL.
- `npm run seed` always rebuilds `data/seed.pristine.db` from scratch, runs verify, then copies to `data/live.db`.
- Seed pragmas: journal_mode=OFF, synchronous=OFF, cache_size=-64000, temp_store=MEMORY. Prepared statements, transactions chunked at 50k rows. Indexes created AFTER all inserts, then ANALYZE, VACUUM, switch to WAL. Budget: < 120s hard, < 60s target. Expected file ~350-420MB.
- Index list: orders(placed_at), orders(user_id), orders(seller_id), orders(status, placed_at), order_items(order_id), payments(order_id), deliveries(order_id), support_tickets(created_at), support_tickets(category), seller_payouts(seller_id, period_start), users(postcode), users(campaign_id), products(seller_id), events(name, occurred_at), events(session_id).
- `SCALE` constant (default 1) divides every count table proportionally as an escape hatch.
- Group Z: pure-arithmetic self-checks of all constants run BEFORE any insert (band counts sum to 50,000; cancel cells to 3,400; stratum sums to 22,500,000; 1,260 + 630 = 1,890; 1,450 x 2 + 6,300 = 9,200; 15,600 / 3,000 = 5.2; 3,410 / 1,100 = 3.1; ticket categories to 22,000; funnel chain subsets; demo big-band avg (60,000 + 240) / 251 = 240.0; demo fresh-stock budget 1,030 + 4 + 16 = 1,050).

## 14. Verification catalog (V01-V60)

Lives in `shared/verification-catalog.js` as `[{id, label, sql, expected, tol}]`. Consumed by: `seed/verify.js` (gates npm start), dashboard summary endpoint (imports the KPI SQL so dashboard and verify can never disagree), and the SQL console preset dropdown. tol 0 = exact, else absolute tolerance. M6 filter = June on the relevant date column.

| id | label | measure | expected | tol |
|---|---|---|---|---|
| V01 | June orders | COUNT orders M6 | 50000 | 0 |
| V02 | June GMV | SUM(item_total) M6 | 22500000 | 0 |
| V03 | June AOV | SUM(item_total)*1.0/COUNT | 450.0 | 0 |
| V04 | COD orders | payment_method='cod' M6 | 35000 | 0 |
| V05 | Band under 400 | item_total<400 M6 | 15000 | 0 |
| V06 | Band 400-499 | BETWEEN 400 AND 499 | 16000 | 0 |
| V07 | Band 500 plus | >=500 | 19000 | 0 |
| V08 | Seller cancels June | cancelled_by='seller' M6 | 3400 | 0 |
| V09 | Cancel rate | ROUND(100.0*x/50000,1) | 6.8 | 0 |
| V10 | Cancelled GMV | SUM(item_total) cancels | 1530000 | 0 |
| V11 | Orders big sellers | join sku_count>100 | 15000 | 0 |
| V12 | Orders mid sellers | 20-100 | 22500 | 0 |
| V13 | Orders small sellers | <20 | 12500 | 0 |
| V14 | Cancels big sellers | | 2100 | 0 |
| V15 | Cancels mid sellers | | 1150 | 0 |
| V16 | Cancels small sellers | | 150 | 0 |
| V17 | Big seller cancel rate | | 14.0 | 0 |
| V18 | Small seller cancel rate | | 1.2 | 0 |
| V19 | Reorder after cancel (Apr cohort) | per section 8 | 41.0 | 0 |
| V20 | Baseline reorder (Apr) | | 72.0 | 0 |
| V21 | Big seller avg catalog | AVG(sku_count) active >100 | 240.0 | 0 |
| V22 | Big seller SKUs updated per week | updated last 7d / 250 | 4.2 | 0 |
| V23 | Eligible checkout_viewed | events join campaign users, June | 30000 | 0 |
| V24 | promo_field_focused | | 2700 | 0 |
| V25 | promo_code_entered | | 1890 | 0 |
| V26 | promo_invalid_error | | 630 | 0 |
| V27 | promo_applied | | 1260 | 0 |
| V28 | Promo orders | promo_code + discount 50, M6 | 1260 | 0 |
| V29 | Cost per redemption | ROUND(spend/1260.0) | 952 | 0 |
| V30 | Corporate postcode users | corporate_partner_id=1 | 25000 | 0 |
| V31 | Corporate active buyers | distinct, orders Apr-Jun | 7750 | 0 |
| V32 | Corporate active share | | 31.0 | 0 |
| V33 | Corporate June orders | | 9200 | 0 |
| V34 | Active sellers | churned_at IS NULL | 3000 | 0 |
| V35 | Sellers six months ago | created<Feb, not churned before Feb | 1100 | 0 |
| V36 | June avg settlement (active) | AVG(settlement_days) | 5.2 | 0 |
| V37 | Jan avg settlement | | 3.1 | 0 |
| V38 | Active sellers over 4 days | June payouts >4 | 1890 | 0 |
| V39 | Share over 4 days | | 63.0 | 0 |
| V40 | Churn rate slow cohort | 100*233/2123 | 11.0 | 0.1 |
| V41 | Churn rate fast cohort | 100*34/1144 | 3.0 | 0.1 |
| V42 | Routine reconciliation share | auto share, June active | 90.0 | 0 |
| V43 | Active agents | status='active' | 1200 | 0 |
| V44 | Agents onboarded June | created June, field_office | 450 | 0 |
| V45 | Two-attempt orders June | DISTINCT order_id attempt 2 | 7000 | 0 |
| V46 | Redelivery share | | 14.0 | 0 |
| V47 | Failed first attempts | buyer_not_available, June | 7000 | 0 |
| V48 | Redelivery cost | SUM(cost) attempt 2 June | 420000 | 0 |
| V49 | June tickets | COUNT June | 22000 | 0 |
| V50 | WISMO tickets | where_is_my_order | 6820 | 0 |
| V51 | Billing tickets | | 5940 | 0 |
| V52 | Refund tickets | | 4840 | 0 |
| V53 | WISMO share | | 31.0 | 0 |
| V54 | Avg handle time | AVG June | 7.5 | 0 |
| V55 | Avg tabs opened | | 4.2 | 0 |
| V56 | Support FTE consumed | SUM/60/160 | 17.2 | 0.05 |
| V57 | Total orders six months | COUNT all | 206600 | 0 |
| V58 | MoM growth ratios | each month / prior | 1.18 | 0.005 |
| V59 | order_placed events = June orders | events June | 50000 | 0 |
| V60 | Eligible are first orders | is_first_order=1 M6 | 30000 | 0 |

Every case-doc figure cites its V-id in a footnote.
