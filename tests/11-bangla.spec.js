'use strict';
// bangla.spec: Bangla display across the buyer and rider apps. Covers the
// login screen copy, the Noto Sans Bengali web font actually loading, a
// product title carrying name_bn from the DB, the buyer product page stock
// line, the rider onboarding heading (no login needed), the rider delivery
// action buttons (pikup then deliver, in Bangla), and two content-quality
// guards: no stray em or en dash, and no tofu (U+FFFD replacement char) in
// rendered Bangla text.
//
// Starts with a reset (request context) so earlier specs cannot leave stray
// orders behind. Only the delivery-actions test mutates server data (it
// creates and advances one order), so only that test resets again at the end.

const { test, expect } = require('@playwright/test');
const {
  withNoMotion,
  DEMO,
  FEATURED_PRODUCT_ID,
  orderMarker,
  setPersona,
  createDemoOrderViaApi
} = require('./helpers');

const DASH_RE = /[\u2013\u2014]/; // U+2013 and U+2014 are banned in rendered text
const BENGALI_RE = /[ঀ-৿]/;
const TOFU_RE = /�/;

function trackCleanliness(page) {
  const consoleErrors = [];
  page.on('console', function (msg) {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  return consoleErrors;
}

async function bodyInnerText(page) {
  return page.evaluate(function () { return document.body.innerText; });
}

test.describe('bangla: buyer and rider apps render Bangla correctly', () => {
  test('setup: reset to a pristine snapshot before the Bangla checks', async ({ request }) => {
    const res = await request.post('/api/admin/reset');
    expect(res.status()).toBe(200);
  });

  test('buyer login screen shows the Bangla enter button label', async ({ page }) => {
    const consoleErrors = trackCleanliness(page);
    await page.goto(withNoMotion('/buyer/index.html'));
    const enterBtn = page.getByTestId('login-enter');
    await enterBtn.waitFor({ state: 'visible' });
    await expect(enterBtn).toContainText('লগ ইন করুন');
    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
  });

  test('buyer app actually loads the Noto Sans Bengali font', async ({ page }) => {
    const consoleErrors = trackCleanliness(page);
    await page.goto(withNoMotion('/buyer/index.html'));
    await page.getByTestId('login-enter').waitFor({ state: 'visible' });
    const loaded = await page.evaluate(async function () {
      await document.fonts.ready;
      return document.fonts.check('16px "Noto Sans Bengali"');
    });
    expect(loaded).toBe(true);
    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
  });

  test('buyer home renders at least one Bengali product title (name_bn from the DB)', async ({ page }) => {
    const consoleErrors = trackCleanliness(page);
    await page.goto(withNoMotion('/buyer/index.html'));
    await page.getByTestId('login-enter').click();

    const card = page.getByTestId('buyer-product-card-' + FEATURED_PRODUCT_ID);
    await card.waitFor({ state: 'visible' });

    const titles = await page.locator('.bx-pname-bn').allTextContents();
    const hasBengaliTitle = titles.some(function (t) { return BENGALI_RE.test(t); });
    expect(hasBengaliTitle, 'product titles seen: ' + titles.join(' | ')).toBe(true);
    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
  });

  test('buyer product page shows the in-stock Bangla line for the featured product', async ({ page }) => {
    const consoleErrors = trackCleanliness(page);
    await page.goto(withNoMotion('/buyer/index.html?screen=product&id=' + FEATURED_PRODUCT_ID));
    await page.getByTestId('login-enter').click();

    const addToCart = page.getByTestId('buyer-add-to-cart');
    await addToCart.waitFor({ state: 'visible' });
    await expect(page.locator('.bx-stockline')).toContainText('স্টকে আছে');
    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
  });

  test('rider onboarding heading shows the Bangla registration title (no login required)', async ({ page }) => {
    const consoleErrors = trackCleanliness(page);
    await page.goto(withNoMotion('/rider/index.html?screen=onboarding'));
    await page.getByTestId('rider-onboarding-next').waitFor({ state: 'visible' });
    await expect(page.locator('.rd-hd-title')).toContainText('নতুন রাইডার নিবন্ধন');
    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
  });

  test('rider delivery card shows pickup then deliver in Bangla', async ({ page, request }) => {
    // Buyer creates, seller accepts and hands over, ops assigns straight to the
    // demo rider by id (the persona-cookie pattern from helpers.js). All via
    // the standalone request context; the DB state this produces does not
    // depend on which context created it.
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

    const consoleErrors = trackCleanliness(page);

    await page.goto(withNoMotion('/rider/index.html'));
    await page.getByTestId('login-enter').click();

    const card = page.locator('[data-testid^="rider-delivery-card-"]').filter({ hasText: orderMarker(orderId) });
    await card.waitFor({ state: 'visible' });
    await expect(card).toContainText('পিকআপ করেছি');

    const pickupBtn = card.locator('[data-testid^="rider-pickup-"]');
    const pickupTestid = await pickupBtn.getAttribute('data-testid');
    const deliveryId = pickupTestid.replace('rider-pickup-', '');

    const [pickupRes] = await Promise.all([
      page.waitForResponse('**/api/rider/deliveries/' + deliveryId + '/pickup'),
      pickupBtn.click()
    ]);
    expect(pickupRes.status()).toBe(200);

    const updatedCard = page.locator('[data-testid="rider-delivery-card-' + deliveryId + '"]');
    await expect(updatedCard).toContainText('ডেলিভারি সম্পন্ন');
    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);

    const resetRes = await request.post('/api/admin/reset');
    expect(resetRes.status()).toBe(200);
  });

  test('no em dash or en dash in buyer home, buyer checkout, or rider onboarding step 1', async ({ page }) => {
    const consoleErrors = trackCleanliness(page);

    await page.goto(withNoMotion('/buyer/index.html'));
    await page.getByTestId('login-enter').click();
    await page.getByTestId('buyer-product-card-' + FEATURED_PRODUCT_ID).waitFor({ state: 'visible' });
    let text = await bodyInnerText(page);
    expect(DASH_RE.test(text), 'buyer home contains an em or en dash').toBe(false);

    // The login above already set the buyer session cookie on this same
    // page, so buyer.js finds an existing buyer session on this next load
    // and skips the login screen entirely (see public/buyer/buyer.js init,
    // sessionGet). No second login click here, or it hangs waiting for a
    // login button that never renders.
    // Deep-linked checkout with an empty cart carries the featured product in
    // automatically (see public/buyer/buyer.js screenCheckout), so this lands
    // on a real checkout with an item in it.
    await page.goto(withNoMotion('/buyer/index.html?screen=checkout'));
    await page.getByTestId('buyer-place-order').waitFor({ state: 'visible' });
    text = await bodyInnerText(page);
    expect(DASH_RE.test(text), 'buyer checkout contains an em or en dash').toBe(false);

    await page.goto(withNoMotion('/rider/index.html?screen=onboarding'));
    await page.getByTestId('rider-onboarding-next').waitFor({ state: 'visible' });
    text = await bodyInnerText(page);
    expect(DASH_RE.test(text), 'rider onboarding step 1 contains an em or en dash').toBe(false);

    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
  });

  test('no tofu (U+FFFD replacement character) on buyer home or rider onboarding', async ({ page }) => {
    const consoleErrors = trackCleanliness(page);

    await page.goto(withNoMotion('/buyer/index.html'));
    await page.getByTestId('login-enter').click();
    await page.getByTestId('buyer-product-card-' + FEATURED_PRODUCT_ID).waitFor({ state: 'visible' });
    let text = await bodyInnerText(page);
    expect(TOFU_RE.test(text), 'buyer home contains a tofu replacement character').toBe(false);

    await page.goto(withNoMotion('/rider/index.html?screen=onboarding'));
    await page.getByTestId('rider-onboarding-next').waitFor({ state: 'visible' });
    text = await bodyInnerText(page);
    expect(TOFU_RE.test(text), 'rider onboarding contains a tofu replacement character').toBe(false);

    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
  });
});
