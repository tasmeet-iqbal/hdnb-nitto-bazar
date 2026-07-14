# Work order B6: the eight business cases

You own `public/cases/**`. Read: `docs/build_contract.md` (document world), `docs/numbers.md` (every figure you cite, with its V-id), and `../class3_build_spec.md` sections 4 and 5 (the narrative content and the 9-section format). These are the written artifacts a PM would actually produce; the instructor walks through them in class. Document aesthetic: memo paper, serif body, print-ready. No Nitto chrome, no HDNB chrome.

## Structure

- `index.html`: a quiet reading-room list: "Business cases, Nitto Bazar, June 2026", eight rows (case number, title, one-line constraint, depth tag "Full" or "Brief"). Neutral, printable.
- `case-p1.html` ... `case-p8.html`: one memo each. Shared `cases.css`.

## The memo template (every case)

Header block: "NITTO BAZAR INTERNAL", To: Product leadership, From: Product (PM desk), Date: 8 July 2026, Re: <case title>. Then the NINE numbered sections from the spec, exactly these headings:
1. Current constraint
2. What we analysed
3. Findings
4. Root cause
5. Size of the problem
6. Options considered
7. Recommendation
8. Success metrics
9. What we are not claiming

Findings are stated as observations tied to data cuts, not conclusions. EVERY figure carries a footnote marker resolving to a footer line citing its verification query: "[3] V14: cancellations by seller catalog band, data console." Sections 5 and 6 carry the weight. Section 9 is short, honest, specific (2-4 bullets: what the data cannot tell us).

## Depth and content per case (facts from numbers.md; write the prose yourself, plain senior-PM voice)

- **P1 Promo funnel (Full)**: constraint = campaign redemption 4.2% on 1.2M spend; funnel 30,000 / 2,700 / 1,890 / 630 / 1,260; 91% never touch the field; 952 per redemption vs 450 AOV. Root cause: buried manual entry. Options: bigger discount (attacks the wrong stage), auto-apply for eligible users, visible field with suggestion. Recommend auto-apply. Metrics: field-touch rate, redemption, CAC per redemption.
- **P2 Cart size (Full, the only case with a full 3-option comparison)**: gap 50 x 50,000 = 2.5M GMV, ~375k commission; distribution 30/32/38. Options table: A add-ons at checkout (S, modest, near-zero cost), B recommendations (M, broader, eng time), C free delivery over 500 (S build, largest apparent lift, VALUE-DESTROYING: 19,000 x 60 = 1,140,000 giveaway + 6,000 crossers at ~27,000 commission gain vs 360,000 delivery cost; net roughly minus 1.47M/month while AOV rises). Recommend A now + B next; explicitly reject C with the arithmetic. Metrics: AOV, attach rate, contribution per order.
- **P3 Stale stock (Full)**: cancels 3,400 = 6.8%; band rates 14.0 / 5.1 / 1.2; lost GMV 1.53M + ~229.5k commission; reorder 41% vs 72% (April cohort); big sellers update 4.2 SKUs/week vs 240 catalogs. Root cause: per-SKU manual updates that big catalogs cannot sustain. Options: bulk edit + CSV upload, auto-hide stale listings, penalty policy. Recommend bulk tooling + staleness auto-hide. Metrics: seller-cancel rate by band, stale-listing share, 30-day reorder.
- **P4 Rider onboarding (Full)**: 6 FTE x 35,000 + 120,000 rent = 330k/month; 450/month onboarded = 733 each; 700/month needed next year. Proposal claims 80% saving; time split 62/24/14 makes verification the human core; realistic ~70% (~4 FTE + office downsizing). Options: full self-serve, hybrid (self-serve intake + human verification), status quo + hires. Recommend hybrid. Metrics: cost per onboarding, days to active, verification queue.
- **P5 Seller payouts (Full)**: 3.1 -> 5.2 days with 4 finance staff; 1,890 sellers (63%) over 4 days; churn 11% vs 3% monthly = ~152 extra sellers lost = ~1.14M GMV/month compounding; 90% routine matches. Options: hire more finance, automate routine matches + exception queue, pay faster on platform credit. Recommend automation. Metrics: median settlement days, share over 4 days, seller churn by settlement cohort.
- **P6 Corporate partnership (Full sizing, light options)**: pitch +24,000 orders/month; 31% of the 25,000 already active (7,750), existing ~9,200 orders/month would be discounted ~68 avg = ~625,600/month giveaway; defensible incremental 5,175 orders (20% of 17,250 at 1.5/month): commission ~349,313 vs discount ~351,900 = roughly minus 2,600; combined net roughly minus 628,000/month; pitched = 4.6x defensible. Options kept light: renegotiate (new-customer-only codes), decline. Recommend renegotiate. Section 9 matters here: conversion assumptions are estimates.
- **P7 GPS tracking (Brief, one page)**: most-requested feature, ~30 eng-weeks; interviews: 7 of 8 actually need arrival certainty; WISMO 31% of tickets (6,820); 7,000 redeliveries = 420k/month; S solution: 2-hour window + 20-minutes-away SMS, ~4 weeks. Recommend the window. One page.
- **P8 Support CRM (Brief, one page)**: CRM ask ~40 eng-weeks; 80% of tickets = 3 categories (31/27/22); 4.2 tabs, 7.5 minutes; order-lookup panel ~5 weeks; 7.5 -> 4.5 min = 66,000 minutes = 1,100 hours = ~6.9 FTE capacity at 160 h/month. Recommend the panel. One page.

## Acceptance

Every figure matches numbers.md exactly and carries a V-footnote where queryable (narrative-only figures like P4 salaries get "internal estimate, not in the sandbox database"). Print preview of P2 and P3 is clean (page breaks between sections acceptable). Prose passes the voice rules: no hype words, no dashes, sentence case, observations before conclusions. Index links all 8; each case links back. Zero console errors; lint clean.
