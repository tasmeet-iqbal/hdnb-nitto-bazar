'use strict';
// Shared helpers for the C1 Playwright suite. Plain Node, no framework.
// No em or en dashes, no emojis (build_contract.md hard bans apply to this
// file too).

const DEMO = { buyer: 999001, seller: 999002, rider: 999003 };
// Product id 1 ("Wireless Earbuds") is featured (ids 1-16, docs/featured.md)
// and belongs to the demo seller (999002), which is what lets the same
// buyer -> seller -> ops -> rider chain use one fixed order in every test.
const FEATURED_PRODUCT_ID = 1;

// Every page load in this suite carries ?nomotion=1 (work order requirement).
// Adds it to whatever query string a caller already built.
function withNoMotion(pathAndQuery) {
  const qIndex = pathAndQuery.indexOf('?');
  const p = qIndex === -1 ? pathAndQuery : pathAndQuery.slice(0, qIndex);
  const query = qIndex === -1 ? '' : pathAndQuery.slice(qIndex + 1);
  const params = new URLSearchParams(query);
  params.set('nomotion', '1');
  return p + '?' + params.toString();
}

// Matches "#<id>" in page text but not "#<id-with-more-digits>", so order
// #12's marker does not accidentally match text containing order #123.
function orderMarker(orderId) {
  return new RegExp('#' + orderId + '(?!\\d)');
}

async function setPersona(request, persona) {
  const res = await request.post('/api/session', { data: { persona } });
  if (!res.ok()) {
    throw new Error('POST /api/session (' + persona + ') failed: ' + res.status());
  }
  return res;
}

// Places one demo order as the fixed demo buyer, via the API only (no
// browser). Returns the server's order row (orderDetail().order shape).
async function createDemoOrderViaApi(request, opts) {
  opts = opts || {};
  await setPersona(request, 'buyer');
  const res = await request.post('/api/orders', {
    data: {
      items: [{ product_id: opts.productId || FEATURED_PRODUCT_ID, qty: opts.qty || 1 }],
      payment_method: opts.paymentMethod || 'cod',
      address: { name: 'Demo Buyer', phone: '01712345678', area: 'Dhanmondi', street: 'Road 5, House 12', city: 'Dhaka', postcode: '1209' }
    }
  });
  if (res.status() !== 201) {
    throw new Error('POST /api/orders failed: ' + res.status() + ' ' + (await res.text()));
  }
  const body = await res.json();
  return body.order;
}

// Runs one order through the full lifecycle (placed to delivered) purely
// through the API, switching the session cookie to each fixed demo persona
// in turn. Used by post-demo-verify.spec so that spec proves the
// demo-cannot-contaminate-figures property on its own, without depending on
// happy-path.spec having already run first in this worker.
//
// Assigns straight to the demo rider by id. Going through the ops agent
// picker UI cannot reach the demo rider in Dhaka: see Bug 1 in the final
// report (GET /api/ops/agents caps at 200 rows ordered by id ascending, and
// Dhaka has 650 active agents, all with lower ids than the demo rider's
// 999003). The assign endpoint itself has no such limit or city check.
async function runFullOrderLifecycleViaApi(request) {
  const order = await createDemoOrderViaApi(request);
  const orderId = order.id;

  await setPersona(request, 'seller');
  let res = await request.post('/api/seller/orders/' + orderId + '/accept', { data: {} });
  if (!res.ok()) throw new Error('seller accept failed: ' + res.status());
  res = await request.post('/api/seller/orders/' + orderId + '/handover', { data: {} });
  if (!res.ok()) throw new Error('seller handover failed: ' + res.status());

  await setPersona(request, 'ops');
  res = await request.post('/api/ops/orders/' + orderId + '/assign', { data: { agent_id: DEMO.rider } });
  if (!res.ok()) throw new Error('ops assign failed: ' + res.status());

  await setPersona(request, 'rider');
  res = await request.get('/api/rider/deliveries?active=1');
  if (!res.ok()) throw new Error('rider deliveries fetch failed: ' + res.status());
  const deliveries = (await res.json()).deliveries || [];
  const delivery = deliveries.find(function (d) { return d.order_id === orderId; });
  if (!delivery) throw new Error('rider could not see a delivery for order ' + orderId);
  res = await request.post('/api/rider/deliveries/' + delivery.delivery_id + '/pickup', { data: {} });
  if (!res.ok()) throw new Error('rider pickup failed: ' + res.status());
  res = await request.post('/api/rider/deliveries/' + delivery.delivery_id + '/deliver', { data: {} });
  if (!res.ok()) throw new Error('rider deliver failed: ' + res.status());

  return { orderId: orderId, itemTotal: order.item_total };
}

module.exports = {
  DEMO,
  FEATURED_PRODUCT_ID,
  withNoMotion,
  orderMarker,
  setPersona,
  createDemoOrderViaApi,
  runFullOrderLifecycleViaApi
};
