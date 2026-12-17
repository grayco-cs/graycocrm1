# Scope finder accuracy (patch SCOPEACC, 2026-12-16)

Owner, 12/16: "That automatic scope finder from plans and estimator tool for me to review needs to be top notch. I need to make sure it's
still finding correct scopes and it has an accurate percentage."

Benchmark: `tools/tests/test_SCOPEACC.mjs`. It runs 20 made-up plan and spec sets that were labelled by hand (`tools/tests/scopeacc/docs.mjs`).
Five of them are held-out sets, written after the first fixes. The calibration pool also takes in the 7 readable ESTBENCH sets. The test runs
the real rule pass (pdftext → `_lib/planscope.js` ruleRead → mergeDrafts) with no AI and no network. No customer plans are used.

## Did it find the right scopes?

| | Precision | Recall | Hits | False positives | Misses |
|---|---|---|---|---|---|
| Before (origin/main r265) | 95.5 % | 65.3 % | 64 | 3 | 34 |
| After | 100 % | 100 % | 98 | 0 | 0 |
| Held-out sets only: before | 94.7 % | 56.3 % | 18 | 1 | 14 |
| Held-out sets only: first untuned run after the fixes | 96.8 % | 93.8 % | 30 | 1 | 2 |

The "after" numbers come from the sets the fixes were tuned on, so they are optimistic. The held-out first run (about 97 % precision and
94 % recall) is the better guide to how it does on new plans. The three things that run missed are now fixed: "ASPHALT SHINGLES" was read as
paving, "SOUND BATTS" was missed as insulation, and "ACRYLIC TUB AND VALVE" was missed as plumbing.

## Is the % honest?

Before this patch the finder showed no number, only ✅ / ⚠ / a question. For the "before" table those marks are read as ✅ ≈ 90 %,
⚠ ≈ 70 % and question ≈ 30 %.

| Bucket | Before: n | Before: stated → observed | After: n | After: stated → observed |
|---|---|---|---|---|
| 0–50 % | 13 | 30 % → 77 % | 2 | 25 % → 0 % |
| 80–90 % | 0 | — | 8 | 84 % → 100 % |
| 90–100 % | 97 | 90 % → 97 % | 120 | 97 % → 100 % |
| Weighted gap (ECE) | | 11.6 points | | 4.4 points |

How the % is worked out: each trade falls into one evidence tier, the strongest kind of evidence the documents give it. The tier's % is its
hit rate on the benchmark: (right + 1) / (found + 2), and never above 97 %. The counts are kept in `scopeacc-core.js` TIERS, and the test
fails if they drift from what the bench measures.

| Tier | Benchmark | % shown |
|---|---|---|
| Several kinds of evidence | 61 / 61 | 97 % |
| Named on one sheet (note, callout, scope line, stated quantity) | 42 / 42 | 97 % |
| Schedule or spec section | 17 / 17 | 95 % |
| Read from a scan (OCR) | 5 / 5 | 86 % |
| Sheet title only | 3 / 3 | 80 % |
| Given to others (by owner, NIC, existing to remain, no work) | 0 / 2 | 25 % |
| AI reader only, job list only, sheet number or division only | no data | 50 % (not measured) |

Each scope also says why, for example: `found: “60 MIL TPO MEMBRANE …” on sheet A-501 · spec 07 54 23 …`, with a 📄 sheet / page button.

## What was fixed at the root

- **Negation.** These phrases are now read as "not ours": "NO ROOFING WORK", "ARCHITECTURAL: NO WORK", "FOR REFERENCE ONLY", "NOT IN THIS
  CONTRACT", "OWNER FURNISHED" and "EXISTING … TO REMAIN" / "(E) … TO REMAIN". In `estfix6-core.js` this is `notOurs`.
- **Plain-language callouts.** Callouts now cover flooring, tile, paint, cabinets, doors and windows, HVAC, plumbing, electrical, fire
  sprinklers, metal buildings, sitework, paving, masonry and ceilings. Before, only framing, drywall, insulation, roofing, siding, concrete,
  gutters and demolition were read from words.
- **Spec section numbers.** Each section number now maps to its own trade (MasterFormat level 2). Examples: 09 65 → flooring, 09 30 → tile,
  23 xx → HVAC, 26 / 28 → electrical, 21 → fire. Sections like 07 92 sealants, 05 50 metal fabrications and Division 01 add no trade.
- **Scope-of-work lines.** A scope-of-work line now gives only its lead trade. "PAINT ALL WALLS AND DOOR FRAMES" is paint, not doors, and
  "CARPET TILE" is flooring, not tile.
- **Sheet titles.** "POWER PLAN" and "LIGHTING PLAN" now count as electrical, and "SPRINKLER SYSTEM" / "WET-PIPE" count as fire.
- **OCR.** Scanned pages are cleaned before they are read: "GYPSUM B0ARD" → BOARD, "SHlNGLES" → SHINGLES, "W00D" → WOOD. Scans get their
  own, lower tier.
- **"OVERHEAD DOORS".** The price filter used to read "overhead" as overhead and profit, so this line was dropped from scopes. It is kept now.
- **Quantities and prices.** None are invented, and the % and evidence never reach the bid site.

## The review (✅ Review scopes, in 📐 Plans to bid → 📝 Draft scopes)

- Scopes are listed lowest % first.
- Each scope has one-tap buttons: ✅ Keep, ✖ Not in scope and ✏️ Rename (an inline box), plus ↩ Undo.
- "Accept all ≥ 90 % with evidence" keeps those scopes in one tap.
- Each piece of evidence has a 📄 sheet / page button that opens the plan file at that page through a signed link.
- Decisions are saved with the drafts. They are also stored as labels only (trade key, tier, %, decision; no job, no customer and no plan
  words) in `sp_rows scopeacc/labels`. `GET planscope?scopelabels=1` (Owners and admins) turns those labels into the real-world
  reliability table, ready for a nightly job.

## Still open

- The benchmark sets are synthetic. The held-out run is the honest "new plans" figure. Tiers with no data (AI-only, job-list-only, sheet
  number only) show 50 % until reviewer labels fill them in.
- The jump-to-page button opens files on the bid job's plan list. Addendum PDFs read in the same run are not on that list yet.
- The published bid-site scope text still lists "COUNTS STATED ON THE PLANS". This was not changed here, but it conflicts with "sub scopes
  are materials and specs only, with no quantities", so it needs an owner decision.
