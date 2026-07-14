# Visual report: Nitto Bazar teaching sandbox

Work order C2. Server was already running on port 4173 (confirmed via `GET /api/meta`); never restarted. Playwright MCP browser tools, motion default (no `?nomotion=1` unless noted).

## Methodology note (read first)

This machine's Playwright/Chromium session reports `window.devicePixelRatio = 0.8`. Requesting a browser window of `1920x1080` via the resize tool actually renders a CSS viewport of `2400x1350`, not `1920x1080`. To get a true `1920x1080` CSS viewport the resize call has to request `1536x864` (target multiplied by 0.8); for `1366x768` it has to request `1093x614`. All screenshots and overflow checks below were taken after this compensation, and were cross-checked with `window.innerWidth`/`innerHeight` each time. Flagging this for C1 and anyone else driving Playwright on this machine: an uncompensated resize call silently tests the wrong breakpoint.

## Scope covered

Hub, all 9 surfaces (slides, buyer, seller, ops, rider, dashboard, SQL console, business cases, documents), 2 case pages (P1, P6), 2 document pages (corporate partnership proposal, voice of the customer), 6 deck slides covering every layout class including a stat slide (28) and a table slide (16). Each surface checked at true 1920x1080 and a quick repeat pass at true 1366x768. Buyer and rider checked inside their phone frames at both sizes. Console messages and `document.documentElement.scrollWidth` vs `clientWidth` checked on every navigation. Screenshots referenced below are saved under `docs/visual-review-screenshots/`.

Lint: `node scripts/lint-content.js` is clean, 0 violations across 80 scanned files (em dash, en dash, emoji, external refs, `new Date`/`Date.now`/`Math.random`, BOM/control chars). No content-level rewrites were needed; nothing to list there.

---

## Blocker

### B1. Seller portal: login screen renders a full viewport below the fold
**Surface:** Seller portal (`public/seller/index.html`, first load, no session). **Screenshots:** `01-seller-login-blank-1920.png` (what the instructor actually sees on load: entirely blank), `02-seller-login-scrolled-into-view.png` (the login card, only visible after scrolling down exactly one viewport height).

`seller.css` sets `#sc-app { min-height: 100vh; }` for the post-login app shell. `shared/login.js`'s `mountLogin()` defaults `mount = opts.mount || document.body` and seller.js calls `NB.requireSession('seller', ...)` without passing a `mount` override, so the login card is appended as a sibling of `#sc-app`, not inside it. Because `#sc-app` is empty pre-login yet still reserves a full `100vh`, the login card is pushed to `y: 1080px` (verified via `getBoundingClientRect`) and the entire first screen is blank. Reproduces identically at 1366x768 (pushed to `y: 768px`). Ops uses the same shared login component but does not have this bug, because `ops.css` never sets `min-height: 100vh` on its empty root container.

**Suggested fix:** either have `seller.js` pass `NB.requireSession({ persona: 'seller', mount: document.getElementById('sc-app') })`, or drop `min-height: 100vh` from `#sc-app` until it has content. Touches `public/seller/seller.js` and/or `public/seller/seller.css` (B1), possibly `public/shared/login.js` (A2) if the fix should be the default mount behavior.

---

## Should-fix

### S1. SQL console: a wide result set scrolls the whole page, not just the table
**Surface:** SQL console (`public/console/index.html`). **Screenshots:** `03-console-page-scrolls-horizontally-1366.png` (running the placeholder example query `SELECT * FROM orders LIMIT 5` leaves the query editor pinned but pushes a horizontal scrollbar across the whole document, cutting off table columns), `04-console-normal-result.png` (a narrow preset query, for contrast, renders fine).

`console.css` already has `.cx-table-wrap { overflow-x: auto; }`, and that div itself is not overflowing (`scrollWidth === clientWidth`). The real cause: `.cx-table-wrap`'s flex ancestor (`.cx-pane-results`, a flex item inside the main flex row) has no `min-width: 0`, so the flex item refuses to shrink below the table's intrinsic width and the whole `<html>`/`<body>`/`<main>` overflow instead (`documentElement.scrollWidth` 2177px vs `clientWidth` 1901px at 1920x1080; 1947 vs 1367 at 1366x768). This is the classic flexbox min-width bug and it defeats the scroll container that is already there. Any query wider than about 8-9 columns triggers it, including the placeholder text shown in the empty SQL box.

**Suggested fix:** add `min-width: 0` to `.cx-pane-results` (or whichever flex item wraps `.cx-table-wrap`) in `public/console/console.css` (B5).

### S2. Missing `<title>` on three surfaces
**Surface:** Buyer app, seller portal, rider app. No screenshot needed; confirmed with `document.title === ""` on all three, and visible in the Playwright open-tabs list as blank `[]` entries versus every other surface's readable tab title (Nitto Ops, Nitto Bazar Analytics, Nitto Bazar Data Console, etc).

`public/buyer/index.html`, `public/seller/index.html`, `public/rider/index.html` have no `<title>` element at all. During a live class the instructor runs many of these tabs at once (visible in the same open-tabs list used for this review); an untitled tab is the one you cannot find.

**Suggested fix:** add `<title>NittoBazar</title>` / `<title>NittoBazar Seller</title>` / `<title>NittoBazar Rider</title>` (or similar) to the three files. Owners: A3 (buyer), B1 (seller), B3 (rider).

### S3. Slide deck triggers a real console error (missing favicon suppression)
**Surface:** Slides (`public/slides/deck.html`). Confirmed via console messages: `[ERROR] Failed to load resource: the server responded with a status of 404 (Not Found) @ http://localhost:4173/favicon.ico`.

Every other HTML entry point in the app (hub, buyer, seller, ops, rider, dashboard, console, all 8 case pages, all 5 doc pages) carries `<link rel="icon" href="data:,">` (or the hub's inline SVG favicon) specifically to suppress the browser's automatic `/favicon.ico` request. `public/slides/deck.html` is the one file missing it, so it is the one surface that fails the "zero browser console errors" gate on a plain load.

**Suggested fix:** add `<link rel="icon" href="data:,">` to the `<head>` of `public/slides/deck.html`. Owner: A4/B8.

### S4. No way back to the hub from seller, ops, or dashboard
**Surface:** Seller portal, ops console, dashboard. **Screenshot for contrast:** `05-cases-index-back-to-hub-link.png` (business cases index has a "Back to hub" button; console has an equivalent "Hub" link in its header).

Grepped every surface for a relative link to `../index.html`: console, cases, and docs all have one; slides link back to the hub from inside the deck too. Seller, ops, and dashboard have none, so the only way back during a demo is the browser's back button. Not a hard functional break, but it is an inconsistency between otherwise equivalent internal-tool surfaces, and the hub is explicitly the instructor's launcher.

**Suggested fix:** add a small hub link to the seller and ops top bars, and to the dashboard header. Owners: B1, B2, B4.

---

## Polish

### P1. Hub kicker text does not match the locked copy in the build contract
**Surface:** Hub (`public/index.html`). **Screenshot:** `06-hub-1920.png`.

`docs/build_contract.md` specifies the header kicker text as "Class 3 teaching sandbox". The shipped kicker reads "HDNB PM BOOTCAMP, CLASS 3" (`public/index.html` line 74). Both read fine on screen; this is a spec-versus-shipped text mismatch worth a one-line fix, not a visual defect. Owner: A2.

---

## What was checked and found clean

- AI-tile styling: grepped every `public/**/*.css` for `border-top`/`border-left`; every hit uses a neutral hairline token (`--nb-hair`, `--doc-hair`), no colored accent stripes anywhere. All hub and dashboard tiles use one uniform neutral border, confirmed visually.
- Focus states: `.nb-btn:focus-visible`, `.hd-btn:focus-visible`, `.hd-tile:focus-visible`, `.ops-tab:focus-visible` all render a visible outline; confirmed by tabbing to a hub tile and reading its computed `outline` (solid, brand blue, present).
- Bangla rendering: buyer login/home/checkout and rider login/deliveries/onboarding all render Bengali script and Bengali numerals correctly, no tofu boxes.
- Broken images: buyer product grid renders its jpg/svg-fallback mix cleanly (the generated grey-tile SVG fallback is intentional per `scripts/fetch-assets.js`, not a defect).
- Dashboard stat tiles: big numbers computed at 30px (within the 28-32px spec range), MoM deltas are neutral grey (`--nb-grey`), not color-coded; matches the "teal + greys only" rule.
- SQL console data spot-check: V49 preset returns 22,000, matching `docs/numbers.md` section 11 exactly.
- No horizontal overflow at 1920x1080 or 1366x768 on hub, buyer, seller (post-login), ops (both screens), rider, dashboard, cases, docs, or the deck, other than S1 above.
- Zero console errors on every surface except S3 above.
- All 9 surfaces plus hub, 2 case pages, and 2 document pages carry a correct `<title>` except the three listed in S2.

---

## Numbered bug list (for the parent agent; not fixed here, outside C2's file ownership)

1. **Seller portal login is rendered a full viewport below the fold on first load** (`public/seller/seller.css` `#sc-app { min-height: 100vh }` plus `public/shared/login.js` defaulting its mount point to `document.body`). Severity: blocker. See B1 above.
2. **SQL console results scroll the whole page horizontally instead of just the results table** on any query wider than the viewport, including the example query shown as placeholder text (`public/console/console.css`, `.cx-pane-results` needs `min-width: 0`). Severity: should-fix. See S1 above.
3. **`public/buyer/index.html`, `public/seller/index.html`, `public/rider/index.html` have no `<title>` element**, so their browser tabs are unlabeled during a multi-tab demo. Severity: should-fix. See S2 above.
4. **`public/slides/deck.html` is missing `<link rel="icon" href="data:,">`**, the favicon-suppression line every other page in the app has, so loading the deck throws a real console error (404 on `/favicon.ico`) and fails the "zero console errors" gate. Severity: should-fix. See S3 above.
5. **Seller portal, ops console, and dashboard have no link back to the hub**, unlike console, cases, docs, and the slide deck, which all do. Severity: should-fix. See S4 above.
6. **Hub kicker text ("HDNB PM BOOTCAMP, CLASS 3") does not match the copy locked in `docs/build_contract.md` ("Class 3 teaching sandbox")**. Severity: polish. See P1 above.
