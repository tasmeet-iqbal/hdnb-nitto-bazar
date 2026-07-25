# Class-day runbook: Nitto Bazar sandbox

One page. Print it or keep it on the phone.

## Start (2 minutes)

1. Open a terminal in `C:\HDNB\class-03\app`
2. `npm start`
3. Browser to `http://localhost:4173/` and press F11 for fullscreen
4. The hub is your home base all night. Slides open from the first tile; sandbox jumps from slides open in a second tab, so the deck never loses its place. Close stray tabs before starting.

## Pre-class checklist (run the evening before AND 15 minutes before class)

- [ ] `npm start` boots without complaint (it refuses to start if the data failed verification; if that happens run `npm run seed` once, ~25s, then `npm start`)
- [ ] Press **Reset data** on the hub, confirm, wait for the done state
- [ ] Turn wifi OFF, reload the hub, click into Buyer and Slides: everything must still render (it will; nothing loads from the internet)
- [ ] Projector at 1920x1080 if possible; the deck letterboxes cleanly at anything else
- [ ] Open the SQL console once and run the V08 preset: it should say 3,400

## The live demo click script (spec section 7, ~6 minutes)

Every step is manual; nothing moves unless you click. Between personas you go back to the hub tab and click the next tile. Each app shows a one-click pre-filled login the first time.

1. **Buyer** tile -> log in -> pick a featured product -> add to cart -> cart -> checkout -> keep Cash on delivery -> place order. Say the order id out loud.
2. **Seller** tile -> log in -> Orders: the new order is at the top -> Accept -> Mark handed over.
3. **Ops** tile -> log in -> Orders (handed over filter is the default) -> Assign rider -> pick any Dhaka rider -> Assign.
4. **Rider** tile -> log in -> the delivery card shows pickup, drop, and the COD amount -> Picked up -> Delivered.
5. Back to **Buyer** -> Orders -> the order shows Delivered on the timeline.
6. Back to **Seller** -> Payouts -> the pending bucket now includes this order.

If a step ever refuses (wrong state), you clicked out of order; the error names the current status. Just do the missing step.

## The three console moments worth doing live

- **V08** Seller cancels June -> 3,400 (after the P3 reveal, when someone doubts the number)
- **V24** promo_field_focused -> 2,700 against 30,000 checkouts (P1, the 9%)
- **V19 / V20** reorder after cancellation 41.0 vs baseline 72.0 (P3's invisible churn)

Pick the preset from the dropdown, hit Run in front of them. Big number renders large on purpose.

## Recovery moves

| Symptom | Move |
|---|---|
| Server window closed / crashed | Rerun `npm start`. State survives; you lose nothing. |
| Demo got tangled mid-flow | Hub -> Reset data -> rerun the click script from step 1. Reset takes ~2 seconds and restores the exact seeded state. |
| A page looks stale after reset | Reload the tab (Ctrl+R). |
| Browser fullscreen lost | F11. Deck position survives reload (the URL hash keeps your slide). |
| Everything is on fire | Close terminal, `npm start`, hub, Reset data. Total cost: under a minute. |

## Numbers you may get asked about

Every figure in the deck and the case memos footnotes a V-number. All 60 live in the SQL console preset list; any of them can be run live. The dashboard, the verifier, and the console all read the same queries, so nothing can disagree with anything else.

The demo seller (999002) now sits in the big band, so repeated live stock edits of its stale products nudge V22 (1,050 / 250 = 4.2): about 12 edits fit before it rounds to 4.3. Reset data restores 4.2. Editing an already-fresh page-1 featured item does not move it, since it is already inside the 7-day window.
