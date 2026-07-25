'use strict';
// Nitto Bazar seed engine. Generates the sandbox DB backwards from docs/numbers.md.
// Rebuilds data/seed.pristine.db from scratch, runs verify, then copies to live.db.
// No wall-clock Date, no ungoverned randomness: all randomness is the seeded PRNG.

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const C = require('./constants.js');
const U = require('./util.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const PRISTINE = path.join(DATA_DIR, 'seed.pristine.db');
const LIVE = path.join(DATA_DIR, 'live.db');
const SCHEMA_SQL = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

const rng = U.makeRng(C.PRNG_SEED);

// ---- timing helpers ----
const t0 = process.hrtime.bigint();
function ms() { return Number(process.hrtime.bigint() - t0) / 1e6; }
let lastPhase = 0;
function phase(label) {
  const now = ms();
  console.log(`[${(now / 1000).toFixed(2)}s] ${label} (+${((now - lastPhase) / 1000).toFixed(2)}s)`);
  lastPhase = now;
}

// ---- small data helpers ----
const CITY_CUM = (() => {
  let acc = 0; const cum = []; for (const c of C.CITIES) { acc += c.weight; cum.push(acc); } return { cum, total: acc };
})();
function pickCity() { return C.CITIES[rng.weightedIndex(CITY_CUM.cum, CITY_CUM.total)].name; }

const BN_FIRST = ['Abdul', 'Rahim', 'Karim', 'Salma', 'Nusrat', 'Tanvir', 'Mizanur', 'Shirin', 'Farhana', 'Jahangir',
  'Rubel', 'Sadia', 'Imran', 'Nasrin', 'Kamrul', 'Roksana', 'Habib', 'Sumaiya', 'Arif', 'Mitu',
  'Shakil', 'Tania', 'Rasel', 'Munni', 'Sohel', 'Papia', 'Faruk', 'Rima', 'Bappi', 'Lima'];
const BN_LAST = ['Islam', 'Hossain', 'Ahmed', 'Rahman', 'Khan', 'Akter', 'Uddin', 'Chowdhury', 'Sarker', 'Mia',
  'Begum', 'Das', 'Roy', 'Bhuiyan', 'Molla', 'Sheikh', 'Talukder', 'Howlader', 'Miah', 'Sultana'];
function genName() { return `${rng.pick(BN_FIRST)} ${rng.pick(BN_LAST)}`; }
function genPhone() { let s = '01'; for (let i = 0; i < 9; i++) s += rng.int(0, 9); return s; }
const GEN_POSTCODES = ['1205', '1207', '1209', '1216', '1219', '1229', '4000', '4100', '3100', '9100', '6000'];
function genPostcode() { return rng.pick(GEN_POSTCODES); }

// value band mixture used for earlier-month realism (AOV ~ 450, not force-summed).
function sampleBandValue() {
  const r = rng.next() * 50000;
  if (r < 15000) return triangular(120, 350, 399); // B1
  if (r < 31000) return rng.int(400, 499);          // B2
  return b3tail();                                   // B3
}
function triangular(lo, mode, hi) {
  const u = rng.next();
  const c = (mode - lo) / (hi - lo);
  let x;
  if (u < c) x = lo + Math.sqrt(u * (hi - lo) * (mode - lo));
  else x = hi - Math.sqrt((1 - u) * (hi - lo) * (hi - mode));
  let v = Math.round(x);
  if (v < lo) v = lo; if (v > hi) v = hi;
  return v;
}
function b3tail() {
  // 500 plus a decaying tail toward 1200.
  const u = rng.next();
  let v = 500 + Math.floor(-90 * Math.log(1 - u));
  if (v < 500) v = 500; if (v > 1200) v = 1200;
  return v;
}

// ---- Group Z: pure-arithmetic self-checks before any insert ----
function groupZ() {
  const fail = (m) => { throw new Error('Group Z self-check failed: ' + m); };
  const J = C.JUNE;
  if (J.valueBand.b1 + J.valueBand.b2 + J.valueBand.b3 !== 50000) fail('value bands');
  if (J.sellerBand.big.orders + J.sellerBand.mid.orders + J.sellerBand.small.orders !== 50000) fail('seller band orders');
  if (J.sellerBand.big.cancels + J.sellerBand.mid.cancels + J.sellerBand.small.cancels !== 3400) fail('seller band cancels');
  if (J.cancelValueBand.b1 + J.cancelValueBand.b2 + J.cancelValueBand.b3 !== 3400) fail('cancel value bands');
  if (J.payment.cod + J.payment.prepaid !== 50000) fail('payment split');
  if (J.buyerType.campaignNew + J.buyerType.corporateRepeat + J.buyerType.otherRepeat !== 50000) fail('buyer types');
  let scount = 0, ssum = 0, csum = 0, dsum = 0, ccount = 0;
  for (const [k, s] of Object.entries(C.STRATA)) {
    scount += s.count; ssum += s.sum;
    if (k.endsWith('cancelled')) { csum += s.sum; ccount += s.count; } else { dsum += s.sum; }
  }
  if (scount !== 50000) fail('strata counts');
  if (ssum !== C.JUNE_GMV) fail('strata sum vs GMV');
  if (ccount !== 3400) fail('cancelled strata count');
  if (csum !== C.JUNE_CANCELLED_GMV) fail('cancelled GMV');
  if (dsum !== C.JUNE_DELIVERED_GMV) fail('delivered GMV');
  if (15000 * 310 + 16000 * 43875 / 100 + 19000 * 570 !== 22500000) fail('band-mean GMV');
  if (C.PROMO_FUNNEL.promo_applied + C.PROMO_FUNNEL.promo_invalid_error !== C.PROMO_FUNNEL.promo_code_entered) fail('promo chain 1890');
  if (!(C.PROMO_FUNNEL.promo_code_entered <= C.PROMO_FUNNEL.promo_field_focused &&
        C.PROMO_FUNNEL.promo_field_focused <= C.PROMO_FUNNEL.checkout_viewed)) fail('promo funnel subset order');
  if (Math.round(C.CAMPAIGN_SPEND / C.PROMO_FUNNEL.promo_applied) !== C.CAMPAIGN_COST_PER_REDEMPTION) fail('cost per redemption');
  if (C.CORPORATE.twoOrderUsers * 2 + C.CORPORATE.oneOrderUsers !== C.CORPORATE.juneOrders) fail('corporate order split');
  if (C.CORPORATE.activeBuyers + C.CORPORATE.inactiveBuyers !== C.CORPORATE.employeeCount) fail('corporate active split');
  const p = C.PAYOUTS.m6;
  if (p.over4Count + p.le4Count !== 3000) fail('payout row split');
  if (p.over4Sum + p.le4Sum !== p.sumSettlement) fail('payout settlement sum');
  if (p.sumSettlement / 3000 !== 5.2) fail('June avg settlement 5.2');
  if (p.auto + p.exception !== 3000) fail('reconciliation split');
  if (Math.round((C.PAYOUTS.m1.sumSettlement / C.PAYOUTS.m1.activeRows) * 10) / 10 !== 3.1) fail('Jan avg 3.1');
  const ch = C.CHURN_JUNE;
  if (p.over4Count + ch.slowCohortChurned !== ch.slowCohortTotal) fail('slow cohort total');
  if (p.le4Count + ch.fastCohortChurned !== ch.fastCohortTotal) fail('fast cohort total');
  if (Math.round(1000 * ch.slowCohortChurned / ch.slowCohortTotal) / 10 !== 11.0) fail('slow churn 11.0');
  if (Math.round(1000 * ch.fastCohortChurned / ch.fastCohortTotal) / 10 !== 3.0) fail('fast churn 3.0');
  let tsum = 0; for (const v of Object.values(C.TICKETS_JUNE.categories)) tsum += v;
  if (tsum !== 22000) fail('ticket categories');
  if (C.TICKETS_JUNE.sumHandleTime / 22000 !== 7.5) fail('handle time avg 7.5');
  if (C.TICKETS_JUNE.sumTabsOpened / 22000 !== 4.2) fail('tabs avg 4.2');
  let created = 0, churned = 0;
  for (const k of ['m1', 'm2', 'm3', 'm4', 'm5', 'm6']) { created += C.SELLER_LIFECYCLE.created[k]; churned += C.SELLER_LIFECYCLE.churned[k]; }
  if (created - churned !== 3000) fail('seller lifecycle net active');
  let acc = 0; const keys = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'];
  for (const k of keys) { acc += C.SELLER_LIFECYCLE.created[k] - C.SELLER_LIFECYCLE.churned[k]; if (acc !== C.MONTHLY[k].activeSellers) fail('active recurrence ' + k); }
  const R = C.REORDER;
  if (R.treatment.reordered + R.treatment.embargoed !== R.treatment.total) fail('treatment split');
  if (R.baseline.autoReorderers * 2 + R.baseline.singles !== 33600) fail('baseline April orders');
  if (R.baseline.autoReorderers + R.baseline.singles !== R.baseline.distinct) fail('baseline distinct');
  if (R.baseline.singleReordered + R.baseline.singleEmbargoed !== R.baseline.singles) fail('baseline single split');
  if (R.baseline.autoReorderers + R.baseline.singleReordered !== R.baseline.reorderNumerator) fail('baseline reorder numerator');
  let mo = 0; for (const k of keys) mo += C.MONTHLY[k].orders;
  if (mo !== C.TOTAL_ORDERS) fail('monthly orders total');
  if (C.DELIVERY.juneTwoAttempt * C.DELIVERY.attemptCost !== C.DELIVERY.juneRedeliveryCost) fail('redelivery cost');
  // Demo seller joins the big band (240-SKU catalog) without moving V21 or V22.
  if ((C.SELLERS.big.sumSku + C.SELLERS.big.avgSku) / (C.SELLERS.big.count + 1) !== 240.0) fail('demo big-band avg 240.0 (V21)');
  if (C.BIG_SELLER_RECENT_STOCK + C.DEMO_FRESH_BULK + C.FEATURED.length !== 1050) fail('demo fresh-stock budget 1050 (V22)');
  console.log('Group Z: all constant self-checks passed.');
}

// ---- main ----
function main() {
  if (C.SCALE !== 1) console.log(`WARNING: SEED_SCALE=${C.SCALE} (figures scaled; verify expects SCALE=1).`);
  groupZ();

  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  for (const f of [PRISTINE, PRISTINE + '-wal', PRISTINE + '-shm']) { if (fs.existsSync(f)) fs.unlinkSync(f); }

  const db = new DatabaseSync(PRISTINE);
  db.exec('PRAGMA journal_mode=OFF;');
  db.exec('PRAGMA synchronous=OFF;');
  db.exec('PRAGMA cache_size=-64000;');
  db.exec('PRAGMA temp_store=MEMORY;');
  db.exec(SCHEMA_SQL);
  phase('schema loaded');

  // transaction manager: one open tx, commit+rebegin every 50k operations.
  let opCount = 0; let inTx = false;
  const txBegin = () => { if (!inTx) { db.exec('BEGIN'); inTx = true; } };
  const txTick = () => { if (++opCount % 50000 === 0) { db.exec('COMMIT'); db.exec('BEGIN'); } };
  const txEnd = () => { if (inTx) { db.exec('COMMIT'); inTx = false; } };
  txBegin();

  // prepared statements.
  const stmt = {
    campaign: db.prepare('INSERT INTO campaigns (id,name,channel,promo_code,spend,started_at,ended_at) VALUES (?,?,?,?,?,?,?)'),
    corp: db.prepare('INSERT INTO corporate_partners (id,name,employee_count,discount_pct,discount_cap,signed_at) VALUES (?,?,?,?,?,?)'),
    seller: db.prepare('INSERT INTO sellers (id,created_at,name,category,city,sku_count,rating,payout_cycle_days,churned_at) VALUES (?,?,?,?,?,?,?,?,?)'),
    agent: db.prepare('INSERT INTO delivery_agents (id,created_at,name,city,onboarded_via,onboarding_days,status) VALUES (?,?,?,?,?,?,?)'),
    product: db.prepare('INSERT INTO products (id,seller_id,name,name_bn,category,price,stock_qty,stock_last_updated_at,image) VALUES (?,?,?,?,?,?,?,?,?)'),
    user: db.prepare('INSERT INTO users (id,created_at,name,phone,city,postcode,acquisition_source,campaign_id,first_order_at,corporate_partner_id) VALUES (?,?,?,?,?,?,?,?,?,?)'),
    order: db.prepare('INSERT INTO orders (id,user_id,seller_id,placed_at,is_first_order,payment_method,status,item_total,delivery_fee,discount_amount,promo_code,cancelled_by,cancellation_reason,meta) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)'),
    item: db.prepare('INSERT INTO order_items (order_id,product_id,qty,unit_price) VALUES (?,?,?,?)'),
    payment: db.prepare('INSERT INTO payments (order_id,method,status,amount,collected_at) VALUES (?,?,?,?,?)'),
    delivery: db.prepare('INSERT INTO deliveries (order_id,agent_id,attempt_no,assigned_at,attempted_at,outcome,failure_reason,cost) VALUES (?,?,?,?,?,?,?,?)'),
    event: db.prepare('INSERT INTO events (user_id,session_id,name,occurred_at,meta) VALUES (?,?,?,?,?)'),
    ticket: db.prepare('INSERT INTO support_tickets (user_id,seller_id,order_id,category,body,created_at,handle_time_minutes,tabs_opened,meta) VALUES (?,?,?,?,?,?,?,?,?)'),
    review: db.prepare('INSERT INTO app_reviews (user_id,rating,body,posted_at,meta) VALUES (?,?,?,?,?)'),
    payout: db.prepare('INSERT INTO seller_payouts (seller_id,period_start,period_end,gross_amount,commission,deductions,net_amount,requested_at,settled_at,settlement_days,reconciliation_type) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
  };

  // ---------- campaigns + corporate_partners ----------
  stmt.campaign.run(C.CAMPAIGN_ID_NEWUSER50, 'NEWUSER50 acquisition', 'push', C.PROMO_CODE, C.CAMPAIGN_SPEND, '2026-06-01', '2026-06-30'); txTick();
  stmt.campaign.run(2, 'Eid fashion push', 'facebook', null, 400000, '2026-05-10', '2026-05-31'); txTick();
  stmt.campaign.run(3, 'Grocery reactivation', 'sms', null, 250000, '2026-04-01', '2026-04-30'); txTick();
  stmt.corp.run(C.CORPORATE_PARTNER_ID, 'Nirman Group', C.CORPORATE.employeeCount, C.CORPORATE.discountPct, C.CORPORATE.discountCap, '2026-05-28'); txTick();
  phase('campaigns + corporate_partners');

  // ---------- sellers (lifecycle simulation) ----------
  const keys = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'];
  const monthIdx = { m1: 1, m2: 2, m3: 3, m4: 4, m5: 5, m6: 6 };
  const sellers = []; // {id, createdMonth, churnedMonth|null, createdDoy}
  let sid = 0;
  const activePool = []; // ids currently active (index into sellers by id-1)
  const DEMO_SELLER = C.DEMO.sellerId;
  for (const k of keys) {
    const m = monthIdx[k];
    const created = C.SELLER_LIFECYCLE.created[k];
    for (let i = 0; i < created; i++) {
      sid += 1;
      const doy = rng.int(C.MONTHS[k].firstDoy, C.MONTHS[k].lastDoy);
      sellers.push({ id: sid, createdMonth: m, churnedMonth: null, createdDoy: doy });
      activePool.push(sid);
    }
    // churn churned[k] sellers created in PRIOR months (so churned_at > created_at).
    const toChurn = C.SELLER_LIFECYCLE.churned[k];
    if (toChurn > 0) {
      const eligible = activePool.filter((id) => sellers[id - 1].createdMonth < m);
      const chosen = rng.sampleExact(eligible, toChurn);
      const chosenSet = new Set(chosen);
      for (const id of chosen) {
        sellers[id - 1].churnedMonth = m;
      }
      // remove churned from active pool.
      for (let i = activePool.length - 1; i >= 0; i--) if (chosenSet.has(activePool[i])) activePool.splice(i, 1);
    }
  }
  // survivors (never churned) = 3000 keepers.
  const survivors = activePool.slice();
  if (survivors.length !== 3000) throw new Error(`expected 3000 survivors, got ${survivors.length}`);
  // demo seller must be a keeper created m1 (it lands in the big band below). Force
  // one survivor's id to the demo id: pick a survivor created in m1, reassign its id.
  let demoIdxInSurv = survivors.findIndex((id) => sellers[id - 1].createdMonth === 1);
  const demoOldId = survivors[demoIdxInSurv];
  sellers[demoOldId - 1].id = DEMO_SELLER;
  survivors[demoIdxInSurv] = DEMO_SELLER;
  // remap: store demo seller record under a side map (id no longer equals index+1).
  const sellerById = new Map();
  for (const s of sellers) sellerById.set(s.id, s);

  // assign bands to survivors: 251 big (250 generic + demo), 1249 mid, 1500 small.
  // The demo seller is held out here and joins the big band after the pairing loop.
  const survShuffled = rng.shuffle(survivors.slice());
  const bigActive = [], midActive = [], smallActive = [];
  // fill the generic bands first; the demo id is excluded and added to big below.
  const withoutDemo = survShuffled.filter((id) => id !== DEMO_SELLER);
  for (let i = 0; i < withoutDemo.length; i++) {
    const id = withoutDemo[i];
    if (bigActive.length < C.SELLERS.big.count) bigActive.push(id);
    else if (midActive.length < C.SELLERS.mid.count - 1) midActive.push(id);
    else smallActive.push(id);
  }

  // sku_count assignment.
  const skuOf = new Map();
  // big: compensating pairs summing to 60000, avg 240, all > 100. Runs over the 250
  // generic big sellers only (even count) BEFORE the demo joins, so the i += 2 loop
  // never reads past the end of an odd array and corrupts skuOf.
  const bigShuffled = rng.shuffle(bigActive.slice());
  for (let i = 0; i < bigShuffled.length; i += 2) {
    const k2 = rng.int(0, 100);
    skuOf.set(bigShuffled[i], 240 - k2);
    skuOf.set(bigShuffled[i + 1], 240 + k2);
  }
  // demo seller joins the big band now: exactly the band-average catalog, no rng
  // draw. (60000 + 240) / 251 = 240.0 keeps V21 exact.
  bigActive.push(DEMO_SELLER);
  skuOf.set(DEMO_SELLER, C.SELLERS.big.avgSku);
  if (bigActive.length !== 251 || midActive.length !== 1249 || smallActive.length !== 1500) {
    throw new Error(`band sizes off: ${bigActive.length}/${midActive.length}/${smallActive.length}`);
  }
  // mid: 20-100, low-skewed. 1249 generic sellers, exactly one rng draw each.
  for (const id of midActive) skuOf.set(id, rng.int(20, 30));
  // small: 1-19.
  for (const id of smallActive) skuOf.set(id, rng.int(3, 15));
  // churned sellers: small catalogs.
  for (const s of sellers) if (s.churnedMonth !== null) skuOf.set(s.id, rng.int(2, 12));

  // insert seller rows.
  const CATS = C.PRODUCT_CATEGORIES;
  for (const s of sellers) {
    const k = keys[s.createdMonth - 1];
    const createdAt = U.randomTsInDoy(s.createdDoy, rng);
    let churnedAt = null;
    if (s.churnedMonth !== null) {
      const ck = keys[s.churnedMonth - 1];
      const cDoy = rng.int(C.MONTHS[ck].firstDoy, C.MONTHS[ck].lastDoy);
      churnedAt = U.randomTsInDoy(cDoy, rng);
    }
    stmt.seller.run(s.id, createdAt, genName() + ' Store', rng.pick(CATS), pickCity(),
      skuOf.get(s.id), 3.5 + rng.int(0, 15) / 10, 7, churnedAt); txTick();
  }
  phase(`sellers (${sellers.length} rows, 3000 active)`);

  // ---------- delivery_agents ----------
  let aid = 0;
  const activeAgents = [];
  const DEMO_RIDER = C.DEMO.riderId;
  // 450 created June, field_office, active.
  for (let i = 0; i < C.AGENTS.juneFieldOffice; i++) {
    aid += 1;
    const doy = rng.int(C.MONTHS.m6.firstDoy, C.MONTHS.m6.lastDoy);
    stmt.agent.run(aid, U.randomTsInDoy(doy, rng), genName(), pickCity(), 'field_office', rng.int(C.AGENTS.onboardingDaysLo, C.AGENTS.onboardingDaysHi), 'active'); txTick();
    activeAgents.push(aid);
  }
  // remaining active created m1-m5 (mixed onboarding), one of them is the demo rider.
  const remainActive = C.AGENTS.active - C.AGENTS.juneFieldOffice; // 750
  for (let i = 0; i < remainActive; i++) {
    aid += 1;
    const mk = keys[rng.int(0, 4)]; // m1..m5
    const doy = rng.int(C.MONTHS[mk].firstDoy, C.MONTHS[mk].lastDoy);
    const via = rng.next() < 0.5 ? 'field_office' : 'self_serve';
    let id = aid;
    if (i === 0) id = DEMO_RIDER; // reassign the first remaining-active agent to demo rider id.
    stmt.agent.run(id, U.randomTsInDoy(doy, rng), genName(), pickCity(), via, rng.int(C.AGENTS.onboardingDaysLo, C.AGENTS.onboardingDaysHi), 'active'); txTick();
    activeAgents.push(id);
  }
  // inactive agents created m1-m5 (never June, so they never touch V44).
  for (let i = 0; i < C.AGENTS.inactive; i++) {
    aid += 1;
    const mk = keys[rng.int(0, 4)];
    const doy = rng.int(C.MONTHS[mk].firstDoy, C.MONTHS[mk].lastDoy);
    const via = rng.next() < 0.5 ? 'field_office' : 'self_serve';
    stmt.agent.run(aid, U.randomTsInDoy(doy, rng), genName(), pickCity(), via, rng.int(C.AGENTS.onboardingDaysLo, C.AGENTS.onboardingDaysHi), 'inactive'); txTick();
  }
  phase(`delivery_agents (${aid} rows, 1200 active)`);

  // ---------- products ----------
  // Featured products ids 1-16 belong to the demo seller (active big-band).
  let pid = 0;
  const prodRange = new Map(); // sellerId -> {start, count} for bulk (non-featured) products
  const bigProductIds = [];
  const oldStock = () => U.randomTsInDoy(rng.int(60, 176), rng); // weeks to months before FROZEN_NOW
  const midStock = () => U.randomTsInDoy(rng.int(120, 190), rng);
  const recentStock = () => U.randomTsInDoy(rng.int(200, 205), rng); // Jul 19-24, within the 7-day window before FROZEN_NOW
  for (const f of C.FEATURED) {
    pid += 1; // ids 1-16
    stmt.product.run(f.id, DEMO_SELLER, f.name, f.name_bn, f.category, f.price, rng.int(25, 200), recentStock(), `assets/products/p${f.id}.jpg`); txTick();
  }
  // bulk products for every seller.
  const isBig = new Set(bigActive);
  for (const s of sellers) {
    if (s.id === DEMO_SELLER) {
      // Demo seller: 224 curated bulk products on top of the 16 featured rows above,
      // for a full 240-SKU catalog. DEMO_FRESH_BULK get a fresh (in-window) stock
      // date; the rest are stale, biased toward April into early June, so the seller
      // table reads "2 months ago". Demo products are NOT pushed to bigProductIds:
      // V22's generic sample stays 1030 and the demo's 20 fresh rows are budgeted in.
      const bulk = skuOf.get(s.id) - C.FEATURED.length; // 240 - 16 = 224
      prodRange.set(s.id, { start: pid + 1, count: bulk, demo: true });
      for (let i = 0; i < bulk; i++) {
        pid += 1;
        const nm = C.DEMO_BULK_NAMES[i % C.DEMO_BULK_NAMES.length];
        const fresh = i < C.DEMO_FRESH_BULK;
        // stale day-of-year 91-165 (Apr to early Jun), skewed toward 91 (April heavy).
        const stk = fresh ? recentStock() : U.randomTsInDoy(91 + Math.floor(Math.pow(rng.next(), 1.7) * 75), rng);
        stmt.product.run(pid, s.id, nm.name, nm.name_bn, nm.category, nm.price, rng.int(0, 220), stk, null); txTick();
      }
      continue;
    }
    const total = skuOf.get(s.id);
    const bulk = total;
    prodRange.set(s.id, { start: pid + 1, count: bulk, demo: false });
    const big = isBig.has(s.id);
    for (let i = 0; i < bulk; i++) {
      pid += 1;
      const cat = rng.pick(CATS);
      const price = rng.int(80, 2200);
      const stk = big ? oldStock() : midStock();
      stmt.product.run(pid, s.id, `${cat} item ${pid}`, null, cat, price, rng.int(0, 220), stk, null); txTick();
      if (big) bigProductIds.push(pid);
    }
  }
  phase(`products (${pid} rows)`);

  // 1030 generic big-seller products get a recent stock update; with the demo
  // seller's 16 fresh featured + 4 fresh bulk that is 1050 fresh big-band products
  // (V22 = 1050/250 = 4.2). bigProductIds holds generic big products only.
  const recentBig = rng.sampleExact(bigProductIds, C.BIG_SELLER_RECENT_STOCK);
  const updStock = db.prepare('UPDATE products SET stock_last_updated_at=? WHERE id=?');
  for (const idp of recentBig) { updStock.run(recentStock(), idp); txTick(); }
  phase(`big-seller recent stock (${recentBig.length} products)`);

  // helper: pick a product id belonging to a seller.
  function pickProduct(sellerId) {
    const r = prodRange.get(sellerId);
    if (r.demo) {
      // span the full demo catalog: 16 featured ids + r.count bulk ids. One draw.
      const x = rng.int(0, r.count + C.FEATURED.length - 1);
      if (x < C.FEATURED.length) return x + 1; // featured id
      return r.start + (x - C.FEATURED.length);
    }
    if (r.count <= 0) return 1; // safety (should not happen)
    return r.start + rng.int(0, r.count - 1);
  }

  // ---------- users ----------
  // Corporate: ids 1..25000. 7750 active (first 7750), 17250 inactive.
  let uid = 0;
  for (let i = 0; i < C.CORPORATE.employeeCount; i++) {
    uid += 1;
    const active = uid <= C.CORPORATE.activeBuyers;
    const cm = keys[rng.int(0, 2)]; // created m1-m3
    const doy = rng.int(C.MONTHS[cm].firstDoy, C.MONTHS[cm].lastDoy);
    const firstOrderAt = active ? '2026-03-15 11:00:00' : null; // pre-June so June orders are repeats
    stmt.user.run(uid, U.randomTsInDoy(doy, rng), genName(), genPhone(), 'Dhaka', rng.pick(C.CORPORATE.postcodes), 'corporate', null, firstOrderAt, C.CORPORATE_PARTNER_ID); txTick();
  }
  const corporateActiveIds = []; for (let i = 1; i <= C.CORPORATE.activeBuyers; i++) corporateActiveIds.push(i);

  // Campaign June new: ids 25001..55000. campaign_id = 1, created June.
  const campaignBase = uid; // 25000
  for (let i = 0; i < C.JUNE.buyerType.campaignNew; i++) {
    uid += 1;
    const doy = rng.int(C.MONTHS.m6.firstDoy, C.MONTHS.m6.lastDoy);
    stmt.user.run(uid, U.randomTsInDoy(doy, rng), genName(), genPhone(), pickCity(), genPostcode(), 'campaign', C.CAMPAIGN_ID_NEWUSER50, U.tsFromDoy(doy, 10, 0, 0), null); txTick();
  }
  const campaignIds = []; for (let i = campaignBase + 1; i <= uid; i++) campaignIds.push(i);

  // General buyers: ids 55001..175000.
  const generalBase = uid;
  for (let i = 0; i < C.GENERAL_BUYERS; i++) {
    uid += 1;
    const cm = keys[rng.int(0, 5)];
    const doy = rng.int(C.MONTHS[cm].firstDoy, C.MONTHS[cm].lastDoy);
    stmt.user.run(uid, U.randomTsInDoy(doy, rng), genName(), genPhone(), pickCity(), genPostcode(), rng.pick(['organic', 'referral', 'organic']), null, null, null); txTick();
  }
  // Demo buyer 999001.
  stmt.user.run(C.DEMO.buyerId, '2026-02-10 09:00:00', 'Demo Buyer', genPhone(), 'Dhaka', C.DEMO.buyerPostcode, 'organic', null, null, null); txTick();

  // Cohort id blocks inside the general pool (contiguous, deterministic).
  const B = generalBase; // 55000
  const treatReordered = []; for (let i = B + 1; i <= B + 984; i++) treatReordered.push(i);            // 984
  const treatEmbargoed = []; for (let i = B + 985; i <= B + 2400; i++) treatEmbargoed.push(i);         // 1416
  const baseAuto = []; for (let i = B + 2401; i <= B + 6000; i++) baseAuto.push(i);                    // 3600
  const baseSingleReord = []; for (let i = B + 6001; i <= B + 24000; i++) baseSingleReord.push(i);     // 18000
  const baseSingleEmb = []; for (let i = B + 24001; i <= B + 32400; i++) baseSingleEmb.push(i);        // 8400
  const repeatPoolStart = B + 32401; // 87401
  const repeatPoolEnd = generalBase + C.GENERAL_BUYERS; // 175000
  function pickRepeatBuyer() { return repeatPoolStart + rng.int(0, repeatPoolEnd - repeatPoolStart); }
  phase(`users (${uid + 1} rows incl demo)`);

  // sellers available by month (createdMonth <= m), for earlier-order assignment.
  const availByMonth = {};
  for (let m = 1; m <= 6; m++) availByMonth[m] = sellers.filter((s) => s.createdMonth <= m).map((s) => s.id);

  // ---------- month order id ranges (for ticket linking) ----------
  let oid = 0;
  const monthOrderRange = {}; // month -> {start, end}

  // event generator for a single order session.
  function emitOrderEvents(userId, doy, sessionId) {
    const t = () => U.tsFromDoy(doy, rng.int(8, 21), rng.int(0, 59), rng.int(0, 59));
    const pv = rng.int(3, 5);
    for (let i = 0; i < pv; i++) { stmt.event.run(userId, sessionId, 'product_viewed', t(), null); txTick(); }
    const ac = rng.int(1, 2);
    for (let i = 0; i < ac; i++) { stmt.event.run(userId, sessionId, 'add_to_cart', t(), null); txTick(); }
    stmt.event.run(userId, sessionId, 'checkout_viewed', t(), null); txTick();
    stmt.event.run(userId, sessionId, 'address_entered', t(), null); txTick();
    stmt.event.run(userId, sessionId, 'payment_selected', t(), null); txTick();
    stmt.event.run(userId, sessionId, 'order_placed', t(), null); txTick();
  }

  // order_items + payment for a single order.
  function emitItemsAndPayment(o) {
    // partition item_total into 1-2 parts >= 50.
    let parts;
    if (o.item_total >= 150 && rng.next() < 0.4) {
      const p1 = rng.int(50, o.item_total - 50);
      parts = [p1, o.item_total - p1];
    } else {
      parts = [o.item_total];
    }
    for (const part of parts) { stmt.item.run(o.id, pickProduct(o.seller_id), 1, part); txTick(); }
    const collected = o.status === 'delivered';
    const payAmount = o.item_total + o.delivery_fee - o.discount_amount;
    const payStatus = o.status === 'cancelled' ? 'cancelled' : (collected ? 'collected' : 'pending');
    const collectedAt = collected ? o.placed_at : null;
    stmt.payment.run(o.id, o.payment_method, payStatus, payAmount, collectedAt); txTick();
  }

  // delivery rows for a delivered order (single or two-attempt).
  function emitDelivery(o, twoAttempt) {
    if (o.status !== 'delivered') return;
    const agent = rng.pick(activeAgents);
    const assignedDoy = o.doy;
    const assignedAt = U.randomTsInDoy(assignedDoy, rng);
    if (twoAttempt) {
      stmt.delivery.run(o.id, agent, 1, assignedAt, U.randomTsInDoy(assignedDoy, rng), 'failed', 'buyer_not_available', C.DELIVERY.attemptCost); txTick();
      const nextDoy = assignedDoy + 1;
      stmt.delivery.run(o.id, agent, 2, assignedAt, U.randomTsInDoy(nextDoy, rng), 'delivered', null, C.DELIVERY.attemptCost); txTick();
    } else {
      stmt.delivery.run(o.id, agent, 1, assignedAt, U.randomTsInDoy(assignedDoy, rng), 'delivered', null, C.DELIVERY.attemptCost); txTick();
    }
  }

  // generic insert of one order plan object (also emits items/payment/events/delivery).
  function insertOrder(o, twoAttempt) {
    stmt.order.run(o.id, o.user_id, o.seller_id, o.placed_at, o.is_first_order, o.payment_method,
      o.status, o.item_total, o.delivery_fee, o.discount_amount, o.promo_code || null,
      o.cancelled_by || null, o.cancellation_reason || null, o.meta || null); txTick();
    emitItemsAndPayment(o);
    emitOrderEvents(o.user_id, o.doy, 's' + o.id);
    emitDelivery(o, twoAttempt);
  }

  function newOrder(fields) {
    oid += 1;
    return Object.assign({
      id: oid, delivery_fee: 60, discount_amount: 0, promo_code: null,
      cancelled_by: null, cancellation_reason: null, meta: null, is_first_order: 0
    }, fields);
  }
  function twoAttemptShare(share) { return rng.next() < share; }

  // ---------- m1, m2, m3 (bulk earlier months) ----------
  for (const k of ['m1', 'm2', 'm3']) {
    const start = oid + 1;
    const total = C.MONTHLY[k].orders;
    const cancels = C.MONTHLY[k].cancels;
    const avail = availByMonth[monthIdx[k]];
    const share = C.DELIVERY.trendShare[k];
    for (let i = 0; i < total; i++) {
      const doy = rng.int(C.MONTHS[k].firstDoy, C.MONTHS[k].lastDoy);
      const cancelled = i < cancels;
      const o = newOrder({
        user_id: pickRepeatBuyer(),
        seller_id: rng.pick(avail),
        placed_at: U.randomTsInDoy(doy, rng),
        payment_method: rng.next() < 0.7 ? 'cod' : 'prepaid',
        status: cancelled ? 'cancelled' : 'delivered',
        item_total: sampleBandValue(),
        cancelled_by: cancelled ? 'seller' : null,
        cancellation_reason: cancelled ? 'item_unavailable' : null
      });
      o.doy = doy;
      insertOrder(o, !cancelled && twoAttemptShare(share));
    }
    monthOrderRange[k] = { start, end: oid };
    phase(`${k} orders (${total})`);
  }

  // ---------- m4 April (reorder cohort) ----------
  {
    const k = 'm4';
    const start = oid + 1;
    const avail = availByMonth[4];
    const share = C.DELIVERY.trendShare.m4;
    const cancelDoyOf = new Map();  // reordered treatment user -> cancel doy
    const indexDoyOf = new Map();   // single-reordered baseline user -> index doy
    const aprOrder = (userId, doy, cancelled) => {
      const o = newOrder({
        user_id: userId, seller_id: rng.pick(avail),
        placed_at: U.randomTsInDoy(doy, rng),
        payment_method: rng.next() < 0.7 ? 'cod' : 'prepaid',
        status: cancelled ? 'cancelled' : 'delivered',
        item_total: sampleBandValue(),
        cancelled_by: cancelled ? 'seller' : null,
        cancellation_reason: cancelled ? 'item_unavailable' : null
      });
      o.doy = doy;
      insertOrder(o, !cancelled && twoAttemptShare(share));
    };
    // treatment: one cancelled April order each; reordered ones remember their cancel doy.
    for (const u of treatReordered) { const doy = rng.int(100, 118); cancelDoyOf.set(u, doy); aprOrder(u, doy, true); }
    for (const u of treatEmbargoed) { aprOrder(u, rng.int(100, 118), true); }
    // baseline auto-reorderers: two delivered April orders within 30 days.
    for (const u of baseAuto) {
      const d1 = rng.int(91, 110);
      const d2 = d1 + rng.int(1, Math.min(29, 120 - d1));
      aprOrder(u, d1, false); aprOrder(u, d2, false);
    }
    // baseline single-reordered: one delivered April order (index remembered).
    for (const u of baseSingleReord) { const doy = rng.int(95, 120); indexDoyOf.set(u, doy); aprOrder(u, doy, false); }
    // baseline single-embargoed: one delivered April order, no follow-up ever.
    for (const u of baseSingleEmb) { aprOrder(u, rng.int(91, 120), false); }
    monthOrderRange[k] = { start, end: oid };
    phase(`m4 April cohort orders (${oid - start + 1})`);

    // stash for May follow-ups.
    main._cancelDoyOf = cancelDoyOf;
    main._indexDoyOf = indexDoyOf;
  }

  // ---------- m5 May (follow-ups + other) ----------
  {
    const k = 'm5';
    const start = oid + 1;
    const avail = availByMonth[5];
    const share = C.DELIVERY.trendShare.m5;
    const cancelDoyOf = main._cancelDoyOf;
    const indexDoyOf = main._indexDoyOf;
    const mayOrder = (userId, doy, cancelled) => {
      const o = newOrder({
        user_id: userId, seller_id: rng.pick(avail),
        placed_at: U.randomTsInDoy(doy, rng),
        payment_method: rng.next() < 0.7 ? 'cod' : 'prepaid',
        status: cancelled ? 'cancelled' : 'delivered',
        item_total: sampleBandValue(),
        cancelled_by: cancelled ? 'seller' : null,
        cancellation_reason: cancelled ? 'item_unavailable' : null
      });
      o.doy = doy;
      insertOrder(o, !cancelled && twoAttemptShare(share));
    };
    // treatment follow-ups (984): 3-25 days after cancel, in May, within 30 days.
    for (const u of treatReordered) {
      const c = cancelDoyOf.get(u);
      const follow = rng.int(121, c + 25); // May, days-after in [121-c, 25] subset [3,25]
      mayOrder(u, follow, false);
    }
    // baseline single follow-ups (18000): 5-29 days after index, in May, within 30 days.
    for (const u of baseSingleReord) {
      const idx = indexDoyOf.get(u);
      const follow = rng.int(Math.max(121, idx + 5), Math.min(idx + 29, 151));
      mayOrder(u, follow, false);
    }
    // other May orders (23416) by repeat-pool buyers (no April orders), 2900 cancelled.
    const otherTotal = C.MONTHLY.m5.orders - C.REORDER.treatment.reordered - C.REORDER.baseline.singleReordered; // 23416
    const mayCancels = C.MONTHLY.m5.cancels; // 2900
    for (let i = 0; i < otherTotal; i++) {
      const doy = rng.int(C.MONTHS.m5.firstDoy, C.MONTHS.m5.lastDoy);
      mayOrder(pickRepeatBuyer(), doy, i < mayCancels);
    }
    monthOrderRange[k] = { start, end: oid };
    phase(`m5 May orders (${oid - start + 1})`);
  }

  // ---------- m6 June (the locked plan) ----------
  const juneStart = oid + 1;
  buildAndInsertJune();
  monthOrderRange.m6 = { start: juneStart, end: oid };
  phase(`m6 June orders (${oid - juneStart + 1})`);

  // ---------- support tickets ----------
  emitTickets();
  phase('support tickets');

  // ---------- seller_payouts ----------
  emitPayouts();
  phase('seller_payouts');

  // ---------- app_reviews (placeholders; B7 replaces bodies) ----------
  emitReviews();
  phase('app_reviews');

  // ---------- demo personas: 6 in-flight July orders ----------
  // V57 scopes to placed_at < '2026-07-01', so these July rows cannot move any
  // asserted figure. They exist so seller/ops/rider queues look alive on a fresh
  // reset (numbers.md section 12) instead of empty until the first live demo.
  emitJulyInflight();
  phase('July in-flight demo orders');

  txEnd();

  // ---------- indexes, analyze, vacuum, WAL ----------
  const indexSql = [
    'CREATE INDEX idx_orders_placed ON orders(placed_at)',
    'CREATE INDEX idx_orders_user ON orders(user_id)',
    'CREATE INDEX idx_orders_seller ON orders(seller_id)',
    'CREATE INDEX idx_orders_status_placed ON orders(status, placed_at)',
    'CREATE INDEX idx_items_order ON order_items(order_id)',
    'CREATE INDEX idx_payments_order ON payments(order_id)',
    'CREATE INDEX idx_deliveries_order ON deliveries(order_id)',
    'CREATE INDEX idx_tickets_created ON support_tickets(created_at)',
    'CREATE INDEX idx_tickets_category ON support_tickets(category)',
    'CREATE INDEX idx_payouts_seller_period ON seller_payouts(seller_id, period_start)',
    'CREATE INDEX idx_users_postcode ON users(postcode)',
    'CREATE INDEX idx_users_campaign ON users(campaign_id)',
    'CREATE INDEX idx_products_seller ON products(seller_id)',
    'CREATE INDEX idx_events_name_time ON events(name, occurred_at)',
    'CREATE INDEX idx_events_session ON events(session_id)'
  ];
  for (const s of indexSql) db.exec(s);
  phase('indexes');
  db.exec('ANALYZE');
  phase('ANALYZE');
  db.exec('VACUUM');
  phase('VACUUM');
  db.exec('PRAGMA journal_mode=WAL;');
  db.close();
  phase('closed pristine');

  // ---------- verify pristine ----------
  const { runAll } = require('./verify.js');
  const ok = runAll(PRISTINE, true);
  if (!ok) {
    console.error('SEED ABORTED: verification failed. live.db not updated.');
    process.exit(1);
  }

  // ---------- copy pristine to live ----------
  for (const f of [LIVE, LIVE + '-wal', LIVE + '-shm']) { if (fs.existsSync(f)) fs.unlinkSync(f); }
  fs.copyFileSync(PRISTINE, LIVE);
  const sizeMB = (fs.statSync(PRISTINE).size / (1024 * 1024)).toFixed(1);
  phase(`copied pristine -> live (${sizeMB} MB)`);
  console.log(`\nSeed complete in ${(ms() / 1000).toFixed(1)}s. DB size ${sizeMB} MB.`);

  // ===================== nested builders (closure over stmt/rng/etc.) =====================

  function buildAndInsertJune() {
    const N = 50000;
    const plan = new Array(N);

    // Step A: value band + cancel status via the six strata, and item_total per stratum.
    const strataOrder = [
      ['b1_cancelled', 'b1', true], ['b1_delivered', 'b1', false],
      ['b2_cancelled', 'b2', true], ['b2_delivered', 'b2', false],
      ['b3_cancelled', 'b3', true], ['b3_delivered', 'b3', false]
    ];
    let fillIdx = 0;
    for (const [key, band, cancelled] of strataOrder) {
      const s = C.STRATA[key];
      // initial samples within the band.
      const rows = new Array(s.count);
      for (let i = 0; i < s.count; i++) {
        if (band === 'b1') rows[i] = triangular(120, 350, 399);
        else if (band === 'b2') rows[i] = rng.int(400, 499);
        else rows[i] = b3tail();
      }
      U.sumConstrainedFill(rows, s.sum, s.lo, s.hi, rng);
      for (let i = 0; i < s.count; i++) {
        plan[fillIdx++] = { band, cancelled, item_total: rows[i] };
      }
    }
    if (fillIdx !== N) throw new Error('June strata fill count mismatch');
    rng.shuffle(plan);

    // Step B: seller band. Assign within cancelled group and delivered group by band counts.
    const cancelledSlots = [], deliveredSlots = [];
    for (let i = 0; i < N; i++) (plan[i].cancelled ? cancelledSlots : deliveredSlots).push(i);
    // cancelled: big 2100, mid 1150, small 150.
    assignSellerBand(cancelledSlots,
      { big: C.JUNE.sellerBand.big.cancels, mid: C.JUNE.sellerBand.mid.cancels, small: C.JUNE.sellerBand.small.cancels });
    // delivered: big 12900, mid 21350, small 12350.
    assignSellerBand(deliveredSlots,
      { big: C.JUNE.sellerBand.big.orders - C.JUNE.sellerBand.big.cancels,
        mid: C.JUNE.sellerBand.mid.orders - C.JUNE.sellerBand.mid.cancels,
        small: C.JUNE.sellerBand.small.orders - C.JUNE.sellerBand.small.cancels });

    function assignSellerBand(slots, counts) {
      const shuffled = rng.shuffle(slots.slice());
      let p = 0;
      for (const bandName of ['big', 'mid', 'small']) {
        for (let i = 0; i < counts[bandName]; i++) plan[shuffled[p++]].sellerBand = bandName;
      }
    }

    // Step C: assign concrete seller ids per band with per-seller variation.
    assignSellerIds('big', bigActive, C.JUNE.sellerBand.big.orders);
    assignSellerIds('mid', midActive, C.JUNE.sellerBand.mid.orders);
    assignSellerIds('small', smallActive, C.JUNE.sellerBand.small.orders);

    function assignSellerIds(bandName, sellerIds, totalOrders) {
      const weights = sellerIds.map(() => 1 + rng.int(0, 4));
      const counts = U.apportion(totalOrders, weights);
      const bag = [];
      for (let i = 0; i < sellerIds.length; i++) for (let j = 0; j < counts[i]; j++) bag.push(sellerIds[i]);
      rng.shuffle(bag);
      let p = 0;
      for (let i = 0; i < N; i++) if (plan[i].sellerBand === bandName) plan[i].seller_id = bag[p++];
      if (p !== totalOrders) throw new Error(`seller assign mismatch ${bandName}: ${p} vs ${totalOrders}`);
    }

    // Step D: payment method 35000 cod / 15000 prepaid.
    const payIdx = []; for (let i = 0; i < N; i++) payIdx.push(i); rng.shuffle(payIdx);
    for (let i = 0; i < N; i++) plan[payIdx[i]].payment_method = i < C.JUNE.payment.cod ? 'cod' : 'prepaid';

    // Step E: buyer type 30000 campaign / 9200 corporate / 10800 other-repeat.
    const btIdx = []; for (let i = 0; i < N; i++) btIdx.push(i); rng.shuffle(btIdx);
    let bp = 0;
    for (let i = 0; i < C.JUNE.buyerType.campaignNew; i++) plan[btIdx[bp++]].buyerType = 'campaign';
    for (let i = 0; i < C.JUNE.buyerType.corporateRepeat; i++) plan[btIdx[bp++]].buyerType = 'corporate';
    for (let i = 0; i < C.JUNE.buyerType.otherRepeat; i++) plan[btIdx[bp++]].buyerType = 'other';

    // assign concrete user ids.
    // campaign: one-to-one with 30000 campaign users.
    const campShuffled = rng.shuffle(campaignIds.slice());
    let ci = 0;
    // corporate: 1450 users x2 + 6300 users x1 = 9200.
    const corpBag = [];
    {
      const shuffledCorp = rng.shuffle(corporateActiveIds.slice()); // 7750
      for (let i = 0; i < C.CORPORATE.twoOrderUsers; i++) { corpBag.push(shuffledCorp[i]); corpBag.push(shuffledCorp[i]); }
      for (let i = C.CORPORATE.twoOrderUsers; i < C.CORPORATE.activeBuyers; i++) corpBag.push(shuffledCorp[i]);
      rng.shuffle(corpBag);
    }
    let cbi = 0;
    for (let i = 0; i < N; i++) {
      const o = plan[i];
      if (o.buyerType === 'campaign') { o.user_id = campShuffled[ci++]; o.is_first_order = 1; }
      else if (o.buyerType === 'corporate') { o.user_id = corpBag[cbi++]; o.is_first_order = 0; }
      else { o.user_id = pickRepeatBuyer(); o.is_first_order = 0; }
    }
    if (ci !== C.JUNE.buyerType.campaignNew) throw new Error('campaign user assign mismatch');
    if (cbi !== C.JUNE.buyerType.corporateRepeat) throw new Error('corporate user assign mismatch');

    // Step F: status + dates + defaults.
    for (let i = 0; i < N; i++) {
      const o = plan[i];
      o.status = o.cancelled ? 'cancelled' : 'delivered';
      o.cancelled_by = o.cancelled ? 'seller' : null;
      o.cancellation_reason = o.cancelled ? 'item_unavailable' : null;
      o.doy = rng.int(C.MONTHS.m6.firstDoy, C.MONTHS.m6.lastDoy);
      o.placed_at = U.randomTsInDoy(o.doy, rng);
      o.delivery_fee = 60;
      o.discount_amount = 0;
      o.promo_code = null;
      o.meta = null;
      o.id = juneStart + i; // reserve contiguous ids; oid advanced below
    }
    oid = juneStart + N - 1;

    // Step G: promo 1260 among campaign delivered.
    const campDelivered = [];
    for (let i = 0; i < N; i++) if (plan[i].buyerType === 'campaign' && !plan[i].cancelled) campDelivered.push(i);
    const promoSlots = rng.sampleExact(campDelivered, C.JUNE.promoApplied);
    const promoSet = new Set(promoSlots);
    for (const i of promoSlots) { plan[i].promo_code = C.PROMO_CODE; plan[i].discount_amount = C.PROMO_DISCOUNT; }

    // promo funnel session sets (for events).
    const allCampaign = [];
    for (let i = 0; i < N; i++) if (plan[i].buyerType === 'campaign') allCampaign.push(i);
    const nonPromoCampaign = allCampaign.filter((i) => !promoSet.has(i));
    rng.shuffle(nonPromoCampaign);
    const invalidSlots = nonPromoCampaign.slice(0, C.PROMO_FUNNEL.promo_invalid_error); // 630
    const enteredSlots = promoSlots.concat(invalidSlots); // 1890
    const enteredSet = new Set(enteredSlots);
    const focusExtra = nonPromoCampaign.slice(C.PROMO_FUNNEL.promo_invalid_error,
      C.PROMO_FUNNEL.promo_invalid_error + (C.PROMO_FUNNEL.promo_field_focused - C.PROMO_FUNNEL.promo_code_entered)); // 810
    const focusedSlots = enteredSlots.concat(focusExtra); // 2700

    // Step H: two-attempt 7000 among delivered.
    const twoSet = new Set(rng.sampleExact(deliveredSlots.slice(), C.JUNE.twoAttempt));

    // insert orders + items + payments + deliveries.
    for (let i = 0; i < N; i++) {
      const o = plan[i];
      stmt.order.run(o.id, o.user_id, o.seller_id, o.placed_at, o.is_first_order, o.payment_method,
        o.status, o.item_total, o.delivery_fee, o.discount_amount, o.promo_code, o.cancelled_by, o.cancellation_reason, o.meta); txTick();
      emitItemsAndPayment(o);
      emitDelivery(o, twoSet.has(i));
    }
    // bulk session events (funnel) per order.
    for (let i = 0; i < N; i++) emitOrderEvents(plan[i].user_id, plan[i].doy, 's' + plan[i].id);
    // promo funnel events (carry campaign meta).
    const CM = JSON.stringify({ campaign: C.PROMO_CODE });
    for (const i of focusedSlots) { stmt.event.run(plan[i].user_id, 's' + plan[i].id, 'promo_field_focused', plan[i].placed_at, CM); txTick(); }
    for (const i of enteredSlots) { stmt.event.run(plan[i].user_id, 's' + plan[i].id, 'promo_code_entered', plan[i].placed_at, CM); txTick(); }
    for (const i of promoSlots) { stmt.event.run(plan[i].user_id, 's' + plan[i].id, 'promo_applied', plan[i].placed_at, CM); txTick(); }
    for (const i of invalidSlots) { stmt.event.run(plan[i].user_id, 's' + plan[i].id, 'promo_invalid_error', plan[i].placed_at, CM); txTick(); }

    // abandonment sessions to complete the exact dashboard funnel (non-campaign, user NULL).
    let abSess = 0;
    for (let i = 0; i < C.ABANDON.checkout_viewed; i++) {
      const doy = rng.int(C.MONTHS.m6.firstDoy, C.MONTHS.m6.lastDoy);
      const sess = 'ab' + (abSess++);
      stmt.event.run(null, sess, 'checkout_viewed', U.randomTsInDoy(doy, rng), null); txTick();
      if (i < C.ABANDON.address_entered) { stmt.event.run(null, sess, 'address_entered', U.randomTsInDoy(doy, rng), null); txTick(); }
      if (i < C.ABANDON.payment_selected) { stmt.event.run(null, sess, 'payment_selected', U.randomTsInDoy(doy, rng), null); txTick(); }
    }

    // stash June order id list per seller not needed; payouts aggregate via SQL.
  }

  // ---------- tickets ----------
  function emitTickets() {
    const verbatimBodies = [
      'Seller cancelled my order after 2 days saying stock out. This is the third time.',
      'Order cancelled again, item unavailable. Why show it in stock then.',
      'Delivery fee 60 taka but my item is only 320. Fee should be free above some amount.',
      'Why am I charged delivery when the order is above 500. Other apps give free delivery.',
      'Cancelled order, no refund yet. Paid prepaid. Need my money back.',
      'Rider never called, marked delivered but I got nothing. Please check.',
      'Item was cancelled by shop. Very disappointed, needed it for Eid.',
      'Delivery charge is too high for small orders. Please reduce.',
      'My order got cancelled by the seller without any reason given.',
      'Got a cancellation SMS but the app still shows placed. Confusing.',
      'Second cancellation this week. Stock never updated properly.',
      'Charged twice it seems, billing looks wrong on my prepaid order.',
      'Return requested 5 days ago, still no update on refund status.',
      'Free delivery promised in ad but I still paid 60 taka.',
      'Seller said item not available after I already paid. Refund please.',
      'Where is my order, placed 3 days ago and no rider assigned yet.',
      'Cancelled by shop, and now the price went up for the same item.',
      'Delivery fee complaint: 60 taka on a 350 taka order is unfair.',
      'Order stuck, cancelled from seller side, I want a callback.',
      'Refund for cancelled order not received after one week.',
      'Item unavailable cancellation, third order in a row cancelled.',
      'Paid online, order cancelled by seller, money not returned.',
      'Delivery charge should be waived for regular customers.',
      'My cancellation complaint was ignored last time. Please escalate.',
      'Shop cancelled, no stock. Fix your inventory system please.'
    ];
    // category weights for earlier-month shape (June proportions).
    const cats = Object.keys(C.TICKETS_JUNE.categories);
    const juneWeights = cats.map((c) => C.TICKETS_JUNE.categories[c]);

    for (const k of ['m1', 'm2', 'm3', 'm4', 'm5', 'm6']) {
      const total = C.MONTHLY[k].tickets;
      const range = monthOrderRange[k];
      const isJune = k === 'm6';
      // per-category counts.
      let catCounts;
      if (isJune) catCounts = cats.map((c) => C.TICKETS_JUNE.categories[c]);
      else catCounts = U.apportion(total, juneWeights);
      // build category list.
      const catList = [];
      for (let i = 0; i < cats.length; i++) for (let j = 0; j < catCounts[i]; j++) catList.push(cats[i]);
      rng.shuffle(catList);

      // handle_time and tabs: June forced sums; earlier unforced.
      let handles, tabs;
      if (isJune) {
        handles = new Array(total);
        for (let i = 0; i < total; i++) handles[i] = rng.int(C.TICKETS_JUNE.handleLo, C.TICKETS_JUNE.handleHi);
        U.sumConstrainedFill(handles, C.TICKETS_JUNE.sumHandleTime, C.TICKETS_JUNE.handleLo, C.TICKETS_JUNE.handleHi, rng);
        tabs = new Array(total);
        for (let i = 0; i < total; i++) tabs[i] = rng.int(C.TICKETS_JUNE.tabsLo, C.TICKETS_JUNE.tabsHi);
        U.sumConstrainedFill(tabs, C.TICKETS_JUNE.sumTabsOpened, C.TICKETS_JUNE.tabsLo, C.TICKETS_JUNE.tabsHi, rng);
      }

      // choose 25 verbatim slots for June, skewed to cancellation/delivery_fee categories.
      let verbatimSlots = new Set();
      if (isJune) {
        const candidateSlots = [];
        for (let i = 0; i < total; i++) {
          if (catList[i] === 'cancellation_complaint' || catList[i] === 'delivery_fee_complaint') candidateSlots.push(i);
        }
        const chosen = rng.sampleExact(candidateSlots, C.TICKETS_JUNE.verbatim);
        verbatimSlots = new Set(chosen);
      }

      let vb = 0;
      for (let i = 0; i < total; i++) {
        const doy = rng.int(C.MONTHS[k].firstDoy, C.MONTHS[k].lastDoy);
        const orderId = range && range.end >= range.start ? (range.start + rng.int(0, range.end - range.start)) : null;
        const cat = catList[i];
        let body, meta = null;
        if (isJune && verbatimSlots.has(i)) { body = verbatimBodies[vb % verbatimBodies.length]; vb++; meta = JSON.stringify({ verbatim: 1 }); }
        else body = shortTicketBody(cat);
        const ht = isJune ? handles[i] : rng.int(3, 15);
        const tb = isJune ? tabs[i] : rng.int(2, 8);
        stmt.ticket.run(pickRepeatBuyer(), null, orderId, cat, body, U.randomTsInDoy(doy, rng), ht, tb, meta); txTick();
      }
    }
  }
  function shortTicketBody(cat) {
    switch (cat) {
      case 'where_is_my_order': return 'Where is my order, no update since placement.';
      case 'billing_dispute': return 'Billing looks incorrect on this order.';
      case 'return_refund': return 'Requesting a return and refund for this order.';
      case 'cancellation_complaint': return 'My order was cancelled by the seller.';
      case 'delivery_fee_complaint': return 'The delivery fee is too high for this order.';
      default: return 'General query about my order.';
    }
  }

  // ---------- payouts ----------
  function emitPayouts() {
    // aggregate delivered gross per seller per month (Jan-Jun).
    const grossMap = new Map();
    const aggStmt = db.prepare(
      "SELECT seller_id AS sid, substr(placed_at,1,7) AS ym, SUM(item_total) AS gross " +
      "FROM orders WHERE status='delivered' AND placed_at < '2026-07-01' GROUP BY seller_id, ym");
    for (const row of aggStmt.all()) grossMap.set(row.sid + '|' + row.ym, row.gross);

    const monthMeta = {
      m1: { ym: '2026-01', start: '2026-01-01', end: '2026-01-31' },
      m2: { ym: '2026-02', start: '2026-02-01', end: '2026-02-28' },
      m3: { ym: '2026-03', start: '2026-03-01', end: '2026-03-31' },
      m4: { ym: '2026-04', start: '2026-04-01', end: '2026-04-30' },
      m5: { ym: '2026-05', start: '2026-05-01', end: '2026-05-31' },
      m6: { ym: '2026-06', start: '2026-06-01', end: '2026-06-30' }
    };

    for (const k of ['m1', 'm2', 'm3', 'm4', 'm5', 'm6']) {
      const m = monthIdx[k];
      const meta = monthMeta[k];
      // active-at-month-end sellers: created<=m and (churn null or churn>m).
      const activeSellers = sellers.filter((s) => s.createdMonth <= m && (s.churnedMonth === null || s.churnedMonth > m));
      const nActive = activeSellers.length;

      // settlement_days per active seller.
      let settle;
      if (k === 'm6') {
        settle = buildJuneActiveSettlement(nActive);
      } else if (k === 'm1') {
        settle = new Array(nActive);
        for (let i = 0; i < nActive; i++) settle[i] = rng.int(1, 6);
        U.sumConstrainedFill(settle, C.PAYOUTS.m1.sumSettlement, 1, 6, rng);
      } else {
        const avg = C.PAYOUTS.trendAvg[k];
        const target = Math.round(avg * nActive);
        settle = new Array(nActive);
        for (let i = 0; i < nActive; i++) settle[i] = rng.int(1, 8);
        U.sumConstrainedFill(settle, target, 1, 8, rng);
      }
      // reconciliation types: 90% auto / 10% exception (June exact 2700/300).
      const recon = new Array(nActive).fill('auto');
      const exceptionN = k === 'm6' ? C.PAYOUTS.m6.exception : Math.round(nActive * 0.10);
      const exIdx = rng.sampleExact(activeSellers.map((_, i) => i), exceptionN);
      for (const i of exIdx) recon[i] = 'exception';

      for (let i = 0; i < nActive; i++) {
        const s = activeSellers[i];
        const gross = grossMap.get(s.id + '|' + meta.ym) || 0;
        const commission = Math.round(0.15 * gross);
        const deductions = Math.round(0.01 * gross);
        const net = gross - commission - deductions;
        const sd = settle[i];
        stmt.payout.run(s.id, meta.start, meta.end, gross, commission, deductions, net,
          meta.end + ' 18:00:00', addDaysTs(meta.end, sd), sd, recon[i]); txTick();
      }

      // June: churned-in-June sellers also get a June payout row (cohort settlement).
      if (k === 'm6') {
        const juneChurned = sellers.filter((s) => s.churnedMonth === 6);
        if (juneChurned.length !== C.CHURN_JUNE.slowCohortChurned + C.CHURN_JUNE.fastCohortChurned) {
          throw new Error(`June churned count ${juneChurned.length}, expected 267`);
        }
        const shuffledCh = rng.shuffle(juneChurned.slice());
        for (let i = 0; i < shuffledCh.length; i++) {
          const s = shuffledCh[i];
          const gross = grossMap.get(s.id + '|' + meta.ym) || 0;
          const commission = Math.round(0.15 * gross);
          const deductions = Math.round(0.01 * gross);
          const net = gross - commission - deductions;
          const sd = i < C.CHURN_JUNE.slowCohortChurned ? rng.int(5, 8) : rng.int(2, 4);
          stmt.payout.run(s.id, meta.start, meta.end, gross, commission, deductions, net,
            meta.end + ' 18:00:00', addDaysTs(meta.end, sd), sd, 'exception'); txTick();
        }
      }
    }
  }
  function buildJuneActiveSettlement(nActive) {
    if (nActive !== 3000) throw new Error(`June active sellers ${nActive}, expected 3000`);
    const p = C.PAYOUTS.m6;
    // choose which 1890 are >4 vs 1110 <=4.
    const idxAll = []; for (let i = 0; i < 3000; i++) idxAll.push(i);
    const over4Idx = new Set(rng.sampleExact(idxAll, p.over4Count));
    const overRows = new Array(p.over4Count);
    for (let i = 0; i < p.over4Count; i++) overRows[i] = rng.int(5, 8);
    U.sumConstrainedFill(overRows, p.over4Sum, 5, 8, rng);
    const leRows = new Array(p.le4Count);
    for (let i = 0; i < p.le4Count; i++) leRows[i] = rng.int(2, 4);
    U.sumConstrainedFill(leRows, p.le4Sum, 2, 4, rng);
    const settle = new Array(3000);
    let oi = 0, li = 0;
    for (let i = 0; i < 3000; i++) settle[i] = over4Idx.has(i) ? overRows[oi++] : leRows[li++];
    return settle;
  }
  function addDaysTs(dateStr, days) {
    // dateStr 'YYYY-MM-DD'. Compute day-of-year, add days, format (2026 only).
    const mm = parseInt(dateStr.slice(5, 7), 10);
    const dd = parseInt(dateStr.slice(8, 10), 10);
    let doy = U.CUM_BEFORE_MONTH[mm - 1] + dd;
    doy += days;
    return U.tsFromDoy(doy, 12, 0, 0);
  }

  // ---------- reviews ----------
  function emitReviews() {
    // 20 placeholder rows, skew: loud on cancellations/delivery, one articulate outlier.
    const bodies = [
      { r: 1, b: 'Order cancelled by seller again, so frustrating.' },
      { r: 1, b: 'Paid delivery fee on a small order, not fair.' },
      { r: 2, b: 'Item was out of stock after I ordered.' },
      { r: 2, b: 'Cancellation happened twice this month.' },
      { r: 1, b: 'Delivery charge too high, please make it free.' },
      { r: 2, b: 'Refund for cancelled order was slow.' },
      { r: 3, b: 'App is okay but cancellations ruin it.' },
      { r: 1, b: 'Seller cancelled, no reason. Uninstalling soon.' },
      { r: 2, b: 'Too many stock issues, orders get cancelled.' },
      { r: 3, b: 'Delivery fee complaint, otherwise fine.' },
      { r: 4, b: 'Good products but sometimes cancelled.' },
      { r: 2, b: 'Cancelled order, waited days for refund.' },
      { r: 1, b: 'Delivery fee on every order adds up.' },
      { r: 3, b: 'Average experience, cancellation once.' },
      { r: 2, b: 'Stock not accurate, got cancelled.' },
      { r: 5, b: 'Fast delivery when it works, happy overall.' },
      { r: 4, b: 'Decent app, prices are reasonable.' },
      { r: 2, b: 'Another cancellation, fix inventory.' },
      { r: 1, b: 'Delivery charge should be waived above 500.' },
      { r: 5, b: 'The catalog is broad and the checkout is quick. My only issue is that a few sellers cancel for stock, and the flat delivery fee stings on small baskets; predictable delivery windows and clearer stock would make this a daily habit for me.' }
    ];
    for (let i = 0; i < C.APP_REVIEWS; i++) {
      const rv = bodies[i];
      const doy = rng.int(C.MONTHS.m6.firstDoy, C.MONTHS.m6.lastDoy);
      stmt.review.run(pickRepeatBuyer(), rv.r, rv.b, U.randomTsInDoy(doy, rng), i === 19 ? JSON.stringify({ outlier: 1 }) : null); txTick();
    }
  }

  // ---------- July in-flight demo orders ----------
  function emitJulyInflight() {
    // 4 orders in states placed / seller_accepted / handed_over / assigned, on demo seller.
    // July timestamps (< FROZEN_NOW), excluded from every June/pre-July verification.
    const states = ['placed', 'seller_accepted', 'handed_over', 'assigned'];
    const featured = C.FEATURED[0];
    for (let s = 0; s < states.length; s++) {
      oid += 1;
      const doy = rng.int(199, 204); // Jul 18-23, before FROZEN_NOW Jul 25
      const placedAt = U.randomTsInDoy(doy, rng);
      const item = featured.price;
      stmt.order.run(oid, pickRepeatBuyer(), C.DEMO.sellerId, placedAt, 0, 'cod', states[s], item, 60, 0, null, null, null, JSON.stringify({ demo: 1, inflight: 1 })); txTick();
      stmt.item.run(oid, featured.id, 1, item); txTick();
      stmt.payment.run(oid, 'cod', 'pending', item + 60, null); txTick();
      if (states[s] === 'assigned') {
        stmt.delivery.run(oid, C.DEMO.riderId, 1, placedAt, null, null, null, 60); txTick();
      }
    }
    // Two more in-flight orders placed by the DEMO buyer (999001) on the demo seller,
    // so the demo buyer's own Orders tab is not empty on a fresh reset. One is with
    // the demo rider (999003); the other rides with a generic active agent so the
    // rider demo queue is not crowded. July timestamps, excluded from V57.
    const otherAgent = activeAgents.find((a) => a !== C.DEMO.riderId);
    const buyerInflight = [
      { status: 'assigned', featured: C.FEATURED[1], agent: C.DEMO.riderId },   // featured id 2
      { status: 'picked_up', featured: C.FEATURED[2], agent: otherAgent }        // featured id 3
    ];
    for (const b of buyerInflight) {
      oid += 1;
      const doy = rng.int(201, 203); // Jul 20-22, before FROZEN_NOW Jul 25
      const placedAt = U.randomTsInDoy(doy, rng);
      const item = b.featured.price;
      stmt.order.run(oid, C.DEMO.buyerId, C.DEMO.sellerId, placedAt, 0, 'cod', b.status, item, 60, 0, null, null, null, JSON.stringify({ demo: 1, inflight: 1 })); txTick();
      stmt.item.run(oid, b.featured.id, 1, item); txTick();
      stmt.payment.run(oid, 'cod', 'pending', item + 60, null); txTick();
      stmt.delivery.run(oid, b.agent, 1, placedAt, null, null, null, 60); txTick();
    }
  }
}

main();
