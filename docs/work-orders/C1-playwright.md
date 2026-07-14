# Work order C1: automated test suite

You own `tests/**` and may add `@playwright/test` as a devDependency plus a `test` npm script (coordinate: package.json is A1's; append, do not restructure). Read: `docs/api-contract.md`, `docs/numbers.md` section 14, `docs/build_contract.md`. Server assumed seeded and startable; your suite may start/stop it (use a webServer block in playwright.config with `npm start`, port 4173, reuseExistingServer). ALL page loads append `?nomotion=1` (add a helper). Waits: on responses and testids only, never timeouts. Chromium only is fine.

Specs:
1. `happy-path.spec`: the full section 7 demo through the UI: buyer login -> add featured product -> checkout COD -> order placed; seller login -> accept -> handover; ops -> assign a rider; rider -> pickup -> deliver; buyer tracking shows delivered; seller payouts pending bucket includes the order. One serial test file.
2. `post-demo-verify.spec`: after happy-path (or re-running its API steps directly), hit `/api/console/query` with every entry from `GET /api/console/presets` and assert each returns its expected value from the catalog (fetch the catalog via the presets endpoint plus expected values by importing `shared/verification-catalog.js` directly in the test). This is the demo-cannot-contaminate-figures proof.
3. `surfaces.spec`: for each of the 9 tiles: load, zero console errors (fail on any), zero failed requests, page-specific smoke (hub: 9 tiles visible; dashboard: 6 KPI values match /api/dashboard/summary text; console: run preset V01 shows 50,000; cases: index lists 8 and each case page loads; docs: index and every document page load; slides: deck loads, arrow key advances, hash updates).
4. `deep-links.spec`: buyer ?screen=checkout lands on checkout; seller ?screen=products and ?screen=payouts; rider ?screen=onboarding; console ?preset=V08&run=1 shows 3,400; a sample of slide deep-link hrefs resolve (fetch each unique href in deck.html, expect 200).
5. `reset.spec`: create a demo order via API, POST /api/admin/reset, assert 200, assert the order is gone and V01 still returns 50,000. Repeat the reset cycle 5 times.

Acceptance: `npx playwright test` fully green on a fresh seed, total runtime under 5 minutes, no test uses waitForTimeout, report any product bugs found (do not fix other agents' files; list them).
