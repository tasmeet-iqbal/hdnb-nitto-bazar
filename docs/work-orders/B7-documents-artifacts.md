# Work order B7: documents tile + qualitative artifacts

You own `public/docs/**` and the artifact TEXTS (which you also load into the DB via `seed/artifacts.js`, a file you create; A1's seed.js already inserts placeholder reviews/tickets, your file REPLACES their bodies post-seed or is invoked by seed.js if you find a clean hook; coordinate by reading seed.js, do not restructure it). Read: `docs/build_contract.md` (document world), `docs/numbers.md`, `../class3_build_spec.md` section 10. This is a writing job more than a coding job. The traps in the whole class live in these texts: they must be credible, messy where real data is messy, and persuasive where the spec demands persuasion.

## The documents tile (`public/docs/index.html` + pages)

Reading room, document aesthetic. Sections: Internal proposals (3), User research (1 pack), Voice of the customer (tickets + reviews, links into the ops console and a combined reader page). Each document gets its own page with the memo styling from cases.css (you may reference `../cases/cases.css`).

## Artifact briefs (write these texts; quality bar: a student should nod along)

1. **Marketing proposal: corporate partnership (the P6 trap).** 700-900 words, memo format, From: Growth Marketing. Confident, competent business writing: the deal (25,000 employees, 15% off capped at 100), the projection (+800 orders/day, +24,000/month), activation plan, a competitor-urgency angle, a small sensitivity table that looks rigorous but assumes zero existing overlap. The flaw must be REAL but unstated: nowhere does it ask how many employees already buy. No strawman: this reads like a memo that gets approved.
2. **Ops proposal: self-serve rider onboarding (the P4 trap).** 500-700 words, From: Operations. Solid case for digitizing intake, correct cost baseline (330k/month, 733 per onboarding, 450/month volume, 700 needed), and the one overreach: "will free up 80% of current workforce bandwidth", stated once as a headline and once in the summary, never broken down by activity. Otherwise credible and even likable.
3. **Support request: unified CRM (the P8 setup).** 300-400 words, an earnest email-style note from the Support lead. Real pain (4.2 tabs, repeated questions), the leap: "we need a full CRM with complete customer 360". Includes the detail that gives the S-solution away to a careful reader: "most tickets are the same three questions".
4. **Interview pack (P7): 8 buyer interview excerpts**, 100-150 words each, transcript style with interviewer probes. All 8 ask for live GPS tracking. In 7, one probe deeper ("what would you do with the map?") surfaces some version of "I do not know when to be home" (vary the wording: office worker, student, mother arranging a neighbor, etc.). The 8th genuinely just wants the map (gadget lover). Bangladeshi names, natural code-mixed speech rendered in English with occasional Bangla phrases.
5. **25 support tickets** (replace seeded verbatim bodies): messy, varied length (10-80 words), typos, anger, politeness, one all-caps. Distribution per spec: heavy on seller cancellations (9) and delivery fee complaints (6), some WISMO (5), refund (3), billing (2). ZERO tickets about payouts, onboarding, or promo codes. Categories must match the ticket category column values in numbers.md.
6. **20 app reviews** (replace seeded bodies): star-rating voice, short, skewed the same way (cancellations, fees). Include exactly ONE articulate outlier: a long, well-written 2-star review that diagnoses the stale-inventory problem correctly ("sellers clearly do not update stock...") , representing almost nobody: it should read smarter than everything around it.

## Integration

- Tickets and reviews land in the DB (support_tickets bodies with correct categories + June dates; app_reviews with ratings 1-5 skewed low for complainers). Verbatim tickets carry `meta='{"verbatim":1}'` so the ops console sorts them first. RERUN `node seed/verify.js` after your integration: still 60/60 (you must not change any counts, only bodies/meta of existing rows, or insert-and-delete in a way that preserves every asserted figure; safest is UPDATE of existing rows).
- Reviews attach to featured products (product page shows them via the existing API).
- The proposals/interviews are HTML pages only, not DB rows.

## Acceptance

Verify 60/60 green after integration. Every text passes the bans (no dashes, no emojis) while still reading human. The two proposals pass this test: shown to a smart reader for 60 seconds, they raise no red flag. The docs index renders cleanly; every page printable; lint clean.
