// test_ESTPASTE_fn.mjs — patch ESTPASTE: the reader behind "Bring in from Claude" (tools/estpaste_core.js) and the server's two extra
// answers (estimate-read.js what:'copy' / 'place'), with made-up pasted answers of every shape a chat gives. No browser, no internet, no AI.
import { createRequire } from 'module'; import path from 'path';
const rq = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), R = rq(ROOT + '/tools/estpaste_core.js');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const L = r => r.lines.map(l => [l.sec, l.desc, l.qty, l.unit, l.price, l.total, l.type].join('|')), sum = r => R.rawSum(r.lines), near = (a, b) => Math.abs(a - b) < 0.011, has = (a, rx) => a.some(x => rx.test(x));
const lefts = r => r.left.map(x => x.t);
/* NOTHING MISSED: every number and every word of 5+ letters of the text is somewhere in what came out */
const missing = (txt, r) => { const all = JSON.stringify(r).toLowerCase(), nums = new Set(Object.keys(R.numbersIn(JSON.stringify(r).replace(/"n":\d+/g, ''))).map(Number)); r.lines.forEach(l => [l.qty, l.price, l.total].forEach(v => v != null && nums.add(Math.abs(v)))); r.alts.forEach(a => a.amt != null && nums.add(Math.abs(a.amt)));
  return Object.keys(R.numbersIn(txt.replace(/^\s*\d{1,3}[.)]\s/gm, '').replace(/^\|?\s*\d{1,2}\s*\|/gm, ''))).map(Number).filter(n => !nums.has(n) && !nums.has(n * 1000) && all.indexOf(String(n)) < 0); };

console.log('1. a markdown table with costs, an exclusions list, clarifications, terms');
const A1 = `# Estimate: Sample Clinic Renovation

**Client:** Sample Builders LLC
**Location:** 100 Test Avenue, Memphis, TN 38103
**Bid due:** January 15, 2027

## Scope of Work
Interior renovation of a one-story clinic. Work includes demolition, framing, drywall and paint.

## Line Items
| Division | Description | Qty | Unit | Unit Cost | Total |
|---|---|---:|---|---:|---:|
| 02 Demolition | Remove existing partitions | 850 | SF | $3.25 | $2,762.50 |
| 09 Finishes | Hang and finish 5/8" Type X drywall, level 4 | 12,400 | SF | $2.85 | $35,340.00 |
| 09 Finishes | Paint walls, 2 coats | 12,400 | SF | $0.95 | $11,780.00 |
| 08 Openings | Hollow metal door, frame and hardware | 6 | EA | $1,150.00 | $6,900.00 |
| **Total** | | | | | **$56,782.50** |

## Exclusions
- Permits and impact fees
- Asbestos or lead abatement
- Fire alarm and sprinkler work
- Night or weekend work

## Clarifications
- Price is based on normal working hours.
- Owner to clear furniture before work starts.

## Payment Terms
Net 30

Let me know if you want me to adjust the quantities!`;
let r = R.read(A1);
ok(r.fields.job === 'Sample Clinic Renovation' && r.fields.customer === 'Sample Builders LLC' && /100 Test Avenue/.test(r.fields.address) && r.fields.due === '2027-01-15', 'job, customer, address and due date each in their place', r.fields);
ok(r.lines.length === 4 && near(sum(r), 56782.5) && r.totals.length === 1 && near(r.totals[0].v, 56782.5), '4 lines, their sum is the text\'s total (the total row is not a line)', L(r));
ok(r.lines[1].desc.indexOf('5/8" Type X') > 0 && r.lines[1].qty === 12400 && r.lines[1].price === 2.85 && r.lines[1].sec === '09 Finishes', 'a description with 5/8" stays whole; quantity 12,400 and 2.85 exact', r.lines[1]);
ok(r.exc.length === 4 && r.notes.length === 2 && r.pay[0] === 'Net 30' && r.scope.length >= 1, '4 exclusions, 2 clarifications, Net 30, the scope', { exc: r.exc, notes: r.notes, pay: r.pay, scope: r.scope });
ok(lefts(r).length === 1 && /Let me know/.test(lefts(r)[0]), 'the chat\'s closing sentence is "Not placed yet" — said, not dropped', lefts(r)); ok(!missing(A1, r).length, 'no number of the text is lost', missing(A1, r));

console.log('2. bullets by division, sell prices, inline exclusions');
const A2 = `**Sample Warehouse Office Build-Out**

**Division 03 – Concrete**
- Saw cut and patch slab – 120 LF @ $18.00/LF = $2,160
- Pump truck: $850

**Division 09 - Finishes**
* Acoustical ceiling tile, 2,200 SF @ $4.10/SF = $9,020
* Vinyl base 640 LF @ $2.25 = $1,440

Total price to customer: $13,470

**Exclusions:** permits, bonding, hazardous materials, after-hours work
**Inclusions:** daily cleanup, dump fees
**Duration:** 3 weeks`;
r = R.read(A2);
ok(r.lines.length === 4 && near(sum(r), 13470), '4 lines under two divisions = 13,470', L(r)); ok(r.lines[0].qty === 120 && r.lines[0].unit === 'LF' && r.lines[0].price === 18 && /Saw cut and patch slab/.test(r.lines[0].desc) && /Concrete/.test(r.lines[0].sec), '"120 LF @ $18.00/LF = $2,160" is a quantity, a unit, a price and a total', r.lines[0]);
ok(r.exc.length === 4 && r.inc.length === 2 && r.dur.length === 1, 'exclusions / inclusions / duration written on one line are taken apart', [r.exc, r.inc, r.dur]); ok(r.totals[0] && r.totals[0].kind === 'sell' && r.hint !== 'cost', 'the total says it is the customer\'s price', r.totals); ok(!lefts(r).length && !missing(A2, r).length, 'nothing left over, no number lost', [lefts(r), missing(A2, r)]);

console.log('3. plain sentences');
const A3 = `For the Sample Fence job I figure 240 linear feet of 6 ft cedar privacy fence at $38 per linear foot, which comes to $9,120. Two walk gates run $450 each. Tear out of the old fence is $1,200. The total is $11,220. This price does not include permits, rock excavation or staining. It should take 5 days to complete.`;
r = R.read(A3);
ok(r.lines.length === 3, 'three lines out of plain sentences', L(r)); ok(r.lines[0] && r.lines[0].qty === 240 && r.lines[0].price === 38 && r.lines[0].total === 9120, '240 LF × $38 = $9,120', r.lines[0]);
ok(r.totals.length === 1 && r.totals[0].v === 11220, 'the total is the total, not a line', r.totals); ok(r.exc.length >= 1 && /permits/i.test(r.exc.join(' ')) && /staining/i.test(r.exc.join(' ')) && /rock/i.test(r.exc.join(' ')), 'what the price does not include went to exclusions', r.exc); ok(!missing(A3, r).length, 'no number lost', [missing(A3, r), r.left, r.dur]);
const g = r.lines.find(l => /gates/i.test(l.desc + l.src)); ok(g && g.price === 450 && (g.qty === 2 || g.noQty), '"Two walk gates run $450 each": 450 each kept, a missing quantity is said, not guessed', g);

console.log('4. Excel rows with tabs, material and labor columns');
const A4 = ['Trade\tItem\tQty\tUnit\tMaterial\tLabor\tTotal', 'Framing\t3-5/8 metal stud walls\t2,000\tSF\t4,200.00\t5,600.00\t9,800.00', 'Insulation\tR-13 batts\t2,000\tSF\t1,300.00\t700.00\t2,000.00', 'Doors\tInstall owner furnished doors\t8\tEA\t\t1,400.00\t1,400.00', 'Subtotal\t\t\t\t5,500.00\t7,700.00\t13,200.00', 'Sales tax\t\t\t\t\t\t536.25', 'Grand Total\t\t\t\t\t\t13,736.25', '', 'Exclusions', 'Electrical', 'Plumbing', 'HVAC'].join('\n');
r = R.read(A4);
ok(r.lines.length === 3 && near(sum(r), 13200) && r.lines[0].parts && r.lines[0].parts.material === 4200 && r.lines[0].parts.labor === 5600, 'three lines, material and labor kept apart', r.lines[0]); ok(r.lines[2].type === 'labor', 'a line with labor only is labor', r.lines[2]);
ok(r.adders.length === 1 && r.adders[0].kind === 'tax' && near(r.adders[0].v, 536.25), 'the tax row is a tax row, not a line', r.adders); ok(r.totals.some(t => near(t.v, 13736.25)) && r.exc.length === 3, 'the grand total, 3 exclusions without bullets', [r.totals, r.exc]);

console.log('5. sell prices, overhead and profit as rows');
const A5 = `Item | Price
--- | ---
Roof tear-off | $6,500
Shingles and underlayment | $14,250
Overhead (10%) | $2,075
Profit (10%) | $2,282.50
**Bid Price** | **$25,107.50**`;
r = R.read(A5);
ok(r.lines.length === 2 && near(sum(r), 20750), 'two lines', L(r)); ok(r.adders.length === 2 && r.adders.every(a => a.kind === 'markup') && r.totals[0].v === 25107.5, 'overhead and profit are kept apart (margin is never put on twice)', [r.adders, r.totals]);

console.log('6. alternates and allowances');
const A6 = `Project: Sample Church Reroof
Base bid: $84,300

1. Remove one layer of shingles: $18,400
2. Install architectural shingles: $58,900
3. Replace flashing: $7,000

Alternates:
- Add Alternate #1: Replace gutters – ADD $6,250
- Deduct Alternate #2: Keep existing ridge vent – DEDUCT $900
Allowances:
- Decking replacement allowance: $2,500

Exclusions:
None of the following are included:
- Structural repairs
- Painting`;
r = R.read(A6);
ok(r.lines.length === 3 && near(sum(r), 84300), 'three lines = the base bid', L(r)); ok(r.alts.length === 3 && r.alts[0].amt === 6250 && r.alts[1].amt === -900 && r.alts[2].kind === 'allow' && r.alts[2].amt === 2500 && r.alts.every(a => !a.add), 'alternates and the allowance apart, the deduct as minus, none in the total', r.alts); ok(has(r.exc, /Structural/) && has(r.exc, /Painting/), 'exclusions found', r.exc);

console.log('7. a wrong total, a line whose own math is wrong');
const A7 = `| Item | Quantity | Unit | Unit Price | Total |\n|--|--|--|--|--|\n| Carpet tile | 300 | SY | 32.00 | 9,600.00 |\n| Floor prep | 2,700 | SF | 0.75 | 2,100.00 |\n| Total | | | | 12,500.00 |\n\nExclusions\n- Moisture mitigation`;
r = R.read(A7); ok(near(sum(r), 11700) && r.totals[0].v === 12500, 'both numbers kept: lines 11,700, the text says 12,500', [sum(r), r.totals]); ok(r.lines[1].off === 2025 && r.lines[1].total === 2100, 'the written 2,100 stays; that 2,700 × 0.75 is 2,025 is said', r.lines[1]);

console.log('8. no exclusions, no prices, a range');
const A8 = `Kitchen remodel for a sample house\n\n- Demo existing cabinets\n- Install 14 cabinets\n- Granite counters: 45 SF, price TBD\n- Tile backsplash $1,200 - $1,800\n- Plumbing hookups: $950`;
r = R.read(A8); ok(!r.exc.length, 'no exclusions are found, and none are made up', r.exc); const pl = r.lines.find(l => /Plumbing/.test(l.desc)), gr = r.lines.find(l => /Granite/.test(l.desc)), ti = r.lines.find(l => /backsplash/i.test(l.desc)); ok(pl && pl.total === 950 && gr && gr.noPrice && gr.qty === 45 && ti && ti.noPrice && /1,200/.test(ti.note), 'a line without a price says so; a range is no price, its words are kept', [L(r), ti]); ok(!missing(A8, r).length, 'no number lost', missing(A8, r));

console.log('9. exclusions under the name "Clarifications"');
const A9 = `Framing labor $8,400\nMaterials $11,600\nTotal $20,000\n\nClarifications:\n1. Dumpster by others\n2. Permits are not included\n3. Pricing assumes free access to the site\n4. Temporary power by owner\n5. Our margin is not included in these numbers`;
r = R.read(A9); ok(r.exc.length === 3 && r.notes.length === 1 && has(r.staff, /margin/), 'by others / not included → exclusions; the margin sentence → staff only', { exc: r.exc, notes: r.notes, staff: r.staff }); ok(r.lines.length === 2 && r.lines[0].type === 'labor' && r.lines[1].type === 'material' && r.hint === 'cost', 'labor and material lines; the text says margin is not in: our cost', [L(r), r.hint]);

console.log('10. two buildings');
const A10 = `## Building A\n| Item | Qty | Unit | Unit Price | Total |\n|---|---|---|---|---|\n| Drywall | 1,000 | SF | $2.00 | $2,000 |\n| Paint | 1,000 | SF | $1.00 | $1,000 |\n| Subtotal Building A | | | | $3,000 |\n\n## Building B\n| Item | Qty | Unit | Unit Price | Total |\n|---|---|---|---|---|\n| Drywall | 500 | SF | $2.00 | $1,000 |\n| Paint | 500 | SF | $1.00 | $500 |\n| Subtotal Building B | | | | $1,500 |\n\n**Grand Total: $4,500**`;
r = R.read(A10); ok(r.lines.length === 4 && near(sum(r), 4500) && /Building A/.test(r.lines[0].desc) && /Building B/.test(r.lines[2].desc), 'four lines, each says its building', L(r)); ok(r.subs.length === 2 && r.subs.every(x => x.ok) && r.totals.length === 1, 'two subtotals checked, one total', [r.subs, r.totals]);

console.log('11. numbers with $ and commas, 1.2k, credits');
const A11 = `- Mobilization: $1.2k\n- Drywall repair: 2.5k\n- Lift rental – $1,850.75\n- Credit for owner paint: ($500)\n- Final clean: 1,100.00\nTotal = $6,150.75`;
r = R.read(A11); ok(near(sum(r), 6150.75) && r.lines[0].total === 1200 && r.lines[1].total === 2500 && r.lines.some(l => l.total === -500), '1.2k = 1,200 · 2.5k = 2,500 · (500) = minus 500 · sum exact', L(r));

console.log('12. a trade summary that repeats the lines is not counted twice');
const A12 = `Cost Breakdown\n\nFraming\n- Studs: $3,000\n- Track: $500\nDrywall\n- Board: $4,000\n- Finish: $2,500\n\nSummary\n| Trade | Amount |\n|---|---|\n| Framing | $3,500 |\n| Drywall | $6,500 |\n| Total | $10,000 |`;
r = R.read(A12); ok(r.lines.length === 4 && near(sum(r), 10000) && r.twice.length === 2, 'the summary table is left out of the lines and said', [L(r), r.twice]);

console.log('13. our own layout: "Copy the instructions for Claude"');
const ins = R.layoutText(); ok(/EXCLUSIONS/.test(ins) && /unknown/.test(ins) && !/margin (?:is|of) \d|rate book|\$\s?\d/i.test(ins), 'the instructions ask for the exclusions and "unknown"; no margins, no rate book in them');
const A13 = "Here it is:\n```\nGRAYCO ESTIMATE\nJOB: Sample Bank Interior\nCUSTOMER: Test General LLC\nCONTACT: Pat Sample\nPHONE: unknown\nEMAIL: unknown\nADDRESS: 5 Example Way, Olive Branch, MS 38654\nDUE: 2027-02-03\nPRICES ARE: cost\nSALES TAX IN PRICES: no\nTOTAL: 18187.5\nSCOPE:\n- Demo and rebuild the teller line.\nLINES: trade | description | quantity | unit | unit price | line total | type\nDemolition | Remove teller line | 1 | LS | 2400 | 2400 | labor\nDrywall | 5/8 board on both sides (10% waste included) | 3150 | SF | 1.25 | 3937.5 | material\nMillwork | Teller cabinets, quoted | 1 | LS | 11850 | 11850 | sub\nGlazing | Teller glass | 40 | SF | unknown | unknown | sub\nINCLUSIONS:\n- Protection of finished floors\nEXCLUSIONS:\n- Vault work\n- Security system\n- Data cabling\nCLARIFICATIONS:\n- Work after 6 PM only\nALTERNATES:\n- New ceiling grid | 5200\nALLOWANCES:\n- Hardware | 1500 | no\nPAYMENT TERMS:\nNet 30\nDURATION:\n4 weeks\nADDENDA: 1 and 2\nNOTES FOR THE OFFICE:\n- Glass price still open with the sub\nEND\n```";
r = R.read(A13); ok(r.how === 'layout' && r.lines.length === 4 && near(sum(r), 18187.5) && r.prices === 'cost' && r.taxIn === false, 'read exactly: 4 lines, 18,187.50, cost, no tax', [r.how, L(r), r.prices, r.taxIn]);
ok(r.exc.length === 3 && r.inc.length === 1 && r.notes.length === 1 && r.alts.length === 2 && r.addn.length === 1 && r.dur.length === 1 && r.staff.length === 1 && r.fields.contact === 'Pat Sample' && !r.fields.phone, 'every part in its place; "unknown" stays empty', r); ok(r.lines[3].noPrice && r.lines[3].total == null, 'an unknown price is "price needed"', r.lines[3]); ok(!/waste/i.test(r.lines[1].desc) && /waste/i.test(r.lines[1].note) && r.lines[1].qty === 3150, 'the waste words leave the customer\'s line; the quantity is not raised', r.lines[1]);
ok(lefts(r).join() === 'Here it is:', 'words before the layout are "Not placed yet"', lefts(r));

console.log('14. a description that starts with a number, a quantity without a price, "included"');
const A14 = `| Description | Qty | Unit | Unit Price | Amount |\n|---|---|---|---|---|\n| 2x4 blocking | 300 | LF | $3.10 | $930.00 |\n| 24" x 80" door | 4 | EA | TBD | TBD |\n| Clean up | 1 | LS | Included | Included |\nTotal: $930`;
r = R.read(A14); ok(r.lines.length === 3 && /^2x4/.test(r.lines[0].desc) && r.lines[1].noPrice && r.lines[1].qty === 4 && /24" x 80"/.test(r.lines[1].desc) && r.lines[2].incl && !r.lines[2].noPrice, '2x4 and 24" x 80" stay words; TBD = price needed; Included = included', r.lines);

console.log('15. long: 300 lines and 60 exclusions');
let A15 = '| Trade | Description | Qty | Unit | Unit Cost | Total |\n|---|---|---|---|---|---|\n', S15 = 0; for (let i = 1; i <= 300; i++) { const c = (i * 10 * 1.5); S15 += c; A15 += `| Trade ${i % 12} | Sample item number ${i} | ${i * 10} | SF | $1.50 | $${c.toFixed(2)} |\n`; } A15 += `| Total | | | | | $${S15.toFixed(2)} |\n\nExclusions\n`; for (let i = 1; i <= 60; i++) A15 += `${i}. Excluded sample work number ${i} at the site\n`;
const t0 = Date.now(); r = R.read(A15); ok(r.lines.length === 300 && r.exc.length === 60 && near(sum(r), S15) && !lefts(r).length, '300 lines, 60 exclusions, exact sum (' + (Date.now() - t0) + ' ms)', [r.lines.length, r.exc.length, sum(r), S15, lefts(r).slice(0, 4)]); ok(Date.now() - t0 < 4000, 'fast enough on a phone');

console.log('15b. five answers the way a chat really writes them (made-up jobs)');
const REAL = [`I've put together a preliminary estimate for the Sample School Restroom Renovation based on the drawings you uploaded.

---

## 📋 PROJECT SUMMARY
| | |
|---|---|
| **Project** | Sample School Restroom Renovation |
| **Location** | Olive Branch, MS |
| **Bid Date** | 1/22/2027 @ 2:00 PM |
| **General Contractor** | Test Contractors |
| **Addenda** | 1, 2 |

---

## 💰 COST BREAKDOWN

### 1. General Conditions
| Item | Qty | Unit | Unit Cost | Extended |
|------|-----|------|-----------|----------|
| Superintendent | 6 | WK | $1,800 | $10,800 |
| Dumpsters (30 yd) | 3 | EA | $525 | $1,575 |
**Subtotal: $12,375**

### 2. Demolition
| Item | Qty | Unit | Unit Cost | Extended |
|------|-----|------|-----------|----------|
| Remove CMU partitions | 640 | SF | $6.50 | $4,160 |
| Remove ceramic tile (floor + walls) | 1,850 | SF | $3.75 | $6,937.50 |
**Subtotal: $11,097.50**

### Summary
| Division | Cost |
|---|---|
| General Conditions | $12,375 |
| Demolition | $11,097.50 |
| **Direct Cost Subtotal** | **$23,472.50** |
| Overhead & Profit (20%) | $4,694.50 |
| MS Contractor's Tax (3.5%) | $985.85 |
| **TOTAL BID** | **$29,152.85** |

---

### ✅ Inclusions
- ✅ All labor, material and equipment for the above
- ✅ Daily clean-up

### ❌ Exclusions
1. **Permits & fees** – by GC
2. **Asbestos abatement** – none shown on drawings
3. Fire-rated assemblies beyond those shown on A2.1

### ⚠️ Assumptions & Clarifications
- Pricing assumes single mobilization; each additional mobilization add $1,500
- Quantities scaled from PDF at 1/8" = 1'-0" — **verify before bidding**
- Work performed during summer break (June 1 – July 31)

### Alternates
| Alt # | Description | Amount |
|---|---|---|
| 1 | Epoxy flooring in lieu of tile | +$4,800 |
| 2 | Delete toilet partitions | -$3,200 |

**Next steps:** Would you like me to put this in a proposal format?`,
`DRYWALL ESTIMATE
Job: Sample Duplex
Address: 12 Example Rd Horn Lake MS

Materials
1/2" drywall 4x12 - 96 sheets @ 17.50 = 1,680.00
5/8" type X 4x8 - 20 sheets @ 15.25 = 305.00
Joint compound - 18 boxes @ 21 = 378.00
Materials subtotal 2,363.00

Labor
Hang 5,248 sf @ 0.55 = 2,886.40
Finish level 4 5,248 sf @ 0.65 = 3,411.20
Labor subtotal 6,297.60

Total cost 8,660.60
Price to customer 11,500.00

Not included: insulation, texture, painting.
Terms 50% down, 50% on completion.`,
`PROPOSAL
Scope of Work:
Furnish and install new TPO roof system at the sample shop.
1. Tear off existing roof to deck.
2. Install 2" polyiso insulation.
3. Install 60 mil TPO, mechanically attached.

Lump Sum Price: $86,450.00

Alternate 1 - Replace 4 skylights: $5,200.00
Unit price for deck replacement: $4.75/SF

Qualifications:
Price good for 30 days.
Exclusions: Plumbing, electrical, HVAC curbs; asbestos testing; permit.`,
`Trade,Description,Qty,Unit,Unit Price,Total
Painting,"Walls, two coats, eggshell",4500,SF,1.10,4950
Painting,Doors and frames,22,EA,95,2090
,,,,Total,7040`,
`**Electrical** — $14,200
- 24 receptacles
- 10 LED troffers
- New 100A panel

**Plumbing** — $9,850
- Relocate 2 sinks
- New water heater

**Project Total: $24,050**

*Excludes permits, drywall patching, and utility company fees.*`];
const Q = REAL.map((x, i) => R.read(x, { csv: i === 3 }));
ok(Q[0].lines.length === 4 && near(sum(Q[0]), 23472.5) && Q[0].exc.length === 3 && Q[0].inc.length === 2 && Q[0].alts.map(a => a.amt).join() === '4800,-3200' && Q[0].adders.length === 2 && Q[0].twice.length === 2 && Q[0].fields.due === '2027-01-22' && Q[0].fields.customer === 'Test Contractors' && has(Q[0].staff, /scaled from/), 'emojis, a project table, trades each with a table, a summary table, O&P and tax rows, alternates', Q[0]);
ok(near(sum(Q[1]), 8660.6) && Q[1].lines.length === 5 && Q[1].totals.length === 2 && Q[1].lines[0].type === 'material' && Q[1].lines[4].type === 'labor' && Q[1].exc.length === 3 && Q[1].pay.length === 1, 'plain rows "96 sheets @ 17.50 = 1,680.00" under Materials / Labor; cost and customer price both kept', Q[1]);
ok(Q[2].lumpOnly && near(sum(Q[2]), 86450) && Q[2].scope.length === 4 && Q[2].exc.length === 3 && Q[2].alts.length === 2, 'a lump-sum proposal: one line with the text\'s price, the scope whole', Q[2]);
ok(near(sum(Q[3]), 7040) && Q[3].lines[0].desc === 'Walls, two coats, eggshell', 'a CSV with commas inside quotes', Q[3]); ok(near(sum(Q[4]), 24050) && Q[4].scope.join(' ').includes('24 receptacles') && Q[4].scope.join(' ').includes('water heater') && !Q[4].left.length, 'a price per trade with its bullets: the bullets become the scope under that trade', Q[4]);
REAL.forEach((x, i) => ok(!missing(i === 3 ? R.csv(x) : x, Q[i]).length, 'answer ' + (i + 1) + ': no number of the text is lost', missing(i === 3 ? R.csv(x) : x, Q[i])));

console.log('16. the words a customer must not see');
ok(['Pricing from the rate book', 'Labor rate $45/hr', 'Markup 20%', 'Home Depot price', 'Generated by Claude', 'Need to confirm with sub', 'Overhead and profit 20%', '10% waste included'].every(R.staffOnly), 'staff words are recognised', ['Pricing from the rate book', 'Labor rate $45/hr', 'Markup 20%', 'Home Depot price', 'Generated by Claude', 'Need to confirm with sub', 'Overhead and profit 20%', '10% waste included'].filter(x => !R.staffOnly(x)));
const EX = ['Overhead doors', 'Medical waste removal', 'Overhead cranes', 'Internal walls of the vault', 'Owner to confirm the paint colors', 'Verify existing dimensions in the field'];
ok(!EX.some(R.staffOnly), 'real work and real exclusions are never taken for staff words', EX.filter(R.staffOnly)); r = R.read('Exclusions\n- ' + EX.join('\n- ')); ok(r.exc.length === EX.length, '… and all six stay exclusions', r.exc);

console.log('17. the server: a picture\'s exact words, and the lines left over'); 
const F = rq(ROOT + '/netlify/functions/estimate-read.js'), T = F._t || {};
ok(typeof T.judgePlace === 'function' && typeof T.judgeCopy === 'function', 'estimate-read has "copy" and "place"', Object.keys(T));
if (T.judgePlace) { const src = ['Budget 1,200 dollars for the dumpster', 'We will not touch the roof', 'Sample odd words'], j = T.judgePlace({ places: [{ n: 0, part: 'line', desc: 'Dumpster', qty: 0, unit: '', unitPrice: 0, total: 1200 }, { n: 1, part: 'exclusion' }, { n: 2, part: 'line', desc: 'Made up', total: 999 }, { n: 9, part: 'note' }] }, src);
  ok(j.places.length === 3 && j.places[0].part === 'line' && j.places[0].total === 1200 && j.places[1].part === 'exclusion' && j.places[2].part === 'none', 'a line keeps only numbers that stand in that same line; a made-up number is refused', j); }
if (T.judgeCopy) { const c = T.judgeCopy({ lines: ['  Drywall 100 SF $250 ', '', 'Exclusions: permits'], unreadable: ['bottom corner'] }); ok(c.text === 'Drywall 100 SF $250\nExclusions: permits' && c.unreadable.length === 1, 'a picture comes back as its words, line by line', c); }

console.log('\nESTPASTE fn: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
