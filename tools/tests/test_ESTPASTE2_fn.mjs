// test_ESTPASTE2_fn.mjs — patch ESTPASTE, second round (12/28): the faults an independent tester found with 15 answers written the way a chat
// really writes them. (A) what is SAVED is what the page says, line by line, as our cost and as our price, Tennessee and Mississippi.
// (B) a sentence with commas is not a CSV. (C) an exclusion is never a line of work, never scope, and never gone without a word.
// (D) no number made up, doubled or dropped. (E) the smaller ones. Runs the page's own save on the page's own math; made-up data, no browser.
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import vm from 'vm';
const rq = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), R = rq(ROOT + '/tools/estpaste_core.js');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; if (process.env.V) console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); } };
const F = x => String(x).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), near = (a, b) => Math.abs(a - b) < 0.011;

/* ── the page itself, with its own math, its save step, and no browser ── */
const h = fs.readFileSync(ROOT + '/index.html', 'utf8'), fnsrc = n => { const i = h.indexOf('\nfunction ' + n + '('), j = h.indexOf('\n}', i); return h.slice(i, j + 2); };
const page = ['typeMultiplier', 'effMult', 'lineBaseCost', 'lineCharge'].map(fnsrc).join('\n') + '\nfunction taxed(cost){return cost*(1+settings.tax/100);}', UI = fs.readFileSync(ROOT + '/tools/estpaste.js', 'utf8'), CORE = fs.readFileSync(ROOT + '/tools/estpaste_core.js', 'utf8');
function run(text, o = {}) {
  const els = {}, mk = id => ({ id, value: '', options: [], style: {}, h: {}, scrollTop: 0, innerHTML: '', isConnected: true, setAttribute() {}, getAttribute() { return null; }, addEventListener(t, f) { this.h[t] = f; }, appendChild() {}, remove() {}, querySelector() { return null; }, querySelectorAll() { return []; }, dispatchEvent() {} });
  ['ej-name', 'ej-gc', 'ej-subto-contact', 'ej-cphone', 'ej-subto-email', 'ej-address', 'ej-due', 'ej-type', 'ej-est', 'scope-text', 'scope-inc', 'scope-exc', 'ej-ptpl', 'gc-epb-sum'].forEach(i => { els[i] = mk(i); });
  const ctx = { console: { log() {}, warn(...a) { ctx.warned = a.map(String).join(' '); } }, setTimeout, Blob, File, Event: class {}, addEventListener() {}, navigator: { onLine: false }, fetch() { return Promise.reject(new Error('off')); } };
  ctx.window = ctx; ctx.document = { getElementById: i => els[i] || null, createElement: () => mk(''), addEventListener() {}, head: mk(''), body: mk(''), documentElement: mk('') }; vm.createContext(ctx);
  vm.runInContext(`var lines=[],estimates=[],scope={text:'',inc:'',exc:''},activeSlot=0,openSlots=[{slotId:'s1'}],useOvr=false,ovrMult=1,jobMult='1.4286',settings={tax:9.75,jobState:'${o.ms ? 'MS' : 'TN'}',msContractorTax:3.5,matMult:1.4286,labMult:1.4286,subMult:1.4286,eqMult:1.4286};
  var __gcExec={me:function(){return {admin:true}}}; var n0=0; function uid(){return 'u'+(n0++)} function renderSummary(){} function renderLines(){} function saveSlotState(){} function detectJobState(){}
  var _gcEST3={save:function(){ var sl=openSlots[0]; var e={id:'E1',name:'x',lines:lines,scope:scope,totalCharge:lines.reduce(function(a,l){return a+lineCharge(l)},0)}; sl._savedEstId='E1'; estimates=[e]; window._gcEstBring.ms(); window._gcEstBring.onSave(e); return true; }};\n` + page, ctx);
  vm.runInContext(CORE, ctx); vm.runInContext(UI, ctx); const B = ctx._gcEstBring; B.open({ here: true, text }); const S = B.state(), attr = a => ({ getAttribute: k => (k in a ? a[k] : null), hasAttribute: k => k in a, closest: () => null, isConnected: false });
  return { ctx, B, S, els, click: (b, a = {}) => S.ov.h.click({ stopPropagation() {}, preventDefault() {}, target: { closest: s => s === '[data-b]' ? attr(Object.assign({ 'data-b': b }, a)) : null } }), change: t => S.ov.h.change({ target: Object.assign({ getAttribute() { return null; }, hasAttribute() { return false; } }, t) }) };
}
const wait = ms => new Promise(r => setTimeout(r, ms));
async function flow(text, price, o = {}) {
  const x = run(text, o); x.click('read'); for (let i = 0; i < 200 && x.S.step !== 'review' && !x.S.msg; i++) await wait(5); if (x.S.step !== 'review') throw new Error('no page to check: ' + x.S.msg + ' ' + (x.ctx.warned || ''));
  x.change({ name: 'epb-price', value: price }); if (o.tax != null) x.change({ id: 'epb-tax', checked: o.tax }); if (o.before) o.before(x); if (price === 'sell') x.S.adders.forEach(a => { if (!a.use) a.use = 'out'; }); x.change({ id: 'epb-tax', checked: !!x.S.tax });
  x.bar = x.els['gc-epb-sum'].innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); x.html = x.S.ov.innerHTML; x.amts = x.S.rows.filter(r => !r.skip).map(r => r.incl || r.total == null || r.noQty ? 0 : r.total);
  x.sum = x.amts.reduce((a, b) => a + b, 0) + x.S.alts.reduce((a, z) => a + (z.add ? z.amt || 0 : 0), 0) + (price === 'sell' ? x.S.adders.reduce((a, z) => a + (z.use === 'in' ? z.v : 0), 0) : 0);
  x.pre = x.B._t.preview(); x.click('save'); for (let i = 0; i < 200 && x.S.step !== 'done' && !x.S.msg; i++) await wait(5); if (x.S.step !== 'done') throw new Error('not saved: ' + x.S.msg + ' ' + (x.ctx.warned || '')); x.est = vm.runInContext('estimates[0]', x.ctx); x.exc = String(x.est.scope.exc || '').split('\n').filter(Boolean); return x;
}
const T = [], add = (name, text, exp) => T.push({ name, text, exp });
add('1 long GC-style, nested bullets, Excl.: inside every trade, by others', `Here's the full estimate for the made-up **Maple Test Dental** build-out, based on the drawings you uploaded.

# Maple Test Dental – Interior Build-Out

**GC:** Test Ridge Builders
**Attn:** Pat Sample
**Site:** 12 Example Pkwy, Germantown, TN 38138

## 1. Demolition – $8,450
- Remove existing partitions
  - Approx. 220 LF at 9'-0"
  - Haul off and dump fees
- Remove ACT and grid, 1,850 SF
- Excl.: asbestos or lead abatement; capping of utilities (by others)

## 2. Metal Framing & Drywall – $46,275
- 3-5/8" 20 ga studs @ 16" o.c., 412 LF
- 5/8" Type X both sides, Level 4 finish – 7,420 SF
- R-11 sound batts in 180 LF of exam room walls
- Excl.: Level 5 finish, blocking for equipment, fire caulking

## 3. Painting – $11,900
- Walls: 7,420 SF, 1 primer + 2 finish
- 14 HM frames
- Excl.: exterior painting, wallcovering

## 4. Flooring (allowance) – $18,000
- LVT 1,850 SF, 4" rubber base

---

| Division | Amount |
|---|---:|
| Demolition | $8,450 |
| Metal Framing & Drywall | $46,275 |
| Painting | $11,900 |
| Flooring | $18,000 |
| **Subtotal** | **$84,625** |
| Overhead (8%) | $6,770 |
| Profit (10%) | $9,139.50 |
| **Total Bid** | **$100,534.50** |

### General Exclusions
- Permits and impact fees
- MEP and fire protection work
- After-hours or weekend work
- Builder's risk insurance

### Qualifications
- Price is good for 30 days
- Based on drawings dated 11/14/2026, Addendum 1
- One mobilization per trade

Let me know if you'd like me to break out labor and material!`, {
 exc: ['asbestos or lead abatement','capping of utilities','Level 5 finish','blocking for equipment','fire caulking','exterior painting','wallcovering','Permits and impact fees','MEP and fire protection','After-hours or weekend','Builder\'s risk'],
 inc: ['Haul off and dump fees','R-11 sound batts'], notes: ['good for 30 days','11/14/2026','One mobilization'], lines: [['Demolition',8450],['Metal Framing',46275],['Painting',11900]], alts:[['Flooring',18000]], total: 100534.5, rawsum: 84625 });
add('2 merged table cells (trade only on the first row), section subtotal rows', `| Trade | Item | Qty | Unit | Unit Cost | Total |
|---|---|---|---|---|---|
| Drywall | Hang 5/8" board | 4,800 | SF | $1.15 | $5,520.00 |
| | Tape, bed & finish L4 | 4,800 | SF | $0.85 | $4,080.00 |
| | Corner bead | 36 | EA | $14.50 | $522.00 |
| | | | | **Drywall subtotal** | **$10,122.00** |
| Paint | Prime + 2 coats | 4,800 | SF | $0.72 | $3,456.00 |
| | Door frames | 9 | EA | $85 | $765 |
| | | | | **Paint subtotal** | **$4,221.00** |
| Doors | Install 3070 SC wood doors, hardware by others | 9 | EA | $310 | $2,790 |
| **TOTAL** | | | | | **$17,133.00** |

**Not included:** patching of existing floors, door hardware supply, tax, dumpster, and final cleaning.`, {
 exc: ['patching of existing floors','door hardware supply','tax','dumpster','final cleaning'], lines: [['Hang 5/8',5520,4800,1.15],['Tape, bed',4080,4800,.85],['Corner bead',522,36,14.5],['Prime',3456,4800,.72],['Door frames',765,9,85],['3070 SC',2790,9,310]], secs: {'Tape, bed':'Drywall','Corner bead':'Drywall','Door frames':'Paint'}, total: 17133, rawsum: 17133 });
add('3 ranges of quantity and price', `**Bathroom remodel – sample house**

Scope & pricing:

1. Demo existing tile and tub – lump sum $1,850
2. Backer board 200-220 SF @ $4.25/SF = $935 (priced at the high end)
3. Wall tile, 200–220 SF, $18 - $22 per SF
4. Shower pan: $650 to $900
5. Vanity install (vanity by owner) $275
6. Plumbing trim-out, allow 6-8 hours at $95/hr
7. Glass door 1 EA $1,195.00

Exclusions
• Plumbing rough-in relocation (assume 0 – 2 fixtures move at extra cost)
• Mold remediation over 10 SF
• Anything behind walls not visible today`, {
 exc: ['Plumbing rough-in relocation','Mold remediation over 10 SF','behind walls'], lines: [['Demo existing',1850],['Backer board',935],['Vanity install',275],['Glass door',1195,1]], needles: ['200','220','18','22','650','900','95','6','8','vanity by owner'], });
add('4 plain letter with tax and overhead in sentences', `Based on what you've told me, here is how I'd price the warehouse office for Test Oak Logistics.

The framing package comes to $14,300 for 310 LF of 12' wall. Drywall hanging and finishing is $21,780 (6,600 SF at $3.30). Add $2,940 for the acoustical ceiling, 980 SF at $3.00 per SF. Paint is $5,610.

That gives a direct cost of $44,630. Sales tax on materials (9.75% on about $16,000) is $1,560. Overhead at 10% is $4,619 and profit at 10% is $5,080.90. The total price to the customer is $55,889.90.

We have not included electrical, HVAC or sprinkler head relocation. Fire-rated assemblies are not included unless noted on the plans. The GC shall provide power, water, and a dumpster. We figured one 5-day trip; return trips are $650 each. Painting of the warehouse side is by others.

Payment: 30% deposit, balance net 15.`, {
 exc: ['electrical','HVAC','sprinkler head relocation','Fire-rated assemblies','warehouse side'], notes: ['GC shall provide power'], lines: [['framing',14300],['Drywall',21780,6600,3.3],['ceiling',2940,980,3],['Paint',5610]], total: 55889.9, needles: ['650','5-day','30%','16,000','9.75','net 15'], rawsum: 44630 });
add('5 division totals plus grand total, CSI codes', `COST BREAKDOWN BY DIVISION

Division 02 – Existing Conditions
  02 41 19 Selective demolition ........ 1 LS ........ $6,200
  02 82 00 Dust barriers ............... 240 SF ...... $480
  Division 02 Total: $6,680

Division 06 – Wood & Plastics
  06 10 00 Rough carpentry / blocking .. 1 LS ........ $3,150
  06 41 00 Base & upper cabinets ....... 26 LF ....... $9,360
  Division 06 Total: $12,510

Division 09 – Finishes
  09 29 00 Gypsum board ................ 5,240 SF .... $15,720
  09 51 00 Acoustical ceilings ......... 1,310 SF .... $5,895
  09 91 00 Painting .................... 5,240 SF .... $4,192
  Division 09 Total: $25,807

GRAND TOTAL: $44,997

Division 02 excludes hazardous materials.
Division 06 excludes countertops and sinks.
Division 09 excludes epoxy paint, FRP and Level 5.
Division 22, 23 and 26: by others.`, {
 exc: ['hazardous materials','countertops','sinks','epoxy paint','FRP','Level 5','Division 22, 23 and 26'], lines: [['Selective demolition',6200],['Dust barriers',480,240],['Rough carpentry',3150],['cabinets',9360,26],['Gypsum board',15720,5240],['Acoustical',5895,1310],['Painting',4192,5240]], total: 44997, rawsum: 44997 });
add('6 material and labor columns, waste, tax row, O&P row', `### Takeoff & Estimate

| # | Description | Qty (w/ 10% waste) | UOM | Material $/Unit | Labor $/Unit | Material Total | Labor Total | Line Total |
|---|---|---|---|---|---|---|---|---|
| 1 | 3-5/8" x 10' studs, 25 ga | 330 | EA | 7.85 | 4.20 | 2,590.50 | 1,386.00 | 3,976.50 |
| 2 | 5/8" GWB 4x12 | 132 | EA | 19.75 | 26.40 | 2,607.00 | 3,484.80 | 6,091.80 |
| 3 | Joint compound (4.5 gal) | 28 | EA | 21.30 | 0.00 | 596.40 | 0.00 | 596.40 |
| | **Subtotal** | | | | | **5,793.90** | **4,870.80** | **10,664.70** |
| | Sales tax 9.75% on material | | | | | 564.91 | | 564.91 |
| | O&P 15% | | | | | | | 1,684.44 |
| | **Total** | | | | | | | **$12,914.05** |

**Assumptions**
- Walls run to 10'-0" A.F.F. and stop at grid
- 8-hour days, 2-man crew, ≈ 6.5 days
**Exclusions:** scaffolding over 12', union/prevailing wage, bonds`, {
 exc: ['scaffolding over 12','prevailing wage','bonds'], notes: ['stop at grid','2-man crew'], lines: [['studs',3976.5,330],['GWB',6091.8,132],['Joint compound',596.4,28]], total: 12914.05, rawsum: 10664.7, adders:[564.91,1684.44] });
add('7 exclusions written as a table and a clarif. table; two alternates', `## Pricing Summary

| Item | Price |
|---|---|
| Base Bid | $128,400 |
| Alternate 1 – Add storefront tint | +$2,150 |
| Alternate 2 – Delete breakroom cabinets | ($4,875) |
| Unit price: additional drywall patch | $145/EA |

## Inclusions / Exclusions

| Included | Excluded |
|---|---|
| Drywall, tape and finish | Roofing penetrations |
| 2 coats of paint, 3 colors max | Low-voltage cabling |
| Rubber base, 640 LF | Signage & graphics |
| | Liquidated damages |

## RFIs / Clarifications
| No. | Clarification |
|---|---|
| 1 | Ceiling height on A-201 conflicts with A-401; we carried 9'-0". |
| 2 | Existing slab assumed level within 1/4" in 10'. |
| 3 | Does not include moisture mitigation. |`, {
 exc: ['Roofing penetrations','Low-voltage','Signage','Liquidated damages','moisture mitigation'], inc: ['2 coats of paint','640 LF'], notes: ['A-201','1/4'], lines: [['',128400]], alts: [['tint',2150],['breakroom',-4875]], needles: ['145'], rawsum: 128400 });
add('8 exclusions scattered over notes, NIC, by owner, "we did not carry"', `Okay, revised numbers after your comments:

**Framing**
- Exterior walls 2x6: 186 LF @ $24.00 = $4,464
- Interior walls 2x4: 244 LF @ $17.50 = $4,270
- Trusses NIC
- LVL beam supply by owner, set only: $600

**Roofing**
- Tear-off 2 layers, 28 SQ @ $95 = $2,660
- Architectural shingles 31 SQ (incl. 10% waste) @ $415 = $12,865
- Decking replacement if needed: $92 per sheet (not in total)
- We did not carry gutters
- Skylight flashing kits — owner to furnish

**Siding**
- LP lap siding 1,940 SF @ $8.10 = $15,714
- No painting of siding figured

**Total: $40,573**

Things I left out on purpose: temporary power, porta-john, engineered drawings, termite treatment.
Heads up: lumber quotes expire Friday.`, {
 exc: ['Trusses','gutters','Skylight flashing','painting of siding','temporary power','porta-john','engineered drawings','termite treatment'], lines: [['Exterior walls',4464,186,24],['Interior walls',4270,244,17.5],['LVL',600],['Tear-off',2660,28,95],['shingles',12865,31,415],['lap siding',15714,1940,8.1]], total: 40573, rawsum: 40573, needles: ['92','lumber quotes'] });
add('9 our price already, tax and overhead lines among the trades', `| Item | Sell Price |
|------|-----------|
| Mobilization | $1,500 |
| Site prep & grading | $12,750.25 |
| 6" slab on grade, 4,000 PSI (52 CY) | $19,864.75 |
| Rebar #4 @ 12" O.C.E.W. | $4,310 |
| General conditions & supervision (3 wks) | $7,200 |
| Contingency (3%) | $1,368.75 |
| Performance & payment bond | $1,150 |
| Sales tax | included |
| **Bid total** | **$48,143.75** |

Clarifications:
1. Testing by others.
2. Pump truck is included for 1 day.
3. Price excludes winter protection / hot water charges.
4. Joint sealant NOT included.
5. Rock excavation, if encountered, at $185/CY.
Terms: Net 30. Duration: 15 working days. Addenda 1 & 2 acknowledged.`, {
 exc: ['Testing by others','winter protection','Joint sealant'], notes: [], anywhere:['Pump truck','185/CY','15 working days','Addenda 1 & 2','Net 30'], lines: [['Mobilization',1500],['Site prep',12750.25],['slab on grade',19864.75],['Rebar',4310],['General conditions',7200],['Contingency',1368.75],['bond',1150]], total: 48143.75, rawsum: 48143.75 });
add('10 two buildings, alternates, unit prices and Excel tabs', `Building A - Clubhouse\t\t\t\t
Item\tQty\tUnit\tUnit Price\tExt. Price
Tile floor\t1,120\tSF\t11.35\t12,712.00
Tile base\t148\tLF\t9.8\t1,450.40
Waterproofing\t310\tSF\t3.6\t1,116.00
Building A Total\t\t\t\t15,278.40
\t\t\t\t
Building B - Pool House\t\t\t\t
Item\tQty\tUnit\tUnit Price\tExt. Price
Tile floor\t435.5\tSF\t11.35\t4,942.93
Tile base\t76\tLF\t9.8\t744.80
Building B Total\t\t\t\t5,687.73
\t\t\t\t
Total Both Buildings\t\t\t\t20,966.13
Tax 9.75%\t\t\t\t1,021.05
Grand Total\t\t\t\t21,987.18
\t\t\t\t
Exclusions\t\t\t\t
Floor leveling over 1/8"\t\t\t\t
Crack isolation membrane\t\t\t\t
Sealing\tby others\t\t\t
Exclude removal of existing tile\t\t\t\t`, {
 exc: ['Floor leveling','Crack isolation','Sealing','removal of existing tile'], lines: [['Building A.*Tile floor',12712,1120,11.35],['Building A.*Tile base',1450.4,148,9.8],['Waterproofing',1116,310,3.6],['Building B.*Tile floor',4942.93,435.5,11.35],['Building B.*Tile base',744.8,76,9.8]], total: 21987.18, rawsum: 20966.13 });
add('11 k amounts, mixed currency, approx, per-unit in words', `Quick ballpark for the test church hall:

- Demo: 6.5k
- Framing ~ $22k
- Drywall, 9,000 sq ft at 2.85 a foot: 25,650
- ACT ceilings 3,400 sf at $4.10/sf → $13,940
- Paint $1.10/sf × 9,000 sf → $9,900
- Doors: 12 at $475 each = 5,700
- Cleanup: TBD
- Dumpsters: 3 pulls @ $525 ea = $1,575

Total ≈ $85,265

Doesn't include: stage lighting, sound system, pews (owner), asbestos survey.
I also didn't price the kitchen hood or grease trap.
Not in this number – permit fees ($1,200-1,800 est.).`, {
 exc: ['stage lighting','sound system','pews','asbestos survey','kitchen hood','grease trap','permit fees'], lines: [['Demo',6500],['Framing',22000],['Drywall',25650,9000,2.85],['ACT',13940,3400,4.1],['Paint',9900,9000,1.1],['Doors',5700,12,475],['Dumpsters',1575,3,525]], total: 85265, rawsum: 85265, needles: ['1,200','1,800','Cleanup'] });
add('12 deep nesting, sub-bullets with own prices and parent price, exclusions per phase', `**Phase 1 – Shell: $64,000**
* Foundation: $21,500
  * Footings 84 LF
  * Slab 2,100 SF
  * *Excludes under-slab plumbing*
* Framing: $42,500
  * Labor $18,200
  * Material $24,300
  * *Excludes sheathing nail-off inspection fees*

**Phase 2 – Finishes: $38,250**
* Insulation: $6,150
* Drywall: $17,600
* Trim & paint: $14,500
  * Stain-grade trim not included
  * Owner-supplied light fixtures installed by electrician (others)

**Project total: $102,250**

*Note:* pricing excludes any escalation after 60 days. Steel lintels excluded.
**Also excluded across all phases:** landscaping / irrigation; driveway; well & septic; appliances`, {
 exc: ['under-slab plumbing','nail-off inspection','Stain-grade trim','escalation after 60','Steel lintels','landscaping','driveway','septic','appliances'], anywhere:['light fixtures installed by electrician','18,200','24,300','84','2,100'], lines: [['Foundation',21500],['Insulation',6150],['Drywall',17600],['Trim',14500]], total: 102250, rawsum: 102250 });
add('13 per-SF price column and "Inclusions & Exclusions" mixed with check/cross marks', `**Scope Summary**

✅ Remove and replace 48 LF of 8' cedar fence
✅ Two 4' walk gates
❌ Haul-off of old fence
❌ Survey / locating property pins
⚠️ Utility locate (811) by contractor, private lines by owner

| Task | Quantity | Rate | Cost |
|:--|--:|--:|--:|
| Tear-out | 48 LF | $6.00/LF | $288.00 |
| New fence | 48 LF | $41.75/LF | $2,004.00 |
| Walk gates | 2 | $385.00 | $770.00 |
| Concrete, 80# bags | 26 | $7.48 | $194.48 |
| Small-job minimum adj. |  |  | $150.00 |
| **Total** |  |  | **$3,406.48** |

What's not covered:
– Rock or root removal
– Stain or sealer ($2.25/SF if wanted)
– Damage to unmarked sprinkler lines`, {
 exc: ['Haul-off','property pins','Rock or root','Stain or sealer','sprinkler lines'], anywhere:['811','private lines','2.25'], lines: [['Tear-out',288,48,6],['New fence',2004,48,41.75],['Walk gates',770,2,385],['Concrete',194.48,26,7.48],['minimum',150]], total: 3406.48, rawsum: 3406.48 });
add('14 credits, negative lines, wrong total, allowances in total', `### Estimate – Sample Duplex Repair

**1) Carpentry**
Rotten sill replacement, 64 LF, $38.50/LF, $2,464.00
Subfloor 3/4" T&G, 9 sheets, $88.00 ea, $792.00

**2) Finishes**
Drywall patches, 11 EA, $125.00, $1,375.00
Paint affected rooms, LS, $2,100.00
Flooring allowance, 420 SF @ $6.50/SF, $2,730.00

**3) Adjustments**
Credit for owner-furnished vanity: -$350.00
Less deposit discount: ($200.00)

TOTAL ESTIMATE: $9,011.00

EXCLUSIONS & ASSUMPTIONS
- No mold testing
- Excludes repairs to joists (if damaged: $145 per joist)
- Assumes utilities are on
- Work Monday–Friday 7–4
- Paint match to closest stock color, not guaranteed
- Lead-safe practices (RRP) not carried
- Permit by owner`, {
 exc: ['mold testing','repairs to joists','Lead-safe','Permit by owner'], anywhere:['utilities are on','Monday','closest stock color','145'], lines: [['sill',2464,64,38.5],['Subfloor',792,9,88],['patches',1375,11,125],['Paint affected',2100]], alts:[['Flooring',2730]], total: 9011, anyLines:[['vanity',-350],['discount',-200]] });
add('15 bold inline headings, exclusions as one sentence, long qualifiers, options', `**Project:** Sample Retail Suite 4 **Bid to:** Test Pine Contracting **Due:** 2/3/2027 at 2 PM

**Scope of Work:** Furnish and install framing, drywall, insulation and ACT per A1.1 through A6.2 dated 10/30/2026. Provide 2 mobilizations.

**Pricing**
Framing/Drywall/Insulation: $73,480.00
ACT (2x2 tegular, 3,120 SF): $17,784.00
FRP at mop sink (64 SF): $896.00
**Total Lump Sum: $92,160.00**

**Options:**
A. Level 5 at reception, add $3,300
B. Use 25 ga. in lieu of 20 ga., deduct $1,940
C. Sound clips, TBD

**Exclusions:** Demolition, layout by others, wood blocking (unless shown), access panels, fireproofing, premium time, hoisting, cleanup to dumpster only (dumpster by GC), and parking fees.

**Clarifications:** Price is based on 4,860 SF of floor area. Stud gauge per 9.1 spec section 09 22 16. Lifts are included for 3 weeks; additional weeks at $1,150/wk. Schedule: 6-8 weeks. Retainage 5% max.`, {
 exc: ['Demolition','layout by others','wood blocking','access panels','fireproofing','premium time','hoisting','dumpster only','parking fees'], anywhere:['2 mobilizations','4,860','09 22 16','1,150','6-8 weeks','Retainage 5%','A6.2','2 PM','Sound clips'], lines: [['Framing/Drywall',73480],['ACT',17784,3120],['FRP',896,64]], alts:[['Level 5',3300],['25 ga',-1940]], total: 92160, rawsum: 92160 });

const seenIn = r => ({ exc: r.exc, inc: r.inc, notes: r.notes, staff: r.staff, scope: r.scope, pay: r.pay, dur: r.dur, addn: r.addn, left: r.left.map(x => x.t), lines: r.lines.map(l => [l.sec, l.desc, l.note].join(' ')), alts: r.alts.map(a => a.t + ' ' + (a.note || '')), fields: Object.values(r.fields), subs: r.subs.map(x => x.label), adders: r.adders.map(x => x.label), totals: r.totals.map(x => x.label) });
const shownNums = r => { const n = new Set(Object.keys(R.numbersIn(JSON.stringify([seenIn(r), r.twice]))).map(Number)), p = v => v != null && n.add(Math.abs(v)); r.lines.forEach(l => { [l.qty, l.price, l.total].forEach(p); (l.ch || []).forEach(p); Object.values(l.parts || {}).forEach(p); }); r.alts.forEach(a => p(a.amt)); [r.adders, r.subs, r.totals].forEach(L => L.forEach(x => p(x.v))); return n; };
const lostNums = (text, r) => { const S = shownNums(r); return text.split('\n').flatMap(l => { const t = l.replace(/^\s*\|?\s*\(?\d{1,2}\s*[.)|]\)?\s/, '').replace(/^\W*\d{1,2}[.)]\s/, ''); return Object.keys(R.numbersIn(t)).map(Number).filter(v => !S.has(v) && !S.has(v * 1000) && !S.has(v * 1e6)).map(v => v + ' in "' + l.trim() + '"'); }); };

console.log('A. fifteen answers: every part in its place, nothing doubled, nothing lost');
for (const c of T) {
  const r = R.read(c.text), e = c.exp, B = seenIn(r), wh = p => Object.keys(B).filter(k => B[k].some(x => F(x).includes(F(p)))), bad = [];
  (e.exc || []).forEach(p => { const w = wh(p); if (!w.includes('exc')) bad.push('exclusion "' + p + '" is in ' + (w.join(',') || 'NOTHING')); if (w.includes('scope')) bad.push('exclusion "' + p + '" is also in the scope'); });
  ['inc', 'notes', 'anywhere', 'needles'].forEach(k => (e[k] || []).forEach(p => { if (!wh(p).length && !shownNums(r).has(Number(p.replace(/,/g, '')))) bad.push('"' + p + '" is nowhere'); })); (e.notExc || []).forEach(p => { if (wh(p).includes('exc')) bad.push('"' + p + '" is no exclusion'); });
  for (const [rx, t, q, p] of (e.lines || []).concat(e.anyLines || [])) { const l = r.lines.find(l => new RegExp(rx, 'i').test(l.desc + ' ' + l.sec) && near(l.total == null ? 1e99 : l.total, t)); if (!l) bad.push('line ' + rx + ' ' + t + ' missing'); else { if (q != null && l.qty !== q) bad.push('line ' + rx + ' quantity ' + l.qty + ', not ' + q); if (p != null && !(Math.abs(l.price - p) < 1e-6)) bad.push('line ' + rx + ' unit price ' + l.price + ', not ' + p); } }
  for (const [rx, sc] of Object.entries(e.secs || {})) { const l = r.lines.find(l => new RegExp(rx, 'i').test(l.desc)); if (!l || l.sec !== sc) bad.push('trade of ' + rx + ' is "' + (l && l.sec) + '", not ' + sc); }
  for (const [rx, a] of e.alts || []) if (!r.alts.some(x => new RegExp(rx, 'i').test(x.t) && x.amt === a)) bad.push('alternate / allowance ' + rx + ' ' + a + ' missing'); if (e.total != null && !r.totals.some(t => near(t.v, e.total))) bad.push('total ' + e.total + ' not read');
  const sum = r.lines.reduce((a, l) => a + (l.total || 0), 0) + r.alts.reduce((a, x) => a + (x.add ? x.amt || 0 : 0), 0); if (e.rawsum != null && !near(sum, e.rawsum)) bad.push('adds to ' + sum + ', not ' + e.rawsum); lostNums(c.text, r).forEach(x => bad.push('number ' + x + ' is not on the page'));
  ok(!bad.length, c.name, bad);
}

console.log('B. what is saved is what the page says: 15 answers × our cost / our price × TN / MS');
for (const c of T) for (const [price, o] of [['sell', {}], ['sell', { ms: 1 }], ['cost', {}], ['cost', { ms: 1, tax: true }]]) { const lab = c.name.split(' ')[0] + ' ' + price + (o.ms ? ' MS' : '');
  try { const x = await flow(c.text, price, o), L = x.est.lines, tot = x.est.totalCharge; if (price === 'sell') ok(near(tot, x.sum) && near(L.reduce((a, l) => a + l.charge, 0), x.sum), lab + ': saved = page', { page: x.sum, saved: tot });
    else { const raw = L.reduce((a, l) => a + l.cost * l.qty * (o.tax && l.type === 'material' ? 1.0975 : 1), 0), want = L.reduce((a, l) => a + l.cost * l.qty * (l.type === 'material' ? 1.0975 : 1) * (o.ms ? 1.035 : 1) * 1.4286, 0); ok(near(raw, x.sum) && Math.abs(want - tot) < 0.02, lab + ': cost saved = page, margin and tax once', { page: x.sum, raw, tot, want }); } } catch (e) { ok(false, lab, e.message); } }

console.log('C. a unit price beside a quantity that cannot be read');
const QT = [['| Item | Qty | Unit | Unit Cost | Total |\n|---|---|---|---|---|\n| Wall tile | 200-220 | SF | $18.00 | $3,960 |\n| Total | | | | $3,960 |', 3960, 1], ['- Doors: 12 at $475 each = $5,700\n- Paint: $4,000\nTotal: $9,700', 9700, 2, 12], ['- Dumpsters: 3 pulls @ $525 ea = $1,575\nTotal: $1,575', 1575, 1, 3], ['| Item | Qty | Unit Cost | Total |\n|---|---|---|---|\n| Tile | two | $385 | $770 |\n| Fans | (3) | $95.00 | $285.00 |\n| Total | | | $1,055 |', 1055, 2, 2], ['| Item | Unit Price | Total |\n|---|---|---|\n| Doors (12) | $475 | $5,700 |\n| Total | | $5,700 |', 5700, 1, 12],
  ['- Dumpsters: 3 pulls @ $525 ea = $1,575\n- Permits: 2 trips at $150 each = $300\n- Doors: 12 at $475 each = $5,700\n- 4 lifts x $900/week = $3,600\n- 6 crew days @ $1,100/day = $6,600\n- Lights (14) @ $85 = $1,190\nTotal: $18,965', 18965, 6, 3], ['| Item | Qty | Unit | Unit Cost | Total |\n|---|---|---|---|---|\n| Wall tile | per plan | SF | $18.00 | $3,960 |\n| Total | | | | $3,960 |', 3960, 1], ['- Framing: $20,000\n- Overhead doors: $12,400\n- Overhead coiling door 10x12 | $4,800\nTotal: $37,200', 37200, 3], ['| Item | Price |\n|---|---|\n| Framing | $20,000 |\n| Overhead doors | $12,400 |\n| Total | $32,400 |', 32400, 2]];
for (const [t, want, n, q0] of QT) for (const m of ['sell', 'cost']) { const x = await flow(t, m), raw = x.est.lines.reduce((a, l) => a + l.cost * l.qty, 0); ok(x.est.lines.length === n && near(raw, want) && near(x.sum, want) && (q0 == null || x.est.lines[0].qty === q0) && !x.S.adders.length && /Difference none(?!,)/.test(x.bar), m + ': ' + JSON.stringify(t.split('\n').slice(-2, -1)[0]) + ' → ' + want, { sum: x.sum, raw, L: x.est.lines.map(l => [l.desc, l.qty, l.cost]), bar: x.bar }); }

console.log('D. a sentence with commas is not a CSV; a CSV still is');
{ const x = await flow('Okay, here is the itemized estimate, with totals by trade.\n\nDrywall hang and finish: $12,450.00\nPaint, two coats: $4,000\nDoors: $6,500\n\nExclusions: permits, bonds, testing\n\nTotal: $22,950.00', 'sell'); ok(near(x.sum, 22950) && near(x.est.totalCharge, 22950) && x.exc.length === 3 && x.S.R.totals.length === 1, 'the tester\'s first sentence', [x.sum, x.exc, x.S.rows.map(r => [r.desc, r.total])]); }
{ const x = await flow('Sure, for the full job, my total is below.\n\n- Drywall: $12,450.00\n- Paint: $4,000\n\nTotal: $16,450.00', 'sell'); ok(near(x.est.totalCharge, 16450), 'a second one', x.sum); }
{ const x = await flow('Trade,Description,Qty,Unit,Unit Price,Total\nPainting,"Walls, two coats, eggshell",4500,SF,1.10,4950\nPainting,Doors and frames,22,EA,95,"2,090.00"\n,,,,Total,7040', 'sell'); ok(near(x.est.totalCharge, 7040) && x.S.rows[0].desc === 'Walls, two coats, eggshell', 'a real CSV, pasted', x.S.rows.map(r => [r.desc, r.total])); }

console.log('E. exclusions under any heading, and written inside a trade');
for (const hd of ["What's not covered:", "What's NOT in this price", 'Not covered', 'Items not included', 'Excl.', 'Excluded from this estimate', 'Exclusions (not in price)', 'Exclusions / by others', 'What I left out', 'Not in contract (NIC)', 'Owner responsibilities', 'By GC', 'Exclusions from Electrical', 'Electrical exclusions', 'Drywall Exclusions', 'Exclusions by trade:', 'Work not included in this bid', 'Explicitly excluded', 'Scope exclusions & clarifications', 'Not carried', 'Carve-outs', 'Deliberately excluded', 'Items Excluded', 'Standard exclusions apply', '❌ Not included', 'By Others (NIC)', "Owner's responsibility", 'Things not in my number', 'Items by owner', 'Not priced', 'Excluded items (confirm with GC)', 'Omitted from this price'])
  for (const f of [x => '## ' + x, x => '**' + x + '**', x => x.replace(/:$/, '') + ':']) { const r = R.read('## Scope of Work\n- Paint walls\n\n## Pricing\n- Paint walls: $900\n\n' + f(hd) + '\n- Wallpaper removal\n- Lead paint abatement\n\n**Total: $900**'); ok(r.exc.length === 2 && r.lines.length === 1 && r.scope.length === 1, 'under "' + f(hd) + '"', { exc: r.exc, scope: r.scope, lines: r.lines.map(l => l.desc), left: r.left.map(x => x.t), staff: r.staff, notes: r.notes }); }
for (const g of ['We did not carry gutters', 'Gutters not carried', 'Owner to furnish skylights', 'No gutters figured', 'Gutters are not in this price', 'Skylights: owner', 'Gutters by GC', 'Excl. gutters', 'Excl: gutters, skylights', 'Gutters – N.I.C.', 'Without gutters', 'Gutters excluded', 'Less gutters', 'Gutters (not included)', 'Except gutters', 'Gutters not part of this scope', 'No gutters', 'We are not doing gutters', "Gutters are the owner's responsibility", 'Gutters: not included', 'Gutters: $0 (excluded)', 'Gutters – excluded, add $1,200 if wanted', 'No painting of siding figured', 'Skylight flashing kits — owner to furnish', 'Not in this number – permit fees ($1,200-1,800 est.)', '❌ Gutters', "We haven't priced gutters", 'Gutters left out', "Doesn't cover gutters", 'I left gutters out of this', 'Gutters omitted'])
{ const r = R.read('**Roofing**\n- Shingles 31 SQ @ $415 = $12,865\n- ' + g + '\n\nTotal: $12,865'), num = lostNums('- ' + g, r); ok(r.exc.length >= 1 && r.lines.length === 1 && !r.scope.length && !num.length, 'in a trade: "' + g + '"', { exc: r.exc, lines: r.lines.map(l => [l.desc, l.total]), scope: r.scope, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt]), num }); }
for (const g of ['No. 4 rebar at 12" o.c. 200 LF', 'Install owner-furnished fixtures', 'Remove and replace 48 LF of fence', 'Paint doors, no charge for touch up']) { const r = R.read('**Work**\n- Shingles 31 SQ @ $415 = $12,865\n- ' + g + '\n\nTotal: $12,865'); ok(!r.exc.length, 'real work stays work: "' + g + '"', r.exc); }

console.log('F. exclusions in tables and beside lines');
{ const r = R.read('| Trade | Scope | Exclusions | Price |\n|---|---|---|---|\n| Drywall | Hang, tape and finish | Level 5, patching | $9,000 |\n| Paint | 2 coats | Wallcovering | $4,000 |\n| Doors | Install only | Hardware supply | $2,000 |\n| Total | | | $15,000 |'); ok(r.lines.length === 3 && near(R.rawSum(r.lines), 15000) && r.totals.length === 1 && ['Level 5', 'patching', 'Wallcovering', 'Hardware supply'].every(p => r.exc.some(x => x.includes(p))) && !r.notes.length && r.lines[0].sec === 'Drywall', 'Trade | Scope | Exclusions | Price: lines, total and exclusions', { L: r.lines.map(l => [l.sec, l.desc, l.total]), exc: r.exc, notes: r.notes }); }
{ const x = await flow('| Item | Cost | Notes |\n|---|---|---|\n| Drywall | $9,000 | Excludes Level 5 |\n| Paint | $4,000 | Doors by others |\n| Total | $13,000 | |', 'cost'); ok(x.exc.length === 2 && /Drywall.*Level 5/.test(x.exc[0]) && /Paint.*Doors by others/.test(x.exc[1]) && x.sum === 13000, 'an exclusion in the Notes column prints, with its trade', x.exc); }
{ const x = await flow('- Paint: $4,000\nExclusions:\n- Stain or sealer ($2.25/SF if wanted)\n- Joist repairs, $145 per joist\n- Overhead doors\n- Our markup on owner items\n- Permits\nTotal: $4,000', 'cost'); ok(['Stain or sealer', 'Joist repairs', 'Overhead doors', 'Permits'].every(p => x.exc.includes(p)) && !/\d|markup/.test(x.exc.join()) && x.est.bring.staff.some(t => /2\.25/.test(t)) && x.est.bring.staff.some(t => /145/.test(t)) && /Our markup/.test(x.html), 'as our cost: an exclusion with an amount prints without the amount; the amount stays with the staff', { exc: x.exc, staff: x.est.bring.staff }); }
{ const r = R.read('We have not included permits, bonds or testing.\nOur price does not include cranes.\nI\'ve excluded: hoisting and parking.\nTotal: $4,000'); ok(r.exc.includes('Permits') && r.exc.some(x => /^bonds/i.test(x)) && r.exc.some(x => /cranes/i.test(x)) && r.exc.some(x => /hoisting/i.test(x)) && !r.exc.some(x => /^D /.test(x)), '"We have not included permits" is "Permits"', r.exc); }
{ const r = R.read('Total: $4,000\n\nExclusions:\nPermits, bonds, and testing. Work above the ceiling grid.\n\nThis price does not include Saturday work or lead paint removal, and we did not figure any crane.'); ok(['permits', 'bonds', 'testing', 'above the ceiling', 'saturday work', 'lead paint', 'crane'].every(p => r.exc.some(x => x.toLowerCase().includes(p))) && r.exc.length >= 5, 'exclusions written as sentences come apart', r.exc); }
{ const r = R.read('| Item | Included |\n|---|---|\n| Drywall | ✅ |\n| Paint | Yes |\n| Gutters | ❌ |\n| Permits | No |'); ok(r.inc.join() === 'Drywall,Paint' && r.exc.join() === 'Gutters,Permits', 'a table of yes and no marks', { inc: r.inc, exc: r.exc, left: r.left }); }
{ const r = R.read('| Item | Total |\n|---|---|\n| Drywall | $9,000 |\n| Fire alarm | by others |\n| Gutters | Excluded |\n| Total | $9,000 |'); ok(r.lines.length === 1 && r.exc.length === 2, '"by others" and "Excluded" in the price column', { L: r.lines.map(l => l.desc), exc: r.exc }); }

console.log('G. two prices for one line: he picks, nothing is guessed');
{ const t = '| Item | Low | High |\n|---|---|---|\n| Demo | $2,000 | $3,000 |\n| Drywall | $8,000 | $9,500 |\n| **Total** | **$10,000** | **$12,500** |', x = run(t); x.click('read'); for (let i = 0; i < 200 && x.S.step !== 'review'; i++) await wait(5); x.change({ name: 'epb-price', value: 'sell' }); x.change({ id: 'epb-tax', checked: false }); const b = x.els['gc-epb-sum'].innerHTML; ok(/data-b="save" disabled/.test(b) && /Low/.test(x.S.ov.innerHTML) && /12,500/.test(x.S.ov.innerHTML), 'Low / High: saving waits until one is picked', b.slice(-300));
  for (const [i, want] of [[0, 10000], [1, 12500]]) { const y = await flow(t, 'sell', { before: z => z.click('pickcol', { 'data-i': String(i) }) }); ok(near(y.est.totalCharge, want) && near(y.sum, want) && /Difference none/.test(y.bar), (i ? 'High' : 'Low') + ' picked: ' + want, { sum: y.sum, saved: y.est.totalCharge, bar: y.bar }); } }
{ const t = '| Item | Option A | Option B |\n|---|---|---|\n| Demo | $2,000 | $2,000 |\n| Flooring | $8,000 | $11,500 |', y = await flow(t, 'cost', { before: z => z.click('pickcol', { 'data-i': '1' }) }); ok(near(y.sum, 13500) && near(y.est.lines.reduce((a, l) => a + l.cost * l.qty, 0), 13500), 'Option B picked', y.sum); }
for (const t of ['| Trade | Our Cost | Markup 25% | Customer Price |\n|---|---|---|---|\n| Demo | $2,000 | $500 | $2,500 |\n| Drywall | $8,000 | $2,000 | $10,000 |\n| **Total** | **$10,000** | **$2,500** | **$12,500** |', '| Item | Qty | Unit | Cost | Price |\n|---|---|---|---|---|\n| Demo | 1 | LS | $2,000 | $2,500 |\n| Drywall | 4,000 | SF | $8,000 | $10,000 |\n\nTotal cost: $10,000\nTotal price: $12,500']) for (const [m, want] of [['cost', 10000], ['sell', 12500]]) { const y = await flow(t, m), got = m === 'sell' ? y.est.totalCharge : y.est.lines.reduce((a, l) => a + l.cost * l.qty, 0); ok(near(got, want) && near(y.sum, want) && y.est.lines.length === 2 && /Difference none/.test(y.bar), 'a cost and a price column: ' + m + ' uses its own (' + want + ')', { got, sum: y.sum, bar: y.bar }); }

console.log('H. ranges, allowances, sums in sentences, prices under a price');
{ const x = await flow('- Demo: $1,000\n- Plumbing trim-out, allow 6-8 hours at $95/hr\nTotal: $1,570', 'sell'), l = x.S.rows[1]; ok(l.qty == null && l.noQty && l.price === 95 && /6-8/.test(l.desc + l.note) && near(x.est.totalCharge, 1000) && !/Difference none/.test(x.bar), '6-8 hours at $95: the range is said, no 8 is picked', [l, x.bar]); }
{ const x = await flow('- Paint: $4,000\n- Flooring allowance 420 SF @ $6.50/SF = $2,730\nTotal: $4,000', 'sell'); ok(x.S.alts[0].amt === 2730 && /420/.test(x.html) && /6\.50/.test(x.html), 'an allowance keeps its 420 SF and $6.50 on the page', x.S.alts); }
{ const r = R.read('The drywall is $21,780 (6,600 SF at $3.30). Paint is $5,610. That gives a direct cost of $27,390.'); ok(r.lines.length === 2 && r.lines[0].qty === 6600 && r.lines[0].price === 3.3 && r.totals[0].v === 27390, '"That gives a direct cost of …" is the total, not a line', { L: r.lines.map(l => [l.desc, l.qty, l.total]), t: r.totals }); }
{ const x = await flow('**Framing: $42,500**\n* Framing: $42,500\n  * Labor $18,200\n  * Material $24,300\n\nTotal: $42,500', 'sell'); ok(near(x.est.totalCharge, 42500), 'labor and material under a price are its parts, not more money', x.est.lines.map(l => [l.desc, l.charge])); }
{ const x = await flow('- Building shell: $1.25M\n- Site: 312.5k\nTotal: $1,562,500', 'sell'); ok(near(x.sum, 1562500), '312.5k is read', x.sum); }

console.log('I. the smaller ones');
{ const r = R.read(T[14].text); ok(r.fields.job === 'Sample Retail Suite 4' && /Test Pine/.test(r.fields.customer || '') && r.fields.due === '2027-02-03', 'Project, Bid to and Due on one line', r.fields); }
{ const r = R.read(T[8].text); ok(r.pay.join() === 'Net 30' && /15 working days/.test(r.dur.join()) && /1 & 2/.test(r.addn.join()), 'Terms, duration and addenda on one line', [r.pay, r.dur, r.addn]); }
{ const r = R.read(T[10].text); ok(!r.lines.some(l => /[×→≈@]\s*$|\b(?:at|x)\s*$/i.test(l.desc)) && r.lines.some(l => l.desc === 'Paint') && !r.lines.some(l => /ballpark/i.test(l.sec)), 'no leftover signs in the words the customer reads', r.lines.map(l => [l.sec, l.desc])); }
{ const r = R.read('```\n**GRAYCO ESTIMATE**\nJOB: Test Hall\nPRICES ARE: cost\nSALES TAX IN PRICES: no\nTOTAL: 625 (without alternates)\nSCOPE:\n- Hang drywall.\nLINES: trade | description | quantity | unit | unit price | line total | type\nDrywall | Hang board | 500 | SF | 1.25 | 625 | labor\nINCLUSIONS (1):\n1. Cleanup\nEXCLUSIONS (2):\n1. Permits\n2) Bonds\nCLARIFICATIONS:\n- 5 day work week\nALTERNATES:\n- Delete ceiling | -(800)\nEND\n```\nOne more exclusion I forgot: bonds for the city.'); ok(r.inc[0] === 'Cleanup' && r.exc[0] === 'Permits' && r.exc[1] === 'Bonds' && r.totals[0].v === 625 && r.notes[0] === '5 day work week' && r.alts[0].amt === -800 && r.exc.concat(r.left.map(x => x.t)).some(t => /for the city/.test(t)), 'the fixed layout with numbers in front and words behind the total', [r.inc, r.exc, r.totals, r.notes, r.alts, r.left]); }

console.log('J. the page says it when a line of work reads like an exclusion, and never says "everything is here" when it is not');
{ const x = await flow('**Roofing**\n- Shingles 31 SQ @ $415 = $12,865\n- Gutters remain with the landlord, they are excluded by lease\nTotal: $12,865\n\nScope of work\n- Tie in at the parapet, flashing is not in my number and stays with the mason', 'sell'); ok(/not in my number/.test(x.exc.join()) || /reads like an exclusion/i.test(x.html), 'said on the page', x.exc); }

console.log('K. nineteen more answers, written the many ways a chat writes them');
{ const r = R.read("## 4. Flooring – $18,000\n- LVT 1,850 SF, 4\" rubber base\n- Grind slab\n\nTotal $18,000"); ok(r.lines.length===1&&r.scope.join().includes('rubber base')&&!r.left.length, 'answer b', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`# 🏗️ Estimate — Example Dental Office TI

**Prepared for:** Sample Build Group
**Date:** 12/20/2026

## 1. General Conditions
| Description | Qty | Unit | Rate | Amount |
|---|---|---|---|---|
| Superintendent (part-time) | 4 | WK | $1,450.00 | $5,800.00 |
| Portable toilet | 1 | MO | $185.00 | $185.00 |

## 2. Drywall & Framing
| Description | Qty | Unit | Rate | Amount |
|---|---|---|---|---|
| Metal stud framing 3-5/8" | 1,240 | SF | $4.75 | $5,890.00 |
| Drywall, both sides | 2,480 | SF | $2.35 | $5,828.00 |

### 💰 Totals
| | |
|---|---|
| Subtotal | $17,703.00 |
| Contingency (5%) | $885.15 |
| Overhead & Profit (15%) | $2,788.22 |
| **Grand Total** | **$21,376.37** |

### ❗What this price does NOT include
- Millwork and countertops
- X-ray shielding (lead-lined board) — needs a physicist's report
- Any work above the existing deck

### 📝 Assumptions I made
1. Building is vacant during the work.
2. Elevator available for material at no cost.
3. Standard color selections (up to 3).

### ⚠️ Things to double-check before you send this
- Confirm the ceiling height; I assumed 9'.
- Lead time on HM frames is 4–5 weeks.

Would you like me to turn this into a formal proposal?`); ok(r.lines.length===5&&r.exc.length===3&&r.notes.length===3&&r.staff.length===2&&near(R.rawSum(r.lines),18588.15)&&r.adders[0].v===2788.22, 'answer c', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`Hey, here's what I came up with for the Test Lane house.

Tear off and re-roof 32 squares architectural shingle at $385 a square, that's $12,320. Replace about 6 sheets of decking at $95 a sheet ($570). New pipe boots, 4 at $45, $180. Dump trailer $450.

So all in you're looking at $13,520.

Doesn't include gutters, fascia, or skylights. I didn't figure any chimney flashing. If the decking is worse than 6 sheets it's another $95 per sheet.

You'll want half down and the rest when we're done. Should take 2 days.`); ok(r.lines.length===4&&near(R.rawSum(r.lines),13520)&&r.exc.length===4&&r.totals[0].v===13520&&r.lines[2].qty===4&&!/that|about/.test(r.lines.map(l=>l.desc).join()), 'answer d', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`Scope and Pricing – Warehouse Repairs

1) Replace damaged metal panels, east wall – 480 SF – $6,240
2) Repaint overhead door frames (3) – $675
3) Slab joint repair, 210 LF – $2,625
4) Exit lights, furnished by owner, install only – 5 EA – $400

Subtotal $9,940
Tax $318.50
Total $10,258.50

Excluding: dock levelers; overhead doors; fire sprinkler; permit fees.
NOTE: Pricing valid 15 days.`); ok(r.lines.length===4&&near(R.rawSum(r.lines),9940)&&r.exc.length===5&&r.adders[0].v===318.5&&r.fields.job==='Warehouse Repairs', 'answer e', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read("Job:\tTest Gym\t\t\t\t\nGC:\tSample Constructors\t\t\t\t\n\t\t\t\t\t\nDescription\tQty\tUnit\tMaterial\tLabor\tTotal\nRubber floor tile\t3200\tSF\t12800\t6400\t19200\nCove base\t260\tLF\t520\t650\t1170\nMirrors, by owner\t\t\t\t\t0\nTOTAL\t\t\t13320\t7050\t20370\n\t\t\t\t\t\nExclusions:\t\t\t\t\t\n1\tMoisture testing\t\t\t\t\n2\tFurniture moving\t\t\t\t\n3\tFloor prep over 1/8\"\t\t\t\t"); ok(r.lines.length===2&&near(R.rawSum(r.lines),20370)&&r.exc.length===4&&r.fields.customer==='Sample Constructors', 'answer f', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`**Kitchen**
- Cabinets: $14,200
- Countertops, quartz, 46 SF @ $88/SF: $4,048
- Backsplash tile 32 SF: $960
Kitchen total: $19,208

**Hall Bath**
- Vanity & top – $1,150
- Tile floor, 45 SF @ $16 = $720
- Toilet (owner supplied) – labor $225
Hall bath total: $2,095

TOTAL JOB: $21,303

Exclusions & Clarifications:
• Appliances by owner
• Price assumes existing plumbing stays where it is
• Paint not included
• Permits
• One color per room`); ok(r.lines.length===6&&near(R.rawSum(r.lines),21303)&&r.subs.length===2&&r.exc.length===3&&r.notes.length===2, 'answer g', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`### Cost Estimate Summary

**Labor**
| Task | Hours | Rate | Total |
|---|---|---|---|
| Demo crew (3 men) | 24 | $42.00 | $1,008.00 |
| Finisher | 40 | $48.00 | $1,920.00 |
| **Labor Total** | **64** | | **$2,928.00** |

**Materials**
| Material | Qty | Unit | Unit Price | Total |
|---|---|---|---|---|
| 5/8" board | 60 | sheets | $18.25 | $1,095.00 |
| Mud, tape, bead | 1 | LS | $310.00 | $310.00 |
| **Material Total** | | | | **$1,405.00** |

**Total Direct Cost: $4,333.00**
Markup 25%: $1,083.25
**Bid Price: $5,416.25**

**Not Included in Price**
- Insulation
- Moving of tenant's contents

*Prices are good for 14 days. Tax not included.*`); ok(r.lines.length===4&&near(R.rawSum(r.lines),4333)&&r.exc.length===3&&r.exc.includes('Tax not included')&&r.adders[0].v===1083.25&&r.lines[0].unit==='HR', 'answer h', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`**DRYWALL SCOPE — $28,450**
Includes:
- Hang & finish 9,480 SF
- Corner bead
Excludes:
- Insulation
- Patching after other trades

**ACOUSTICAL CEILINGS — $11,200**
Includes:
- 2x4 grid and tile, 2,800 SF
Excludes:
- Seismic bracing
- Light fixture hangers

**TOTAL: $39,650**

General exclusions: permits; bonds; overtime.
Payment: progress billing monthly, net 30.
Schedule: 5 weeks from notice to proceed.
Addenda: #1 and #2 reviewed.`); ok(r.lines.length===2&&near(R.rawSum(r.lines),39650)&&r.totals[0].v===39650&&r.exc.length===7&&/ACOUSTICAL.*Seismic/.test(r.exc.join())&&r.pay.length===1&&r.dur.length===1, 'answer i', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`ESTIMATE
Project: Test Storage Building
Item Description Qty Unit Unit Price Amount
1 Grade and compact pad 6,000 SF 0.85 5,100.00
2 4" slab w/ mesh 6,000 SF 6.75 40,500.00
3 Metal building erection 1 LS 38,900.00 38,900.00
4 Overhead door 12x14 2 EA 3,450.00 6,900.00
Subtotal 91,400.00
Sales Tax 1,785.00
TOTAL 93,185.00
Exclusions
Utilities, landscaping, paving, permits
Soil testing and unsuitable soils
Assumptions
Site is level within 6 inches
Access for a concrete truck`); ok(r.lines.length===4&&r.lines[1].desc==='4" slab w/ mesh'&&near(R.rawSum(r.lines),91400)&&r.exc.length===5&&r.notes.length===2&&!r.left.length, 'answer j', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`**Base Bid: $212,300**

**Breakdown**
1. Mobilization & general conditions - $18,500
2. Demolition - $24,800
3. Framing & drywall - $96,000
4. Paint & finishes - $41,000
5. Doors & hardware (12 openings) - $32,000

**Add Alternates**
- Add Alt #1: Acoustic panels in conference room +$7,850
- Add Alt #2: Upgrade to Level 5: +$9,400
- Deduct Alt #1: Omit vinyl wallcovering: -$3,100

**Allowances (included in base bid)**
- Door hardware allowance: $4,500
- Signage allowance: $1,500

**Unit Prices**
- Additional drywall: $3.10/SF
- Additional door, frame & hardware: $2,650 each

**We've excluded the following:**
* Fire alarm, sprinkler, and security
* Furniture, fixtures & equipment (FF&E)
* Hazmat

**Good to know**
* 10-week lead time on hollow metal
* Our number holds for 45 days`); ok(r.lines.length===5&&near(R.rawSum(r.lines),212300)&&r.exc.length===3&&r.notes.length===2&&r.alts.length===7&&!r.alts.some(a=>a.add)&&r.alts[2].amt===-3100, 'answer k', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`| Item | 1st Floor | 2nd Floor | Total |
|---|---|---|---|
| Framing | $12,000 | $9,500 | $21,500 |
| Drywall | $18,000 | $14,200 | $32,200 |
| **Total** | **$30,000** | **$23,700** | **$53,700** |

Note: does not include stair framing or fire caulk.`); ok(r.lines.length===2&&near(R.rawSum(r.lines),53700)&&r.exc.length===1, 'answer l', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`- Dumpster (2 pulls at $550): $1,100
- Paint – 2 coats, 5,600 sqft @ $1.05: $5,880
- Tile labor only, tile by owner — 220 sf × $11 = $2,420
- Haul away: included
- Permit: by GC
- Final clean: $0.18/sf × 5,600 sf = $1,008
= $10,408 total`); ok(r.lines.length===5&&near(R.rawSum(r.lines),10408)&&r.lines[3].incl&&r.exc.length===2&&r.lines[0].desc==='Dumpster', 'answer m', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`## Exclusions

**Electrical**
- Light fixtures (allowance not included)
- Low voltage

**Plumbing**
- Fixtures
- Gas piping

**General**
- Bonds
- Tax

## Inclusions
- Dumpster
- Final clean

## Pricing
- Electrical: $12,000
- Plumbing: $9,000
Total: $21,000`); ok(r.lines.length===2&&r.exc.length===6&&r.inc.length===2, 'answer n', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`Material: $3,200
Labor: $4,800
O&P (20%): $1,600
Total price: $9,600

Not to exceed $10,000 without written approval.

Scope: Replace rotten siding on north wall, paint to match. Siding by others is not touched.
Exclusions - none noted
Assumes normal access.`); ok(r.lines.length===2&&near(R.rawSum(r.lines),8000)&&r.totals[0].v===9600&&r.notes.length===2&&!r.exc.length&&!r.left.length, 'answer o', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`Bid No. 1042
Bidder shall furnish all labor and material for:

Item 1 – Interior Painting: $18,600.00
Item 2 – Exterior Painting: $22,150.00
Item 3 – Wallcovering removal (Rooms 101-118): $7,400.00

TOTAL BASE BID: Forty-eight thousand one hundred fifty dollars ($48,150.00)

This bid specifically excludes lead abatement, lift rental, and repair of substrate defects greater than 1/8".
Bid is valid for 60 days. Prevailing wages are not included.`); ok(r.lines.length===3&&near(R.rawSum(r.lines),48150)&&r.totals[0].v===48150&&r.exc.length===4, 'answer p', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`| Description | Total |
|---|---|
| Flooring | 8,400 |
| Base | 1,260 |
| Total | 9,660 |

Price does not include: furniture moving, moisture mitigation, or demo of existing tile. We will need 2 weeks to order material. Freight is included. Not responsible for hidden conditions.`); ok(r.lines.length===2&&r.exc.length===4&&/Freight is included/.test(r.left.map(x=>x.t).join()), 'answer q', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`| Work | Price |
|---|---|
| Hang & finish drywall | $2.45/SF |
| Paint | $1.10/SF |
| Doors | $485 each |

Quantities: you'll need to confirm.
Won't cover: permits, dumpster.`); ok(r.lines.every(l=>l.noQty&&l.total==null)&&r.lines[0].price===2.45&&r.exc.length===2, 'answer r', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`Total for everything = 15.5k (drywall 9k, paint 4.5k, trim 2k)
- no permits
- no texture
- they supply the paint
- customer supplies fixtures`); ok(r.exc.length===4&&!r.lines.length&&/15\.5k/.test(r.left.map(x=>x.t).join()), 'answer s', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }
{ const r = R.read(`| Div | Trade | Cost | % | Notes |
|---|---|---|---|---|
| 01 | General Conditions | $14,000 | 7.0% | 10 weeks |
| 09 | Drywall | $96,500 | 48.3% | Excl. shaftwall |
| 26 | Electrical | $89,500 | 44.7% | Fixture package by owner |
| | **Subtotal** | **$200,000** | **100%** | |
| | Fee (8%) | $16,000 | | |
| | **TOTAL** | **$216,000** | | |`); ok(r.lines.length===3&&r.lines[1].desc==='Drywall'&&near(R.rawSum(r.lines),200000)&&r.adders[0].v===16000&&r.exc.length===2&&!r.left.length, 'answer t', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total]), exc: r.exc, notes: r.notes, staff: r.staff, left: r.left.map(x => x.t), alts: r.alts.map(a => [a.t, a.amt, a.add]), adders: r.adders.map(a => [a.label, a.v]), T: r.totals.map(a => a.v) }); }

console.log('L. fourteen more: [the lines and the allowances in the total, exclusions, lines, the text\'s total]');
{ const r = R.read(`# Roofing Estimate — Sample Church Annex

> Prices are based on Q4 2026 Memphis-area averages. Verify with your supplier.

### 📋 Project Summary
- **Roof area:** 42 squares (18% waste already included)
- **Pitch:** 6/12
- **Layers to remove:** 1

### 💵 Cost Breakdown

| # | Item | Quantity | Unit Price | Subtotal |
|---|------|----------|-----------|----------|
| 1 | Tear-off & disposal | 36 SQ | $65 | $2,340 |
| 2 | Synthetic underlayment | 42 SQ | $18 | $756 |
| 3 | Ice & water shield (valleys) | 3 rolls | $92 | $276 |
| 4 | Architectural shingles | 42 SQ | $128 | $5,376 |
| 5 | Ridge cap | 110 LF | $4.10 | $451 |
| 6 | Labor – install | 36 SQ | $115 | $4,140 |
| | | | **Total Materials** | **$6,859** |
| | | | **Total Labor & Disposal** | **$6,480** |
| | | | **Project Total** | **$13,339** |

### ❌ Exclusions
1. Decking replacement (billed at $3.25/SF if needed)
2. Gutters & downspouts
3. Structural repairs
4. Permit fees — *verify with the city*

### ✅ Inclusions
- 10-year workmanship warranty
- Magnetic nail sweep

**Next steps:** confirm the pitch, then I can produce the material order list.`); ok(near(R.rawSum(r.lines), 13339) && r.exc.length === 4 && r.lines.length === 6 && (r.totals[0] || {}).v === 13339 && !r.left.some(x => x.net && !/Preliminary/.test(x.t)) && !r.lines.some(l => l.type === 'sub' || /^[\d.-]+$/.test(l.sec)), 'answer A', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`Trade: Electrical
Rough-in: 24 devices x $85 = $2,040
Panel: 200A, supplied & installed, $2,650
Fixtures: 18 (by owner), install $45 ea = $810
Subtotal Electrical: $5,500

Trade: Plumbing
Rough-in 3 fixtures @ $650 = $1,950
Set fixtures 3 @ $225 = $675
Subtotal Plumbing: $2,625

GRAND TOTAL: $8,125.00
Does NOT include: trenching, patching, permits, or fixture packages.
Terms: 40% at start / 40% at rough-in / 20% at completion
Lead time approx. 2 weeks after signed contract.`); ok(near(R.rawSum(r.lines), 8125) && r.exc.length === 5 && r.lines.length === 5 && (r.totals[0] || {}).v === 8125 && !r.left.some(x => x.net && !/Preliminary/.test(x.t)) && !r.lines.some(l => l.type === 'sub' || /^[\d.-]+$/.test(l.sec)), 'answer B', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`Estimate Total: $87,450.00

Included
✓ Demo of existing finishes
✓ New LVP throughout (2,150 SF)
✓ Paint walls and ceilings
✓ 14 interior doors

Not Included
✗ Appliances
✗ Window treatments
✗ Moving furniture

Payment Schedule
- Deposit 25%: $21,862.50
- Progress 50%: $43,725.00
- Final 25%: $21,862.50

Timeline: 6 weeks`); ok(near(R.rawSum(r.lines), 87450) && r.exc.length === 3 && r.lines.length === 1 && (r.totals[0] || {}).v === 87450 && !r.left.some(x => x.net && !/Preliminary/.test(x.t)) && !r.lines.some(l => l.type === 'sub' || /^[\d.-]+$/.test(l.sec)), 'answer C', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`Item\tCost Code\tDescription\tQty\tUOM\tMaterial $\tLabor $\tEquip $\tTotal $
1\t03-300\tSlab on grade 5"\t4200\tSF\t11340\t9660\t1050\t22050
2\t03-350\tFinishing\t4200\tSF\t0\t3780\t0\t3780
3\t31-230\tFine grading\t4200\tSF\t0\t1260\t840\t2100
\t\tSUBTOTAL\t\t\t11340\t14700\t1890\t27930
\t\tOVERHEAD 10%\t\t\t\t\t\t2793
\t\tPROFIT 8%\t\t\t\t\t\t2457.84
\t\tBID TOTAL\t\t\t\t\t\t33180.84
Notes:
Excludes dewatering, rock excavation and winter protection
Concrete at $168/CY delivered, 65 CY
Vapor barrier 15 mil included`); ok(near(R.rawSum(r.lines), 27930) && r.exc.length === 3 && r.lines.length === 3 && (r.totals[0] || {}).v === 33180.84 && !r.left.some(x => x.net && !/Preliminary/.test(x.t)) && !r.lines.some(l => l.type === 'sub' || /^[\d.-]+$/.test(l.sec)), 'answer D', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`Base price for the storefront work comes to $64,300, broken down like this:

* Demolition of the existing storefront - $4,800
* New aluminum storefront, 420 SF at $115/SF - $48,300
* Two pairs of entrance doors at $4,600 each - $9,200
* Caulking and cleanup - $2,000

If you want tinted glass, add $3,150. If the owner supplies the hardware, deduct $1,400.

I've left out the following because they weren't on the drawings: automatic operators, card readers, any electrical, and steel lintels.

Assumptions: work happens during normal hours; one mobilization; owner provides dumpster space.`); ok(near(R.rawSum(r.lines), 64300) && r.exc.length === 4 && r.lines.length === 4 && (r.totals[0] || {}).v === 64300 && !r.left.some(x => x.net && !/Preliminary/.test(x.t)) && !r.lines.some(l => l.type === 'sub' || /^[\d.-]+$/.test(l.sec)), 'answer E', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`Scope Item | Included? | Price
Site clearing | Yes | 7,500
Erosion control | Yes | 3,200
Tree removal > 12" | No - by owner |
Storm drain | Yes | 18,900
Undercut / unsuitable soil | No |
As-built survey | Not included |
TOTAL | | 29,600`); ok(near(R.rawSum(r.lines), 29600) && r.exc.length === 3 && r.lines.length === 3 && (r.totals[0] || {}).v === 29600 && !r.left.some(x => x.net && !/Preliminary/.test(x.t)) && !r.lines.some(l => l.type === 'sub' || /^[\d.-]+$/.test(l.sec)), 'answer F', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`**1.0 General Requirements** ........ $9,500
   1.1 Supervision
   1.2 Dumpsters (3)
**2.0 Demolition** ........ $6,200
   2.1 Remove ceiling grid, 1,800 SF
**3.0 Finishes** ........ $31,750
   3.1 ACT ceiling 1,800 SF
   3.2 Paint 6,400 SF
   3.3 VCT 1,800 SF (material by owner)
Total ........ $47,450

Qualifications & Exclusions
a) Price based on plans dated 9/3/2026
b) No overtime
c) No work in occupied suites
d) Excludes low voltage
e) Assumes elevator use`); ok(near(R.rawSum(r.lines), 47450) && r.exc.length === 4 && r.lines.length === 3 && (r.totals[0] || {}).v === 47450 && !r.left.some(x => x.net && !/Preliminary/.test(x.t)) && !r.lines.some(l => l.type === 'sub' || /^[\d.-]+$/.test(l.sec)), 'answer G', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`**GrayCo Construction Services – Preliminary Estimate**
**Project:** Sample Dental Suite 210
**Prepared for:** Test Property Group, attn: Pat Sample
**Date:** December 20, 2026

---

### Division 9 – Finishes

**Drywall**
| Assembly | Qty | Unit | Mat/Unit | Lab/Unit | Total/Unit | Extended |
|---|---|---|---|---|---|---|
| Type A – 3-5/8" stud, 5/8" GWB ea side | 1,150 | SF | 2.10 | 3.15 | 5.25 | $6,037.50 |
| Type B – 6" stud w/ sound batt | 420 | SF | 3.05 | 3.90 | 6.95 | $2,919.00 |

**Ceilings**
| Assembly | Qty | Unit | Mat/Unit | Lab/Unit | Total/Unit | Extended |
|---|---|---|---|---|---|---|
| 2x2 ACT | 1,300 | SF | 2.40 | 1.85 | 4.25 | $5,525.00 |

**Direct cost: $14,481.50**
**+ 15% GC markup: $2,172.23**
**= $16,653.73**

> ⚠️ **Not included:** permits, MEP, fire stopping at rated walls, Level 5 finish.
> 💡 Assumes 10' ceilings and one mobilization.`); ok(near(R.rawSum(r.lines), 14481.5) && r.exc.length === 4 && r.lines.length === 3 && (r.totals[0] || {}).v === 14481.5 && !r.left.some(x => x.net && !/Preliminary/.test(x.t)) && !r.lines.some(l => l.type === 'sub' || /^[\d.-]+$/.test(l.sec)), 'answer u', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`Sure! Here's a quick breakdown for the fence and gate job:

- 6' cedar privacy fence, 180 LF @ $38 = $6,840
- (2) 4' walk gates @ $325 = $650
- (1) 12' double drive gate = $1,150
- Tear-out & haul-off of 180 LF old chain link @ $5/LF = $900
- 3% material contingency = $225

**Total = $9,765**

A few things NOT in there:
- Staining
- Rock drilling
- Moving the sprinkler lines

Price is good for 30 days. 50% deposit to schedule.`); ok(near(R.rawSum(r.lines), 9765) && r.exc.length === 3 && r.lines.length === 5 && (r.totals[0] || {}).v === 9765 && !r.left.some(x => x.net && !/Preliminary/.test(x.t)) && !r.lines.some(l => l.type === 'sub' || /^[\d.-]+$/.test(l.sec)), 'answer v', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`ROM pricing – Test Office Refresh

Carpet tile: 5,200 SF, $5.75-$7.25/SF installed → carry $6.50 = $33,800
Paint: 14,000 SF wall @ $1.05 → $14,700
Millwork: allowance $12,000
Blinds: by tenant
Electrical: TBD, need drawings

Subtotal (excl. electrical): $60,500
Contingency 10%: $6,050
Total ROM: $66,550`); ok(near(R.rawSum(r.lines) + r.alts.reduce((a, z) => a + (z.add ? z.amt : 0), 0), 66550) && r.exc.length === 1 && r.lines.length === 3 && (r.totals[0] || {}).v === 66550 && !r.left.some(x => x.net && !/Preliminary/.test(x.t)) && !r.lines.some(l => l.type === 'sub' || /^[\d.-]+$/.test(l.sec)), 'answer w', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`| Description | Labor | Material | Total |
|:--|--:|--:|--:|
| **Bath 1** | | | |
| Demo | 650 | 0 | 650 |
| Tile | 2,400 | 1,350 | 3,750 |
| **Bath 1 Subtotal** | **3,050** | **1,350** | **4,400** |
| **Bath 2** | | | |
| Demo | 450 | 0 | 450 |
| Vanity (owner supplied) | 200 | 0 | 200 |
| **Bath 2 Subtotal** | **650** | **0** | **650** |
| **Grand Total** | **3,700** | **1,350** | **5,050** |

*Excludes plumbing relocation & glass doors*`); ok(near(R.rawSum(r.lines), 5050) && r.exc.length === 1 && r.lines.length === 4 && (r.totals[0] || {}).v === 5050 && !r.left.some(x => x.net && !/Preliminary/.test(x.t)) && !r.lines.some(l => l.type === 'sub' || /^[\d.-]+$/.test(l.sec)), 'answer x', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`Option 1 – Repair only: $4,850
- Patch 6 areas
- Paint repaired walls

Option 2 – Full replacement: $11,900
- Remove and replace all drywall in the room
- Paint walls and ceiling

Both options exclude mold remediation and contents handling.`); ok(near(R.rawSum(r.lines), 0) && r.exc.length === 1 && r.lines.length === 0 && r.alts.length === 2 && r.scope.length === 6 && !r.left.some(x => x.net && !/Preliminary/.test(x.t)) && !r.lines.some(l => l.type === 'sub' || /^[\d.-]+$/.test(l.sec)), 'answer y', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`Interior Demo ................................ $  12,500
Concrete Cutting (45 LF) ..................... $   3,375
Haul-Off, 3 loads ............................ $   1,950
Supervision .................................. $   2,400
                                              ----------
TOTAL                                         $  20,225

EXCLUSIONS: HAZMAT, SHORING, UTILITY DISCONNECTS, NIGHT WORK
VALID FOR 45 DAYS`); ok(near(R.rawSum(r.lines), 20225) && r.exc.length === 4 && r.lines.length === 4 && (r.totals[0] || {}).v === 20225 && !r.left.some(x => x.net && !/Preliminary/.test(x.t)) && !r.lines.some(l => l.type === 'sub' || /^[\d.-]+$/.test(l.sec)), 'answer z', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`Here is the revised estimate with the changes you asked for:

**1. Site Prep — $5,400**
Clear and grub 0.4 acre, strip topsoil, and stockpile on site.

**2. Building Pad — $18,900**
Import and compact 900 CY of select fill in 8" lifts.

**3. Drive — $14,250**
6" of crushed limestone, 1,900 SY... wait, that should be 950 SY at $15/SY.

**Total: $38,550**

**What's excluded:** Geotechnical testing, erosion control permit, tree removal over 24" diameter, and any undercut.`); ok(near(R.rawSum(r.lines), 38550) && r.exc.length === 4 && r.lines.length === 3 && (r.totals[0] || {}).v === 38550 && !r.left.some(x => x.net && !/Preliminary/.test(x.t)) && !r.lines.some(l => l.type === 'sub' || /^[\d.-]+$/.test(l.sec)), 'answer aa', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }

console.log('M. seven more');
{ const r = R.read(`## Proposal Summary

We propose to furnish labor, materials and equipment for the interior build-out at the Sample Pharmacy.

**Included Scope:**
- Layout and frame 312 LF of partitions, 10'-0" tall, 20 ga
- Hang/finish 5/8" Type X, Level 4
- Install 9 HM frames and doors (furnished by GC)
- Acoustical ceilings, 2,640 SF

**Price Breakdown:**
- Framing: $18,720
- Board & finish: $21,450
- Doors/frames install: $2,925
- Ceilings: $11,880

**TOTAL LUMP SUM: $54,975**

**Alternates:**
1. ADD – Sound batts at restrooms: +$1,850
2. DEDUCT – Omit break room ceiling: ($2,100)

**Exclusions:** Fire caulk. Blocking/backing. Access doors. Painting. Any work above ceiling. Dumpster (by GC).

**Clarifications:** Price assumes one continuous phase. Material escalation is not included after 30 days.`); ok(near(R.rawSum(r.lines), 54975) && r.exc.length === 8 && r.lines.length === 4 && r.totals[0].v === 54975 && r.scope.length === 4 && r.alts.length === 2 && !r.left.some(x => x.net), 'answer ab', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals, scope: r.scope, alts: r.alts }); }
{ const r = R.read(R.csv(`Description,Qty,Unit,Rate,Amount
"Demo, interior",1,LS,3500,3500
"Framing, metal stud",850,SF,4.25,3612.5
Drywall,1700,SF,2.6,4420
,,,Subtotal,11532.5
,,,O&P 20%,2306.5
,,,TOTAL,13839

Exclusions
Electrical
"Paint, all"
Permits`)); ok(near(R.rawSum(r.lines), 11532.5) && r.exc.length === 3 && r.lines.length === 3 && r.totals[0].v === 13839 && r.adders.length === 1 && !r.left.some(x => x.net), 'answer ac', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals, scope: r.scope, alts: r.alts }); }
{ const r = R.read(`TOTAL BID: $118,000 (labor & material)

SCOPE
Roof 1: TPO 60 mil over new 2" ISO, 88 SQ
Roof 2: TPO 60 mil recover, 41 SQ
New edge metal, 620 LF
Two new drains tied into existing leaders

BREAKOUT (for reference only)
Roof 1 - $79,000
Roof 2 - $31,000
Edge metal - $8,000

NOT INCLUDED
Wood nailer replacement: $4.75/LF
Wet insulation removal: $2.10/SF
Mechanical curbs
Lightning protection

WARRANTY: 20 yr NDL`); ok(near(R.rawSum(r.lines), 118000) && r.exc.length === 4 && r.lines.length === 3 && r.totals[0].v === 118000 && r.scope.length === 4 && !r.left.some(x => x.net), 'answer ad', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals, scope: r.scope, alts: r.alts }); }
{ const r = R.read(`So for the bathroom I'd charge around:
Labor $3,800
Materials $2,450
Dumpster/dump fees $375
Permit $150 (if they want one)
= $6,775
Not doing: glass shower door, light fixtures (customer buys, I hang them), and no work on the subfloor unless it's rotten.`); ok(near(R.rawSum(r.lines), 6775) && r.exc.length === 3 && r.lines.length === 4 && r.totals[0].v === 6775 && true && !r.left.some(x => x.net), 'answer ae', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals, scope: r.scope, alts: r.alts }); }
{ const r = R.read(`| Trade | Base Bid | Alt 1 | Notes |
|---|---|---|---|
| Concrete | $44,000 | $4,500 | Alt 1 = thicker slab |
| Masonry | $61,250 | — | brick by owner |
| Steel | $38,900 | — | |
| **Totals** | **$144,150** | **$4,500** | |

Bond not included. Sales tax included.`); ok(near(R.rawSum(r.lines), 144150) && r.exc.length === 2 && r.lines.length === 3 && r.totals[0].v === 144150 && r.alts.length === 1 && r.alts[0].amt === 4500 && !r.left.some(x => x.net), 'answer af', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals, scope: r.scope, alts: r.alts }); }
{ const r = R.read(`Labor:
3 painters × 5 days × 8 hrs × $38/hr = $4,560
1 foreman × 5 days × 8 hrs × $48/hr = $1,920

Materials:
Primer 12 gal @ $24 = $288
Paint 30 gal @ $46 = $1,380
Sundries (tape, plastic, rollers) = $250

Equipment: scissor lift 1 week = $675

Total cost = $9,073
Suggested price at 30% margin = $12,961.43

Exclusions: wallpaper removal; drywall repair beyond minor patching; exterior.`); ok(near(R.rawSum(r.lines), 9073) && r.exc.length === 3 && r.lines.length === 6 && r.totals[0].v === 9073 && r.totals[1].v === 12961.43 && r.totals[1].kind === 'sell' && r.lines[0].qty === 120 && r.lines[5].type === 'equipment' && !r.left.some(x => x.net), 'answer ag', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals, scope: r.scope, alts: r.alts }); }
{ const r = R.read(`**Structural Steel**
Material: 14.5 tons @ $3,400/ton — $49,300
Fabrication: $21,750
Erection (4 days, 60T crane): $26,400
*Subtotal: $97,450*

**Misc Metals**
Stairs, 2 flights: $17,800
Handrail 86 LF: $9,890
*Subtotal: $27,690*

### **Bid Total: $125,140**

**Exclusions**
Galvanizing | Fireproofing | Touch-up after other trades | Anchor bolt setting

**RFIs / Questions**
1. Confirm beam B4 size on S-201.`); ok(near(R.rawSum(r.lines), 125140) && r.exc.length === 4 && r.lines.length === 5 && r.totals[0].v === 125140 && r.staff.length === 1 && !r.left.some(x => x.net), 'answer ah', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals, scope: r.scope, alts: r.alts }); }

console.log('N. six more');
{ const r = R.read(`# Bid Breakdown: Sample Daycare Addition

**Location:** 14 Test Loop, Bartlett, TN
**Bid due:** January 15, 2027 at 2:00 PM

| CSI | Scope | Labor | Materials | Subs | Total |
|-----|-------|------:|----------:|-----:|------:|
| 03 | Footings & slab | $9,400 | $12,650 | – | $22,050 |
| 06 | Wood framing | $16,200 | $19,800 | – | $36,000 |
| 07 | Roofing | – | – | $14,300 | $14,300 |
| 22 | Plumbing | – | – | $11,500 | $11,500 |
| | **Direct Cost** | **$25,600** | **$32,450** | **$25,800** | **$83,850** |

- General conditions (6%): $5,031
- Overhead (10%): $8,888.10
- Profit (8%): $7,821.53

**Total Bid: $105,590.63**

### Exclusions & Assumptions
**Exclusions:**
- Playground equipment
- Fire sprinkler
**Assumptions:**
- Existing sewer tap is usable
- Tennessee sales tax included in materials`); ok(near(R.rawSum(r.lines), 88881) && r.exc.length === 2 && r.lines.length === 5 && r.totals.some(t => t.v === 105590.63) && r.adders.length === 2 && r.fields.due === '2027-01-15' && !r.left.some(x => x.net), 'answer ba', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`Painting estimate

Exterior body 3,200 sf  $1.35  $4,320
Trim 640 lf  $2.10  $1,344
Shutters 14 ea  $45  $630
Pressure wash 1 ls  $450  $450

Total  $6,744

Exclusions  wood rot repair, gutters, roof`); ok(near(R.rawSum(r.lines), 6744) && r.exc.length === 3 && r.lines.length === 4 && r.totals.some(t => t.v === 6744) && true && !r.left.some(x => x.net), 'answer bb', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`**Scope of Work**

*Phase A — Demo:* remove two walls and ceiling. $3,900
*Phase B — Framing & board:* frame new office, board and finish. $11,650
*Phase C — Finishes:* paint, carpet and base. $7,200

**Project price: $22,750**, payable half at start and half at the end.

*Please note:* furniture moving, data cabling and permits are the owner's responsibility.`); ok(near(R.rawSum(r.lines), 22750) && r.exc.length === 3 && r.lines.length === 3 && r.totals.some(t => t.v === 22750) && true && !r.left.some(x => x.net), 'answer bc', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`| Item | Amount |
|---|---|
| Base bid | $48,200 |
| Alternate 1: polished concrete | +$6,300 |
| Alternate 2: delete wall base | –$1,150 |

What's in the base bid: demo, floor prep, LVP in all rooms.
What's not: asbestos abatement, moisture barrier, moving equipment.`); ok(near(R.rawSum(r.lines), 48200) && r.exc.length === 3 && r.lines.length === 1 && r.totals.some(t => t.v === 48200) && r.inc.length === 3 && r.alts.length === 2 && !r.left.some(x => x.net), 'answer bd', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`Estimate for kitchen remodel at 22 Test Cove

Cabinets......$9,800
Countertops (quartz, 52sf @ 85)......$4,420
Backsplash......$1,150
Plumbing hook-ups......$900
Electrical (6 recessed lights + outlets)......$1,875
Drywall patch/paint......$1,600
Subtotal......$19,745
10% discount for repeat customer......-$1,974.50
Total......$17,770.50

* price does NOT include appliances or flooring
* customer picks tile, $6/sf allowance`); ok(near(R.rawSum(r.lines), 17770.5) && r.exc.length === 1 && r.lines.length === 8 && r.totals.some(t => t.v === 17770.5) && r.lines[7].noQty && !r.left.some(x => x.net), 'answer be', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
{ const r = R.read(`Here's the cost estimate, itemized:

1. **Mobilization** – $1,200
2. **Trench & backfill, 340 LF** – $18/LF → $6,120
3. **8" PVC pipe, 340 LF** – $31/LF → $10,540
4. **Manholes, 2 EA** – $3,850 each → $7,700
5. **Testing & as-builts** – $1,450

Subtotal → $27,010
Contingency @ 5% → $1,350.50
**Grand total → $28,360.50**

I assumed no rock, no dewatering, and spoils stay on site. Traffic control isn't in here, and neither are bonds or street repair.`); ok(near(R.rawSum(r.lines), 28360.5) && r.exc.length === 1 && r.lines.length === 6 && r.totals.some(t => t.v === 28360.5) && r.notes.length === 1 && !r.left.some(x => x.net), 'answer bf', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, T: r.totals }); }
/* O: six more answers: 'qty × price — total', dotted leaders with NIC, prose, three prices per line, a discounted ticket, revised numbers */
{ const r = R.read(`Here is a complete estimate for the Sample Church roof:

**Labor**
- Tear-off, 2 layers (48 squares × $55) — $2,640
- Install shingles (48 squares × $85) — $4,080

**Materials**
- Architectural shingles, 53 squares (incl. 10% waste) × $112 — $5,936
- Underlayment, 6 rolls × $92 — $552
- Drip edge, 420 LF × $1.35 — $567

**Other**
- Dumpster — $625
- Permit — by church

**Direct cost: $14,400**
**With 25% margin: $19,200**

**What we are leaving out:** decking replacement (will bill $78/sheet if needed), gutters, chimney flashing
**Good for:** 30 days`); ok(near(R.rawSum(r.lines), 14400) && r.lines.length === 6 && r.lines[2].price === 112 && r.exc.length === 4 && r.totals.some(t => t.v === 19200 && t.kind === 'sell') && r.notes.length === 1, 'answer ca', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, alts: r.alts, T: r.totals, sc: r.scope, st: r.staff, ad: r.adders, n: r.notes }); }
{ const r = R.read(`SCHEDULE OF VALUES

01 General Conditions ........ $ 12,500.00
02 Sitework .................. $ 34,800.00
03 Concrete .................. $ 61,250.00
09 Drywall & ACT ............. $ 48,900.00
09 Painting .................. $ 14,300.00
26 Electrical ................ NIC
    TOTAL .................... $171,750.00

QUALIFICATIONS
1) Based on plans dated 12/01/2026 and Addenda 1 & 2.
2) Work during normal hours.
3) Bond premium not included; add 1.5% if required.`); ok(near(R.rawSum(r.lines), 171750) && r.lines.length === 5 && r.exc.length === 2 && r.exc[0] === 'Electrical' && r.notes.length === 2, 'answer cb', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, alts: r.alts, T: r.totals, sc: r.scope, st: r.staff, ad: r.adders, n: r.notes }); }
{ const r = R.read(`Total estimated price is **$8,450**.

That covers:
* removal of the old deck
* a new 12x16 pressure-treated deck
* two sets of steps
* haul-off

It doesn't cover staining, lighting or any roof over the deck.

If you want composite boards instead, add about $3,200.`); ok(near(R.rawSum(r.lines), 8450) && r.scope.length === 4 && r.exc.length === 2 && r.alts.length === 1, 'answer cc', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, alts: r.alts, T: r.totals, sc: r.scope, st: r.staff, ad: r.adders, n: r.notes }); }
{ const r = R.read(`Item,Low,Likely,High
Framing,18000,21000,24500
Drywall,9000,10250,12000
Paint,4500,5200,6100
Total,31500,36450,42600`); ok(r.lines.length === 0 && r.left.length === 5, 'answer cd', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, alts: r.alts, T: r.totals, sc: r.scope, st: r.staff, ad: r.adders, n: r.notes }); }
{ const r = R.read(`ESTIMATE #24-118
Drywall repair — unit 204
Labor: 16 hrs @ $62.50 .......... 1,000.00
Material: board, mud, tape ......   185.40
Texture match ...................   250.00
Trip charge .....................    75.00
                    Subtotal:     1,510.40
                    Tax (9.75%):     18.08
                    TOTAL:        1,528.48

Excludes painting. Price firm for 15 days. Net 15.`); ok(near(R.rawSum(r.lines), 1510.4) && r.lines.length === 4 && r.adders.length === 1 && r.adders[0].v === 18.08 && r.adders[0].label === 'Tax (9.75%)' && r.totals.some(t => t.v === 1528.48), 'answer ce', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, alts: r.alts, T: r.totals, sc: r.scope, st: r.staff, ad: r.adders, n: r.notes }); }
{ const r = R.read(`Got it. So revised numbers: demo $4,200 (was $3,800), framing $11,300, board/finish $16,750, paint $6,900. New total $39,150. Still excluding flooring, ceiling grid and after-hours work. Schedule about 5 weeks.`); ok(near(R.rawSum(r.lines), 39150) && r.lines.length === 4 && r.exc.length === 1 && r.staff.length === 1, 'answer cf', { L: r.lines.map(l => [l.sec, l.desc, l.qty, l.total, l.type]), exc: r.exc, left: r.left, alts: r.alts, T: r.totals, sc: r.scope, st: r.staff, ad: r.adders, n: r.notes }); }

console.log('\nESTPASTE2 fn: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
