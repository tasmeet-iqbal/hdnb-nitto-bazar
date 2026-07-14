# Build Contract: Nitto Bazar Teaching Sandbox

Every agent follows this exactly. Deviating is a defect. Read `docs/numbers.md` and `docs/api-contract.md` before writing anything. Your work order names the files you own; never edit another agent's files.

## Hard bans (defects if violated, lint-enforced)

1. NO em dashes or en dashes ANYWHERE: not in copy, code comments, attribute values, SQL, or seed data. Use period, comma, colon, parentheses, or "to".
2. NO emojis anywhere. Icons are inline SVG only.
3. NO AI-tile styling: cards and tiles get ONE uniform thin neutral border with plain white or neutral fill. No colored accent stripes (top or left), no colored full borders, no tinted pastel fills as decoration. Color is reserved for genuine meaning: order-status pills, warnings, active nav, the primary action button.
4. NO external references at runtime: no CDN, no web fonts, no http(s) URLs in src/href (relative links only). Every page must render complete with wifi off.
5. NO frameworks, no build step. Plain HTML/CSS/JS. Server code: Node built-ins + express + node:sqlite only.
6. No `new Date()` or `Date.now()` in any data path (use server/clock.js). No `Math.random()` (use the seeded PRNG in seed code; UI code needs no randomness).
7. Comment out replaced code with a one-line note, never delete it.
8. Every actionable element gets a `data-testid`. Every page honors `?nomotion=1`.

## The three visual worlds

### HDNB world (hub `public/index.html`, slides `public/slides/`)
Tokens in `public/shared/hdnb.css`: `--blue: #008EF8; --ink: #20242E; --grey: #6A6E78; --hair: #E3E5E9`. Montserrat via local @font-face (base64 woff2 already available in `C:\HDNB\class02_site\css\fonts.css`; copy the @font-face block). Kicker style: 12px, 800 weight, letter-spacing .14em, uppercase, blue. Sentence case headings. The hub is the instructor's launcher: 9 tiles in a responsive grid, each tile = neutral card (1px `--hair` border, white fill, 10px radius), inline SVG icon (24px, ink), tile name, one-line grey caption. Hover: border-color ink, cursor pointer. Header: HDNB kicker "HDNB PM Bootcamp, Class 3", title "Nitto Bazar teaching sandbox" (as shipped), clock chip "Today: 10 Jul 2026" (from /api/meta), Reset button (ghost style, confirm dialog before POST /api/admin/reset).

### Nitto world (buyer, seller, ops, rider, dashboard)
Tokens in `public/shared/nitto.css`:
```
--nb-primary: #0E7A6E;   /* deep teal: primary actions, active nav, links */
--nb-primary-dark: #0A5F56;
--nb-ink: #1A1D23;  --nb-grey: #5F6570;  --nb-grey-light: #9AA0AA;
--nb-hair: #E4E6EA;  --nb-bg: #F7F8F9;  --nb-white: #FFFFFF;
--nb-radius: 10px;  --nb-radius-sm: 6px;
/* status pills: the ONLY other colors allowed */
--nb-status-placed: #B45309;  --nb-status-accepted: #0E7A6E;
--nb-status-transit: #1D4ED8; --nb-status-delivered: #15803D;
--nb-status-cancelled: #B91C1C;
```
Fonts: Inter (vendored woff2 in `public/shared/fonts/`, weights 400/500/600/700) + "Noto Sans Bengali" vendored for Bangla strings, fallback "Nirmala UI". Wordmark: text "NittoBazar" set in Inter 700, teal, with a simple inline SVG basket mark (no image logo).
Quality gradient (deliberate, do not equalize):
- Buyer app: most polished. Phone frame 390x844 (fixed, centered, subtle bezel, scaled via transform on small windows), spacious 16-20px padding rhythm, rounded cards, imagery-forward, Bangla-mixed labels (primary label Bangla, secondary English where useful).
- Rider app: phone frame, rugged: high contrast, 18px+ base text, huge tap targets (min 52px), plain surfaces, Bangla-mixed.
- Seller portal: desktop, workmanlike. Dense-ish tables, 13-14px, functional spacing, fewer refinements. Must feel like a tool, not a product.
- Ops console: least designed. Full-width dense tables, 13px, minimal chrome, internal-tool grey.
- Dashboard: cleanest back-office surface. Stat tiles (neutral border, big number 28-32px, small grey label), hand-rolled inline SVG charts, teal + greys ONLY.
Projector floor for demo-visible surfaces: body text >= 14px desktop / >= 16px in phone frames; key numbers large.

### Document world (cases `public/cases/`, docs `public/docs/`)
`cases.css` / shared doc styles: Georgia/serif body 17px, line-height 1.65, measure ~70ch, numbered section headings (small caps or 13px 700 sans kicker), memo header block (To / From / Date / Re), print stylesheet. Proposals look like confident corporate memos. No Nitto chrome, no HDNB chrome: paper.

## Motion

Instructor-narrated state changes (order status advancing, funnel bars drawing, chart reveals): 600-800ms ease-in-out. Direct interactions (buttons, tabs, nav): instant. `?nomotion=1` sets a root class that zeroes all animation and transition durations.

## Language

Buyer + rider UI: Bangla-first labels with English secondary (e.g. primary "অর্ডার করুন", small "Place order"). Seller, ops, dashboard, hub, cases, docs: English. Data everywhere is Bangladeshi: names, areas (Dhanmondi, Mirpur, Agrabad...), products, BDT ("Tk 450" format in Nitto surfaces, "450 BDT" in documents).

## Copy voice

Plain, concrete, senior-PM register. Sentence case. No exclamation marks. No hype words (seamless, robust, leverage, unlock, empower, streamline, world-class). The two internal proposals are deliberately persuasive corporate writing but still concrete: confident claims, real-sounding numbers, no buzzword salad.

## File ownership map

| Module | Owns |
|---|---|
| A1 | package.json, server/**, seed/**, shared/verification-catalog.js, data build |
| A2 | public/shared/** (css, fonts, icons.svg, common.js), public/index.html, login component pattern |
| A3 | public/buyer/** |
| A4 + B8 | public/slides/** |
| B1 | public/seller/** |
| B2 | public/ops/** |
| B3 | public/rider/** |
| B4 | public/dashboard/** |
| B5 | public/console/** |
| B6 | public/cases/** |
| B7 | public/docs/**, artifact text integration |
| C1 | tests/** |
| C2 | scripts/lint-content.js + fixes it finds |

Shared read-only for everyone: docs/*.md. If your work requires touching a file you do not own, report it in your final message instead of editing.

## Acceptance gates (run before declaring done)

- `node scripts/lint-content.js` clean on your files (if the script does not exist yet, self-check the hard bans by grep).
- Your surface renders with the server running and wifi off, at 1366x768 and 1920x1080 (plus 390px frame content for phone surfaces).
- Zero browser console errors.
- All your data-testids present and unique.
