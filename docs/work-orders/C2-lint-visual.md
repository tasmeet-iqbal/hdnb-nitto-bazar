# Work order C2: content lint + visual pass

You own `scripts/lint-content.js` and a written visual report. Read `docs/build_contract.md` hard bans.

## lint-content.js

Node script, no deps. Scans `public/**`, `server/**`, `seed/**`, `shared/**`, `tests/**`, `docs/**` (skip node_modules, data, assets binaries). Checks, each reporting file:line:
1. Em dash and en dash characters (U+2014, U+2013) ANYWHERE, including Bangla text.
2. Emoji ranges (surrogate-pair pictographs, misc symbols, dingbats).
3. Runtime external references: `http://` or `https://` inside src=, href=, url(), fetch( in public/** files (allow localhost and relative; docs/*.md exempt).
4. `new Date(` outside server/clock.js and tests/. `Date.now(` same. `Math.random(` anywhere outside tests/.
5. BOM/odd control characters in HTML files.
Exit 1 with a grouped report on any hit; `--fix` NOT provided (fixes are manual and surgical). Add npm script `lint`. Run it; fix violations in files you can safely fix mechanically (pure character swaps); list any content-level rewrites needed in your report instead of doing them.

## Visual pass (use the Playwright MCP browser tools)

Server running. At 1920x1080 with default motion: visit hub, each of the 9 surfaces, 2 case pages, 2 document pages, 6 deck slides (including a stat slide and a table slide). Screenshot each. Check and note: layout overflow / horizontal scroll, unreadable small text (body under 14px on desktop surfaces, under 26px-equivalent on deck), broken images, tofu boxes in Bangla strings, AI-tile violations (any colored border/stripe/tinted fill on cards outside status pills), inconsistent icons, focus states missing on primary actions. Repeat quick pass at 1366x768. Buyer and rider also inside their frames.

Deliverable: `docs/visual-report.md` with findings ordered by severity (blocker / should-fix / polish), each with surface, screenshot reference, and a one-line suggested fix. Do NOT redesign anything; fix only mechanical violations in your lint scope, report the rest.
