'use strict';
// Nitto Bazar sandbox server. Express on 4173. Serves public/ statically and
// /api/* as JSON. One writable WAL connection plus one readOnly connection for the
// console. All server-written timestamps come from clock.js (FROZEN_NOW).

const path = require('node:path');
const express = require('express');
const clock = require('./clock.js');
const db = require('./db.js');
const sm = require('./orderStateMachine.js');
const { CATALOG, kpiIds, byId } = require('../shared/verification-catalog.js');
const { BIG_PICTURE, CASE_TAGS, GROUPS } = require('../shared/console-presets.js');

const PORT = process.env.PORT || 4173;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const DEMO = { buyer: 999001, seller: 999002, rider: 999003 };
const PERSONA_ID = { buyer: DEMO.buyer, seller: DEMO.seller, rider: DEMO.rider, ops: null };

// ---- boot gate: refuse to start on an unverified build ----
const gate = db.verifyGate();
if (!gate.ok) {
  console.error('Refusing to boot: ' + gate.reason);
  process.exit(1);
}
db.init();

const app = express();
app.use(express.json({ limit: '1mb' }));

// ---- 503 while a reset is in progress ----
app.use((req, res, next) => {
  if (db.isResetting() && req.path.startsWith('/api/')) {
    return res.status(503).json({ error: 'resetting', detail: 'database is being restored, retry shortly' });
  }
  next();
});

// ---- cookie helpers (no cookie-parser dependency) ----
function parseCookies(req) {
  const out = {};
  const h = req.headers.cookie || '';
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function getSession(req) {
  const c = parseCookies(req);
  const persona = c.nb_persona || null;
  return { persona, id: persona ? PERSONA_ID[persona] : null };
}
function setPersona(res, persona) {
  res.setHeader('Set-Cookie', `nb_persona=${encodeURIComponent(persona)}; Path=/; HttpOnly; SameSite=Lax`);
}

// ---- db helpers ----
function w() { return db.getWrite(); }
function r() { return db.getRead(); }
function all(sql, params) { const s = w().prepare(sql); return params ? s.all(...params) : s.all(); }
function get(sql, params) { const s = w().prepare(sql); return params ? s.get(...params) : s.get(); }
function run(sql, params) { const s = w().prepare(sql); return params ? s.run(...params) : s.run(); }

function requirePersona(req, res, wanted) {
  const s = getSession(req);
  if (s.persona !== wanted) {
    res.status(403).json({ error: 'wrong_persona', required: wanted, current: s.persona });
    return null;
  }
  return s;
}

// =========================================================================
// Session and meta
// =========================================================================
app.get('/api/meta', (req, res) => {
  res.json({ now: clock.FROZEN_NOW, analysis_month: clock.ANALYSIS_MONTH, demo_ids: DEMO });
});

app.post('/api/session', (req, res) => {
  const persona = req.body && req.body.persona;
  if (!['buyer', 'seller', 'ops', 'rider'].includes(persona)) {
    return res.status(400).json({ error: 'bad_persona' });
  }
  setPersona(res, persona);
  res.json({ persona, id: PERSONA_ID[persona] });
});

app.get('/api/session', (req, res) => {
  const s = getSession(req);
  res.json({ persona: s.persona, id: s.id });
});

// =========================================================================
// Buyer
// =========================================================================
app.get('/api/products', (req, res) => {
  const category = req.query.category || null;
  const search = req.query.search || null;
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const per = 24;
  const where = [];
  const params = [];
  if (category) { where.push('p.category = ?'); params.push(category); }
  if (search) { where.push('(p.name LIKE ? OR p.name_bn LIKE ?)'); params.push('%' + search + '%', '%' + search + '%'); }
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const rows = all(
    `SELECT p.id, p.name, p.name_bn, p.category, p.price, p.stock_qty, p.image, p.seller_id, s.name AS seller_name
     FROM products p JOIN sellers s ON p.seller_id = s.id
     ${whereSql}
     ORDER BY CASE WHEN p.id <= 16 THEN 0 ELSE 1 END, p.id
     LIMIT ? OFFSET ?`, [...params, per, (page - 1) * per]);
  const total = get(`SELECT COUNT(*) AS c FROM products p ${whereSql}`, params).c;
  res.json({ page, per, total, products: rows });
});

app.get('/api/products/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const p = get(
    `SELECT p.*, s.name AS seller_name, s.rating AS seller_rating, s.city AS seller_city
     FROM products p JOIN sellers s ON p.seller_id = s.id WHERE p.id = ?`, [id]);
  if (!p) return res.status(404).json({ error: 'product_not_found' });
  // seeded artifact reviews attach to featured products (id 1-16); others get a small sample.
  const reviews = all(
    `SELECT rating, body, posted_at FROM app_reviews ORDER BY posted_at DESC LIMIT 6`);
  res.json({ product: p, reviews });
});

app.post('/api/promo/validate', (req, res) => {
  const code = (req.body && req.body.code || '').trim();
  // demo: any non-empty code is accepted, 50 BDT off.
  if (code) return res.json({ valid: true, discount_amount: 50 });
  res.json({ valid: false, discount_amount: 0 });
});

app.post('/api/orders', (req, res) => {
  const s = requirePersona(req, res, 'buyer');
  if (!s) return;
  const body = req.body || {};
  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0) return res.status(400).json({ error: 'no_items' });
  const method = body.payment_method === 'prepaid' ? 'prepaid' : 'cod';

  // load products, validate stock, compute totals from live prices.
  let itemTotal = 0;
  let sellerId = null;
  const resolved = [];
  for (const it of items) {
    const pid = parseInt(it.product_id, 10);
    const qty = Math.max(1, parseInt(it.qty, 10) || 1);
    const p = get('SELECT id, seller_id, price, stock_qty FROM products WHERE id = ?', [pid]);
    if (!p) return res.status(400).json({ error: 'product_not_found', product_id: pid });
    if (p.stock_qty < qty) return res.status(400).json({ error: 'out_of_stock', product_id: pid, available: p.stock_qty });
    if (sellerId === null) sellerId = p.seller_id;
    else if (sellerId !== p.seller_id) return res.status(400).json({ error: 'multi_seller_cart', message: 'One order carries items from one seller only.' });
    itemTotal += p.price * qty;
    resolved.push({ pid, qty, price: p.price });
  }

  // promo.
  let discount = 0;
  let promoCode = null;
  const rawPromo = body.promo_code ? String(body.promo_code).trim() : '';
  if (rawPromo) { discount = 50; promoCode = rawPromo.toUpperCase(); }

  const nowTs = clock.now();
  const meta = JSON.stringify({ demo: 1, address: body.address || null });
  const ins = run(
    `INSERT INTO orders (user_id, seller_id, placed_at, is_first_order, payment_method, status, item_total, delivery_fee, discount_amount, promo_code, cancelled_by, cancellation_reason, meta)
     VALUES (?, ?, ?, 0, ?, 'placed', ?, 60, ?, ?, NULL, NULL, ?)`,
    [DEMO.buyer, sellerId, nowTs, method, itemTotal, discount, promoCode, meta]);
  const orderId = Number(ins.lastInsertRowid);

  for (const it of resolved) {
    run('INSERT INTO order_items (order_id, product_id, qty, unit_price) VALUES (?, ?, ?, ?)', [orderId, it.pid, it.qty, it.price]);
    run('UPDATE products SET stock_qty = stock_qty - ? WHERE id = ?', [it.qty, it.pid]);
  }

  // payment: prepaid collected at placement, COD pending until delivery.
  const payAmount = itemTotal + 60 - discount;
  if (method === 'prepaid') {
    run('INSERT INTO payments (order_id, method, status, amount, collected_at) VALUES (?, ?, ?, ?, ?)', [orderId, 'prepaid', 'collected', payAmount, nowTs]);
  } else {
    run('INSERT INTO payments (order_id, method, status, amount, collected_at) VALUES (?, ?, ?, ?, NULL)', [orderId, 'cod', 'pending', payAmount]);
  }

  res.status(201).json(orderDetail(orderId));
});

app.get('/api/my/orders', (req, res) => {
  const s = requirePersona(req, res, 'buyer');
  if (!s) return;
  const rows = all(
    `SELECT o.id, o.placed_at, o.status, o.item_total, o.delivery_fee, o.discount_amount, o.payment_method, sel.name AS seller_name
     FROM orders o JOIN sellers sel ON o.seller_id = sel.id
     WHERE o.user_id = ? ORDER BY o.placed_at DESC, o.id DESC LIMIT 50`, [DEMO.buyer]);
  res.json({ orders: rows });
});

app.get('/api/orders/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const detail = orderDetail(id);
  if (!detail) return res.status(404).json({ error: 'order_not_found' });
  res.json(detail);
});

function orderDetail(orderId) {
  const o = get(
    `SELECT o.*, sel.name AS seller_name FROM orders o JOIN sellers sel ON o.seller_id = sel.id WHERE o.id = ?`, [orderId]);
  if (!o) return null;
  const items = all(
    `SELECT oi.product_id, oi.qty, oi.unit_price, p.name, p.name_bn, p.image
     FROM order_items oi LEFT JOIN products p ON oi.product_id = p.id WHERE oi.order_id = ?`, [orderId]);
  const deliveries = all(
    `SELECT attempt_no, assigned_at, attempted_at, outcome, failure_reason, cost, agent_id
     FROM deliveries WHERE order_id = ? ORDER BY attempt_no`, [orderId]);
  const payment = get('SELECT method, status, amount, collected_at FROM payments WHERE order_id = ? ORDER BY id LIMIT 1', [orderId]);
  // synthesize a status timeline (no map anywhere; status only, P7's point).
  const reached = sm.TRACK.indexOf(o.status);
  const timeline = sm.TRACK.map((st, i) => ({ status: st, done: i <= reached && reached >= 0 }));
  return { order: o, items, deliveries, payment, timeline };
}

// =========================================================================
// Seller (session seller only)
// =========================================================================
app.get('/api/seller/orders', (req, res) => {
  const s = requirePersona(req, res, 'seller');
  if (!s) return;
  const status = req.query.status || 'placed';
  const rows = all(
    `SELECT o.id, o.placed_at, o.status, o.item_total, o.payment_method, u.name AS buyer_name, u.postcode
     FROM orders o JOIN users u ON o.user_id = u.id
     WHERE o.seller_id = ? AND o.status = ? ORDER BY o.placed_at DESC, o.id DESC LIMIT 100`, [DEMO.seller, status]);
  res.json({ orders: rows });
});

app.post('/api/seller/orders/:id/accept', (req, res) => sellerTransition(req, res, 'accept'));
app.post('/api/seller/orders/:id/handover', (req, res) => sellerTransition(req, res, 'handover'));

function sellerTransition(req, res, action) {
  const s = requirePersona(req, res, 'seller');
  if (!s) return;
  const id = parseInt(req.params.id, 10);
  const o = get('SELECT * FROM orders WHERE id = ?', [id]);
  if (!o) return res.status(404).json({ error: 'order_not_found' });
  if (o.seller_id !== DEMO.seller) return res.status(403).json({ error: 'not_your_order' });
  const chk = sm.check(o, action, 'seller');
  if (!chk.ok) return res.status(chk.code).json(chk);
  run('UPDATE orders SET status = ? WHERE id = ?', [chk.to, id]);
  res.json(orderDetail(id));
}

app.get('/api/seller/products', (req, res) => {
  const s = requirePersona(req, res, 'seller');
  if (!s) return;
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const search = req.query.search || null;
  const per = 20;
  const where = ['seller_id = ?'];
  const params = [DEMO.seller];
  if (search) { where.push('(name LIKE ? OR name_bn LIKE ?)'); params.push('%' + search + '%', '%' + search + '%'); }
  const whereSql = 'WHERE ' + where.join(' AND ');
  const rows = all(
    `SELECT id, name, name_bn, category, price, stock_qty, stock_last_updated_at
     FROM products ${whereSql} ORDER BY id LIMIT ? OFFSET ?`, [...params, per, (page - 1) * per]);
  const total = get(`SELECT COUNT(*) AS c FROM products ${whereSql}`, params).c;
  res.json({ page, per, total, products: rows });
});

app.patch('/api/seller/products/:id/stock', (req, res) => {
  const s = requirePersona(req, res, 'seller');
  if (!s) return;
  const id = parseInt(req.params.id, 10);
  const p = get('SELECT id, seller_id FROM products WHERE id = ?', [id]);
  if (!p) return res.status(404).json({ error: 'product_not_found' });
  if (p.seller_id !== DEMO.seller) return res.status(403).json({ error: 'not_your_product' });
  const qty = parseInt(req.body && req.body.stock_qty, 10);
  if (!Number.isFinite(qty) || qty < 0) return res.status(400).json({ error: 'bad_stock_qty' });
  run('UPDATE products SET stock_qty = ?, stock_last_updated_at = ? WHERE id = ?', [qty, clock.now(), id]);
  res.json(get('SELECT id, name, stock_qty, stock_last_updated_at FROM products WHERE id = ?', [id]));
});

app.get('/api/seller/payouts', (req, res) => {
  const s = requirePersona(req, res, 'seller');
  if (!s) return;
  const rows = all(
    `SELECT period_start, period_end, gross_amount, commission, deductions, net_amount, settlement_days, reconciliation_type
     FROM seller_payouts WHERE seller_id = ? ORDER BY period_start`, [DEMO.seller]);
  // pending bucket: delivered orders for this seller not covered by a payout period (the demo writes, July).
  const pending = get(
    `SELECT COALESCE(SUM(item_total), 0) AS gross, COUNT(*) AS n
     FROM orders WHERE seller_id = ? AND status = 'delivered' AND placed_at >= '2026-07-01'`, [DEMO.seller]);
  res.json({ payouts: rows, pending: { gross: pending.gross, orders: pending.n, estimated_commission: Math.round(0.15 * pending.gross) } });
});

// =========================================================================
// Ops
// =========================================================================
app.get('/api/ops/orders', (req, res) => {
  const s = requirePersona(req, res, 'ops');
  if (!s) return;
  const status = req.query.status || 'handed_over';
  const rows = all(
    `SELECT o.id, o.placed_at, o.status, o.item_total, o.payment_method, sel.name AS seller_name, sel.city AS seller_city, u.postcode
     FROM orders o JOIN sellers sel ON o.seller_id = sel.id JOIN users u ON o.user_id = u.id
     WHERE o.status = ? ORDER BY o.placed_at DESC, o.id DESC LIMIT 100`, [status]);
  res.json({ orders: rows });
});

app.get('/api/ops/agents', (req, res) => {
  const s = requirePersona(req, res, 'ops');
  if (!s) return;
  const city = req.query.city || null;
  const where = ["status = 'active'"];
  const params = [];
  if (city) { where.push('city = ?'); params.push(city); }
  const rows = all(
    `SELECT id, name, city, onboarded_via FROM delivery_agents WHERE ${where.join(' AND ')} ORDER BY (id = 999003) DESC, id LIMIT 200`, params);
  res.json({ agents: rows });
});

app.post('/api/ops/orders/:id/assign', (req, res) => {
  const s = requirePersona(req, res, 'ops');
  if (!s) return;
  const id = parseInt(req.params.id, 10);
  const agentId = parseInt(req.body && req.body.agent_id, 10);
  const o = get('SELECT * FROM orders WHERE id = ?', [id]);
  if (!o) return res.status(404).json({ error: 'order_not_found' });
  const chk = sm.check(o, 'assign', 'ops');
  if (!chk.ok) return res.status(chk.code).json(chk);
  const agent = get("SELECT id, status FROM delivery_agents WHERE id = ?", [agentId]);
  if (!agent || agent.status !== 'active') return res.status(400).json({ error: 'agent_not_active' });
  run('UPDATE orders SET status = ? WHERE id = ?', [chk.to, id]);
  run('INSERT INTO deliveries (order_id, agent_id, attempt_no, assigned_at, attempted_at, outcome, failure_reason, cost) VALUES (?, ?, 1, ?, NULL, NULL, NULL, 60)',
    [id, agentId, clock.now()]);
  res.json(orderDetail(id));
});

app.get('/api/ops/payouts/manual', (req, res) => {
  const s = requirePersona(req, res, 'ops');
  if (!s) return;
  // per-seller reconciliation view for June: delivered totals vs collected vs deductions (the P5 prop).
  const rows = all(
    `SELECT sp.seller_id, sel.name AS seller_name, sp.gross_amount, sp.commission, sp.deductions, sp.net_amount, sp.settlement_days, sp.reconciliation_type
     FROM seller_payouts sp JOIN sellers sel ON sp.seller_id = sel.id
     WHERE sp.period_start = '2026-06-01' AND sel.churned_at IS NULL
     ORDER BY sp.reconciliation_type DESC, sp.gross_amount DESC LIMIT 100`);
  res.json({ rows });
});

app.post('/api/ops/payouts', (req, res) => {
  const s = requirePersona(req, res, 'ops');
  if (!s) return;
  const sellerId = parseInt(req.body && req.body.seller_id, 10);
  const orderIds = Array.isArray(req.body && req.body.order_ids) ? req.body.order_ids : [];
  if (!Number.isFinite(sellerId)) return res.status(400).json({ error: 'bad_seller_id' });
  let gross = 0;
  for (const oid of orderIds) {
    const o = get("SELECT item_total FROM orders WHERE id = ? AND seller_id = ? AND status = 'delivered'", [parseInt(oid, 10), sellerId]);
    if (o) gross += o.item_total;
  }
  const commission = Math.round(0.15 * gross);
  const deductions = Math.round(0.01 * gross);
  const net = gross - commission - deductions;
  // demo payout row lands in July so it never disturbs any June-filtered figure.
  run(`INSERT INTO seller_payouts (seller_id, period_start, period_end, gross_amount, commission, deductions, net_amount, requested_at, settled_at, settlement_days, reconciliation_type)
       VALUES (?, '2026-07-01', '2026-07-31', ?, ?, ?, ?, ?, ?, 1, 'manual')`,
    [sellerId, gross, commission, deductions, net, clock.now(), clock.now()]);
  res.status(201).json({ seller_id: sellerId, gross_amount: gross, commission, deductions, net_amount: net });
});

app.get('/api/ops/tickets', (req, res) => {
  const s = requirePersona(req, res, 'ops');
  if (!s) return;
  const category = req.query.category || null;
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const per = 25;
  const where = ["created_at >= '2026-06-01' AND created_at < '2026-07-01'"];
  const params = [];
  if (category) { where.push('category = ?'); params.push(category); }
  const whereSql = 'WHERE ' + where.join(' AND ');
  // verbatim artifact tickets (meta flag) sort first, then generated.
  const rows = all(
    `SELECT id, category, body, created_at, handle_time_minutes, tabs_opened,
            CASE WHEN meta IS NOT NULL THEN 1 ELSE 0 END AS verbatim
     FROM support_tickets ${whereSql}
     ORDER BY (CASE WHEN meta IS NOT NULL THEN 0 ELSE 1 END), id
     LIMIT ? OFFSET ?`, [...params, per, (page - 1) * per]);
  const total = get(`SELECT COUNT(*) AS c FROM support_tickets ${whereSql}`, params).c;
  res.json({ page, per, total, tickets: rows });
});

// =========================================================================
// Rider (session rider only)
// =========================================================================
app.get('/api/rider/deliveries', (req, res) => {
  const s = requirePersona(req, res, 'rider');
  if (!s) return;
  const activeOnly = req.query.active === '1' || req.query.active === undefined;
  const statusClause = activeOnly ? "AND o.status IN ('assigned', 'picked_up')" : '';
  const rows = all(
    `SELECT d.id AS delivery_id, d.order_id, d.attempt_no, o.status AS order_status, o.item_total, o.payment_method, u.postcode, sel.name AS seller_name
     FROM deliveries d JOIN orders o ON d.order_id = o.id JOIN users u ON o.user_id = u.id JOIN sellers sel ON o.seller_id = sel.id
     WHERE d.agent_id = ? AND d.outcome IS NULL ${statusClause}
     ORDER BY d.id DESC LIMIT 100`, [DEMO.rider]);
  res.json({ deliveries: rows });
});

app.post('/api/rider/deliveries/:id/pickup', (req, res) => riderTransition(req, res, 'pickup'));
app.post('/api/rider/deliveries/:id/deliver', (req, res) => riderTransition(req, res, 'deliver'));

function riderTransition(req, res, action) {
  const s = requirePersona(req, res, 'rider');
  if (!s) return;
  const deliveryId = parseInt(req.params.id, 10);
  const d = get('SELECT * FROM deliveries WHERE id = ?', [deliveryId]);
  if (!d) return res.status(404).json({ error: 'delivery_not_found' });
  if (d.agent_id !== DEMO.rider) return res.status(403).json({ error: 'not_your_delivery' });
  const o = get('SELECT * FROM orders WHERE id = ?', [d.order_id]);
  const chk = sm.check(o, action, 'rider');
  if (!chk.ok) return res.status(chk.code).json(chk);
  run('UPDATE orders SET status = ? WHERE id = ?', [chk.to, o.id]);
  if (action === 'deliver') {
    run('UPDATE deliveries SET outcome = ?, attempted_at = ? WHERE id = ?', ['delivered', clock.now(), deliveryId]);
    // COD collected on delivery.
    run("UPDATE payments SET status = 'collected', collected_at = ? WHERE order_id = ? AND method = 'cod' AND status = 'pending'", [clock.now(), o.id]);
  }
  res.json(orderDetail(o.id));
}

// =========================================================================
// Dashboard
// =========================================================================
app.get('/api/dashboard/summary', (req, res) => {
  // KPI SQL imported from the verification catalog: dashboard and verify can never disagree.
  const val = (id) => { const e = byId(id); return get(e.sql).v; };
  res.json({
    june_orders: val('V01'),
    june_gmv: val('V02'),
    june_aov: val('V03'),
    cancel_rate: val('V09'),
    avg_settlement_days: val('V36'),
    june_tickets: val('V49')
  });
});

app.get('/api/dashboard/funnel', (req, res) => {
  const c = (name) => get(
    `SELECT COUNT(*) AS v FROM events WHERE name = ? AND occurred_at >= '2026-06-01' AND occurred_at < '2026-07-01'`, [name]).v;
  res.json({
    checkout_viewed: c('checkout_viewed'),
    address_entered: c('address_entered'),
    payment_selected: c('payment_selected'),
    order_placed: c('order_placed')
  });
});

app.get('/api/dashboard/trends', (req, res) => {
  const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'];
  const orders = [], gmv = [], aov = [], cancel_rate = [], settlement_days = [], tickets = [];
  for (const m of months) {
    const lo = m + '-01';
    const hi = nextMonthFirst(m);
    const o = get(`SELECT COUNT(*) c, COALESCE(SUM(item_total),0) g,
                     SUM(CASE WHEN status='cancelled' AND cancelled_by='seller' THEN 1 ELSE 0 END) canc
                   FROM orders WHERE placed_at >= ? AND placed_at < ?`, [lo, hi]);
    orders.push(o.c);
    gmv.push(o.g);
    aov.push(o.c ? Math.round((o.g / o.c) * 10) / 10 : 0);
    cancel_rate.push(o.c ? Math.round((100 * o.canc / o.c) * 10) / 10 : 0);
    // active-only settlement, matching the V36 KPI (excludes churned-in-month rows).
    const sd = get(`SELECT ROUND(AVG(sp.settlement_days),1) v FROM seller_payouts sp JOIN sellers s ON sp.seller_id = s.id WHERE sp.period_start = ? AND s.churned_at IS NULL`, [lo]);
    settlement_days.push(sd.v || 0);
    const tk = get(`SELECT COUNT(*) c FROM support_tickets WHERE created_at >= ? AND created_at < ?`, [lo, hi]);
    tickets.push(tk.c);
  }
  res.json({ months, orders, gmv, aov, cancel_rate, settlement_days, tickets });
});

function nextMonthFirst(m) {
  const y = parseInt(m.slice(0, 4), 10);
  const mm = parseInt(m.slice(5, 7), 10);
  const nm = mm + 1;
  return nm > 12 ? `${y + 1}-01-01` : `${y}-${String(nm).padStart(2, '0')}-01`;
}

// The case-study cuts, sourced the same way as /api/dashboard/summary: every
// number is either a verification catalog SQL by id (byId/get) or, for the
// one cut the catalog does not carry (ticket mix by category), a direct query.
// Rates are rounded here with the same ROUND(x,1) rule the catalog SQL uses,
// so the dashboard and the SQL console/verify script can never disagree.
app.get('/api/dashboard/diagnostics', (req, res) => {
  const val = (id) => { const e = byId(id); return get(e.sql).v; };
  const round1 = (n) => Math.round(n * 10) / 10;

  const eligible = val('V23');
  const promoOrders = val('V28');

  const bigOrders = val('V11'), bigCancels = val('V14');
  const midOrders = val('V12'), midCancels = val('V15');
  const smallOrders = val('V13'), smallCancels = val('V16');

  const activeSellers = val('V34');
  const overFourDays = val('V38');

  const tickets = all(
    `SELECT category, COUNT(*) AS count FROM support_tickets
     WHERE created_at >= '2026-06-01' AND created_at < '2026-07-01'
     GROUP BY category ORDER BY count DESC`
  );

  res.json({
    promo_funnel: {
      eligible: eligible,
      focused: val('V24'),
      entered: val('V25'),
      applied: val('V27'),
      invalid: val('V26'),
      redemption_rate: round1(100.0 * promoOrders / eligible),
      cost_per_redemption: val('V29')
    },
    value_bands: {
      under_400: val('V05'),
      band_400_499: val('V06'),
      band_500_plus: val('V07')
    },
    cancel_by_band: {
      big: { orders: bigOrders, cancels: bigCancels, rate: round1(100.0 * bigCancels / bigOrders) },
      mid: { orders: midOrders, cancels: midCancels, rate: round1(100.0 * midCancels / midOrders) },
      small: { orders: smallOrders, cancels: smallCancels, rate: round1(100.0 * smallCancels / smallOrders) }
    },
    reorder: {
      after_cancel: val('V19'),
      baseline: val('V20')
    },
    settlement: {
      over_4_days: overFourDays,
      under_4_days: activeSellers - overFourDays,
      share_over: val('V39'),
      churn_slow: val('V40'),
      churn_fast: val('V41')
    },
    tickets_by_category: tickets,
    redelivery: {
      two_attempt: val('V45'),
      share: val('V46'),
      cost: val('V48')
    }
  });
});

// =========================================================================
// SQL console (readOnly connection)
// =========================================================================
app.post('/api/console/query', (req, res) => {
  const sql = (req.body && req.body.sql || '').trim().replace(/;+\s*$/, '');
  if (!sql) return res.status(400).json({ error: 'empty_sql' });
  const t = process.hrtime.bigint();
  try {
    const stmt = r().prepare(sql);
    const rows = [];
    let truncated = false;
    let columns = [];
    for (const row of stmt.iterate()) {
      if (columns.length === 0) columns = Object.keys(row);
      if (rows.length >= 200) { truncated = true; break; }
      rows.push(row);
    }
    const elapsed_ms = Number(process.hrtime.bigint() - t) / 1e6;
    res.json({ columns, rows, truncated, elapsed_ms: Math.round(elapsed_ms * 100) / 100 });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.get('/api/console/presets', (req, res) => {
  res.json({
    presets: CATALOG.map((e) => ({ id: e.id, label: e.label, sql: e.sql.replace(/\s+/g, ' ').trim(), expected: e.expected, group: CASE_TAGS[e.id] || 'baseline' })),
    bigPicture: BIG_PICTURE.map((p) => ({ id: p.id, label: p.label, sql: p.sql.replace(/\s+/g, ' ').trim(), group: 'big', case: p.case })),
    groups: GROUPS
  });
});

// =========================================================================
// Reset
// =========================================================================
app.post('/api/admin/reset', (req, res) => {
  try {
    db.reset();
    res.json({ ok: true, now: clock.FROZEN_NOW });
  } catch (e) {
    res.status(500).json({ error: 'reset_failed', detail: e.message });
  }
});

// =========================================================================
// Static files (after API routes)
// =========================================================================
app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

// Class 4 prototypes live outside public/, in the sibling class-04 folder. The hub
// tile links to them with ../../../class-04/... so the one href works both ways:
// opened from disk it walks up three real folders, and served here the browser
// clamps the extra ../ at the web root and lands on this route.
app.use('/class-04', express.static(path.join(__dirname, '..', '..', '..', 'class-04'), { extensions: ['html'] }));

app.use('/api', (req, res) => res.status(404).json({ error: 'not_found', path: req.path }));

const server = app.listen(PORT, () => {
  console.log(`Nitto Bazar sandbox on http://localhost:${PORT} (FROZEN_NOW ${clock.FROZEN_NOW})`);
});

process.on('SIGINT', () => { server.close(); process.exit(0); });
process.on('SIGTERM', () => { server.close(); process.exit(0); });
