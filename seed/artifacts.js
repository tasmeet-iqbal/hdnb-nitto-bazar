'use strict';
// Nitto Bazar artifact integration (work order B7).
//
// A1's seed.js already inserts the correct ROWS for the 25 verbatim June
// support tickets and the 20 app reviews: right ids, right categories, right
// dates, right handle_time/tabs_opened sums, right meta flags. This script
// does not touch any of that. It only REPLACES the placeholder body text (and,
// for reviews, the placeholder rating) of those exact existing rows, by id,
// with the final hand-written artifact texts. No row is inserted or deleted,
// no category/date/meta/count changes: every V01-V60 figure is untouched.
//
// This file does not require or modify seed.js. It is a standalone
// post-seed step, run directly against an already-built database file with
// node:sqlite (same driver seed.js and verify.js use).
//
// Usage:
//   node seed/artifacts.js                          (updates data/live.db and data/seed.pristine.db)
//   node seed/artifacts.js path/to/one.db            (updates just that file)
//   node seed/artifacts.js path/to/a.db path/to/b.db (updates each listed file)
//
// Safe to re-run: every statement is an UPDATE keyed on an exact id, and each
// update first asserts the row's current category (tickets) so a mismatch
// against a differently-seeded database fails loudly instead of silently
// mislabeling a ticket.

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DEFAULT_TARGETS = [
  path.join(DATA_DIR, 'live.db'),
  path.join(DATA_DIR, 'seed.pristine.db')
];

// ---------------------------------------------------------------------------
// 25 verbatim June support tickets. id and category must match the rows
// seed.js already wrote (meta IS NOT NULL, June, category in
// {cancellation_complaint, delivery_fee_complaint}: seed.js's own verbatim
// slot selection restricts the hand-written set to those two categories, see
// seed/seed.js emitTickets(). order_id is cited verbatim in a few bodies for
// realism; it is not modified here, only read back for the sanity check.
// ---------------------------------------------------------------------------
const TICKETS = [
  { id: 68964, category: 'delivery_fee_complaint',
    body: 'WHY DO I HAVE TO PAY 60 TAKA DELIVERY EVERY TIME. ORDER #204296 WAS ONLY 340 TAKA AND THE FEE IS NEARLY 20 PERCENT OF THAT. OTHER APPS WAIVE IT ABOVE A CERTAIN AMOUNT, THIS ONE NEVER DOES. FIX YOUR PRICING.' },
  { id: 69022, category: 'cancellation_complaint',
    body: 'Order #173816 cancelled again by the seller, item unavailable. This is the third time this month it has happened to me. I check stock before ordering, so why does it still say cancelled after.' },
  { id: 69199, category: 'cancellation_complaint',
    body: 'seller cancelled my order #173201 saying no stock, but the listing still shows it available right now. someone please check the seller inventory.' },
  { id: 69242, category: 'cancellation_complaint',
    body: 'My order 188598 got cancelled by the shop with zero explanation. No call, no message, just cancelled status one morning. I had to reorder from somewhere else and pay again.' },
  { id: 70704, category: 'cancellation_complaint',
    body: 'Cancelled, item unavailable, order #190387. I paid prepaid for this. It has been four days and no refund yet. Please process it, I need the money back for rent.' },
  { id: 74413, category: 'cancellation_complaint',
    body: 'Placed order 183521 last week. Seller cancelled two days later. Now the same product is listed at a higher price under a different seller. Feels like bait and switch honestly.' },
  { id: 75646, category: 'cancellation_complaint',
    body: 'Order #186424 cancelled by shop, said out of stock. I needed this for Eid and now it is too late to get it anywhere else. Very disappointed, this was important.' },
  { id: 75717, category: 'cancellation_complaint',
    body: 'For order 176516, the seller cancelled without giving a reason in the app. Could someone tell me what actually happened. I would like to understand before I order from this seller again.' },
  { id: 75945, category: 'cancellation_complaint',
    body: 'cancelled again. order #194639. same seller as last time too. i think they list items they dont actually have. can support please flag this seller for review.' },
  { id: 77083, category: 'delivery_fee_complaint',
    body: 'I got a cancellation text for order 168152 but the app still shows it as placed. Also still charged the delivery fee on the receipt even though nothing was delivered. Please correct both.' },
  { id: 77683, category: 'cancellation_complaint',
    body: 'Second cancellation this week, order 199014. Stock clearly not being kept up to date on your platform. I like the app otherwise but this is getting old fast.' },
  { id: 77819, category: 'cancellation_complaint',
    body: 'My order 184800 shows cancelled and I was also billed twice on my card for the delivery fee, please check the payment log and refund the extra charge.' },
  { id: 80956, category: 'delivery_fee_complaint',
    body: 'Requested return five days back for order 176844, still no update, and I was also charged 60 taka delivery on an order that never even arrived properly. This whole thing feels unfair to me.' },
  { id: 81539, category: 'delivery_fee_complaint',
    body: 'The ad said free delivery this week but I still paid 60 taka on order 169699. Please honor what you advertise or take the banner down.' },
  { id: 81672, category: 'cancellation_complaint',
    body: 'Seller said item not available for order 178889 after I had already paid online. I want a refund and some explanation for why it was listed as in stock in the first place.' },
  { id: 82526, category: 'delivery_fee_complaint',
    body: "Placed order 205654 three days ago, no rider assigned yet, and I'm still being asked to pay the delivery charge on my end. Where is my order and why the fee if it hasn't even moved." },
  { id: 82562, category: 'cancellation_complaint',
    body: 'Order 176252, cancelled by shop, and now I see the same item priced higher from another seller. Feels a bit like the price went up right after my order got dropped.' },
  { id: 82746, category: 'cancellation_complaint',
    body: "Delivery fee complaint aside, the bigger issue is order 183475 got cancelled from the seller side with no warning. 60 taka on a 350 taka order is already a lot, and then it doesn't even go through." },
  { id: 84597, category: 'delivery_fee_complaint',
    body: "Order 170580 got stuck, then cancelled from the seller's side. I want a callback from someone at support, not just an automated message. Also the delivery fee should be refunded since nothing was delivered." },
  { id: 85216, category: 'cancellation_complaint',
    body: 'Refund for my cancelled order 170046 still not received after one full week. I have called twice. Please just process it, I am not asking for anything extra, just my own money back.' },
  { id: 85743, category: 'delivery_fee_complaint',
    body: 'third cancelled order this month for me, this time order 164666, and every single time i still get charged something toward delivery even when it never leaves the shop. can someone actually look into this.' },
  { id: 85842, category: 'delivery_fee_complaint',
    body: 'Paid online for order 196094, then the seller cancelled it, and my money has not been returned. On top of that the delivery fee line item is still showing on my invoice, which makes no sense.' },
  { id: 87356, category: 'delivery_fee_complaint',
    body: 'Been ordering here for over a year now. Would be nice if the delivery charge was waived for regular customers like me instead of paying 60 taka every single time regardless of order size.' },
  { id: 87962, category: 'delivery_fee_complaint',
    body: 'I complained about a cancellation last month, order 174835 area, and nobody followed up. Now I am back with basically the same issue plus a delivery fee I do not think I should have paid. Please escalate this one properly.' },
  { id: 89331, category: 'cancellation_complaint',
    body: 'Shop cancelled order 192665, no stock again. This keeps happening with the same category of products. Please fix your inventory system, or at least stop showing items as available when they are clearly not.' }
];

// ---------------------------------------------------------------------------
// 20 app reviews. id order is fixed by seed.js insertion order; id 20 is the
// one meta = {"outlier":1} row (seed.js emitReviews(), i === 19) and must
// stay the long, articulate 2-star outlier described in the work order.
// Ratings are not asserted by any V-id in shared/verification-catalog.js, so
// they are free to change here along with the bodies.
// ---------------------------------------------------------------------------
const REVIEWS = [
  { id: 1, rating: 1, body: 'Cancelled again. Third time this month. Losing patience with this app.' },
  { id: 2, rating: 1, body: 'Paid delivery fee on a 300 taka order. Not fair at all.' },
  { id: 3, rating: 2, body: 'Item was out of stock right after I placed the order.' },
  { id: 4, rating: 2, body: 'Two cancellations in one month is too many for one app.' },
  { id: 5, rating: 1, body: 'Delivery charge on every order adds up fast. Please make it free above some amount.' },
  { id: 6, rating: 2, body: 'Refund for my cancelled order took almost a week.' },
  { id: 7, rating: 3, body: 'App works fine, cancellations are the only real problem.' },
  { id: 8, rating: 1, body: 'Seller cancelled with no reason given. Uninstalling after this.' },
  { id: 9, rating: 2, body: 'Too many stock issues lately, orders keep getting cancelled.' },
  { id: 10, rating: 3, body: 'Delivery fee is annoying but otherwise a decent app.' },
  { id: 11, rating: 4, body: 'Good selection of products, occasional cancellation though.' },
  { id: 12, rating: 2, body: 'Order cancelled, waited days for the refund to show up.' },
  { id: 13, rating: 1, body: 'Delivery fee on every single order really adds up over time.' },
  { id: 14, rating: 3, body: 'Average experience overall, had one cancellation so far.' },
  { id: 15, rating: 2, body: 'Stock info is not accurate, got cancelled because of it.' },
  { id: 16, rating: 4, body: 'Delivery is fast when the order actually goes through.' },
  { id: 17, rating: 4, body: 'Decent prices, checkout is quick and simple.' },
  { id: 18, rating: 2, body: 'Another cancellation this week. Please fix the inventory.' },
  { id: 19, rating: 1, body: 'Delivery charge should be waived on larger orders.' },
  { id: 20, rating: 2, body: 'Two stars, and I want to be fair about why. The catalog is genuinely good and checkout takes under a minute, which is more than I can say for the other apps I have tried. The problem is specific: sellers clearly do not update stock once an item runs low, so the app shows something as available right up until the order is already placed and paid for, and only then does it get cancelled. That is not a delivery problem or a support problem, it is an inventory problem sitting one layer back from where all these complaints keep landing. If a seller with a large catalog is not marking items out of stock in real time, no amount of apologizing after the fact fixes it. Fix the stock updates and most of the cancellation complaints on this page probably disappear on their own.' }
];

function applyTo(dbPath) {
  if (!fs.existsSync(dbPath)) {
    console.log(`skip (not found): ${dbPath}`);
    return;
  }
  const db = new DatabaseSync(dbPath);
  const getTicket = db.prepare('SELECT category, meta FROM support_tickets WHERE id = ?');
  const updTicket = db.prepare('UPDATE support_tickets SET body = ? WHERE id = ?');
  const getReview = db.prepare('SELECT meta FROM app_reviews WHERE id = ?');
  const updReview = db.prepare('UPDATE app_reviews SET rating = ?, body = ? WHERE id = ?');

  let tCount = 0;
  for (const t of TICKETS) {
    const row = getTicket.get(t.id);
    if (!row) throw new Error(`${dbPath}: support_tickets id ${t.id} not found, refusing to insert a new row`);
    if (row.category !== t.category) {
      throw new Error(`${dbPath}: support_tickets id ${t.id} category is ${row.category}, expected ${t.category}`);
    }
    if (row.meta === null) {
      throw new Error(`${dbPath}: support_tickets id ${t.id} has NULL meta, expected a verbatim marker (this row would not sort first in the ops console)`);
    }
    updTicket.run(t.body, t.id);
    tCount++;
  }

  let rCount = 0;
  for (const r of REVIEWS) {
    const row = getReview.get(r.id);
    if (!row) throw new Error(`${dbPath}: app_reviews id ${r.id} not found, refusing to insert a new row`);
    if (r.id === 20 && row.meta === null) {
      throw new Error(`${dbPath}: app_reviews id 20 has NULL meta, expected the outlier marker`);
    }
    updReview.run(r.rating, r.body, r.id);
    rCount++;
  }

  db.close();
  console.log(`${dbPath}: updated ${tCount} tickets, ${rCount} reviews`);
}

function main() {
  const args = process.argv.slice(2);
  const targets = args.length ? args.map((a) => path.resolve(a)) : DEFAULT_TARGETS;
  for (const t of targets) applyTo(t);
}

if (require.main === module) {
  main();
}

module.exports = { TICKETS, REVIEWS, applyTo };
