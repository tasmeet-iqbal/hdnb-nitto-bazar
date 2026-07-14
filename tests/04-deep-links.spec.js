'use strict';
// deep-links.spec: ?screen= / ?preset= deep links land where they say they
// will, plus every unique "open in sandbox" href authored into the slide
// deck actually resolves (this is what lets the deck's live-reveal links
// work in front of a class without a dead link surprising the instructor).

const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { withNoMotion } = require('./helpers');

test.describe('deep-links: screen and preset params land on the right screen', () => {
  test('buyer ?screen=checkout lands on checkout', async ({ page }) => {
    await page.goto(withNoMotion('/buyer/index.html?screen=checkout'));
    await page.getByTestId('login-enter').click();
    await expect(page.getByTestId('buyer-place-order')).toBeVisible();
  });

  test('seller ?screen=products lands on products', async ({ page }) => {
    await page.goto(withNoMotion('/seller/index.html?screen=products'));
    await page.getByTestId('login-enter').click();
    await expect(page.getByTestId('seller-product-search')).toBeVisible();
  });

  test('seller ?screen=payouts lands on payouts', async ({ page }) => {
    await page.goto(withNoMotion('/seller/index.html?screen=payouts'));
    await page.getByTestId('login-enter').click();
    await expect(page.getByTestId('seller-pending-payout')).toBeVisible();
  });

  test('rider ?screen=onboarding lands on onboarding (no login required)', async ({ page }) => {
    await page.goto(withNoMotion('/rider/index.html?screen=onboarding'));
    await expect(page.getByTestId('rider-onboarding-next')).toBeVisible();
  });

  test('console ?preset=V08&run=1 shows 3,400', async ({ page }) => {
    await page.goto(withNoMotion('/console/index.html?preset=V08&run=1'));
    const statBox = page.getByTestId('console-stat');
    await statBox.waitFor({ state: 'visible' });
    await expect(statBox.locator('#console-stat-number')).toHaveText('3,400');
  });

  test('slide deck: every unique sandbox href resolves (200)', async ({ request }) => {
    const deckPath = path.join(__dirname, '..', 'public', 'slides', 'deck.html');
    const html = fs.readFileSync(deckPath, 'utf8');
    // Skip the file-header comment block (it shows the href pattern as
    // documentation, not a real link), then collect every relative href
    // authored into an actual slide.
    const commentEnd = html.indexOf('-->');
    const body = html.slice(commentEnd);
    const hrefs = new Set();
    const re = /href="(\.\.\/[^"]*)"/g;
    let m;
    while ((m = re.exec(body))) { hrefs.add(m[1]); }

    expect(hrefs.size).toBeGreaterThan(0);

    const failures = [];
    for (const href of hrefs) {
      const resolved = new URL(href, 'http://localhost:4173/slides/deck.html').toString();
      const res = await request.get(resolved);
      if (res.status() !== 200) {
        failures.push(href + ' -> ' + resolved + ' returned ' + res.status());
      }
    }
    expect(failures, failures.join('\n')).toEqual([]);
  });
});
