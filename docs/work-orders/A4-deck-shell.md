# Work order A4: deck shell + sample slides

You own: `public/slides/**`. Read first: `docs/build_contract.md` (HDNB world), `docs/numbers.md` section 3 (for the sample content), `../class3_build_spec.md` sections 2-4 (story). You are building the SHELL and six sample slides that set the visual language; B8 will author the full ~50-slide deck inside your shell, so structure for that: clean slide markup patterns, documented CSS classes, easy to append slides.

## Mechanics (vendored from the frontend-slides skill, adapted)

- Try fetching `https://raw.githubusercontent.com/zarazhangrui/frontend-slides/main/viewport-base.css`; save as `public/slides/viewport-base.css`. If unreachable, implement it from this spec: fixed 1920x1080 `.deck-stage` with `transform-origin: 0 0`, slides as absolutely positioned 1920x1080 `<section class="slide">`, hidden via `visibility:hidden; opacity:0; pointer-events:none`, shown via `.active`/`.visible`, JS letterbox scaling `factor = min(innerWidth/1920, innerHeight/1080)` applied as translate+scale, `.deck-controls` fixed outside the stage, `@media print` one slide per 1920x1080 page with page breaks, reduced-motion support.
- `deck.html` is SELF-CONTAINED except viewport-base.css and the shared Montserrat: inline all deck CSS and JS. No web fonts, no CDN (override the skill's Fontshare rule; copy the Montserrat base64 @font-face from `C:\HDNB\class02_site\css\fonts.css` into an inline <style>).
- Complete the navigation JS fully (the skill leaves it sketched): arrow keys, Space, PageUp/PageDown, Home/End, click right/left thirds of the stage for next/prev, touch swipe, slide counter "12 / 50" in `.deck-controls`, URL hash `#12` kept in sync so reload and back/forward preserve position. `.reveal` children stagger in (120ms steps, 500ms each, eased) when a slide activates; `?nomotion=1` and print disable all motion.

## HDNB deck theme

Slide canvas: white. Montserrat everywhere. Kicker (blue #008EF8, 800, letter-spacing .14em, uppercase, 22px at deck scale), h1 44-64px ink, body 26-30px, generous margins (120px sides). A thin footer strip on content slides: left "HDNB PM Bootcamp, Class 3", right slide number. Layout classes to provide and document: `.s-title` (cold open), `.s-section` (act divider: huge kicker + number), `.s-content` (heading + prose/bullets), `.s-stat` (one giant number + label + one-line source), `.s-table` (heading + clean table), `.s-artifact` (a styled quote block that looks like a ticket/review/memo excerpt), `.s-demo` (heading + big "Open in sandbox" button). Tables: hairline borders only, no zebra fills.
"Open in sandbox" pattern: `<a class="s-link" target="_blank" href="../buyer/index.html?screen=checkout">` styled as a large HDNB-blue button with an arrow icon; opens in a new tab so the deck keeps its position. Document the pattern for B8.

## Six sample slides (real content, no placeholder text)

1. `.s-title`: kicker "HDNB PM BOOTCAMP, CLASS 3", title "Finding the problem worth solving", subtitle "Nitto Bazar: a company that grew fast, and what growth broke".
2. `.s-section`: "Act 1. Where problems come from".
3. `.s-content` (theory sample): heading "Growth breaks things quietly", three short bullets drawn from spec section 2 (payouts slowed, catalogs went stale, onboarding queued).
4. `.s-table` (Act 2 sample): "Nitto Bazar at a glance", the baseline figures table from numbers.md (orders 50,000, AOV Tk 450, GMV Tk 22.5M, commission 15%, COD 70%, sellers 3,000, agents 1,200, tickets 22,000).
5. `.s-stat` + `.s-demo` combo (Act 3 sample, P1): kicker "PROBLEM 1", stat "91%" with label "of eligible buyers never touch the promo field", source line "events: checkout_viewed vs promo_field_focused, June", and the Open-in-sandbox button deep-linking to buyer checkout.
6. `.s-content` (Act 5 sample): "What we are not claiming", two lines on intellectual honesty in business cases.

## Acceptance

1. Deck renders offline at any window size, letterboxed correctly; print preview shows one slide per page.
2. All nav inputs work; hash position survives reload; reveal animation elegant (500ms eased), instant under nomotion.
3. Deep-link button opens the buyer app in a new tab.
4. Zero console errors; lint self-check (no dashes, no emojis, no external URLs at runtime); Montserrat actually renders (not fallback).
5. A short comment block at the top of deck.html documenting the layout classes and the append-a-slide recipe for B8.
