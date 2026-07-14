'use strict';
// Playwright config (work order C1). Lives at the app root because
// `npx playwright test` only auto-discovers a config in the current working
// directory; the actual spec files stay under tests/, which C1 owns.
//
// The suite assumes the server is reachable at :4173 and reuses it if it is
// already running (it usually is, started by another agent or the class
// projector). Only if nothing answers on :4173 does Playwright start one
// itself with `npm start`.

const { defineConfig, devices } = require('@playwright/test');

const PORT = 4173;
const BASE_URL = 'http://localhost:' + PORT;

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  timeout: 30000,
  expect: { timeout: 10000 },
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm start',
    url: BASE_URL + '/api/meta',
    reuseExistingServer: true,
    timeout: 30000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
});
