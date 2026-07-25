'use strict';
// SQL console presets for the teaching app.
// BIG_PICTURE holds 9 multi-row "big picture" queries used as starting points
// in the SQL console. Each is a GROUP BY (or UNION ALL) query over the seeded
// DB, validated against live.db. CASE_TAGS maps every V-id from the
// verification catalog to a display group. GROUPS lists the group order and
// labels shown in the console preset dropdown.

// June window (analysis month) as reusable string fragments.
const J0 = "'2026-06-01'";
const J1 = "'2026-07-01'";

const BIG_PICTURE = [
  {
    id: 'G-growth',
    label: 'Order growth by month',
    case: 'baseline',
    sql: `SELECT substr(placed_at,1,7) AS month, COUNT(*) AS orders
FROM orders
WHERE placed_at < ${J1}
GROUP BY month
ORDER BY month`
  },

  {
    id: 'G-cancel',
    label: 'Cancellations by seller size',
    case: 'P3',
    sql: `SELECT
  CASE WHEN s.sku_count > 100 THEN 'Big'
       WHEN s.sku_count BETWEEN 20 AND 100 THEN 'Mid'
       ELSE 'Small' END AS seller_size,
  COUNT(*) AS orders,
  SUM(CASE WHEN o.status='cancelled' AND o.cancelled_by='seller' THEN 1 ELSE 0 END) AS cancels,
  ROUND(100.0*SUM(CASE WHEN o.status='cancelled' AND o.cancelled_by='seller' THEN 1 ELSE 0 END)/COUNT(*),1) AS cancel_rate
FROM orders o
JOIN sellers s ON o.seller_id = s.id
WHERE o.placed_at >= ${J0} AND o.placed_at < ${J1}
GROUP BY seller_size
ORDER BY MIN(s.sku_count) DESC`
  },

  {
    id: 'G-value',
    label: 'Order value distribution',
    case: 'P2',
    sql: `SELECT
  CASE WHEN item_total < 400 THEN 'Under 400'
       WHEN item_total BETWEEN 400 AND 499 THEN '400-499'
       ELSE '500 plus' END AS value_band,
  COUNT(*) AS orders,
  ROUND(100.0*COUNT(*)/(
    SELECT COUNT(*) FROM orders WHERE placed_at >= ${J0} AND placed_at < ${J1}
  ),1) AS share_pct,
  SUM(item_total) AS gmv
FROM orders
WHERE placed_at >= ${J0} AND placed_at < ${J1}
GROUP BY value_band
ORDER BY MIN(item_total) ASC`
  },

  {
    id: 'G-promo',
    label: 'Promo funnel by stage',
    case: 'P1',
    sql: `SELECT 1 AS step, 'checkout_viewed' AS stage, COUNT(*) AS count
FROM events
WHERE name = 'checkout_viewed' AND occurred_at >= ${J0} AND occurred_at < ${J1}
  AND user_id IN (SELECT id FROM users WHERE campaign_id = 1)
UNION ALL
SELECT 2, 'promo_field_focused', COUNT(*)
FROM events
WHERE name = 'promo_field_focused' AND occurred_at >= ${J0} AND occurred_at < ${J1}
UNION ALL
SELECT 3, 'promo_code_entered', COUNT(*)
FROM events
WHERE name = 'promo_code_entered' AND occurred_at >= ${J0} AND occurred_at < ${J1}
UNION ALL
SELECT 4, 'promo_applied', COUNT(*)
FROM events
WHERE name = 'promo_applied' AND occurred_at >= ${J0} AND occurred_at < ${J1}
UNION ALL
SELECT 5, 'promo_invalid_error', COUNT(*)
FROM events
WHERE name = 'promo_invalid_error' AND occurred_at >= ${J0} AND occurred_at < ${J1}
ORDER BY step`
  },

  {
    id: 'G-tickets',
    label: 'Support tickets by category',
    case: 'P8',
    sql: `SELECT category,
  COUNT(*) AS tickets,
  ROUND(100.0*COUNT(*)/(
    SELECT COUNT(*) FROM support_tickets WHERE created_at >= ${J0} AND created_at < ${J1}
  ),1) AS share_pct
FROM support_tickets
WHERE created_at >= ${J0} AND created_at < ${J1}
GROUP BY category
ORDER BY tickets DESC`
  },

  {
    id: 'G-settle',
    label: 'Settlement time by month',
    case: 'P5',
    sql: `SELECT substr(sp.period_start,1,7) AS month,
  COUNT(*) AS payouts,
  ROUND(AVG(sp.settlement_days),1) AS avg_days
FROM seller_payouts sp
JOIN sellers s ON sp.seller_id = s.id
WHERE s.churned_at IS NULL
GROUP BY month
ORDER BY month`
  },

  {
    id: 'G-churn',
    label: 'Churn by settlement cohort',
    case: 'P5',
    sql: `SELECT
  CASE WHEN sp.settlement_days > 4 THEN 'Slow (>4 days)' ELSE 'Fast (<=4 days)' END AS cohort,
  COUNT(*) AS sellers,
  SUM(CASE WHEN s.churned_at IS NOT NULL THEN 1 ELSE 0 END) AS churned,
  ROUND(100.0*SUM(CASE WHEN s.churned_at IS NOT NULL THEN 1 ELSE 0 END)/COUNT(*),1) AS churn_rate
FROM seller_payouts sp
JOIN sellers s ON sp.seller_id = s.id
WHERE sp.period_start >= ${J0} AND sp.period_start < ${J1}
GROUP BY cohort
ORDER BY sellers DESC`
  },

  {
    id: 'G-corp',
    label: 'Corporate users: active vs dormant',
    case: 'P6',
    sql: `SELECT
  CASE WHEN ord.user_id IS NOT NULL THEN 'Ordered (Apr-Jun)' ELSE 'Never ordered' END AS segment,
  COUNT(*) AS users,
  ROUND(100.0*COUNT(*)/25000,1) AS share_pct
FROM users u
LEFT JOIN (
  SELECT DISTINCT user_id FROM orders
  WHERE placed_at >= '2026-04-01' AND placed_at < '2026-07-01'
) ord ON u.id = ord.user_id
WHERE u.corporate_partner_id = 1
GROUP BY segment
ORDER BY CASE segment WHEN 'Ordered (Apr-Jun)' THEN 1 ELSE 2 END`
  },

  {
    id: 'G-deliver',
    label: 'Delivery attempts distribution',
    case: 'P7',
    sql: `SELECT
  CASE WHEN d.attempt_no = 1 AND d.outcome = 'delivered' THEN 'First attempt delivered'
       WHEN d.attempt_no = 1 AND d.outcome = 'failed' THEN 'First attempt failed'
       WHEN d.attempt_no = 2 THEN 'Second attempt' END AS attempt_type,
  COUNT(*) AS deliveries,
  SUM(d.cost) AS cost
FROM deliveries d
JOIN orders o ON d.order_id = o.id
WHERE o.placed_at >= ${J0} AND o.placed_at < ${J1}
  AND ((d.attempt_no = 1 AND d.outcome IN ('delivered','failed')) OR d.attempt_no = 2)
GROUP BY attempt_type
ORDER BY CASE attempt_type
  WHEN 'First attempt delivered' THEN 1
  WHEN 'First attempt failed' THEN 2
  WHEN 'Second attempt' THEN 3 END`
  }
];

const CASE_TAGS = {
  V01: 'baseline', V02: 'baseline', V03: 'baseline', V04: 'baseline',
  V57: 'baseline', V58: 'baseline', V59: 'baseline',

  V23: 'P1', V24: 'P1', V25: 'P1', V26: 'P1', V27: 'P1', V28: 'P1', V29: 'P1', V60: 'P1',

  V05: 'P2', V06: 'P2', V07: 'P2',

  V08: 'P3', V09: 'P3', V10: 'P3', V11: 'P3', V12: 'P3', V13: 'P3', V14: 'P3',
  V15: 'P3', V16: 'P3', V17: 'P3', V18: 'P3', V19: 'P3', V20: 'P3', V21: 'P3', V22: 'P3',

  V34: 'P5', V35: 'P5', V36: 'P5', V37: 'P5', V38: 'P5', V39: 'P5', V40: 'P5', V41: 'P5', V42: 'P5',

  V30: 'P6', V31: 'P6', V32: 'P6', V33: 'P6',

  V45: 'P7', V46: 'P7', V47: 'P7', V48: 'P7',

  V49: 'P8', V50: 'P8', V51: 'P8', V52: 'P8', V53: 'P8', V54: 'P8', V55: 'P8', V56: 'P8',

  V43: 'P4', V44: 'P4'
};

const GROUPS = [
  { key: 'big', label: 'Big picture (start here)' },
  { key: 'baseline', label: 'Baseline / headline numbers' },
  { key: 'P1', label: 'P1: Promo code redemption' },
  { key: 'P2', label: 'P2: Cart size / AOV' },
  { key: 'P3', label: 'P3: Seller cancellations' },
  { key: 'P5', label: 'P5: Settlement and churn' },
  { key: 'P6', label: 'P6: Corporate deal' },
  { key: 'P7', label: 'P7: GPS and redelivery' },
  { key: 'P8', label: 'P8: Support tickets' },
  { key: 'P4', label: 'P4: Onboarding and other' }
];

module.exports = { BIG_PICTURE, CASE_TAGS, GROUPS };
