# Work order B8: the full teaching deck (~55 slides)

You own `public/slides/deck.html` (extend A4's shell; keep its mechanics, theme, and layout classes untouched; read its header comment for the append recipe). Read: `docs/build_contract.md`, `docs/numbers.md`, `../class3_build_spec.md` (whole thing), and skim `C:\HDNB\M02_bank_00_INDEX.md` + `C:\HDNB\business-fundamentals-teaching-playbook.md` for the instructor's class 2 voice. The instructor is a senior PM teaching working adults at 9pm; the deck is speaker-led (low density: one idea per slide, 1-3 short bullets max, big type). She talks; slides anchor.

Voice: plain, concrete, senior. Sentence case. No rhetorical questions as headings except the two designed beat slides. No hype words. NO em/en dashes. Numbers formatted with thousands separators, "Tk" for money on slides.

Deep-link buttons (`.s-demo` pattern from the shell): always `target="_blank"`. Console links use `../console/index.html?preset=Vxx&run=1`.

## Slide-by-slide outline (write final copy from these beats; keep order and links exact)

ACT 1: THEORY
1. s-title: kicker HDNB PM BOOTCAMP, CLASS 3; title "Finding the problem worth solving"; sub "Nitto Bazar: a company that grew fast, and what growth broke". (A4 built this; keep.)
2. s-content: "Tonight": find problems, size them in taka, choose with a straight face. Three lines.
3. s-section: "Act 1. Where problems come from".
4. s-content: "Growth breaks things quietly" (A4 built; keep or refine copy).
5. s-content: "The symptom and the cause rarely sit together": one marketplace example in two lines (buyer sees cancellations; seller's stock tool caused them).
6. s-content: "Five places problems announce themselves": tickets, reviews, interviews, dashboards, proposals. One line: each source lies in its own way.
7. s-content: "Tickets lie by volume": loud is not the same as large. What users notice is not what costs most.
8. s-content: "Interviews lie by solution": users report the fix they imagined, not the problem they have.
9. s-content: "Proposals lie by confidence": a well-written claim is still a claim.
10. s-content: "Dashboards lie by aggregate": healthy averages hide sick segments.
11. s-content: "The funnel is the diagnostic": every adoption problem is people falling out of a sequence of steps. Find the step.
12. s-content: "Size it or it is a vibe": reach x frequency x cost in taka per month. Cost problems count the same as revenue problems.
13. s-content: "The question nobody asks: what does the solution cost when it WORKS": plant it, promise it returns in Act 4.

ACT 2: THE COMPANY
14. s-section: "Act 2. Nitto Bazar".
15. s-content: the story: fictional BD marketplace (say fictional on the slide in a small footnote line), six months of roughly 18% monthly growth, COD-heavy. Growth was the strategy; tonight is the bill.
16. s-table: "At a glance" (A4 built; keep): 50,000 orders, Tk 450 AOV vs Tk 500 target, Tk 2.25 Cr GMV, 15% commission, 70% COD, 3,000 sellers (was 1,100), 1,200 riders, 22,000 tickets, 5 cities.
17. s-content: "Four people, one platform": buyer, seller, ops, rider. The same order passes through all four hands.
18. s-demo: "Watch one order travel": button to the hub (../index.html). Live demo beat: place, accept, hand over, assign, pick up, deliver.
19. s-content: "What growth did while nobody watched": settlements 3.1 to 5.2 days; big catalogs stopped updating stock; rider onboarding queued; marketing spent harder. Four short lines.
20. s-content: "Day one at your desk": the eight, one line each, numbered P1 to P8. Close: you cannot do them all.

ACT 3: EIGHT PROBLEMS (pattern per problem: artifact/symptom -> beat question or data cut -> size -> lesson)
P1:
21. s-artifact: Marketing's note, quoted: campaign reached nearly everyone, redemption 4.2%, "the offer is not attractive enough, we should raise the discount." Kicker PROBLEM 1.
22. s-content (beat): heading "Would you raise the discount?" one line: what would you check first? (pause slide)
23. s-stat + demo (A4 built the pattern; keep): "91%" never touch the promo field; funnel 30,000 / 2,700 / 1,890 / 1,260; buttons: buyer checkout (../buyer/index.html?screen=checkout) and console V24 run.
24. s-content: lesson: adoption is a funnel problem; a bigger discount improves a stage nobody reaches. Cost per redemption Tk 952 against Tk 450 AOV. (console V29 link optional)
P2:
25. s-artifact: the target memo line: AOV Tk 450 against a Tk 500 target; three campaigns, no movement. Kicker PROBLEM 2.
26. s-table: the distribution: 30% under 400, 32% at 400-499, 38% at 500 plus; the gap = Tk 25 lakh GMV/month (console V05-V07 link).
27. s-table: three options: add-ons (S), recommendations (M), free delivery over Tk 500 (S build, biggest apparent lift).
28. s-stat: "minus Tk 14.7 lakh per month": option C's arithmetic on one slide: 19,000 free rides given away (Tk 11.4 lakh), the crossers cost more in delivery than they add in commission. AOV goes UP while the business loses. Lesson line: score the cost of success, not just the odds of it.
P3:
29. s-artifact: two verbatim buyer tickets about seller cancellations (pull from B7's texts once landed; placeholders marked TODO-B7 until then). Kicker PROBLEM 3.
30. s-content: chase the number: 6.8% of orders cancelled by sellers, 3,400 last month. Cut by catalog size: 14.0% vs 5.1% vs 1.2% (console V14 run link). Big catalogs cancel 12x small ones.
31. s-demo: "See the seller's tool": button to seller stock screen (../seller/index.html?screen=products). One line: 240 SKUs, updated 4.2 per week, one modal at a time.
32. s-stat: "41% vs 72%": buyers who got cancelled reorder at 41% in 30 days, baseline 72% (console V19/V20). The churn never files a ticket. Lesson: symptom on one side of the marketplace, cause on the other.
P4:
33. s-artifact: Ops proposal excerpt: self-serve onboarding "will free up 80% of current workforce bandwidth". Kicker PROBLEM 4.
34. s-content: the cost today: Tk 3.3 lakh/month, Tk 733 per rider, 450/month now, 700 needed next year (console V44). Demo button: rider onboarding flow (../rider/index.html?screen=onboarding).
35. s-content: scrutiny: the 6 FTE split 62% data entry, 24% verification judgment, 14% training. Self-serve kills the first, in-app kills the third, judgment stays human. Real saving ~70%. Lesson: a proposal's headline number is a claim.
P5:
36. s-artifact: seller-side symptom: settlement crawled from 3.1 to 5.2 days while the finance team stayed at 4 people. Demo button: seller payouts (../seller/index.html?screen=payouts). Kicker PROBLEM 5.
37. s-stat: "63%": 1,890 of 3,000 sellers now settle in over 4 days (console V38 run).
38. s-content: the churn math: 11% monthly churn in the slow cohort vs 3% in the fast one; ~152 extra sellers lost every month; ~Tk 11.4 lakh GMV walking out, compounding (console V40).
39. s-content: 90% of settlements are routine matches. Automate the routine, humans take exceptions. Lesson: a manual process that worked at 1,100 sellers silently became a product problem at 3,000.
P6:
40. s-artifact: the partnership memo header + the claim: signed corporate, 25,000 employees, "+24,000 orders per month". Button: the full memo (../docs/, TODO-B7 exact page). Kicker PROBLEM 6.
41. s-content: the question the memo never asks: how many of the 25,000 already buy from us? 31%. Their 9,200 monthly orders would now be discounted ~Tk 68 each: Tk 6.3 lakh/month for behaviour that already happens (console V31-V33).
42. s-stat: "4.6x": the pitched 24,000 vs the defensible 5,175, which nets roughly minus Tk 2,600. Combined: about minus Tk 6.3 lakh/month. Lesson: opportunities arrive as claims; cannibalisation is the question nobody in the room asks.
P7:
43. s-artifact: interview lines: "give us live tracking like food delivery" and, after one probe, "I just do not know when to be home" (7 of 8). Kicker PROBLEM 7.
44. s-content: the L and the S: live GPS ~30 engineer-weeks plus infra forever; a 2-hour window plus a 20-minutes-away SMS ~4 weeks. WISMO is 31% of tickets (6,820); 7,000 redeliveries burn Tk 4.2 lakh/month (console V48). Lesson: users report solutions; probe for the need.
P8:
45. s-artifact: Support's ask: a full CRM, customer 360, ~40 engineer-weeks. Kicker PROBLEM 8.
46. s-content: 80% of tickets are the same three questions; agents open 4.2 tabs to answer them; 7.5 minutes each. An order-lookup panel: ~5 weeks, 7.5 to 4.5 minutes, ~6.9 FTE of capacity back (console V54/V55). Lesson: the same move works on internal users.

ACT 4: CHOOSING
47. s-section: "Act 4. You cannot do all eight".
48. s-table: the eight side by side: name, monthly size in Tk, type (revenue leak / cost / trap / opportunity), confidence (verified in data vs estimated). Fill from numbers.md; P6 shows as NEGATIVE if accepted as pitched.
49. s-content: where impact-vs-effort lies: it misses cost-of-success (P2C), swallows claims whole (P4, P6), and ignores compounding (P5) and invisible churn (P3).
50. s-content (beat): "Rank them. Defend it." The live exercise: no single right answer tonight; the defense is the deliverable. Two lines of instruction.
51. s-content: what a defensible ranking sounds like: verified size beats claimed size; compounding beats static; recovering waste beats chasing upside at equal size. Close of act: the argument matters more than the order.

ACT 5: WRITING IT DOWN
52. s-section: "Act 5. The business case".
53. s-content: the nine sections (list them compactly); button to the cases tile (../cases/). One line: findings are observations, recommendations come last.
54. s-content: "What we are not claiming": the section that makes readers trust the other eight. Overclaiming is how junior cases die.
55. s-title (close variant): "Find it. Verify it. Size it. Choose." Homework line: pick one problem, write the case, check your numbers in the console. Footer: HDNB PM Bootcamp.

## Acceptance

All ~55 slides present in order; every deep link resolves (hub, buyer checkout, seller products/payouts, rider onboarding, console presets with run=1, docs, cases); nav + hash + print still work; every number matches numbers.md; TODO-B7 placeholders resolved if B7's texts exist by the time you finish (check `public/docs/`), otherwise clearly marked; lint clean (no dashes, no emojis, no external URLs); reveal timing per contract; readable from the back row (body >= 26px at deck scale).
