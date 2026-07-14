'use strict';
// V01-V60 verification catalog. Real runnable SQL against the seeded DB.
// numbers.md section 14 gives the measure and expected; the SQL is written here.
// Consumed by seed/verify.js (gates npm start), the dashboard summary endpoint
// (imports the KPI SQL so dashboard and verify can never disagree), and the SQL
// console preset dropdown. tol 0 means exact; otherwise absolute tolerance.

// June window (analysis month) as reusable string fragments.
const J0 = "'2026-06-01'";
const J1 = "'2026-07-01'";
const juneOrders = `placed_at >= ${J0} AND placed_at < ${J1}`;

const CATALOG = [
  { id: 'V01', label: 'June orders', tol: 0, expected: 50000,
    sql: `SELECT COUNT(*) AS v FROM orders WHERE ${juneOrders}` },

  { id: 'V02', label: 'June GMV', tol: 0, expected: 22500000,
    sql: `SELECT SUM(item_total) AS v FROM orders WHERE ${juneOrders}` },

  { id: 'V03', label: 'June AOV', tol: 0, expected: 450.0,
    sql: `SELECT ROUND(SUM(item_total)*1.0/COUNT(*),1) AS v FROM orders WHERE ${juneOrders}` },

  { id: 'V04', label: 'COD orders', tol: 0, expected: 35000,
    sql: `SELECT COUNT(*) AS v FROM orders WHERE ${juneOrders} AND payment_method='cod'` },

  { id: 'V05', label: 'Band under 400', tol: 0, expected: 15000,
    sql: `SELECT COUNT(*) AS v FROM orders WHERE ${juneOrders} AND item_total < 400` },

  { id: 'V06', label: 'Band 400 to 499', tol: 0, expected: 16000,
    sql: `SELECT COUNT(*) AS v FROM orders WHERE ${juneOrders} AND item_total BETWEEN 400 AND 499` },

  { id: 'V07', label: 'Band 500 plus', tol: 0, expected: 19000,
    sql: `SELECT COUNT(*) AS v FROM orders WHERE ${juneOrders} AND item_total >= 500` },

  { id: 'V08', label: 'Seller cancels June', tol: 0, expected: 3400,
    sql: `SELECT COUNT(*) AS v FROM orders WHERE ${juneOrders} AND status='cancelled' AND cancelled_by='seller'` },

  { id: 'V09', label: 'Cancel rate', tol: 0, expected: 6.8,
    sql: `SELECT ROUND(100.0*SUM(CASE WHEN status='cancelled' AND cancelled_by='seller' THEN 1 ELSE 0 END)/COUNT(*),1) AS v FROM orders WHERE ${juneOrders}` },

  { id: 'V10', label: 'Cancelled GMV', tol: 0, expected: 1530000,
    sql: `SELECT SUM(item_total) AS v FROM orders WHERE ${juneOrders} AND status='cancelled' AND cancelled_by='seller'` },

  { id: 'V11', label: 'Orders big sellers', tol: 0, expected: 15000,
    sql: `SELECT COUNT(*) AS v FROM orders o JOIN sellers s ON o.seller_id=s.id WHERE o.placed_at >= ${J0} AND o.placed_at < ${J1} AND s.sku_count > 100` },

  { id: 'V12', label: 'Orders mid sellers', tol: 0, expected: 22500,
    sql: `SELECT COUNT(*) AS v FROM orders o JOIN sellers s ON o.seller_id=s.id WHERE o.placed_at >= ${J0} AND o.placed_at < ${J1} AND s.sku_count BETWEEN 20 AND 100` },

  { id: 'V13', label: 'Orders small sellers', tol: 0, expected: 12500,
    sql: `SELECT COUNT(*) AS v FROM orders o JOIN sellers s ON o.seller_id=s.id WHERE o.placed_at >= ${J0} AND o.placed_at < ${J1} AND s.sku_count < 20` },

  { id: 'V14', label: 'Cancels big sellers', tol: 0, expected: 2100,
    sql: `SELECT COUNT(*) AS v FROM orders o JOIN sellers s ON o.seller_id=s.id WHERE o.placed_at >= ${J0} AND o.placed_at < ${J1} AND s.sku_count > 100 AND o.status='cancelled'` },

  { id: 'V15', label: 'Cancels mid sellers', tol: 0, expected: 1150,
    sql: `SELECT COUNT(*) AS v FROM orders o JOIN sellers s ON o.seller_id=s.id WHERE o.placed_at >= ${J0} AND o.placed_at < ${J1} AND s.sku_count BETWEEN 20 AND 100 AND o.status='cancelled'` },

  { id: 'V16', label: 'Cancels small sellers', tol: 0, expected: 150,
    sql: `SELECT COUNT(*) AS v FROM orders o JOIN sellers s ON o.seller_id=s.id WHERE o.placed_at >= ${J0} AND o.placed_at < ${J1} AND s.sku_count < 20 AND o.status='cancelled'` },

  { id: 'V17', label: 'Big seller cancel rate', tol: 0, expected: 14.0,
    sql: `SELECT ROUND(100.0*SUM(CASE WHEN o.status='cancelled' THEN 1 ELSE 0 END)/COUNT(*),1) AS v FROM orders o JOIN sellers s ON o.seller_id=s.id WHERE o.placed_at >= ${J0} AND o.placed_at < ${J1} AND s.sku_count > 100` },

  { id: 'V18', label: 'Small seller cancel rate', tol: 0, expected: 1.2,
    sql: `SELECT ROUND(100.0*SUM(CASE WHEN o.status='cancelled' THEN 1 ELSE 0 END)/COUNT(*),1) AS v FROM orders o JOIN sellers s ON o.seller_id=s.id WHERE o.placed_at >= ${J0} AND o.placed_at < ${J1} AND s.sku_count < 20` },

  { id: 'V19', label: 'Reorder after cancel (Apr cohort)', tol: 0, expected: 41.0,
    sql: `WITH canc AS (
             SELECT user_id, MIN(placed_at) AS cancel_at
             FROM orders
             WHERE placed_at >= '2026-04-01' AND placed_at < '2026-05-01'
               AND status='cancelled' AND cancelled_by='seller'
             GROUP BY user_id
           )
           SELECT ROUND(100.0*SUM(CASE WHEN EXISTS (
                    SELECT 1 FROM orders o2
                    WHERE o2.user_id=c.user_id
                      AND o2.placed_at > c.cancel_at
                      AND julianday(o2.placed_at) - julianday(c.cancel_at) <= 30
                  ) THEN 1 ELSE 0 END)/COUNT(*),1) AS v
           FROM canc c` },

  { id: 'V20', label: 'Baseline reorder (Apr)', tol: 0, expected: 72.0,
    sql: `WITH base AS (
             SELECT user_id, MIN(placed_at) AS idx_at
             FROM orders
             WHERE placed_at >= '2026-04-01' AND placed_at < '2026-05-01'
             GROUP BY user_id
             HAVING SUM(CASE WHEN status='cancelled' AND cancelled_by='seller' THEN 1 ELSE 0 END) = 0
           )
           SELECT ROUND(100.0*SUM(CASE WHEN EXISTS (
                    SELECT 1 FROM orders o2
                    WHERE o2.user_id=b.user_id
                      AND o2.placed_at > b.idx_at
                      AND julianday(o2.placed_at) - julianday(b.idx_at) <= 30
                  ) THEN 1 ELSE 0 END)/COUNT(*),1) AS v
           FROM base b` },

  { id: 'V21', label: 'Big seller avg catalog', tol: 0, expected: 240.0,
    sql: `SELECT ROUND(AVG(sku_count),1) AS v FROM sellers WHERE churned_at IS NULL AND sku_count > 100` },

  { id: 'V22', label: 'Big seller SKUs updated per week', tol: 0, expected: 4.2,
    sql: `SELECT ROUND(COUNT(*)*1.0/250,1) AS v FROM products p JOIN sellers s ON p.seller_id=s.id
           WHERE s.churned_at IS NULL AND s.sku_count > 100
             AND p.stock_last_updated_at >= '2026-07-03 10:00:00'
             AND p.stock_last_updated_at <= '2026-07-10 10:00:00'` },

  { id: 'V23', label: 'Eligible checkout_viewed', tol: 0, expected: 30000,
    sql: `SELECT COUNT(*) AS v FROM events e JOIN users u ON e.user_id=u.id
           WHERE e.name='checkout_viewed' AND e.occurred_at >= ${J0} AND e.occurred_at < ${J1} AND u.campaign_id = 1` },

  { id: 'V24', label: 'promo_field_focused', tol: 0, expected: 2700,
    sql: `SELECT COUNT(*) AS v FROM events WHERE name='promo_field_focused' AND occurred_at >= ${J0} AND occurred_at < ${J1}` },

  { id: 'V25', label: 'promo_code_entered', tol: 0, expected: 1890,
    sql: `SELECT COUNT(*) AS v FROM events WHERE name='promo_code_entered' AND occurred_at >= ${J0} AND occurred_at < ${J1}` },

  { id: 'V26', label: 'promo_invalid_error', tol: 0, expected: 630,
    sql: `SELECT COUNT(*) AS v FROM events WHERE name='promo_invalid_error' AND occurred_at >= ${J0} AND occurred_at < ${J1}` },

  { id: 'V27', label: 'promo_applied', tol: 0, expected: 1260,
    sql: `SELECT COUNT(*) AS v FROM events WHERE name='promo_applied' AND occurred_at >= ${J0} AND occurred_at < ${J1}` },

  { id: 'V28', label: 'Promo orders', tol: 0, expected: 1260,
    sql: `SELECT COUNT(*) AS v FROM orders WHERE ${juneOrders} AND promo_code='NEWUSER50' AND discount_amount=50` },

  { id: 'V29', label: 'Cost per redemption', tol: 0, expected: 952,
    sql: `SELECT ROUND(c.spend*1.0/(SELECT COUNT(*) FROM orders WHERE ${juneOrders} AND promo_code='NEWUSER50'),0) AS v
           FROM campaigns c WHERE c.promo_code='NEWUSER50'` },

  { id: 'V30', label: 'Corporate postcode users', tol: 0, expected: 25000,
    sql: `SELECT COUNT(*) AS v FROM users WHERE corporate_partner_id=1` },

  { id: 'V31', label: 'Corporate active buyers', tol: 0, expected: 7750,
    sql: `SELECT COUNT(DISTINCT o.user_id) AS v FROM orders o JOIN users u ON o.user_id=u.id
           WHERE u.corporate_partner_id=1 AND o.placed_at >= '2026-04-01' AND o.placed_at < '2026-07-01'` },

  { id: 'V32', label: 'Corporate active share', tol: 0, expected: 31.0,
    sql: `SELECT ROUND(100.0*(SELECT COUNT(DISTINCT o.user_id) FROM orders o JOIN users u ON o.user_id=u.id
             WHERE u.corporate_partner_id=1 AND o.placed_at >= '2026-04-01' AND o.placed_at < '2026-07-01')
             /(SELECT COUNT(*) FROM users WHERE corporate_partner_id=1),1) AS v` },

  { id: 'V33', label: 'Corporate June orders', tol: 0, expected: 9200,
    sql: `SELECT COUNT(*) AS v FROM orders o JOIN users u ON o.user_id=u.id
           WHERE u.corporate_partner_id=1 AND o.placed_at >= ${J0} AND o.placed_at < ${J1}` },

  { id: 'V34', label: 'Active sellers', tol: 0, expected: 3000,
    sql: `SELECT COUNT(*) AS v FROM sellers WHERE churned_at IS NULL` },

  { id: 'V35', label: 'Sellers six months ago', tol: 0, expected: 1100,
    sql: `SELECT COUNT(*) AS v FROM sellers WHERE created_at < '2026-02-01' AND (churned_at IS NULL OR churned_at >= '2026-02-01')` },

  { id: 'V36', label: 'June avg settlement (active)', tol: 0, expected: 5.2,
    sql: `SELECT ROUND(AVG(sp.settlement_days),1) AS v FROM seller_payouts sp JOIN sellers s ON sp.seller_id=s.id
           WHERE sp.period_start >= ${J0} AND sp.period_start < ${J1} AND s.churned_at IS NULL` },

  { id: 'V37', label: 'Jan avg settlement', tol: 0, expected: 3.1,
    sql: `SELECT ROUND(AVG(settlement_days),1) AS v FROM seller_payouts WHERE period_start >= '2026-01-01' AND period_start < '2026-02-01'` },

  { id: 'V38', label: 'Active sellers over 4 days', tol: 0, expected: 1890,
    sql: `SELECT COUNT(*) AS v FROM seller_payouts sp JOIN sellers s ON sp.seller_id=s.id
           WHERE sp.period_start >= ${J0} AND sp.period_start < ${J1} AND s.churned_at IS NULL AND sp.settlement_days > 4` },

  { id: 'V39', label: 'Share over 4 days', tol: 0, expected: 63.0,
    sql: `SELECT ROUND(100.0*SUM(CASE WHEN sp.settlement_days > 4 THEN 1 ELSE 0 END)/COUNT(*),1) AS v
           FROM seller_payouts sp JOIN sellers s ON sp.seller_id=s.id
           WHERE sp.period_start >= ${J0} AND sp.period_start < ${J1} AND s.churned_at IS NULL` },

  { id: 'V40', label: 'Churn rate slow cohort', tol: 0.1, expected: 11.0,
    sql: `SELECT ROUND(100.0*SUM(CASE WHEN s.churned_at IS NOT NULL THEN 1 ELSE 0 END)/COUNT(*),1) AS v
           FROM seller_payouts sp JOIN sellers s ON sp.seller_id=s.id
           WHERE sp.period_start >= ${J0} AND sp.period_start < ${J1} AND sp.settlement_days > 4` },

  { id: 'V41', label: 'Churn rate fast cohort', tol: 0.1, expected: 3.0,
    sql: `SELECT ROUND(100.0*SUM(CASE WHEN s.churned_at IS NOT NULL THEN 1 ELSE 0 END)/COUNT(*),1) AS v
           FROM seller_payouts sp JOIN sellers s ON sp.seller_id=s.id
           WHERE sp.period_start >= ${J0} AND sp.period_start < ${J1} AND sp.settlement_days <= 4` },

  { id: 'V42', label: 'Routine reconciliation share', tol: 0, expected: 90.0,
    sql: `SELECT ROUND(100.0*SUM(CASE WHEN sp.reconciliation_type='auto' THEN 1 ELSE 0 END)/COUNT(*),1) AS v
           FROM seller_payouts sp JOIN sellers s ON sp.seller_id=s.id
           WHERE sp.period_start >= ${J0} AND sp.period_start < ${J1} AND s.churned_at IS NULL` },

  { id: 'V43', label: 'Active agents', tol: 0, expected: 1200,
    sql: `SELECT COUNT(*) AS v FROM delivery_agents WHERE status='active'` },

  { id: 'V44', label: 'Agents onboarded June', tol: 0, expected: 450,
    sql: `SELECT COUNT(*) AS v FROM delivery_agents WHERE created_at >= ${J0} AND created_at < ${J1} AND onboarded_via='field_office'` },

  { id: 'V45', label: 'Two-attempt orders June', tol: 0, expected: 7000,
    sql: `SELECT COUNT(DISTINCT d.order_id) AS v FROM deliveries d JOIN orders o ON d.order_id=o.id
           WHERE o.placed_at >= ${J0} AND o.placed_at < ${J1} AND d.attempt_no=2` },

  { id: 'V46', label: 'Redelivery share', tol: 0, expected: 14.0,
    sql: `SELECT ROUND(100.0*(SELECT COUNT(DISTINCT d.order_id) FROM deliveries d JOIN orders o ON d.order_id=o.id
             WHERE o.placed_at >= ${J0} AND o.placed_at < ${J1} AND d.attempt_no=2)
             /(SELECT COUNT(*) FROM orders WHERE ${juneOrders}),1) AS v` },

  { id: 'V47', label: 'Failed first attempts', tol: 0, expected: 7000,
    sql: `SELECT COUNT(*) AS v FROM deliveries d JOIN orders o ON d.order_id=o.id
           WHERE o.placed_at >= ${J0} AND o.placed_at < ${J1} AND d.attempt_no=1 AND d.outcome='failed' AND d.failure_reason='buyer_not_available'` },

  { id: 'V48', label: 'Redelivery cost', tol: 0, expected: 420000,
    sql: `SELECT SUM(d.cost) AS v FROM deliveries d JOIN orders o ON d.order_id=o.id
           WHERE o.placed_at >= ${J0} AND o.placed_at < ${J1} AND d.attempt_no=2` },

  { id: 'V49', label: 'June tickets', tol: 0, expected: 22000,
    sql: `SELECT COUNT(*) AS v FROM support_tickets WHERE created_at >= ${J0} AND created_at < ${J1}` },

  { id: 'V50', label: 'WISMO tickets', tol: 0, expected: 6820,
    sql: `SELECT COUNT(*) AS v FROM support_tickets WHERE created_at >= ${J0} AND created_at < ${J1} AND category='where_is_my_order'` },

  { id: 'V51', label: 'Billing tickets', tol: 0, expected: 5940,
    sql: `SELECT COUNT(*) AS v FROM support_tickets WHERE created_at >= ${J0} AND created_at < ${J1} AND category='billing_dispute'` },

  { id: 'V52', label: 'Refund tickets', tol: 0, expected: 4840,
    sql: `SELECT COUNT(*) AS v FROM support_tickets WHERE created_at >= ${J0} AND created_at < ${J1} AND category='return_refund'` },

  { id: 'V53', label: 'WISMO share', tol: 0, expected: 31.0,
    sql: `SELECT ROUND(100.0*SUM(CASE WHEN category='where_is_my_order' THEN 1 ELSE 0 END)/COUNT(*),1) AS v
           FROM support_tickets WHERE created_at >= ${J0} AND created_at < ${J1}` },

  { id: 'V54', label: 'Avg handle time', tol: 0, expected: 7.5,
    sql: `SELECT ROUND(AVG(handle_time_minutes),1) AS v FROM support_tickets WHERE created_at >= ${J0} AND created_at < ${J1}` },

  { id: 'V55', label: 'Avg tabs opened', tol: 0, expected: 4.2,
    sql: `SELECT ROUND(AVG(tabs_opened),1) AS v FROM support_tickets WHERE created_at >= ${J0} AND created_at < ${J1}` },

  { id: 'V56', label: 'Support FTE consumed', tol: 0.05, expected: 17.2,
    sql: `SELECT ROUND(SUM(handle_time_minutes)*1.0/60/160,1) AS v FROM support_tickets WHERE created_at >= ${J0} AND created_at < ${J1}` },

  { id: 'V57', label: 'Total orders six months', tol: 0, expected: 206600,
    sql: `SELECT COUNT(*) AS v FROM orders WHERE placed_at < '2026-07-01'` },

  { id: 'V58', label: 'MoM growth ratios', tol: 0.005, expected: 1.18,
    sql: `WITH mo AS (
             SELECT CAST(substr(placed_at,6,2) AS INTEGER) AS mm, COUNT(*) AS c
             FROM orders WHERE placed_at >= '2026-01-01' AND placed_at < '2026-07-01'
             GROUP BY mm
           )
           SELECT ROUND(AVG(ratio),2) AS v FROM (
             SELECT a.c*1.0/b.c AS ratio FROM mo a JOIN mo b ON a.mm = b.mm + 1
           )` },

  { id: 'V59', label: 'order_placed events equal June orders', tol: 0, expected: 50000,
    sql: `SELECT COUNT(*) AS v FROM events WHERE name='order_placed' AND occurred_at >= ${J0} AND occurred_at < ${J1}` },

  { id: 'V60', label: 'Eligible are first orders', tol: 0, expected: 30000,
    sql: `SELECT COUNT(*) AS v FROM orders WHERE ${juneOrders} AND is_first_order=1` }
];

// KPI ids surfaced on the dashboard summary (api-contract).
const kpiIds = ['V01', 'V02', 'V03', 'V09', 'V36', 'V49'];

function byId(id) {
  return CATALOG.find((e) => e.id === id);
}

module.exports = { CATALOG, kpiIds, byId };
