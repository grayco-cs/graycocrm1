// patch ESTFIX6: node tools/tests/test_ESTFIX6.mjs   (replaces test_ESTFIX5.mjs — its price-book tests are for removed code)
// The owner's 12/14 rules on SYNTHETIC fixtures only (made-up jobs, made-up words; no customer documents, no live data, no network):
//   A no price book from past estimates / proposals (removed: suggestions, learning from sent estimates, book-build; stored data untouched)
//   B prices only from GrayCo's own books (Rate Book / Products / Price Log / supplier price list / web price search) with source + date
//   C labor never priced: "🔎 Sub needed" + the existing 📢 Put on bid portal → ✉️ Invite subs; a sub quote fills it; mixed lines split
//   D GC block only when GrayCo is the prime; unknown → "⚠ Are we the prime? Add GC items"
//   E no false extra scopes (the wash-building drywall / slab), every line cited, the rest ⚠ questions
//   F plans → the Estimate Builder's own scope fields (trade heading, inclusions, exclusions / clarifications, cited, ✅ / ⚠)
//   G the 🧪 Accuracy check (admins; a dry build — nothing saved / posted / sent; trend kept)   (the bench itself: test_ESTBENCH.mjs)
// + the ESTFIX5 checks that still stand (stated quantities, unreadable plans, legend noise, wall systems). Screenshots 1440 / 390.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PB = ROOT + '/planbuilder/js/';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x).slice(0, 700)); } };

const EF = require(ROOT + '/estfix-core.js');
const E6 = require(ROOT + '/estfix6-core.js');
const C = require(ROOT + '/autotakeoff-core.js');
const LIB = require(ROOT + '/netlify/functions/_lib/autotakeoff.js');
const PS = require(ROOT + '/netlify/functions/_lib/planscope.js');
const PDFT = require(ROOT + '/netlify/functions/_lib/pdftext.js');
const IO = require(ROOT + '/netlify/functions/_lib/planscope-io.js');
const AT = await import(PB + 'autotakeoff.js');
const lib = await import(ROOT + '/planbuilder/vendor/pdfjs/pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = ROOT + '/planbuilder/vendor/pdfjs/pdf.worker.min.mjs';
const G = await import(ROOT + '/planbuilder/tests/plangen.mjs');
const { runAutoTakeoff } = await import(PB + 'autotakeoff-run.js');
const { FIXTURES } = await import(ROOT + '/tools/tests/bench/fixtures.mjs');
const { runBench } = await import(ROOT + '/tools/tests/bench/run.mjs');
const fx = id => Buffer.from(FIXTURES.find(f => f.id === id).pdf(G));

function sheet(doc, number, title, lines) { const pg = doc.page(); G.titleBlock(pg, { project: 'SAMPLE WASH BUILDING', number, title }); G.drawingTitle(pg, 120, 1500, title, '1" = 20\'-0"'); lines.forEach((t, i) => pg.text(140, 1400 - i * 22, t, 11)); return pg; }
function metalSet() {
  const d = new G.Pdf();
  sheet(d, 'C-1', 'SITE PLAN', ['PARKING AREA: 1.0 ACRE', 'NEW ASPHALT PAVING AND CURB', 'PROPERTY LINE']);
  sheet(d, 'A-1', 'FLOOR PLAN', ['BUILDING AREA: 3,300 SF', 'NEW 3,300 S.F. PRE-ENGINEERED METAL BUILDING', 'METAL WALL PANELS ON GIRTS', '8" CMU WAINSCOT WALLS', 'GENERAL NOTES', 'CONTRACTOR SHALL VERIFY ALL DIMENSIONS IN THE FIELD.']);
  const pg = sheet(d, 'A-2', 'EXTERIOR ELEVATIONS', ['MATERIAL LEGEND']); pg.text(140, 1350, 'STONE VENEER', 11); pg.text(140, 1330, 'BRICK VENEER', 11);
  return d.save();
}
function scannedPdf() { const d = new G.Pdf(), id = d.image(40, 30, new Uint8Array(40 * 30).fill(200), { gray: true }), pg = d.page(); pg.image(id, 0, 0, pg.w, pg.h); return d.save(); }
function garbledPdf() { const shift = t => t.replace(/[A-Z]/g, c => String.fromCharCode((c.charCodeAt(0) - 62) % 26 + 65)); const d = new G.Pdf(); const pg = d.page();
  ['FLOOR PLAN AND GENERAL NOTES FOR THE NEW BUILDING', 'CONTRACTOR SHALL VERIFY ALL EXISTING CONDITIONS', 'PROVIDE CONCRETE SLAB ON GRADE WITH STEEL', 'SEE SHEET FOR WALL TYPES AND DOOR SCHEDULE', 'ROOF PLAN AND EXTERIOR ELEVATIONS NORTH SOUTH'].forEach((t, i) => pg.text(140, 1400 - i * 22, shift(t), 11)); pg.text(2400, 160, shift('SHEET'), 20); return d.save(); }
function fakeDeps(seed = {}) {
  const kv = new Map(Object.entries(seed).map(([k, v]) => [k, { value: JSON.parse(JSON.stringify(v)), at: 't0' }])); let n = 0;
  return { kv, secret: () => 'test-secret', now: () => new Date(Date.UTC(2026, 11, 14, 0, 0, n++)).toISOString(), kvGet: async k => (kv.has(k) ? JSON.parse(JSON.stringify(kv.get(k))) : null),
    kvPut: async (k, v, prevAt) => { const cur = kv.get(k); if (cur && prevAt && cur.at !== prevAt) return false; kv.set(k, { value: JSON.parse(JSON.stringify(v)), at: 't' + (++n) }); return true; },
    kvList: async k => (kv.has(k) ? JSON.parse(JSON.stringify(kv.get(k).value)) : []) };
}
const EST = { email: 'est@grayco.test', role: 'Estimator' }, PM = { email: 'pm@grayco.test', role: 'Project manager' };

// ---------------------------------------------------------------- A. no price book from past estimates / proposals
console.log('A. the sent-proposal price book is gone');
ok(!fs.existsSync(ROOT + '/netlify/functions/_lib/scopebook.js') && !fs.existsSync(ROOT + '/estfix5-ui.js') && !EF.priceScope && !EF.bookAdd && !EF.proposalLines && EF.BOOK_KEY === 'gc_autotakeoff_scopebook', 'A1 the book builder, the matcher and the "Use it" screen are removed (the key name stays: the stored data is kept)');
ok(!/scopebook|learnSent/.test(fs.readFileSync(ROOT + '/netlify/functions/_lib/estpdf.js', 'utf8')), 'A2 sending an estimate no longer teaches a price book');
const OLD_BOOK = { list: [{ scope: 'metal-erection', desc: 'Metal building erection', kind: 'lump', sell: 21000, job: 'pA', jobName: 'Sample Car Wash A' }] };
const D1 = fakeDeps({ [EF.BOOK_KEY]: OLD_BOOK, [C.PRICE_HIST_KEY]: { list: [{ item: 'Drywall board', unit: 'SHEET', unitPrice: 14, job: 'pA' }] } });
for (const a of ['book-get', 'book-build', 'scope-approve']) { const r = await LIB.act(D1, EST, { action: a, jobId: 'pW', trade: 'metal', all: true }); ok(!r.ok && r.code === 410, 'A3 ' + a + ' → 410 removed', r); }
const MS = await runAutoTakeoff({ lib, data: metalSet(), meta: { matOnly: false /* the list of takeoffs saved before MATONLY; the new one: test_MATONLY_fn */, jobId: 'pW' }, prices: { rateBook: [{ type: 'material', desc: 'Metal building kit', cost: 9, unit: 'SF', date: '2026-11-03' }], past: [{ item: 'Metal building erection', unit: 'SF', unitPrice: 7, job: 'pA', jobName: 'Sample Car Wash A' }], scopeBook: OLD_BOOK.list } });
let r = await LIB.act(D1, PM, { action: 'save', jobId: 'pW', record: MS.record }); ok(r.ok, 'A4 a run saves');
r = await LIB.act(D1, EST, { action: 'get', jobId: 'pW' });
ok(r.ok && r.scopeBook === undefined && r.pastPrices === undefined, 'A5 get sends no sent-proposal book and no past-job prices to the page', Object.keys(r));
ok(!JSON.stringify(r.record).includes('Sample Car Wash A') && !JSON.stringify(r.record).includes('21000') && !JSON.stringify(r.record).includes('suggested sell'), 'A6 nothing from another job lands on the record (no lump sum, no job name)');
ok(JSON.stringify(D1.kv.get(EF.BOOK_KEY).value) === JSON.stringify(OLD_BOOK), 'A7 the stored book is not deleted or changed');
const html = fs.readFileSync(ROOT + '/index.html', 'utf8');
ok(!html.includes('estfix5-ui.js') && !html.includes("suggested: l.suggested") && html.includes('__GC_PATCH_ESTFIX6__') && html.includes('<script src="estfix6-ui.js">') && html.includes('<script src="estfix6-core.js">'), 'A8 index.html: no "Use it" suggestions; ESTFIX6 review loaded');
ok(!/'labor rates'/.test(html.slice(html.indexOf('function book(){'), html.indexOf('function book(){') + 3000)), 'A9 the auto-estimate no longer offers the Labor Rates as prices');

// ---------------------------------------------------------------- B. prices only from our books, with source + date
console.log('B. own books + material price search only');
const BOOK = E6.cleanBook([{ desc: 'CMU block 8in', cost: 2.1, unit: 'EA', from: 'rate book', date: '2026-11-02' }, { desc: 'Carpenter', cost: 55, unit: 'HR', from: 'labor rates', type: 'labor' },
  { desc: 'Metal building erection', cost: 21000, from: 'past job' }, { desc: 'Paving lump', cost: 156000, from: 'proposal' }, { desc: 'TPO 60 mil', cost: 1.35, unit: 'SF', from: 'web price search', date: '2026-12-01', store: 'Sample Supply' }, { desc: 'Mortar', cost: 9.5, unit: 'BAG', from: 'supplier quote', store: 'Sample Masonry Supply' }]);
ok(BOOK.length === 3 && BOOK.every(e => !/labor|past|proposal/.test(e.from)), 'B1 only Rate Book / web price search / supplier quote entries are accepted — labor rates, past jobs, proposals refused', BOOK);
const cl = E6.classify([{ desc: 'CMU block 8in', cost: 2.1, qty: 400, unit: 'EA', from: 'rate book', date: '2026-11-02', book: 'CMU block 8in', qtyStated: true, type: 'material' }, { desc: 'Roof drain — price needed', cost: 0, priceNeeded: true, type: 'material' }]);
ok(cl[0].mark === '✅' && /Rate book — CMU block 8in, 2026-11-02/.test(cl[0].priceSrc.label) && cl[1].mark === '⚠' && cl[1].cost === 0 && /find a material price/.test(cl[1].markWhy), 'B2 a material price shows its source + date; no match → ⚠ Price needed (🔍 find a material price)', cl);
ok(/, date not recorded$/.test(E6.srcLabel({ from: 'products', desc: 'X' })), 'B3 a price with no date says so');
const sg = AT.suggestPrice({ item: 'Metal building kit', unit: 'SF' }, { rateBook: [{ type: 'material', desc: 'Metal building kit', cost: 9, unit: 'SF', date: '2026-11-03' }], past: [{ item: 'Metal building kit', unit: 'SF', unitPrice: 4 }] });
ok(sg && sg.unitPrice === 9 && /Rate Book Metal building kit, 2026-11-03/.test(sg.source) && AT.suggestPrice({ item: 'Metal building kit', unit: 'SF' }, { past: [{ item: 'Metal building kit', unit: 'SF', unitPrice: 4 }] }) === null, 'B4 auto takeoff: Rate Book with its date; a past job\'s price is never used', sg);
// the server's 🤖 auto-estimate (the AI is stubbed: it only matches lines to book numbers)
const aiPath = require.resolve(ROOT + '/netlify/functions/_lib/ai.js'); require(aiPath);
let aiOut = null; require.cache[aiPath].exports.ask = async o => { aiOut = o; return { ok: true, out: { lines: [{ desc: 'CMU block 8in', book: 1, qty: 400, unit: 'EA', type: 'material', quote: '400 CMU' }, { desc: 'Furnish and install 60 mil TPO roofing', book: 2, qty: 12500, unit: 'SF', type: 'material' }, { desc: 'Plumbing rough-in', book: null, type: 'sub' }, { desc: 'Mobilization', book: null, type: 'other' }] } }; };
const F = require(ROOT + '/netlify/functions/planscope.js');
const AE = await F._t.autoEst({ ok: true, estimator: true }, { input: '400 CMU block 8in. 12,500 SF TPO roofing furnished and installed. Plumbing rough-in by sub. Mobilization.', jobName: 'Sample Job', book: [{ desc: 'CMU block 8in', cost: 2.1, unit: 'EA', from: 'rate book', date: '2026-11-02' }, { desc: 'TPO 60 mil', cost: 1.35, unit: 'SF', from: 'web price search', date: '2026-12-01', store: 'Sample Supply' }, { desc: 'Carpenter', cost: 55, unit: 'HR', from: 'labor rates', type: 'labor' }] });
const byD = d => AE.lines.find(l => l.desc.indexOf(d) === 0);
ok(!/Carpenter/.test(aiOut.content[0].text), 'B5 the reader never sees a labor rate to match');
ok(byD('CMU block 8in').cost === 2.1 && byD('CMU block 8in').mark === '✅' && /2026-11-02/.test(byD('CMU block 8in').priceSrc.label), 'B6 CMU priced from the Rate Book (✅, source + date)', byD('CMU block 8in'));

// ---------------------------------------------------------------- C. labor never priced → 🔎 Sub needed
console.log('C. labor = Sub needed');
const tpoM = byD('60 mil TPO roofing — material'), tpoL = byD('60 mil TPO roofing — labor');
ok(tpoM && tpoM.cost === 1.35 && /Web price search \(Sample Supply\)/.test(tpoM.priceSrc.label) && tpoL && tpoL.cost === 0 && tpoL.subNeeded && tpoL.markWhy === '🔎 Sub needed', 'C1 "furnish and install" splits: material priced (web price search, store + date) + labor 🔎 Sub needed', AE.lines);
const plb = byD('Plumbing rough-in'), mob = byD('Mobilization');
ok(plb.cost === 0 && plb.subNeeded && plb.mark === '⚠' && mob.cost === 0 && !mob.subNeeded && /GC line/.test(mob.markWhy), 'C2 a sub trade has no number (🔎 Sub needed); a GC line is scope only', [plb, mob]);
ok(AE.lines.filter(l => l.kind === 'labor').every(l => l.cost === 0), 'C3 no labor line carries a price');
const MT = MS.record.trades.metal.scopePrices, st = n => MT.filter(x => x.item.indexOf(n) === 0).map(x => x.state).join(',');
ok(st('Metal building kit') === 'material' && st('Metal building erection') === 'sub' && st('Metal building insulation') === 'material,sub' && MT.every(x => !x.suggested && x.sellPrice == null), 'C4 takeoff scope lines: kit = material, erection = 🔎 Sub needed, insulation = material + labor; nothing suggested', MT);
ok(MS.record.trades.metal.flags.some(f => f.kind === 'subNeeded' && /Invite subs/.test(f.text)), 'C5 the takeoff says to request sub quotes');
const sv = (await LIB.act(D1, EST, { action: 'get', jobId: 'pW' })).record.trades.metal.scopePrices;
ok(sv.length === MT.length && sv.every(x => ['material', 'sub', 'gc'].includes(x.state) && x.sellPrice == null), 'C6 the server keeps only material / sub / gc states (never a suggested sell price)', sv);

// ---------------------------------------------------------------- D. GC block only when prime
console.log('D. GC only when prime');
const TPL = o => EF.templatesFor(Object.assign({ text: 'NEW 3,300 S.F. PRE-ENGINEERED METAL BUILDING', sheets: [{ number: 'C-1', disc: 'C' }], stated: [] }, o));
ok(TPL({ role: 'prime' })[0] === 'gc' && !TPL({ role: '' }).includes('gc') && !TPL({ role: 'sub' }).includes('gc'), 'D1 templates: the GC block only for a prime bid');
ok(!MS.record.trades.gc || !MS.record.trades.gc.items.some(i => /Mobilization/.test(i.item)), 'D2 role unknown → no precon / mobilization / demob lines');
ok(MS.record.flags.some(f => f.kind === 'gcAsk' && f.text.startsWith('⚠ Are we the prime? Add GC items')) && MS.record.facts.gcAsk, 'D3 … one "⚠ Are we the prime? Add GC items" instead');
const MP = await runAutoTakeoff({ lib, data: metalSet(), meta: { matOnly: false, jobId: 'pP', role: 'prime' } });
ok(['Preconstruction / project management', 'Mobilization', 'Demobilization & final clean-up'].every(n => MP.record.trades.gc.items.some(i => i.item === n)) && MP.record.trades.gc.scopePrices.every(x => x.state === 'gc' && x.sellPrice == null) && !MP.record.flags.some(f => f.kind === 'gcAsk'), 'D4 prime → the GC block is added, scope only (no price)', MP.record.trades.gc.scopePrices);
const MSUB = await runAutoTakeoff({ lib, data: metalSet(), meta: { matOnly: false, jobId: 'pS', role: 'sub' } });
ok(!(MSUB.record.trades.gc && MSUB.record.trades.gc.items.some(i => /Mobilization/.test(i.item))) && !MSUB.record.flags.some(f => f.kind === 'gcAsk'), 'D5 sub → no GC lines, no question');
const gcU = PS.generalConditions({ projectType: 'Commercial' }, {}, {}, { users: [], laborRates: [] }, 0, '');
ok(!gcU.on && gcU.ask && /Are we the prime/.test(gcU.why) && PS.generalConditions({ projectType: 'Commercial' }, {}, {}, { users: [], laborRates: [] }, 0, 'prime').on, 'D6 Plans → Scopes general conditions: unknown role → off + the question; prime → on');
ok(E6.gcDecision('').ask && !E6.gcDecision('').add && E6.gcDecision('prime').add && !E6.gcDecision('sub').ask && E6.gcLines().every(l => l.cost === 0 && l.priceNeeded), 'D7 shared decision + GC lines are scope only');

// ---------------------------------------------------------------- E. accuracy: no false extras, every line cited
console.log('E. no false extra scopes');
const bench = await runBench(), wash = bench.find(b => b.id === 'metal-building-cmu');
ok(wash && !wash.drafts.some(d => /drywall|concrete/i.test(d.trade)) && wash.falseExtras.length === 0 && wash.questions.some(q => /Concrete/.test(q)), 'E1 the wash-building shape (metal building + CMU, slab by others): no drywall line, no slab line — concrete is a ⚠ question', wash && { got: wash.drafts.map(d => d.trade), q: wash.questions });
ok(bench.every(b => b.cited), 'E2 every kept scope line cites its sheet / section (all bench fixtures)');
const ruleW = PS.ruleRead([{ name: 'w.pdf', pages: PDFT.text(fx('metal-building-cmu')).split(/\f/) }], {});
const dW = PS.mergeDrafts(ruleW, [{ trade: 'Drywall', inclusions: [{ text: 'Hang and finish gypsum board' }] }, { trade: 'Masonry', inclusions: [{ text: 'CMU wainscot walls', ref: 'A-1' }, { text: 'Concrete slab by others', ref: 'S-1' }] }], [], {}, '');
const dwD = dW.find(d => d.trade === 'Drywall'), maD = dW.find(d => /Masonry/.test(d.trade));
ok(dwD && dwD.question && dwD.skip && dwD.mark === '⚠', 'E3 an AI scope with no sheet cited, for work the plans never call for → ⚠ question (unticked), not a line', dwD);
ok(maD && !maD.question && maD.mark === '✅' && !maD.inclusions.some(x => /by others/i.test(x.text)), 'E4 cited lines stay ✅; "by others" is never an inclusion', maD);
// the browser auto takeoff: metal building + CMU walls, no gypsum on the documents → no drywall wall board
const H1 = await runAutoTakeoff({ lib, data: G.houseOne().bytes, meta: { matOnly: false, jobId: 'JH' } });
const hs = JSON.parse(JSON.stringify(H1.set)); hs.sheets.forEach(sh => { sh.texts = sh.texts.filter(t => !/gyp|gwb|drywall|sheetrock|stud/i.test(t.text)); }); hs.sheets[0].texts.push({ text: 'NEW 3,300 S.F. PRE-ENGINEERED METAL BUILDING', x: 200, y: 200, h: 10 }, { text: '8" CMU WAINSCOT WALLS', x: 200, y: 230, h: 10 });
const HM = AT.buildRecord(hs, { jobId: 'JHM' });
ok(!(HM.trades.drywall && HM.trades.drywall.items.some(i => /^Wall board/.test(i.item))) && !HM.trades.framing.items.some(i => /^(Exterior|Interior) wall$/.test(i.item)) && HM.flags.some(f => f.kind === 'question' && /never call for gypsum board or studs/.test(f.text)), 'E5 auto takeoff: metal building + CMU and no gypsum / studs on the plans → no drywall, no stud walls — a ⚠ question', HM.flags.map(f => f.text));
const hg = JSON.parse(JSON.stringify(hs)); hg.sheets[0].texts.push({ text: '5/8" GYPSUM BOARD ON 3-5/8" METAL STUDS AT INTERIOR PARTITIONS', x: 200, y: 260, h: 10 });
ok(AT.buildRecord(hg, { jobId: 'JHG' }).trades.drywall.items.some(i => /^Wall board/.test(i.item)), 'E6 … when the plans DO call for gypsum on studs, the interior wall board stays');
ok(H1.record.trades.framing.items.some(i => i.item === 'Exterior wall' && i.qty > 0), 'E7 a wood-frame set keeps its stud framing');

// ---------------------------------------------------------------- F. plans → the Estimate Builder's scope sections
console.log('F. plans → scope text');
const sec = E6.scopeSections(dW, { questions: ruleW.questions, gcAsk: true });
ok(/^MASONRY \(CMU \/ BRICK\)\n  ✅ /.test(sec.text.slice(sec.text.indexOf('MASONRY'))) && /\(A-1\)/.test(sec.text) && !/DRYWALL/.test(sec.text) && /CLARIFICATIONS \/ QUESTIONS/.test(sec.exc) && /⚠ Drywall/.test(sec.exc) && /Are we the prime/.test(sec.exc) && /— ✅ /.test(sec.inc), 'F1 trade headings, cited ✅ lines, questions + the prime question under clarifications', sec);

// ---------------------------------------------------------------- G. 🧪 Accuracy check (dry build, admins, trend kept)
console.log('G. accuracy check');
const ROWS = {};
Object.assign(IO._D, { now: () => Date.parse('2026-12-14T15:00:00Z'), getRow: async (c, id) => ROWS[c + '/' + id] ? { data: JSON.parse(JSON.stringify(ROWS[c + '/' + id])) } : null, putRow: async (c, id, data) => { ROWS[c + '/' + id] = JSON.parse(JSON.stringify(data)); },
  jobRow: async id => ({ id, title: 'Sample Wash Building', tradesSought: '', tradeScopes: [] }), plansOf: async () => [{ name: 'set.pdf', type: 'application/pdf', fileRef: 'w', category: 'Plans', current: true }],
  fileBytes: async () => fx('metal-building-cmu'), scanText: async () => '', aiReady: () => false, kvRead: async () => ({ leads: [] }) });
ROWS['planscope/job_w'] = { jobId: 'job_w', status: 'draft', drafts: [{ id: 'keep', trade: 'Staff edited', editedBy: 'est' }] };
const PROP = 'SAMPLE WASH BUILDING — PROPOSAL\nPre-engineered metal building erection $48,000.00\nCMU wainscot $9,800.00\nSite grading and drainage $22,000.00\nAsphalt parking 1 AC $61,000.00\nPlumbing — trench drain and gas $14,500.00\nTotal $155,300.00';
let ac = await F._t.accuracy({ ok: true, estimator: true }, { jobIds: ['job_w'], proposal: PROP });
ok(ac.code === 403, 'G1 an estimator cannot run it (Owners / admins)');
ac = await F._t.accuracy({ ok: true, admin: true, name: 'Owner', email: 'owner@grayco.test' }, { jobIds: ['job_w'], proposal: PROP, label: 'Sample proposal' });
const j0 = ac.run && ac.run.jobs[0];
ok(ac.ok && j0.scopePct === 100 && j0.scopeTotal === 5 && j0.falseExtras.length === 0 && j0.qtyHits >= 1, 'G2 scores scope % / quantity hits / false extras against the proposal', ac);
ok(ROWS['planscope/job_w'].drafts[0].id === 'keep' && ROWS['planscope/job_w'].status === 'draft', 'G3 a dry build: the job\'s drafts / status are untouched (nothing saved, posted or sent)');
ok(ROWS['estbench/runs'] && ROWS['estbench/runs'].list.length === 1 && !JSON.stringify(ROWS['estbench/runs']).match(/48,000|155,300|\$/), 'G4 the result is kept for the trend, with no amounts in it');
ok(E6.proposalScopes(PROP).every(l => !/\$|\d{2},\d{3}\.\d{2}/.test(l)) && !E6.proposalScopes(PROP).some(l => /total/i.test(l)), 'G5 the proposal is read as words only (amounts dropped, totals skipped)');

// ---------------------------------------------------------------- the ESTFIX5 checks that still stand
console.log('kept: stated quantities, unreadable plans, legend noise');
const R = MS.record, items = Object.values(R.trades).flatMap(t => t.items);
const bl = items.find(i => /^Building area/.test(i.item)), park = R.trades.site && R.trades.site.items.find(i => /Parking/.test(i.item));
ok(bl && bl.qty === 3300 && /A-?1/.test(bl.ref) && bl.mark === '✅' && park && park.qty === 43560 && /1 AC × 43,560/.test(park.method), 'K1 stated building SF / parking acres with the sheet');
ok(!items.some(i => /veneer/i.test(i.item)), 'K2 no veneer from a material legend alone');
ok(!PDFT.readable(PDFT.text(Buffer.from(scannedPdf()))).ok && /garbled/.test(PDFT.readable(PDFT.text(Buffer.from(garbledPdf()))).why), 'K3 scanned / garbled text detected');
const SCN = await runAutoTakeoff({ lib, data: scannedPdf(), meta: { matOnly: false, jobId: 'JSCAN' } });
ok(SCN.record.flags.some(f => f.kind === 'unreadable' && f.text.startsWith('⚠ Unreadable plans — scan/OCR needed')), 'K4 a scan → "⚠ Unreadable plans — scan/OCR needed", never a silent 0');
const base = JSON.parse(JSON.stringify(MS.set));
base.symbols = [{ disc: 'P', desc: 'GAS LINE', kind: 'dot', legendSheet: 'P-0', n: 27, per: ['floor 1: 27 (P-1)'], sheets: ['P-1'], skipped: [] }, { disc: 'M', desc: 'GAS LINE', kind: 'dot', legendSheet: 'M-0', n: 27, per: ['floor 1: 27 (M-1)'], sheets: ['M-1'], skipped: [] }];
ok(Object.values(AT.tradesFromSet(base, {}).trades).flatMap(t => t.items).filter(i => /gas line/i.test(i.item)).length === 1, 'K5 the gas line on two legends counted once');
ok(R.review && items.every(i => i.mark === '✅' || i.mark === '⚠'), 'K6 every takeoff line ✅ or ⚠');
for (const f of ['estfix6-ui.js', 'estfix6-core.js', 'autotakeoff-ui.js']) ok(!/\balert\(|\bconfirm\(|\bprompt\(/.test(fs.readFileSync(ROOT + '/' + f, 'utf8')), 'K7 no alert / confirm / prompt in ' + f);

// ---------------------------------------------------------------- the page: the estimate review + plans → scope text (screenshots)
const OUT = '/tmp/claude-0/s/056645135592/scratchpad/estfix6';
fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const br = await chromium.launch();
const VIEW = { ps: { drafts: dW, questions: ruleW.questions }, role: '', autoDraft: { rows: [{ trade: 'Plumbing — new construction', source: 'sub', sub: { company: 'Sample Plumbing Co', amount: 14250, key: 'portal:b1' } }] } };
try {
  for (const [w, h, tag] of [[1440, 1000, 'desktop'], [390, 844, 'phone']]) {
    const pg = await br.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.setContent(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:14px Inter,Arial,sans-serif;background:#f4f5f6;color:#1d2125}.wrap{max-width:900px;margin:0 auto;padding:12px 16px}.card{background:#fff;border:1px solid #d5d9dd;border-radius:10px;padding:12px;margin-bottom:12px}textarea{width:100%;box-sizing:border-box;min-height:120px;font:12.5px ui-monospace,monospace;border:1px solid #c9ced3;border-radius:8px;padding:8px}h2{font-size:15px;margin:0 0 8px}</style></head><body><div class="wrap">
      <div class="card"><h2>🤖 Auto-estimate — Sample Wash Building</h2><div id="ca-preview"></div></div>
      <div class="card"><h2>Scope of work</h2><textarea id="scope-text"></textarea><h2 style="margin-top:8px">Inclusions</h2><textarea id="scope-inc"></textarea><h2 style="margin-top:8px">Exclusions / clarifications</h2><textarea id="scope-exc"></textarea><textarea id="scope-notes" style="display:none"></textarea></div></div>
      <script>let lines=[], scope={text:'',inc:'',exc:'',notes:''}, rates=[{desc:'CMU block 8in',cost:2.1,unit:'EA',type:'material',updatedAt:'2026-11-02'}], matLog=[{desc:'Trench drain grate 6in',cost:38,unit:'EA',type:'material',supplier:'Sample Supply',invoiceDate:'2026-12-02'}], openSlots=[{estId:'e1',leadId:'lead1',lines:[]}], activeSlot=0;
      function saveScope(){ scope.text=document.getElementById('scope-text').value; scope.inc=document.getElementById('scope-inc').value; scope.exc=document.getElementById('scope-exc').value; window.__saved=(window.__saved||0)+1; }
      window._crm={ leads:[{id:'lead1',title:'Sample Wash Building',bidRole:''}], estimates:[{id:'e1',leadId:'lead1',name:'Sample Wash Building'}], customProducts:[] };
      window._gcMeNow={ role:'Admin', name:'Owner' }; window.__primeSet=[];
      window._gcPrimeSub={ of:function(l){ return l.bidRole; }, set:function(id, r){ window.__primeSet.push([id,r]); window._crm.leads[0].bidRole=r; return Promise.resolve(true); } };
      window.__bp=0; window._gcBidPost={ jobs:function(){ return Promise.resolve([{id:'job_w',crmLeadId:'lead1'}]); }, open:function(c){ window.__bp++; window.__bpCtx=c; var m=document.createElement('div'); m.id='gcbp-modal'; m.innerHTML='<button data-bp="trade" data-t="Plumbing">Plumbing</button><button data-bp="trade" data-t="Masonry">Masonry</button>'; m.style.display='none'; document.body.appendChild(m); [].forEach.call(m.querySelectorAll('button'),function(b){ b.addEventListener('click',function(){ b.classList.toggle('on'); }); }); return Promise.resolve(); } };
      </script></body></html>`);
    await pg.evaluate(v => { window.fetch = async u => ({ ok: true, json: async () => (/planscope\?job=/.test(String(u)) ? v : {}) }); }, VIEW);
    await pg.addScriptTag({ content: fs.readFileSync(ROOT + '/autotakeoff-core.js', 'utf8') }); await pg.addScriptTag({ content: fs.readFileSync(ROOT + '/estfix6-core.js', 'utf8') });
    await pg.addScriptTag({ content: fs.readFileSync(ROOT + '/estfix6-ui.js', 'utf8') });
    const made = AE.lines.map((l, i) => [l, i]).filter(([l]) => l.kind !== 'gc').map(([l, i]) => ({ id: 'L' + i, desc: l.desc, cost: l.cost, qty: l.qty || 1, unit: l.unit || '', cat: l.cat || 'General', type: l.type, priceNeeded: !!l.priceNeeded, reviewMark: l.mark, reviewWhy: l.markWhy, subNeeded: !!l.subNeeded, priceSrc: l.priceSrc || null, lineKind: l.kind, qtyStated: l.qtyStated !== false }))
      .concat([{ id: 'LX', desc: 'Trench drain grate 6in', cost: 0, qty: 2, unit: 'EA', type: 'material', priceNeeded: true, reviewMark: '⚠', reviewWhy: 'Price needed — not in your Rate Book / Products / Price Log; 🔍 find a material price', lineKind: 'material' }]);
    await pg.evaluate(m => { m.forEach(x => lines.push(x)); window._gcEstFix6.preview(lines, document.getElementById('ca-preview')); }, made);
    let st = await pg.evaluate(() => ({ ask: !!document.querySelector('[data-ef6="gc"]'), sub: document.querySelectorAll('[data-ef6="req"]').length, fill: document.querySelectorAll('[data-ef6="fill"]').length, find: document.querySelectorAll('[data-ef6="find"]').length, bar: !!document.querySelector('[data-ef6-bar]'), acc: !!document.querySelector('[data-ef6t="acc"]') }));
    await pg.waitForTimeout(400); st.bar = await pg.evaluate(() => !!document.querySelector('[data-ef6-bar]') && !!document.querySelector('[data-ef6t="acc"]'));
    ok(st.ask && st.sub >= 2 && st.fill >= 2 && st.find >= 1 && st.bar, 'P1 ' + tag + ': review shows 🔎 Sub needed (Request / Use sub quote), 🔍 Find material price, the prime question, the 📐 / 🧪 tools', st);
    await pg.click('[data-ef6="req"]');
    const rq = await pg.evaluate(() => ({ n: window.__bp, ctx: window.__bpCtx }));
    ok(rq.n === 1 && rq.ctx.estId === 'e1' && rq.ctx.leadId === 'lead1', 'P2 ' + tag + ': 📢 Request sub quotes opens the existing Put on bid portal for this estimate', rq);
    const PL = 'L' + AE.lines.findIndex(l => /^Plumbing/.test(l.desc));
    await pg.click('[data-ef6="fill"][data-id="' + PL + '"]'); await pg.waitForTimeout(150);
    const fl = await pg.evaluate(id => { const l = lines.find(x => x.id === id); return { cost: l.cost, sub: l.subNeeded, mark: l.reviewMark, sup: l.supplier, note: l.calcNote }; }, PL);
    ok(fl.cost === 14250 && fl.sub === false && fl.mark === '✅' && fl.sup === 'Sample Plumbing Co', 'P3 ' + tag + ': ↧ Use sub quote fills the plumbing line from the sub\'s bid (✅)', fl);
    await pg.click('[data-ef6="reprice"][data-id="LX"]');
    const rp = await pg.evaluate(() => { const l = lines.find(x => x.id === 'LX'); return { cost: l.cost, mark: l.reviewMark, why: l.reviewWhy }; });
    ok(rp.cost === 38 && rp.mark === '✅' && /Supplier quote \(Sample Supply\).*2026-12-02/.test(rp.why), 'P4 ' + tag + ': ↻ Re-price takes the supplier price on file (source + date)', rp);
    await pg.screenshot({ path: `${OUT}/${tag}_estimate_review.png`, fullPage: true });
    await pg.click('[data-ef6="gc"]');
    const gc = await pg.evaluate(() => ({ n: lines.filter(l => l.lineKind === 'gc').length, set: window.__primeSet, costs: lines.filter(l => l.lineKind === 'gc').map(l => l.cost) }));
    ok(gc.n === 3 && gc.set[0][1] === 'prime' && gc.costs.every(c => c === 0), 'P5 ' + tag + ': "Are we the prime?" marks the lead prime and adds the 3 GC lines (no price)', gc);
    await pg.click('[data-ef6t="plans"]'); await pg.waitForTimeout(200);
    const sc = await pg.evaluate(() => ({ t: document.getElementById('scope-text').value, x: document.getElementById('scope-exc').value, g: scope.text, saved: window.__saved, wide: document.documentElement.scrollWidth }));
    ok(/MASONRY \(CMU \/ BRICK\)/.test(sc.t) && /✅ .*\(A-1\)/.test(sc.t) && sc.g === sc.t && /CLARIFICATIONS/.test(sc.x) && sc.saved >= 1 && sc.wide <= w, 'P6 ' + tag + ': 📐 Plans → scope text writes the builder\'s own scope fields (cited ✅ lines, ⚠ questions) and saves', sc);
    await pg.evaluate(() => document.getElementById('scope-text').scrollIntoView());
    await pg.screenshot({ path: `${OUT}/${tag}_plans_scope_text.png`, fullPage: true });
    ok(!errs.length, 'P7 ' + tag + ': no page errors', errs);
    await pg.close();
  }
} finally { await br.close(); }

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
