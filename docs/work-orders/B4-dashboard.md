# Work order B4: dashboard

You own `public/dashboard/**`. Read: `docs/build_contract.md`, `docs/api-contract.md`, `docs/numbers.md` sections 2 and 6. The exec view: cleanest back-office surface, chart-forward, restrained. English. Its teaching job: look HEALTHY in aggregate. A student staring at this page should see a company doing great; the problems only exist in cuts this page does not show. Do not add any drill-down that reveals a problem (no per-seller-band cut, no promo funnel, no settlement histogram).

Layout: `.nb-topbar` "Nitto Bazar Analytics", subtitle "June 2026", no nav (single page).

1. **KPI row**: six stat tiles from `/api/dashboard/summary`: Orders 50,000, GMV Tk 22,500,000 (render "Tk 2.25 Cr"), AOV Tk 450, Cancellation rate 6.8%, Avg settlement 5.2 days, Tickets 22,000. Big number 30px, small grey label, small trend note vs prior month (computed from /trends, plain text "+17.9% MoM" in grey, NOT color-coded green/red except nothing: keep neutral).
2. **Checkout funnel**: horizontal bar funnel from `/api/dashboard/funnel` (58,800 -> 54,200 -> 51,900 -> 50,000) with stage conversion percentages. Looks excellent (85% end to end). Teal bars.
3. **Six-month trends**: four SVG line/bar charts from `/api/dashboard/trends`: Orders per month (bar), GMV (line), AOV vs 500 target (line + thin grey target rule at 500), Tickets (bar). Hand-rolled inline SVG: hairline axes, 3-4 gridlines, teal series, grey annotations, ~640x280 each in a 2x2 grid of neutral cards. Labeled axes, thousands separators. Charts animate their draw-in 700ms eased on load (instant under ?nomotion=1).

The settlement-days trend (3.1 to 5.2, the one aggregate that would leak a problem) is deliberately NOT charted; it appears only as the KPI tile number. This is realistic: dashboards show what someone chose to show.

Acceptance: numbers on screen EXACTLY match /api/dashboard/summary (which comes from the verification catalog); zero console errors; charts legible at 1920x1080 from the back of a room (test: axis labels >= 12px, key numbers >= 14px); testids (`dash-*`); lint clean; no rainbow, teal + greys only.
