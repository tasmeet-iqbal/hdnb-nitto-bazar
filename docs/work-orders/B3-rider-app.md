# Work order B3: rider app

You own `public/rider/**`. Read: `docs/build_contract.md`, `docs/api-contract.md`. Phone frame like the buyer app (reuse `.nb-phone`), but RUGGED, not pretty: high contrast, 18px+ text, tap targets >= 52px, plain flat surfaces, minimal imagery. Bangla-first labels with small English secondary. Copy login/common.js patterns from `public/buyer/`.

`?screen=` deep links: onboarding, deliveries.

1. **Onboarding flow** (the P4 prop, a VIEW of the current paper process, not a working signup): a stepper titled "নতুন রাইডার নিবন্ধন / New rider registration" that walks 5 steps, each a static screen describing what the applicant must do today: (1) Visit the Mirpur field office, Sunday to Thursday 10am to 4pm, bring originals; (2) Documents checklist: NID, driving licence, 2 photos, utility bill copy, guarantor's NID photocopy; (3) Paper form (render a believable dense paper-style form image made in HTML: many fields, small boxes); (4) Verification: "Your documents will be checked within 5 to 7 working days"; (5) Training: "Attend a half-day session at the field office when called". Next/back buttons. The tedium and the office-visit requirement must be legible in seconds on a projector. `rider-onboarding-next`.
2. **Deliveries**: card list of assigned orders: order id, pickup (seller name + area), drop (buyer area), COD amount to collect (big, bold, "Tk 495 নগদ নিন") or "Prepaid". One big action button per state: "পিকআপ করেছি / Picked up" then "ডেলিভারি সম্পন্ন / Delivered". Post then refetch. Completed deliveries collapse to a done row. `rider-pickup`, `rider-deliver`.

Acceptance: live pass (pick up and deliver the demo order; COD payment flips to collected; buyer tracking shows delivered). Bangla renders without tofu. Zero console errors, testids, lint clean. Frame scales at 1366x768 and 1920x1080.
