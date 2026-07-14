'use strict';
// post-demo-verify.spec: the demo-cannot-contaminate-figures proof.
//
// Runs a full order lifecycle (placed to delivered, all four personas) via
// the API directly rather than relying on happy-path.spec having already run
// in this worker (the work order explicitly allows either). Every demo write
// lands at FROZEN_NOW (2026-07-10), so it is structurally outside the June
// window every catalog figure filters on.
//
// Fetches the live preset list from GET /api/console/presets (id, label,
// sql, expected) and the tolerance for each id from shared/verification-
// catalog.js directly (the presets endpoint does not expose tol), then runs
// every preset's SQL through POST /api/console/query and checks the result
// against the catalog's expected value within tolerance.

const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { runFullOrderLifecycleViaApi } = require('./helpers');
const { CATALOG } = require(path.join('..', 'shared', 'verification-catalog.js'));

test.describe('post-demo-verify: catalog holds after a full demo order lifecycle', () => {
  test('run a demo order end to end, then every preset still matches its expected value', async ({ request }) => {
    // Sanity: make sure the June order count starts at the locked figure
    // before we touch anything, so a later mismatch is clearly caused by
    // this test's own writes and not a leftover from a previous run.
    const v01 = CATALOG.find(function (e) { return e.id === 'V01'; });
    const before = await request.post('/api/console/query', { data: { sql: v01.sql } });
    expect(before.ok()).toBeTruthy();
    const beforeBody = await before.json();
    expect(beforeBody.rows[0].v).toBe(50000);

    // The demo write: one order, all the way to delivered, COD collected.
    await runFullOrderLifecycleViaApi(request);

    // The proof: fetch the catalog via the live endpoint (what the console
    // dropdown actually offers) and check every one against the imported
    // expected/tol values.
    const presetsRes = await request.get('/api/console/presets');
    expect(presetsRes.ok()).toBeTruthy();
    const presets = (await presetsRes.json()).presets;
    expect(presets.length).toBe(CATALOG.length);

    const failures = [];
    for (const preset of presets) {
      const entry = CATALOG.find(function (e) { return e.id === preset.id; });
      expect(entry, 'preset ' + preset.id + ' missing from imported CATALOG').toBeTruthy();

      const queryRes = await request.post('/api/console/query', { data: { sql: preset.sql } });
      if (!queryRes.ok()) {
        failures.push(preset.id + ': query failed with ' + queryRes.status());
        continue;
      }
      const queryBody = await queryRes.json();
      const row = queryBody.rows[0];
      const value = row ? row[queryBody.columns[0]] : undefined;
      const tol = entry.tol || 0;
      const epsilon = Math.max(tol, 1e-9);
      const diff = Math.abs(Number(value) - Number(entry.expected));
      if (!(diff <= epsilon)) {
        failures.push(preset.id + ' (' + preset.label + '): expected ' + entry.expected + ' tol ' + tol + ', got ' + value);
      }
    }

    expect(failures, failures.join('\n')).toEqual([]);
  });
});
