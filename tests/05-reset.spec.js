'use strict';
// reset.spec: POST /api/admin/reset actually restores the pristine snapshot.
// Five cycles of create-then-reset, each one checking the created order is
// gone and the locked V01 figure is untouched.

const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { createDemoOrderViaApi } = require('./helpers');
const { CATALOG } = require(path.join('..', 'shared', 'verification-catalog.js'));

const V01 = CATALOG.find(function (e) { return e.id === 'V01'; });

test.describe('reset: restores the pristine snapshot', () => {
  test('create, reset, verify gone and V01 intact, repeated 5 times', async ({ request }) => {
    for (let cycle = 1; cycle <= 5; cycle++) {
      const order = await createDemoOrderViaApi(request);
      const orderId = order.id;

      const beforeReset = await request.get('/api/orders/' + orderId);
      expect(beforeReset.status(), 'cycle ' + cycle + ': order should exist before reset').toBe(200);

      const resetRes = await request.post('/api/admin/reset');
      expect(resetRes.status(), 'cycle ' + cycle + ': reset should return 200').toBe(200);
      const resetBody = await resetRes.json();
      expect(resetBody.ok).toBe(true);

      const afterReset = await request.get('/api/orders/' + orderId);
      expect(afterReset.status(), 'cycle ' + cycle + ': order should be gone after reset').toBe(404);

      const v01Res = await request.post('/api/console/query', { data: { sql: V01.sql } });
      expect(v01Res.ok(), 'cycle ' + cycle + ': V01 query should succeed').toBeTruthy();
      const v01Body = await v01Res.json();
      expect(v01Body.rows[0].v, 'cycle ' + cycle + ': V01 should still be 50000').toBe(50000);
    }
  });
});
