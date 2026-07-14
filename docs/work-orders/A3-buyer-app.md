# Work order A3: buyer app (the reference surface)

You own: `public/buyer/**` and `public/assets/products/**`. Read first: `docs/build_contract.md`, `docs/api-contract.md`, `docs/featured.md`. You are the quality reference: every other Nitto surface will copy your patterns, so polish matters more here than anywhere else. Premium consumer app bar: think Daraz-level layout discipline with Stripe-level restraint. Uses A2's nitto.css/common.js/icons (if A2 is still in flight, code against the documented class names and tokens; do not fork your own token values).

## Frame and structure

Everything renders inside the `.nb-phone` frame (390x844) centered on a quiet `--nb-bg` page. Single `index.html` + `buyer.js` + `buyer.css` (page-specific refinements only; tokens come from nitto.css). Client-side screen switching via a `?screen=` param and history pushState (deep links: `home`, `product&id=`, `cart`, `checkout`, `address`, `payment`, `confirm&id=`, `orders`, `track&id=`). Honor `?nomotion=1`.

## Screens

1. **Login** (first entry, per A2 pattern): NittoBazar wordmark, Bangla primary button.
2. **Home**: search bar, horizontally scrollable category chips (from the 8 categories), featured grid of the 16 manifest products (image, name_bn primary + name_en small, Tk price), bottom tab bar (Home / অর্ডার Orders). Cart badge count top-right.
3. **Product page**: image, name_bn + name_en, price, seller name + rating, stock line: in stock ("স্টকে আছে") or out; ALWAYS show "Stock updated <relative time>" computed against FROZEN_NOW from /api/meta. For stale products this reads "Stock updated 6 weeks ago" in warning amber: this is the P3 teaching prop, make it visible but not cartoonish. Quantity stepper, add-to-cart primary button (Bangla primary label), reviews section listing seeded reviews when present.
4. **Cart**: line items with qty steppers, item total, delivery fee Tk 60, grand total, checkout button.
5. **Checkout** (the P1 prop, follow exactly): order summary, address block, payment method selector (Cash on delivery / Online payment, COD default). The promo entry is a single small grey text link "Have a code?" placed BELOW the payment section, collapsed by default; clicking expands a small input + Apply button. No autofocus, no suggestion, no banner anywhere mentioning promo codes. On valid NEWUSER50: show discount line and reduce payable. On invalid: small red "Invalid code". The friction must be honest: a real buried field, not a parody.
6. **Address entry**: name, phone, area (select with BD areas), street address; pre-filled for the demo persona so the live demo is fast.
7. **Confirmation**: order id, big check icon (SVG), items, totals, "Track order" button.
8. **Order tracking**: vertical status timeline (placed -> accepted -> handed over -> assigned -> picked up -> delivered) with the current state highlighted; delivery attempts listed if present. NO map, NO rider location: status text only (this absence is P7's point). Estimated delivery line: "Expected within 2 to 3 days".
9. **Orders list**: the persona's orders with status pills.

## Product images

Featured products need real images at `public/assets/products/p1.jpg` ... `p16.jpg`. Write `scripts/fetch-assets.js` (you own it): downloads a curated list of free-license photos matching each manifest item (search Unsplash/Pexels direct CDN URLs; verify HTTP 200, content-type image, > 15KB; retry alternates on failure). Any item that cannot be fetched gets a generated fallback `p<id>.svg`: neutral light-grey tile, category icon centered, NO tinted background. The UI must look composed with any mix of jpg/svg. Non-featured products always use the category SVG fallback. Run the script; commit results.

## Motion

Screen transitions: quick fade/slide 200ms (interactive, stays fast). The order-tracking timeline advancing to a new state (after the live demo delivers): animate the step fill 600-800ms eased. Everything obeys nomotion.

## Acceptance

1. Full happy path in the browser against the running server: login -> browse -> product -> cart -> checkout COD -> confirm -> track shows "placed". (If A1's server is not ready, build against the contract and verify as soon as it is; do not finish without a live pass.)
2. Promo behaviors: NEWUSER50 applies 50 off; garbage code shows error; the field is genuinely hard to notice (fresh-eyes test: it must not draw the eye on the checkout screen).
3. Stale-stock prop visible on at least one seeded big-seller product reachable via search.
4. Bangla renders correctly (Noto Sans Bengali/Nirmala UI, no tofu boxes), phone frame scales cleanly at 1366x768 and 1920x1080, zero console errors, all testids present (`buyer-*`), lint self-check clean.
