'use strict';
// console-bigpicture.spec: the 9 "Big picture (start here)" presets served by
// GET /api/console/presets under bigPicture. Two kinds of checks.
//
// (A) API reconciliation: run every preset's sql through POST
// /api/console/query and check the returned rows against a small set of
// validated expected cells (row count plus a couple of key values per
// preset), matched by finding the row whose "match" columns equal the given
// values, the same way 02-post-demo-verify.spec.js reconciles the verified
// catalog.
//
// (B) UI smoke: the preset dropdown groups the big-picture presets under
// their own optgroup, selecting G-cancel and running it renders a results
// table (not the single-stat readout, since it is a multi-row result), and
// the deep link ?preset=G-cancel&run=1 auto-runs the same query.
//
// No em or en dashes and no emojis in this file.

const { test, expect } = require('@playwright/test');
const { withNoMotion } = require('./helpers');

// preset id -> list of { match: {col: val, ...}, expect: {col: val, ...} }
// assertions. For each entry, find the row where every "match" column equals
// the given value, then assert every "expect" column on that row.
const EXPECTATIONS = {
  'G-growth': [
    { match: { month: '2026-01' }, expect: { orders: 21900 } },
    { match: { month: '2026-06' }, expect: { orders: 50000 } }
  ],
  'G-cancel': [
    { match: { seller_size: 'Big' }, expect: { orders: 15000, cancels: 2100, cancel_rate: 14.0 } },
    { match: { seller_size: 'Small' }, expect: { cancel_rate: 1.2 } }
  ],
  'G-value': [
    { match: { value_band: 'Under 400' }, expect: { orders: 15000, share_pct: 30.0 } },
    { match: { value_band: '500 plus' }, expect: { orders: 19000 } }
  ],
  'G-promo': [
    { match: { stage: 'checkout_viewed' }, expect: { count: 30000 } },
    { match: { stage: 'promo_applied' }, expect: { count: 1260 } },
    { match: { stage: 'promo_invalid_error' }, expect: { count: 630 } }
  ],
  'G-tickets': [
    { match: { category: 'where_is_my_order' }, expect: { tickets: 6820, share_pct: 31.0 } },
    { match: { category: 'other' }, expect: { tickets: 500 } }
  ],
  'G-settle': [
    { match: { month: '2026-01' }, expect: { avg_days: 3.1 } },
    { match: { month: '2026-06' }, expect: { avg_days: 5.2 } }
  ],
  'G-churn': [
    { matchContains: { cohort: 'Slow' }, expect: { sellers: 2123, churned: 233, churn_rate: 11.0 } },
    { matchContains: { cohort: 'Fast' }, expect: { churn_rate: 3.0 } }
  ],
  'G-corp': [
    { match: { segment: 'Ordered (Apr-Jun)' }, expect: { users: 7750, share_pct: 31.0 } },
    { match: { segment: 'Never ordered' }, expect: { users: 17250 } }
  ],
  'G-deliver': [
    { match: { attempt_type: 'Second attempt' }, expect: { deliveries: 7000, cost: 420000 } },
    { match: { attempt_type: 'First attempt delivered' }, expect: { deliveries: 39600 } }
  ]
};

const ROW_COUNTS = {
  'G-growth': 6,
  'G-cancel': 3,
  'G-value': 3,
  'G-promo': 5,
  'G-tickets': 6,
  'G-settle': 6,
  'G-churn': 2,
  'G-corp': 2,
  'G-deliver': 3
};

const EXPECTED_IDS = [
  'G-growth', 'G-cancel', 'G-value', 'G-promo', 'G-tickets',
  'G-settle', 'G-churn', 'G-corp', 'G-deliver'
];

// Finds the row matching either an exact "match" map or a "contains" map
// (substring check, used for G-churn where the cohort label has extra text
// like "(>4 days)" appended).
function findRow(rows, assertion) {
  return rows.find(function (row) {
    if (assertion.match) {
      return Object.keys(assertion.match).every(function (col) {
        return row[col] === assertion.match[col];
      });
    }
    return Object.keys(assertion.matchContains).every(function (col) {
      return String(row[col]).indexOf(assertion.matchContains[col]) !== -1;
    });
  });
}

test.describe('console-bigpicture: the 9 big-picture presets', () => {
  test('bigPicture has exactly the 9 expected ids', async ({ request }) => {
    const res = await request.get('/api/console/presets');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.bigPicture.length).toBe(9);
    const ids = body.bigPicture.map(function (p) { return p.id; });
    expect(ids).toEqual(EXPECTED_IDS);
  });

  test('every big-picture preset sql reconciles with the validated expected cells', async ({ request }) => {
    const presetsRes = await request.get('/api/console/presets');
    expect(presetsRes.ok()).toBeTruthy();
    const bigPicture = (await presetsRes.json()).bigPicture;

    const failures = [];
    for (const preset of bigPicture) {
      const assertions = EXPECTATIONS[preset.id];
      const expectedRowCount = ROW_COUNTS[preset.id];
      if (!assertions || expectedRowCount === undefined) {
        failures.push(preset.id + ': no expectations defined for this preset in the test');
        continue;
      }

      const queryRes = await request.post('/api/console/query', { data: { sql: preset.sql } });
      if (!queryRes.ok()) {
        failures.push(preset.id + ': query failed with ' + queryRes.status());
        continue;
      }
      const body = await queryRes.json();
      if (body.error) {
        failures.push(preset.id + ': server returned error ' + body.error);
        continue;
      }
      if (body.rows.length !== expectedRowCount) {
        failures.push(preset.id + ': expected ' + expectedRowCount + ' rows, got ' + body.rows.length);
        continue;
      }

      for (const assertion of assertions) {
        const row = findRow(body.rows, assertion);
        const matchDesc = JSON.stringify(assertion.match || assertion.matchContains);
        if (!row) {
          failures.push(preset.id + ': no row matching ' + matchDesc);
          continue;
        }
        for (const col of Object.keys(assertion.expect)) {
          const wanted = assertion.expect[col];
          const got = row[col];
          const ok = typeof wanted === 'number'
            ? Math.abs(Number(got) - wanted) < 0.05
            : got === wanted;
          if (!ok) {
            failures.push(preset.id + ' (row ' + matchDesc + '): column ' + col + ' expected ' + wanted + ', got ' + got);
          }
        }
      }
    }

    expect(failures, failures.join('\n')).toEqual([]);
  });
});

test.describe('console-bigpicture: dropdown UI', () => {
  test('preset select has a Big picture optgroup alongside the per-case groups', async ({ page }) => {
    const consoleErrors = [];
    page.on('console', function (msg) {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(withNoMotion('/console/index.html'));
    await page.getByTestId('console-run').waitFor({ state: 'visible' });

    const optgroupLabels = await page.locator('#console-preset-select optgroup').evaluateAll(function (nodes) {
      return nodes.map(function (n) { return n.label; });
    });
    expect(optgroupLabels).toContain('Big picture (start here)');
    expect(optgroupLabels).toContain('P3: Seller cancellations');

    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
  });

  test('selecting G-cancel and running it renders a table, not the single stat box', async ({ page }) => {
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

    await page.goto(withNoMotion('/console/index.html'));
    await page.getByTestId('console-run').waitFor({ state: 'visible' });

    await page.getByTestId('console-preset').selectOption('G-cancel');
    await page.getByTestId('console-run').click();

    const table = page.getByTestId('console-table');
    await table.waitFor({ state: 'visible' });
    await expect(table).toContainText('14');
    await expect(table).toContainText('Big');

    await expect(page.getByTestId('console-stat')).toBeHidden();

    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
    expect(failedRequests, failedRequests.join('\n')).toEqual([]);
  });

  test('deep link ?preset=G-cancel&run=1 auto-runs and shows the same table', async ({ page }) => {
    await page.goto(withNoMotion('/console/index.html?preset=G-cancel&run=1'));

    const table = page.getByTestId('console-table');
    await table.waitFor({ state: 'visible' });
    await expect(table).toContainText('14');
    await expect(page.getByTestId('console-stat')).toBeHidden();
  });
});
