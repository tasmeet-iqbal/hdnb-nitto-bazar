'use strict';
// surfaces.spec: for each of the 9 hub tiles, load clean (zero console
// errors, zero failed requests) plus the page-specific smoke check the work
// order names for hub, dashboard, console, cases, docs and slides. Buyer,
// seller, ops and rider get the base checks only here (their interactive
// flows are covered by happy-path.spec and deep-links.spec).
//
// Bug 1 (see final report and tests/01-happy-path.spec.js): public/slides/
// deck.html has no <link rel="icon">, unlike every other surface, so the
// browser's automatic /favicon.ico request 404s. That single expected 404 is
// excluded from the slides failed-request check with a comment below; every
// other surface has zero failed requests including favicon.

const { test, expect } = require('@playwright/test');
const { withNoMotion } = require('./helpers');

function trackCleanliness(page) {
  const consoleErrors = [];
  const failedRequests = [];
  page.on('console', function (msg) {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('requestfailed', function (req) {
    failedRequests.push(req.url() + ' (' + (req.failure() ? req.failure().errorText : 'failed') + ')');
  });
  page.on('response', function (res) {
    if (res.status() >= 400) failedRequests.push(res.url() + ' -> ' + res.status());
  });
  return { consoleErrors, failedRequests };
}

test.describe('surfaces: base checks (load clean, zero console errors, zero failed requests)', () => {
  const BASE_TILES = [
    { name: 'buyer', path: '/buyer/index.html', ready: 'login-enter' },
    { name: 'seller', path: '/seller/index.html', ready: 'login-enter' },
    { name: 'ops', path: '/ops/index.html', ready: 'login-enter' },
    { name: 'rider', path: '/rider/index.html', ready: 'login-enter' }
  ];

  for (const tile of BASE_TILES) {
    test(tile.name + ': loads clean', async ({ page }) => {
      const { consoleErrors, failedRequests } = trackCleanliness(page);
      await page.goto(withNoMotion(tile.path));
      await page.getByTestId(tile.ready).waitFor({ state: 'visible' });
      expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
      expect(failedRequests, failedRequests.join('\n')).toEqual([]);
    });
  }

  test('hub: loads clean, 9 tiles visible', async ({ page }) => {
    const { consoleErrors, failedRequests } = trackCleanliness(page);
    await page.goto(withNoMotion('/index.html'));
    const tileIds = ['slides', 'buyer', 'seller', 'ops', 'rider', 'dashboard', 'cases', 'docs', 'console'];
    for (const id of tileIds) {
      await expect(page.getByTestId('hub-tile-' + id)).toBeVisible();
    }
    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
    expect(failedRequests, failedRequests.join('\n')).toEqual([]);
  });

  test('dashboard: loads clean, 6 KPI values match /api/dashboard/summary', async ({ page }) => {
    const { consoleErrors, failedRequests } = trackCleanliness(page);
    await page.goto(withNoMotion('/dashboard/index.html'));
    await page.getByTestId('dash-kpi-grid').waitFor({ state: 'visible' });

    const summary = await (await page.request.get('/api/dashboard/summary')).json();
    const groupThousands = function (n) { return Math.round(n).toLocaleString('en-US'); };
    const expected = {
      orders: groupThousands(summary.june_orders),
      gmv: 'Tk ' + (summary.june_gmv / 1e7).toFixed(2) + ' Cr',
      aov: 'Tk ' + groupThousands(summary.june_aov),
      'cancel-rate': Number(summary.cancel_rate).toFixed(1) + '%',
      settlement: Number(summary.avg_settlement_days).toFixed(1) + ' days',
      tickets: groupThousands(summary.june_tickets)
    };
    for (const key of Object.keys(expected)) {
      await expect(page.getByTestId('dash-kpi-' + key + '-value')).toHaveText(expected[key]);
    }
    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
    expect(failedRequests, failedRequests.join('\n')).toEqual([]);
  });

  test('console: loads clean, run preset V01 shows 50,000', async ({ page }) => {
    const { consoleErrors, failedRequests } = trackCleanliness(page);
    await page.goto(withNoMotion('/console/index.html'));
    await page.getByTestId('console-run').waitFor({ state: 'visible' });

    await page.getByTestId('console-preset').selectOption('V01');
    await page.getByTestId('console-run').click();

    const statBox = page.getByTestId('console-stat');
    await statBox.waitFor({ state: 'visible' });
    await expect(statBox.locator('#console-stat-number')).toHaveText('50,000');

    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
    expect(failedRequests, failedRequests.join('\n')).toEqual([]);
  });

  test('cases: index loads clean, lists 8', async ({ page }) => {
    const { consoleErrors, failedRequests } = trackCleanliness(page);
    await page.goto(withNoMotion('/cases/index.html'));
    await page.getByTestId('cases-index-table').waitFor({ state: 'visible' });
    for (let n = 1; n <= 8; n++) {
      await expect(page.getByTestId('cases-index-link-p' + n)).toBeVisible();
    }
    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
    expect(failedRequests, failedRequests.join('\n')).toEqual([]);
  });

  for (let n = 1; n <= 8; n++) {
    test('cases: case-p' + n + ' loads clean', async ({ page }) => {
      const { consoleErrors, failedRequests } = trackCleanliness(page);
      await page.goto(withNoMotion('/cases/case-p' + n + '.html'));
      await page.getByTestId('case-p' + n + '-memo').waitFor({ state: 'visible' });
      expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
      expect(failedRequests, failedRequests.join('\n')).toEqual([]);
    });
  }

  test('docs: index loads clean', async ({ page }) => {
    const { consoleErrors, failedRequests } = trackCleanliness(page);
    await page.goto(withNoMotion('/docs/index.html'));
    await page.getByTestId('docs-index-table-proposals').waitFor({ state: 'visible' });
    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
    expect(failedRequests, failedRequests.join('\n')).toEqual([]);
  });

  const DOC_PAGES = [
    { path: '/docs/proposal-corporate-partnership.html', memo: 'doc-proposal-corp-memo' },
    { path: '/docs/proposal-rider-onboarding.html', memo: 'doc-proposal-ops-memo' },
    { path: '/docs/request-support-crm.html', memo: 'doc-request-support-memo' },
    { path: '/docs/interviews-gps-tracking.html', memo: 'doc-interviews-list' },
    { path: '/docs/voice-of-customer.html', memo: 'doc-voc-tickets-list' }
  ];
  for (const doc of DOC_PAGES) {
    test('docs: ' + doc.path + ' loads clean', async ({ page }) => {
      const { consoleErrors, failedRequests } = trackCleanliness(page);
      await page.goto(withNoMotion(doc.path));
      await page.getByTestId(doc.memo).waitFor({ state: 'visible' });
      expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
      expect(failedRequests, failedRequests.join('\n')).toEqual([]);
    });
  }

  test('slides: deck loads clean, arrow key advances, hash updates', async ({ page }) => {
    const { consoleErrors, failedRequests } = trackCleanliness(page);
    await page.goto(withNoMotion('/slides/deck.html'));
    await page.getByTestId('slide-1').waitFor({ state: 'visible' });
    await expect(page).toHaveURL(/#1$/);

    await page.keyboard.press('ArrowRight');
    await page.getByTestId('slide-2').waitFor({ state: 'visible' });
    await expect(page).toHaveURL(/#2$/);

    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);

    // Bug 1: no favicon link on this page (every other surface has one), so
    // the browser's automatic /favicon.ico request 404s. Excluded here with
    // a reference back to the bug; everything else must still be zero.
    const unexpectedFailures = failedRequests.filter(function (f) { return !/favicon\.ico/.test(f); });
    expect(unexpectedFailures, unexpectedFailures.join('\n')).toEqual([]);
    const faviconFailures = failedRequests.filter(function (f) { return /favicon\.ico/.test(f); });
    if (faviconFailures.length) {
      test.info().annotations.push({
        type: 'known-bug',
        description: 'BUG-2: public/slides/deck.html has no <link rel="icon">, unlike the other 8 surfaces, ' +
          'so the browser auto-requests /favicon.ico and gets a 404. See the final report, Bug 2.'
      });
    }
  });
});
