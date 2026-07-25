'use strict';
// Every count in this file is a hardcoded integer from docs/numbers.md.
// Percentages are asserted from counts, never used to compute counts.
// If a number here disagrees with anything else, numbers.md wins.

// SCALE divides every count table proportionally (escape hatch). Default 1.
const SCALE = Number(process.env.SEED_SCALE || 1);

// PRNG seed (numbers.md section 13). One global instance in seed.js.
const PRNG_SEED = 20260601;

// Clock (numbers.md section 1). Kept here so the seed never constructs a Date.
const FROZEN_NOW = '2026-07-25 10:00:00';
const ANALYSIS_MONTH = '2026-06';

// Month code -> day-of-year window for 2026 (not a leap year).
// Jan 1-31, Feb 32-59, Mar 60-90, Apr 91-120, May 121-151, Jun 152-181, Jul 182-212.
const MONTHS = Object.freeze({
  m1: { code: '2026-01', firstDoy: 1, lastDoy: 31 },
  m2: { code: '2026-02', firstDoy: 32, lastDoy: 59 },
  m3: { code: '2026-03', firstDoy: 60, lastDoy: 90 },
  m4: { code: '2026-04', firstDoy: 91, lastDoy: 120 },
  m5: { code: '2026-05', firstDoy: 121, lastDoy: 151 },
  m6: { code: '2026-06', firstDoy: 152, lastDoy: 181 }
});

// Section 2: monthly volumes.
const MONTHLY = Object.freeze({
  m1: { orders: 21900, cancels: 1100, tickets: 9636, activeSellers: 1100 },
  m2: { orders: 25800, cancels: 1350, tickets: 11352, activeSellers: 1420 },
  m3: { orders: 30500, cancels: 1700, tickets: 13420, activeSellers: 1780 },
  m4: { orders: 36000, cancels: 2400, tickets: 15840, activeSellers: 2180 },
  m5: { orders: 42400, cancels: 2900, tickets: 18656, activeSellers: 2600 },
  m6: { orders: 50000, cancels: 3400, tickets: 22000, activeSellers: 3000 }
});
const TOTAL_ORDERS = 206600;

// Section 3: June allocation matrix.
const JUNE = Object.freeze({
  orders: 50000,
  cancels: 3400,
  delivered: 46600,
  // Seller band: orders and cancels.
  sellerBand: {
    big: { orders: 15000, cancels: 2100 },   // >100 SKUs, 14.0%
    mid: { orders: 22500, cancels: 1150 },   // 20-100 SKUs, 5.1%
    small: { orders: 12500, cancels: 150 }   // <20 SKUs, 1.2%
  },
  // Value band, all orders.
  valueBand: { b1: 15000, b2: 16000, b3: 19000 },
  // Value band within the 3,400 cancels.
  cancelValueBand: { b1: 1020, b2: 1088, b3: 1292 },
  // Payment (independent of everything else).
  payment: { cod: 35000, prepaid: 15000 },
  // Buyer type (disjoint).
  buyerType: { campaignNew: 30000, corporateRepeat: 9200, otherRepeat: 10800 },
  // Promo applied (subset of eligible AND not cancelled).
  promoApplied: 1260,
  // Two-attempt deliveries (subset of the 46,600 delivered).
  twoAttempt: 7000
});

// Section 4: GMV strata (count and forced SUM(item_total)).
const STRATA = Object.freeze({
  b1_cancelled: { count: 1020, sum: 316200, lo: 120, hi: 399 },
  b1_delivered: { count: 13980, sum: 4333800, lo: 120, hi: 399 },
  b2_cancelled: { count: 1088, sum: 477360, lo: 400, hi: 499 },
  b2_delivered: { count: 14912, sum: 6542640, lo: 400, hi: 499 },
  b3_cancelled: { count: 1292, sum: 736440, lo: 500, hi: 1200 },
  b3_delivered: { count: 17708, sum: 10093560, lo: 500, hi: 1200 }
});
const JUNE_GMV = 22500000;
const JUNE_CANCELLED_GMV = 1530000;
const JUNE_DELIVERED_GMV = 20970000;
const JUNE_AOV = 450;

// Section 5: promo funnel (subset-chained).
const PROMO_FUNNEL = Object.freeze({
  checkout_viewed: 30000,
  promo_field_focused: 2700,
  promo_code_entered: 1890,
  promo_applied: 1260,
  promo_invalid_error: 630
});
const PROMO_CODE = 'NEWUSER50';
const PROMO_DISCOUNT = 50;
const CAMPAIGN_SPEND = 1200000;
const CAMPAIGN_COST_PER_REDEMPTION = 952; // round(1200000 / 1260)

// Section 6: June dashboard funnel (exact).
const DASH_FUNNEL = Object.freeze({
  checkout_viewed: 58800,
  address_entered: 54200,
  payment_selected: 51900,
  order_placed: 50000
});
// Abandonment sessions (non-campaign) that produce the funnel drop-off.
const ABANDON = Object.freeze({
  checkout_viewed: 8800, // 58800 - 50000
  address_entered: 4200, // 54200 - 50000
  payment_selected: 1900 // 51900 - 50000
});

// Section 7: payouts and churn.
const PAYOUTS = Object.freeze({
  m6: {
    activeRows: 3000,
    sumSettlement: 15600,       // avg 5.2
    over4Count: 1890,           // settlement_days >= 5
    over4Sum: 11900,            // values {5,6,7,8}
    le4Count: 1110,             // settlement_days <= 4
    le4Sum: 3700,               // values {2,3,4}
    auto: 2700,                 // 90%
    exception: 300              // 10%
  },
  m1: { activeRows: 1100, sumSettlement: 3410 }, // avg 3.1
  // m2-m5 averages are trend-only (no exact assertion).
  trendAvg: { m2: 3.5, m3: 3.9, m4: 4.3, m5: 4.8 }
});
// June churn (the only two figures asserted with tolerance).
const CHURN_JUNE = Object.freeze({
  slowCohortChurned: 233,  // from the >4d cohort
  slowCohortTotal: 2123,   // 1890 active + 233 churned -> 11.0%
  fastCohortChurned: 34,   // from the <=4d cohort
  fastCohortTotal: 1144    // 1110 active + 34 churned -> 3.0%
});

// Section 7 seller structure.
const SELLERS = Object.freeze({
  activeTotal: 3000,
  big: { count: 250, avgSku: 240, sumSku: 60000 }, // AVG(sku_count) = 240.0 exact
  mid: { count: 1250 },  // 20-100 SKUs
  small: { count: 1500 } // <20 SKUs
});
// Seller lifecycle: created and churned per month to hit month-end active counts.
// Created before Feb = 1100 exactly (V35). June active (churned_at NULL) = 3000 (V34).
// Churned in June = 267 (233 slow + 34 fast).
const SELLER_LIFECYCLE = Object.freeze({
  created: { m1: 1100, m2: 420, m3: 480, m4: 550, m5: 583, m6: 667 },
  churned: { m1: 0, m2: 100, m3: 120, m4: 150, m5: 163, m6: 267 }
});
// V22 numerator budget: 1030 generic big-seller products sampled fresh, plus the
// demo seller's 4 fresh bulk products (DEMO_FRESH_BULK) plus its 16 fresh featured
// products = 1050. 1050 / 250 = 4.2 SKUs per week. Divisor stays a hardcoded 250.
const BIG_SELLER_RECENT_STOCK = 1030;
const DEMO_FRESH_BULK = 4;

// Section 9: corporate partnership.
const CORPORATE = Object.freeze({
  employeeCount: 25000,
  activeBuyers: 7750,        // 31.0%
  inactiveBuyers: 17250,
  juneOrders: 9200,          // 1450 x 2 + 6300 x 1
  twoOrderUsers: 1450,
  oneOrderUsers: 6300,
  postcodes: ['1212', '1213', '1230'],
  discountPct: 15,
  discountCap: 100
});

// Section 8: April reorder cohorts.
const REORDER = Object.freeze({
  treatment: { total: 2400, reordered: 984, embargoed: 1416 }, // 41.0%
  baseline: {
    distinct: 30000,
    autoReorderers: 3600,      // 2 April orders within 30 days
    singles: 26400,
    singleReordered: 18000,    // follow-up 5-29 days later
    singleEmbargoed: 8400,     // no May order
    reorderNumerator: 21600    // (3600 + 18000) -> 72.0%
  }
});

// Section 10: deliveries.
const DELIVERY = Object.freeze({
  juneTwoAttempt: 7000,
  attemptCost: 60,
  juneRedeliveryCost: 420000, // 7000 x 60
  // Earlier-month two-attempt share (trend only, not asserted).
  trendShare: { m1: 0.10, m2: 0.11, m3: 0.12, m4: 0.12, m5: 0.13 }
});

// Section 12: delivery agents.
const AGENTS = Object.freeze({
  active: 1200,
  juneFieldOffice: 450, // created June, onboarded_via field_office
  inactive: 90,
  onboardingDaysLo: 5,
  onboardingDaysHi: 12
});

// Section 11: June tickets.
const TICKETS_JUNE = Object.freeze({
  total: 22000,
  categories: {
    where_is_my_order: 6820,
    billing_dispute: 5940,
    return_refund: 4840,
    cancellation_complaint: 2400,
    delivery_fee_complaint: 1500,
    other: 500
  },
  sumHandleTime: 165000, // avg 7.5, integers 3-15
  sumTabsOpened: 92400,  // avg 4.2, integers 2-8
  handleLo: 3, handleHi: 15,
  tabsLo: 2, tabsHi: 8,
  verbatim: 25 // hand-written June rows, skewed to cancellation/delivery fee
});
const TICKET_PER_ORDER = 0.44; // earlier months

const APP_REVIEWS = 20;

// Cities, Dhaka-weighted (~55/15/10/10/10).
const CITIES = Object.freeze([
  { name: 'Dhaka', weight: 55 },
  { name: 'Chattogram', weight: 15 },
  { name: 'Sylhet', weight: 10 },
  { name: 'Khulna', weight: 10 },
  { name: 'Rajshahi', weight: 10 }
]);

const PRODUCT_CATEGORIES = Object.freeze([
  'Electronics', 'Fashion', 'Home & Kitchen', 'Grocery',
  'Beauty', 'Kids', 'Sports', 'Books'
]);

// Featured manifest (featured.md): product ids 1-16.
const FEATURED = Object.freeze([
  { id: 1, name: 'Wireless Earbuds', name_bn: 'ওয়্যারলেস ইয়ারবাড', category: 'Electronics', price: 1190 },
  { id: 2, name: 'Cotton Panjabi', name_bn: 'সুতি পাঞ্জাবি', category: 'Fashion', price: 850 },
  { id: 3, name: 'Non-stick Frying Pan', name_bn: 'নন-স্টিক ফ্রাইং প্যান', category: 'Home & Kitchen', price: 690 },
  { id: 4, name: 'Premium Chinigura Rice 5kg', name_bn: 'চিনিগুড়া চাল ৫ কেজি', category: 'Grocery', price: 675 },
  { id: 5, name: 'Power Bank 10000mAh', name_bn: 'পাওয়ার ব্যাংক', category: 'Electronics', price: 1450 },
  { id: 6, name: 'Jamdani Saree', name_bn: 'জামদানি শাড়ি', category: 'Fashion', price: 2400 },
  { id: 7, name: 'LED Desk Lamp', name_bn: 'এলইডি ডেস্ক ল্যাম্প', category: 'Home & Kitchen', price: 520 },
  { id: 8, name: 'Organic Honey 500g', name_bn: 'খাঁটি মধু ৫০০ গ্রাম', category: 'Grocery', price: 480 },
  { id: 9, name: 'Bluetooth Speaker', name_bn: 'ব্লুটুথ স্পিকার', category: 'Electronics', price: 980 },
  { id: 10, name: 'Sneakers', name_bn: 'স্নিকার্স', category: 'Fashion', price: 1250 },
  { id: 11, name: 'Bed Sheet Set', name_bn: 'বেডশিট সেট', category: 'Home & Kitchen', price: 890 },
  { id: 12, name: 'Ghee 400g', name_bn: 'গাওয়া ঘি ৪০০ গ্রাম', category: 'Grocery', price: 640 },
  { id: 13, name: 'Smart Watch', name_bn: 'স্মার্ট ওয়াচ', category: 'Electronics', price: 1890 },
  { id: 14, name: 'Ladies Kurti', name_bn: 'লেডিস কুর্তি', category: 'Fashion', price: 560 },
  { id: 15, name: 'Steel Water Bottle', name_bn: 'স্টিলের পানির বোতল', category: 'Home & Kitchen', price: 350 },
  { id: 16, name: 'Premium Tea 400g', name_bn: 'প্রিমিয়াম চা ৪০০ গ্রাম', category: 'Grocery', price: 320 }
]);

// Demo personas (fixed ids).
const DEMO = Object.freeze({
  buyerId: 999001,
  sellerId: 999002,
  riderId: 999003,
  buyerPostcode: '1207'
});

// Curated bulk-catalog pool for the demo seller (999002), on top of the 16 featured
// rows. Ordered so index j carries PRODUCT_CATEGORIES[j % 8]: cycling this 40-entry
// pool across the 224 bulk products spreads them evenly over all 8 categories (28
// each). name_bn is present on a good share; ASCII and Bengali text only.
const DEMO_BULK_NAMES = Object.freeze([
  { name: 'USB Charging Cable', name_bn: null, category: 'Electronics', price: 120 },
  { name: "Men's Cotton T-Shirt", name_bn: 'সুতি টি-শার্ট', category: 'Fashion', price: 320 },
  { name: 'Stainless Steel Karai', name_bn: 'স্টিলের কড়াই', category: 'Home & Kitchen', price: 650 },
  { name: 'Miniket Rice 5kg', name_bn: 'মিনিকেট চাল ৫ কেজি', category: 'Grocery', price: 380 },
  { name: 'Herbal Face Wash', name_bn: 'হারবাল ফেস ওয়াশ', category: 'Beauty', price: 160 },
  { name: 'Baby Diaper Pack', name_bn: 'বেবি ডায়াপার', category: 'Kids', price: 550 },
  { name: 'Leather Football', name_bn: 'ফুটবল', category: 'Sports', price: 480 },
  { name: 'Bengali Novel', name_bn: 'বাংলা উপন্যাস', category: 'Books', price: 250 },
  { name: 'Mobile Phone Case', name_bn: 'মোবাইল ফোন কেস', category: 'Electronics', price: 250 },
  { name: "Women's Scarf", name_bn: 'ওড়না', category: 'Fashion', price: 180 },
  { name: 'Plastic Storage Box', name_bn: null, category: 'Home & Kitchen', price: 150 },
  { name: 'Soybean Oil 1L', name_bn: 'সয়াবিন তেল ১ লিটার', category: 'Grocery', price: 175 },
  { name: 'Coconut Hair Oil', name_bn: 'নারিকেল তেল', category: 'Beauty', price: 140 },
  { name: 'Feeding Bottle', name_bn: 'ফিডিং বোতল', category: 'Kids', price: 180 },
  { name: 'Cricket Tennis Ball', name_bn: null, category: 'Sports', price: 90 },
  { name: 'English Grammar Guide', name_bn: null, category: 'Books', price: 320 },
  { name: 'Earphone with Mic', name_bn: null, category: 'Electronics', price: 180 },
  { name: 'Leather Belt', name_bn: 'চামড়ার বেল্ট', category: 'Fashion', price: 240 },
  { name: 'Ceramic Dinner Plate', name_bn: 'সিরামিক প্লেট', category: 'Home & Kitchen', price: 130 },
  { name: 'Red Lentil 1kg', name_bn: 'মসুর ডাল ১ কেজি', category: 'Grocery', price: 130 },
  { name: 'Body Lotion 200ml', name_bn: null, category: 'Beauty', price: 220 },
  { name: 'Kids Coloring Book', name_bn: null, category: 'Kids', price: 120 },
  { name: 'Skipping Rope', name_bn: null, category: 'Sports', price: 130 },
  { name: 'Children Story Book', name_bn: 'গল্পের বই', category: 'Books', price: 180 },
  { name: 'Extension Socket', name_bn: null, category: 'Electronics', price: 350 },
  { name: 'Kids Pajama Set', name_bn: null, category: 'Fashion', price: 380 },
  { name: 'Pressure Cooker 3L', name_bn: 'প্রেসার কুকার ৩ লিটার', category: 'Home & Kitchen', price: 1250 },
  { name: 'Sugar 1kg', name_bn: 'চিনি ১ কেজি', category: 'Grocery', price: 120 },
  { name: 'Beauty Soap Pack', name_bn: 'সৌন্দর্য সাবান', category: 'Beauty', price: 110 },
  { name: 'Soft Teddy Bear', name_bn: null, category: 'Kids', price: 350 },
  { name: 'Badminton Racket', name_bn: null, category: 'Sports', price: 850 },
  { name: 'Notebook 200 Pages', name_bn: null, category: 'Books', price: 95 },
  { name: 'LED Bulb 9W', name_bn: 'এলইডি বাল্ব ৯ ওয়াট', category: 'Electronics', price: 90 },
  { name: 'Cotton Lungi', name_bn: 'সুতি লুঙ্গি', category: 'Fashion', price: 260 },
  { name: 'Kitchen Knife Set', name_bn: null, category: 'Home & Kitchen', price: 420 },
  { name: 'Turmeric Powder 200g', name_bn: 'হলুদ গুঁড়া ২০০ গ্রাম', category: 'Grocery', price: 95 },
  { name: 'Toothpaste 140g', name_bn: null, category: 'Beauty', price: 95 },
  { name: 'Building Blocks Set', name_bn: null, category: 'Kids', price: 280 },
  { name: 'Yoga Mat', name_bn: null, category: 'Sports', price: 130 },
  { name: 'Ballpoint Pen Pack', name_bn: null, category: 'Books', price: 85 }
]);

// General buyer pool size (not asserted; total users land ~175k).
const GENERAL_BUYERS = 120000;

// Campaign ids (we control insertion order; NEWUSER50 is id 1).
const CAMPAIGN_ID_NEWUSER50 = 1;
const CORPORATE_PARTNER_ID = 1;

// Scale helper: floor(n / SCALE) for the escape hatch. With SCALE=1 this is identity.
function scaled(n) {
  return SCALE === 1 ? n : Math.max(0, Math.round(n / SCALE));
}

module.exports = {
  SCALE, PRNG_SEED, FROZEN_NOW, ANALYSIS_MONTH, MONTHS, MONTHLY, TOTAL_ORDERS,
  JUNE, STRATA, JUNE_GMV, JUNE_CANCELLED_GMV, JUNE_DELIVERED_GMV, JUNE_AOV,
  PROMO_FUNNEL, PROMO_CODE, PROMO_DISCOUNT, CAMPAIGN_SPEND, CAMPAIGN_COST_PER_REDEMPTION,
  DASH_FUNNEL, ABANDON, PAYOUTS, CHURN_JUNE, SELLERS, SELLER_LIFECYCLE,
  BIG_SELLER_RECENT_STOCK, DEMO_FRESH_BULK, CORPORATE, REORDER, DELIVERY, AGENTS,
  TICKETS_JUNE, TICKET_PER_ORDER, APP_REVIEWS, CITIES, PRODUCT_CATEGORIES,
  FEATURED, DEMO, DEMO_BULK_NAMES, GENERAL_BUYERS, CAMPAIGN_ID_NEWUSER50, CORPORATE_PARTNER_ID, scaled
};
