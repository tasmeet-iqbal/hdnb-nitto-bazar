# Work order A2: design system + hub + shared frontend

You own: `public/shared/**` (nitto.css, hdnb.css, common.js, icons.svg, fonts/), `public/index.html` (the hub), and the fake-login pattern. Read first: `docs/build_contract.md` (the three visual worlds section is your spec), `docs/api-contract.md` (meta, session, reset endpoints).

## Fonts (build-time downloads, runtime offline)

Download into `public/shared/fonts/` and wire via @font-face in the css files:
- Inter woff2, weights 400/500/600/700. Try `https://cdn.jsdelivr.net/npm/@fontsource/inter@5/files/inter-latin-<weight>-normal.woff2`; if 404, list the package (`https://cdn.jsdelivr.net/npm/@fontsource/inter@5/files/`) and adapt.
- Noto Sans Bengali woff2, weights 400/600/700, bengali subset, from `@fontsource/noto-sans-bengali@5` the same way. Fallback stack everywhere Bangla appears: `"Noto Sans Bengali", "Nirmala UI", sans-serif`.
- Montserrat: copy the base64 @font-face blocks from `C:\HDNB\class02_site\css\fonts.css` into hdnb.css (do not link across sites). Verify each downloaded file is a valid woff2 (> 10KB, correct magic bytes are fine to skip; size check suffices).

## nitto.css

Implement every token in build_contract exactly. Provide a small component layer (document each class in a comment header): `.nb-card` (the ONE neutral card), `.nb-btn` / `.nb-btn-primary` / `.nb-btn-ghost`, `.nb-pill[data-status]` (the five status colors), `.nb-table` (dense variant `.nb-table-dense`), `.nb-input`, `.nb-field`, `.nb-topbar` (app header with wordmark), `.nb-phone` (the 390x844 frame: rounded bezel, subtle shadow, scales down via transform when viewport is short; content area scrolls), `.nb-money` (tabular numerals). Include the NittoBazar wordmark as a reusable inline SVG snippet documented in a comment (text in Inter 700 + simple basket mark, teal).

## hdnb.css

Tokens + kicker/heading/card styles per build_contract. Used by hub only (slides has its own copy of tokens inside deck.html later; A4 handles that).

## icons.svg

One SVG sprite (`<symbol>` per icon, 24x24 viewBox, stroke-based, 1.75px stroke, currentColor): presentation, cart, store, headset, bike, chart, file-text, folder, database, search, chevron-right, chevron-left, check, x, package, truck, clock, alert-triangle, printer, refresh, log-in, arrow-left. Consistent geometry, lucide-like simplicity, hand-authored.

## common.js

`window.NB`: `api(path, opts)` fetch wrapper (JSON, error surfacing), `getMeta()` cached, `session(persona)`, `money(n)` -> "Tk 1,190", `fmtDate(iso)`, `applyNoMotion()` (reads ?nomotion=1, sets class on <html>; call on every page), `el(tag, attrs, children)` tiny DOM helper, `statusPill(status)` -> element. No framework.

## The hub (public/index.html)

HDNB world. Header: kicker "HDNB PM BOOTCAMP, CLASS 3", h1 "Nitto Bazar teaching sandbox", sub-line one sentence, clock chip "Today: 10 Jul 2026" (from /api/meta), Reset button (ghost, confirm dialog: "Restore the database to its seeded state?", POST /api/admin/reset, show a done state). Grid of 9 tiles (responsive, 3x3 at 1920):

| Tile | Icon | Caption | Link |
|---|---|---|---|
| Slides | presentation | The class deck | slides/deck.html |
| Buyer app | cart | Shop as a customer | buyer/ |
| Seller portal | store | Run a shop | seller/ |
| Ops console | headset | Back office | ops/ |
| Rider app | bike | Deliver orders | rider/ |
| Dashboard | chart | The numbers, in aggregate | dashboard/ |
| Business cases | file-text | Eight problems, written up | cases/ |
| Documents | folder | Proposals, interviews, research | docs/ |
| SQL console | database | Ask the database directly | console/ |

Tiles: neutral cards per the hard bans, pointer cursor, hover border-ink, whole tile clickable, `data-testid="hub-tile-<name>"`. A small grey caption line under the grid: "Click a tile to enter. Everything runs on one local database."

## Fake login pattern

A reusable snippet (document it in a comment block in common.js, and build it as `public/shared/login.js` if cleaner): full-screen login card per world (Nitto-styled for the four apps), app wordmark, pre-filled phone/email + password dots, one primary button "Log in" (`data-testid="login-enter"`), tiny grey caption "Demo login, credentials pre-filled". On click: POST /api/session with the surface's persona, then reveal the app. Persona and copy are parameters. Buyer/rider variants use Bangla primary labels ("লগ ইন করুন").

## Acceptance

1. Hub renders offline (after your font downloads), zero console errors, fonts actually load (check computed font-family).
2. Reset button works end to end against the running server (coordinate: A1 may still be building; if the API is not up yet, verify with a stub and note it).
3. All 9 tiles navigate (target pages may 404 while other agents build; that is fine, links must be correct).
4. Lint self-check: no dashes/emojis/external URLs in your files. 1366x768 and 1920x1080 both clean, no horizontal scroll.
