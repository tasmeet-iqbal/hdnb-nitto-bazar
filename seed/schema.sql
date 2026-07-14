-- Nitto Bazar schema (spec section 8). SQLite dialect.
-- Money is INTEGER BDT. Timestamps are TEXT ISO 'YYYY-MM-DD HH:MM:SS'.
-- jsonb columns from the spec are TEXT holding a JSON string (named meta).
-- Column names match the spec exactly. Two additions per featured.md:
-- products.image and products.name_bn.

DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS deliveries;
DROP TABLE IF EXISTS seller_payouts;
DROP TABLE IF EXISTS support_tickets;
DROP TABLE IF EXISTS app_reviews;
DROP TABLE IF EXISTS events;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS delivery_agents;
DROP TABLE IF EXISTS sellers;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS campaigns;
DROP TABLE IF EXISTS corporate_partners;

CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  city TEXT,
  postcode TEXT,
  acquisition_source TEXT,
  campaign_id INTEGER,
  first_order_at TEXT,
  corporate_partner_id INTEGER
);

CREATE TABLE sellers (
  id INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT,
  city TEXT,
  sku_count INTEGER NOT NULL,
  rating REAL,
  payout_cycle_days INTEGER,
  churned_at TEXT
);

CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  seller_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  name_bn TEXT,
  category TEXT,
  price INTEGER NOT NULL,
  stock_qty INTEGER NOT NULL,
  stock_last_updated_at TEXT,
  image TEXT
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  seller_id INTEGER NOT NULL,
  placed_at TEXT NOT NULL,
  is_first_order INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL,
  status TEXT NOT NULL,
  item_total INTEGER NOT NULL,
  delivery_fee INTEGER NOT NULL DEFAULT 60,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  promo_code TEXT,
  cancelled_by TEXT,
  cancellation_reason TEXT,
  meta TEXT
);

CREATE TABLE order_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  qty INTEGER NOT NULL,
  unit_price INTEGER NOT NULL
);

CREATE TABLE payments (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL,
  method TEXT NOT NULL,
  status TEXT NOT NULL,
  amount INTEGER NOT NULL,
  collected_at TEXT
);

CREATE TABLE deliveries (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL,
  agent_id INTEGER,
  attempt_no INTEGER NOT NULL,
  assigned_at TEXT,
  attempted_at TEXT,
  outcome TEXT,
  failure_reason TEXT,
  cost INTEGER NOT NULL DEFAULT 60
);

CREATE TABLE delivery_agents (
  id INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL,
  name TEXT NOT NULL,
  city TEXT,
  onboarded_via TEXT,
  onboarding_days INTEGER,
  status TEXT NOT NULL
);

CREATE TABLE seller_payouts (
  id INTEGER PRIMARY KEY,
  seller_id INTEGER NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  gross_amount INTEGER NOT NULL DEFAULT 0,
  commission INTEGER NOT NULL DEFAULT 0,
  deductions INTEGER NOT NULL DEFAULT 0,
  net_amount INTEGER NOT NULL DEFAULT 0,
  requested_at TEXT,
  settled_at TEXT,
  settlement_days INTEGER,
  reconciliation_type TEXT
);

CREATE TABLE events (
  id INTEGER PRIMARY KEY,
  user_id INTEGER,
  session_id TEXT NOT NULL,
  name TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  meta TEXT
);

CREATE TABLE support_tickets (
  id INTEGER PRIMARY KEY,
  user_id INTEGER,
  seller_id INTEGER,
  order_id INTEGER,
  category TEXT NOT NULL,
  body TEXT,
  created_at TEXT NOT NULL,
  handle_time_minutes INTEGER,
  tabs_opened INTEGER,
  meta TEXT
);

CREATE TABLE app_reviews (
  id INTEGER PRIMARY KEY,
  user_id INTEGER,
  rating INTEGER NOT NULL,
  body TEXT,
  posted_at TEXT NOT NULL,
  meta TEXT
);

CREATE TABLE campaigns (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  channel TEXT,
  promo_code TEXT,
  spend INTEGER NOT NULL DEFAULT 0,
  started_at TEXT,
  ended_at TEXT
);

CREATE TABLE corporate_partners (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  employee_count INTEGER NOT NULL,
  discount_pct INTEGER NOT NULL,
  discount_cap INTEGER NOT NULL,
  signed_at TEXT
);
