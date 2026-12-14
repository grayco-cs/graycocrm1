// patch ESTFIX5: node tools/tests/test_ESTFIX5.mjs
// The 5 estimate-review fixes from the blind test of the automated estimating, on SYNTHETIC plan text only (no customer documents):
//   1 scope sell-price book from SENT proposals (match by scope type, source + confidence, staff approval, "Price needed", leave-one-out)
//   2 quantities printed on the plans (3,300 SF metal building, 1-acre parking, 100 SF EIFS) with the sheet as the source
//   3 templates (site / civil + C-sheets, metal building, CMU, EIFS, the GC block)
//   4 scanned / garbled PDFs → "⚠ Unreadable plans — scan/OCR needed" (the OCR path tried first on the server), never a silent 0
//   5 legend noise (sentences dropped, the gas line counted once) + wall systems before stud rules, no veneer from a legend alone
// + ✅ / ⚠ on every line; prices stripped without the price role. Screenshots of the review (desktop 1440 / phone 390).
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PB = ROOT + '/planbuilder/js/';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x).slice(0, 600)); } };

const EF = require(ROOT + '/estfix-core.js');
const C = require(ROOT + '/autotakeoff-core.js');
const LIB = require(ROOT + '/netlify/functions/_lib/autotakeoff.js');
const PS = require(ROOT + '/netlify/functions/_lib/planscope.js');
const PDFT = require(ROOT + '/netlify/functions/_lib/pdftext.js');
const TG = require(ROOT + '/netlify/functions/_lib/tradeguess.js');
const AT = await import(PB + 'autotakeoff.js');
const lib = await import(ROOT + '/planbuilder/vendor/pdfjs/pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = ROOT + '/planbuilder/vendor/pdfjs/pdf.worker.min.mjs';
const G = await import(ROOT + '/planbuilder/tests/plangen.mjs');
const { runAutoTakeoff } = await import(PB + 'autotakeoff-run.js');

// ---------------------------------------------------------------- synthetic plan sets (made-up words, made-up job)
function sheet(doc, number, title, lines) {
  const pg = doc.page(); G.titleBlock(pg, { project: 'SAMPLE WASH BUILDING', number, title });
  G.drawingTitle(pg, 120, 1500, title, '1" = 20\'-0"');
  lines.forEach((t, i) => pg.text(140, 1400 - i * 22, t, 11));
  return pg;
}
function metalSet() {
  const d = new G.Pdf();
  sheet(d, 'C-1', 'SITE PLAN', ['PARKING AREA: 1.0 ACRE', 'NEW ASPHALT PAVING AND CURB', 'SEE GRADING NOTES', 'PROPERTY LINE']);
  sheet(d, 'A-1', 'FLOOR PLAN', ['BUILDING AREA: 3,300 SF', 'NEW 3,300 S.F. PRE-ENGINEERED METAL BUILDING', 'METAL WALL PANELS ON GIRTS', 'GENERAL NOTES', 'CONTRACTOR SHALL VERIFY ALL DIMENSIONS IN THE FIELD.']);
  const pg = sheet(d, 'A-2', 'EXTERIOR ELEVATIONS', ['MATERIAL LEGEND']);
  pg.text(140, 1350, 'STONE VENEER', 11); pg.text(140, 1330, 'BRICK VENEER', 11);   /* a hatch legend: no veneer from a legend alone */
  return d.save();
}
function eifsRfp() {
  const d = new G.Pdf(); const pg = d.page(1224, 1584);
  ['REQUEST FOR PROPOSAL 36', 'SCOPE OF WORK', 'REPAIR APPROXIMATELY 100 SF OF EIFS AT THE MAIN ENTRY', 'MATCH THE EXISTING COLOR AND TEXTURE', 'PROPOSALS ARE DUE AT THE OWNER OFFICE'].forEach((t, i) => pg.text(80, 1480 - i * 24, t, 12));
  return d.save();
}
function scannedPdf() { const d = new G.Pdf(), id = d.image(40, 30, new Uint8Array(40 * 30).fill(200), { gray: true }), pg = d.page(); pg.image(id, 0, 0, pg.w, pg.h); return d.save(); }
function garbledPdf() {   /* a font with no letter map: every letter shifted — words that are no words */
  const shift = t => t.replace(/[A-Z]/g, c => String.fromCharCode((c.charCodeAt(0) - 62) % 26 + 65));
  const d = new G.Pdf(); const pg = d.page();
  const L = ['FLOOR PLAN AND GENERAL NOTES FOR THE NEW BUILDING', 'CONTRACTOR SHALL VERIFY ALL EXISTING CONDITIONS', 'PROVIDE CONCRETE SLAB ON GRADE WITH STEEL', 'SEE SHEET FOR WALL TYPES AND DOOR SCHEDULE', 'ROOF PLAN AND EXTERIOR ELEVATIONS NORTH SOUTH'];
  L.forEach((t, i) => pg.text(140, 1400 - i * 22, shift(t), 11)); pg.text(2400, 160, shift('SHEET'), 20);
  return d.save();
}

// ---------------------------------------------------------------- 4. unreadable plans (core + PDF text + the browser reader)
console.log('4. scanned / garbled PDFs');
ok(!EF.readability('').ok && !EF.readability(PDFT.text(Buffer.from(scannedPdf()))).ok, '4a a scanned PDF has no readable words');
const gTxt = PDFT.text(Buffer.from(garbledPdf()));
ok(gTxt.length > 100 && !PDFT.readable(gTxt).ok && /garbled/.test(PDFT.readable(gTxt).why), '4b garbled font text is detected (words that make no words)', PDFT.readable(gTxt));
ok(PDFT.readable(PDFT.text(Buffer.from(metalSet()))).ok, '4c a normal text PDF reads fine');
const SC = await runAutoTakeoff({ lib, data: scannedPdf(), meta: { jobId: 'JSCAN' } });
const scFlag = SC.record.flags.find(f => f.kind === 'unreadable');
ok(scFlag && scFlag.text.startsWith('⚠ Unreadable plans — scan/OCR needed') && SC.record.facts.allUnreadable, '4d auto takeoff on a scan: "⚠ Unreadable plans — scan/OCR needed", not a silent 0 trades', SC.record.flags);
const GB = await runAutoTakeoff({ lib, data: garbledPdf(), meta: { jobId: 'JGARB' } });
ok(GB.record.flags.some(f => f.kind === 'unreadable' && /garbled/.test(f.text)) && GB.set.cantRead.some(c => /Unreadable plans/.test(c)), '4e garbled sheet → the unreadable flag + the reader says so', GB.record.flags.map(f => f.text));
// server: Plans → Scopes tries the existing OCR path first, then flags the file on the review
const IO = require(ROOT + '/netlify/functions/_lib/planscope-io.js');
const ROWS = {}; let ocrCalls = 0;
Object.assign(IO._D, { now: () => Date.parse('2026-12-14T15:00:00Z'), getRow: async (c, id) => ROWS[c + '/' + id] ? { data: JSON.parse(JSON.stringify(ROWS[c + '/' + id])) } : null, putRow: async (c, id, data) => { ROWS[c + '/' + id] = JSON.parse(JSON.stringify(data)); },
  jobRow: async id => ({ id, title: 'Sample RFP 36', tradesSought: '', tradeScopes: [] }), plansOf: async () => [{ name: 'garbled.pdf', type: 'application/pdf', fileRef: 'g', category: 'Plans', current: true }, { name: 'rfp.pdf', type: 'application/pdf', fileRef: 'r', category: 'Plans', current: true }],
  fileBytes: async ref => Buffer.from(ref === 'g' ? garbledPdf() : eifsRfp()), scanText: async () => { ocrCalls++; return ''; }, aiReady: () => false });
const B1 = await IO.build('job_rfp36', { by: 'test' });
const ps1 = ROWS['planscope/job_rfp36'];
ok(ocrCalls === 1 && ps1 && /⚠ Unreadable plans — scan\/OCR needed: garbled\.pdf/.test(ps1.why) && ps1.unreadable.length === 1 && B1.run.files.some(f => f.name === 'garbled.pdf' && /scan\/OCR needed/.test(f.why)), '4f server: garbled file → the existing OCR path → still unreadable → flagged on the review', { why: ps1 && ps1.why, files: B1.run.files });
ok(ps1.drafts.some(d => /EIFS/.test(d.trade) && d.counts.some(c => c.qty === 100 && c.unit === 'SF' && c.conf === 'stated')), '4g … and the readable RFP still gives its EIFS scope with the stated 100 SF', ps1.drafts.map(d => [d.trade, d.counts]));

// ---------------------------------------------------------------- 2 + 3. stated quantities and templates (browser reader)
console.log('2/3. stated quantities + templates');
const MS = await runAutoTakeoff({ lib, data: metalSet(), meta: { jobId: 'JMETAL' } });
const R = MS.record, items = Object.values(R.trades).flatMap(t => t.items);
const bl = items.find(i => /^Building area/.test(i.item));
ok(bl && bl.qty === 3300 && bl.unit === 'SF' && bl.confidence === 'blue' && /A-?1/.test(bl.ref) && bl.mark === '✅', '2a building area 3,300 SF read from A-1 (🔵, ✅ with the sheet)', bl);
const park = R.trades.site && R.trades.site.items.find(i => /Parking/.test(i.item));
ok(park && park.qty === 43560 && park.unit === 'SF' && /C-?1/.test(park.ref) && /1 AC × 43,560/.test(park.method), '2b 1-acre parking stated on C-1 → 43,560 SF (the arithmetic shown)', park);
ok(R.facts.templates.join(',') === 'gc,site,metal', '3a templates from what the plans show: GC block + site/civil (C-sheet) + metal building', R.facts.templates);
const kit = R.trades.metal.items.map(i => i.item);
ok(['Metal building kit (pre-engineered)', 'Metal building insulation', 'Metal building erection'].every(n => kit.includes(n)) && R.trades.metal.items.filter(i => /^Metal building/.test(i.item)).every(i => i.qty === 3300), '3b metal building: kit, insulation, erection at the stated 3,300 SF', R.trades.metal.items);
ok(['Preconstruction / project management', 'Mobilization', 'Demobilization & final clean-up'].every(n => R.trades.gc.items.some(i => i.item === n && i.unit === 'LS' && i.mark === '⚠')), '3c GC block: precon / mobilization / demob — lump sum lines, ⚠ until reviewed');
ok(R.trades.site.items.some(i => /Site clearing/.test(i.item) && i.qty === 1 && i.unit === 'LS') && R.trades.site.items.some(i => /utilities/.test(i.item)), '3d site / civil template lines');
ok(!items.some(i => /veneer/i.test(i.item)), '5a no stone / brick veneer from a material legend alone', items.filter(i => /veneer/i.test(i.item)).map(i => i.item));
ok(TG.sheetTrades('C-101').includes('Sitework') && PS.master('Sitework') === 'Sitework & earthwork', '3e C-sheets → Site / civil (bid trades)');
const RR = PS.ruleRead([{ name: 'set.pdf', pages: PDFT.text(Buffer.from(metalSet())).split(/\f/) }]);
ok(RR.counts.some(c => /Metal building/.test(c.trade) && c.qty === 3300 && c.conf === 'stated') && RR.counts.some(c => /Paving/.test(c.trade) && c.qty === 1 && c.unit === 'AC') && Object.keys(RR.tradeRefs).some(t => /Sitework/.test(t)), '2c Plans → Scopes rules read the same stated quantities (server)', RR.counts);
ok(PS.GC_ITEMS.slice(0, 3).map(x => x.name).join('|') === 'Preconstruction / project management|Mobilization|Demobilization', '3f General conditions carry precon / mobilization / demob (never priced by itself)');
const eq = EF.statedQuantities([{ sheet: 'RFP p1', text: PDFT.text(Buffer.from(eifsRfp())) }]);
ok(eq.length === 1 && eq[0].scope === 'eifs' && eq[0].qty === 100 && EF.templatesFor({ text: 'EIFS', stated: eq }).includes('eifs'), '2d "100 SF of EIFS" noted → EIFS patch template', eq);

// ---------------------------------------------------------------- 5. legend noise + wall systems
console.log('5. legend noise + wall systems');
const base = JSON.parse(JSON.stringify(MS.set));
base.symbols = [{ disc: 'P', desc: 'GAS LINE', kind: 'dot', legendSheet: 'P-0', n: 27, per: ['floor 1: 27 (P-1)'], sheets: ['P-1'], skipped: [] },
  { disc: 'M', desc: 'GAS LINE', kind: 'dot', legendSheet: 'M-0', n: 27, per: ['floor 1: 27 (M-1)'], sheets: ['M-1'], skipped: [] },
  { disc: 'P', desc: 'CONTRACTOR SHALL COORDINATE ALL GAS PIPING WITH THE UTILITY COMPANY', kind: 'dot', legendSheet: 'P-0', n: 4, per: [], sheets: [], skipped: [] }];
const T5 = AT.tradesFromSet(base, {});
const gas = Object.values(T5.trades).flatMap(t => t.items).filter(i => /gas line/i.test(i.item));
ok(gas.length === 1 && gas[0].qty === 27 && gas[0].trade === 'plumbing', '5b the gas line on two legends counted once (27, not 27 + 27), under plumbing', gas.map(g => [g.trade, g.qty]));
ok(!Object.values(T5.trades).flatMap(t => t.items).some(i => /SHALL/i.test(i.item)) && T5.flags.some(f => f.kind === 'legend'), '5c a legend sentence is dropped (and said)');
ok(EF.wallSystems('6" CMU WALL').cmu && EF.wallSystems('PRE-ENGINEERED METAL BUILDING').notStud && !EF.wallSystems('PRE-ENGINEERED METAL BUILDING W/ 6" METAL STUDS').notStud, '5d wall systems: CMU / metal building found; stated studs keep the stud rules');
const H1 = await runAutoTakeoff({ lib, data: G.houseOne().bytes, meta: { jobId: 'JH' } });
const hs = JSON.parse(JSON.stringify(H1.set)); hs.sheets[0].texts.push({ text: 'NEW 3,300 S.F. PRE-ENGINEERED METAL BUILDING', x: 200, y: 200, h: 10 });
const HM = AT.buildRecord(hs, { jobId: 'JHM' });
ok(!HM.trades.framing.items.some(i => i.item === 'Exterior wall') && HM.trades.metal.items.some(i => /Exterior wall length — metal building wall panels/.test(i.item)) && !(HM.trades.insulation && HM.trades.insulation.items.some(i => /^Exterior wall insulation/.test(i.item))), '5e metal building walls: exterior studs / batts not taken off (wall system before stud rules)');
const ext = H1.record.trades.framing.items.find(i => i.item === 'Exterior wall');
ok(ext && ext.qty > 0, '5f a wood-frame set keeps its stud framing');

// ---------------------------------------------------------------- 1. the scope sell-price book
console.log('1. scope price book from sent proposals');
const P1 = 'SAMPLE CAR WASH A — PROPOSAL\nPreconstruction / project management $4,800.00\nMobilization $2,500.00\nMetal building erection $21,000.00\nMetal building insulation 3,000 SF @ $1.85/SF $5,550.00\nParking lot paving 40,000 SF @ $3.90/SF $156,000.00\nEIFS patch and repair $3,200.00\nSubtotal $193,050.00\nTotal $193,050.00';
const P2 = 'SAMPLE WASH BUILDING — PROPOSAL\nMetal building erection $99,000.00\nTotal $99,000.00';
let book = EF.bookAdd([], EF.bookEntries(EF.proposalLines(P1), { job: 'pA', jobName: 'Sample Car Wash A', date: '2026-03-02', src: 'proposal' }));
book = EF.bookAdd(book, EF.bookEntries(EF.proposalLines(P2), { job: 'pW', jobName: 'Sample Wash Building', date: '2026-06-01', src: 'proposal' }));
ok(!book.some(e => /total/i.test(e.desc)) && book.some(e => e.scope === 'metal-insulation' && e.kind === 'unit' && e.unitSell === 1.85), '1a the book keeps priced scope lines (totals left out), per unit where the proposal stated units', book);
const PR = AT.buildRecord(MS.set, { jobId: 'pW' }, AT.DEFAULT_RULES, { scopeBook: book, excludeJob: 'pW' });
const sp = PR.trades.metal.scopePrices, ins = sp.find(x => x.item === 'Metal building insulation'), ere = sp.find(x => x.item === 'Metal building erection');
ok(ins && ins.state === 'suggested' && ins.sellPrice == null && ins.suggested.mode === 'unit' && ins.suggested.unitPrice === 1.85 && ins.suggested.amount === 6105 && /^from your Sample Car Wash A proposal, 2026-03-02/.test(ins.suggested.source) && ins.suggested.confidence === 'high', '1b per-unit suggestion: 3,300 SF × the 1.85/SF from that proposal, with source + confidence, not a price yet', ins);
ok(ere && ere.suggested.mode === 'lump' && ere.suggested.amount === 21000 && !/Sample Wash Building/.test(ere.suggested.source) && /check the size/.test(ere.suggested.note), '1c lump sum (labor in it) from another job — the job being bid is left out (leave-one-out)', ere);
const clr = PR.trades.site.scopePrices.find(x => /Site clearing/.test(x.item));
ok(clr && clr.state === 'needed' && clr.need === 'Price needed' && !clr.suggested, '1d no sent line of that scope type → "Price needed" (nothing invented)', clr);
ok(PR.trades.metal.scopeTotal == null && PR.trades.metal.flags.some(f => f.kind === 'scopeDraft'), '1e a suggestion is never in a total until approved');
ok(EF.priceScope({ item: 'Metal building erection', qty: null, unit: 'LS' }, book, { excludeJob: 'pA' }).source.indexOf('Sample Wash Building') > -1 && EF.priceScope({ item: 'Fire alarm', unit: 'LS' }, book) === null, '1f only the same scope type matches');
// the server: save → get (price role sees the book; scope-approve by an estimator; a PM cannot approve)
function fakeDeps(seed = {}) {
  const kv = new Map(Object.entries(seed).map(([k, v]) => [k, { value: JSON.parse(JSON.stringify(v)), at: 't0' }])); let n = 0;
  return { kv, secret: () => 'test-secret', now: () => new Date(Date.UTC(2026, 11, 14, 0, 0, n++)).toISOString(), kvGet: async k => (kv.has(k) ? JSON.parse(JSON.stringify(kv.get(k))) : null),
    kvPut: async (k, v, prevAt) => { const cur = kv.get(k); if (cur && prevAt && cur.at !== prevAt) return false; kv.set(k, { value: JSON.parse(JSON.stringify(v)), at: 't' + (++n) }); return true; },
    kvList: async k => (kv.has(k) ? JSON.parse(JSON.stringify(kv.get(k).value)) : []) };
}
const EST = { email: 'est@grayco.test', role: 'Estimator' }, PM = { email: 'pm@grayco.test', role: 'Project manager' };
const D1 = fakeDeps({ [EF.BOOK_KEY]: { list: book } });
let r = await LIB.act(D1, PM, { action: 'save', jobId: 'pW', record: PR }); ok(r.ok, '1g a run with scope suggestions saves');
r = await LIB.act(D1, EST, { action: 'get', jobId: 'pW' });
ok(r.ok && r.scopeBook.length === book.length && r.record.trades.metal.scopePrices.find(x => x.item === 'Metal building insulation').state === 'suggested' && r.record.trades.metal.items.every(i => i.mark === '✅' || i.mark === '⚠'), '1h get: the record keeps suggestions + marks; the price role gets the book', r.error);
r = await LIB.act(D1, PM, { action: 'scope-approve', jobId: 'pW', trade: 'metal', id: ins.id }); ok(!r.ok && r.code === 403, '1i a PM cannot approve a scope price');
r = await LIB.act(D1, EST, { action: 'scope-approve', jobId: 'pW', trade: 'metal', id: ins.id });
const ap = r.ok && r.record.trades.metal.scopePrices.find(x => x.item === 'Metal building insulation');
ok(ap && ap.state === 'approved' && ap.sellPrice === 6105 && ap.mark === '✅' && ap.priceApproved.by === 'est@grayco.test' && r.record.trades.metal.scopePrices.filter(x => x.state === 'approved').length === 1, '1j an estimator approves one line → that line is the sell price (✅), the rest stay suggestions', ap);
r = await LIB.act(D1, PM, { action: 'save', jobId: 'pW', record: AT.buildRecord(MS.set, { jobId: 'pW' }, AT.DEFAULT_RULES, { scopeBook: book, excludeJob: 'pW' }) });
r = await LIB.act(D1, EST, { action: 'get', jobId: 'pW' });
ok(r.record.trades.metal.scopePrices.find(x => x.item === 'Metal building insulation').state === 'approved', '1k a re-run keeps the approved scope price');
const stripped = C.stripPrices(r.record);
ok(!JSON.stringify(stripped).includes('6105') && !stripped.trades.metal.scopePrices && C.isInternalKey(EF.BOOK_KEY), '1l without the price role the scope prices are stripped server-side; the book key is staff-only');
r = await LIB.act(D1, { email: 'x@grayco.test', role: 'Estimator', isSupplier: true }, { action: 'book-get' }); ok(!r.ok, '1m the book is refused without the price role');
// learning: a SENT estimate's lines (as staff edited them) go into the book
const SB = require(ROOT + '/netlify/functions/_lib/scopebook.js');
const D2 = fakeDeps();
const core = { crmData: async () => ({ estimates: [{ id: 'est9', pid: 'p9', name: 'Sample Shop', lines: [{ desc: 'CMU walls', cat: 'Masonry', qty: 1200, unit: 'SF', charge: 21600 }, { desc: 'Mobilization', qty: 1, charge: 3000 }, { desc: 'Studs', cost: 4 }] }], projects: [] }) };
r = await SB.learnSent(core, { status: 'sent', estId: 'est9', sentAt: '2026-12-01T10:00:00Z' }, D2);
const lb = (await D2.kvGet(EF.BOOK_KEY)).value.list;
ok(r.ok && lb.some(e => e.scope === 'cmu' && e.kind === 'unit' && e.unitSell === 18 && e.jobName === 'Sample Shop' && e.date === '2026-12-01') && lb.some(e => e.scope === 'mobilization' && e.sell === 3000) && !lb.some(e => /Studs/.test(e.desc)), '1n a sent estimate teaches the book (stated amounts only — a cost-only line is skipped, never marked up by a guess)', lb);
ok(EF.priceScope({ item: 'CMU walls', qty: 800, unit: 'SF' }, lb).amount === 14400, '1o … and the next CMU scope gets 800 SF × 18 as a suggestion');
// the auto-estimate (planscope autoest): book suggestion + ✅ / ⚠
const F = require(ROOT + '/netlify/functions/planscope.js');
const L2 = F._t.aeScope([{ desc: 'Metal building erection — price needed', priceNeeded: true, qty: 1, unit: '', qtyStated: false }, { desc: 'Paint', priceNeeded: false, qtyStated: true, qty: 10, unit: 'GAL', from: 'rate book' }, { desc: 'Fire alarm — price needed', priceNeeded: true, qty: 1 }], book, 'Sample Wash Building');
ok(L2[0].mark === '⚠' && L2[0].suggested && L2[0].suggested.amount === 21000 && L2[1].mark === '✅' && L2[2].mark === '⚠' && !L2[2].suggested && L2[2].markWhy === 'Price needed', '1p auto-estimate lines: ✅ priced + stated / ⚠ suggested / ⚠ Price needed', L2);

// ---------------------------------------------------------------- review marks
ok(R.review && R.review.sure >= 1 && R.review.check >= 1 && items.every(i => i.mark === '✅' || i.mark === '⚠') && items.filter(i => i.mark === '✅').every(i => i.qty != null && (i.confidence === 'blue' || i.confidence === 'manual')), 'R every line ✅ (stated with source / manual) or ⚠', R.review);

// ---------------------------------------------------------------- the page: index.html patch + screenshots
const html = fs.readFileSync(ROOT + '/index.html', 'utf8');
ok(html.includes('__GC_PATCH_ESTFIX5__') && html.includes('<script src="estfix5-ui.js">') && html.includes('<script src="estfix-core.js">'), 'P1 index.html patched (auto-estimate review)');
for (const f of ['estfix5-ui.js', 'autotakeoff-ui.js', 'estfix-core.js']) ok(!/\balert\(|\bconfirm\(|\bprompt\(/.test(fs.readFileSync(ROOT + '/' + f, 'utf8').replace(/role="alert"/g, '')), 'P2 no alert / confirm / prompt in ' + f);
const OUT = '/tmp/claude-0/s/056645135592/scratchpad/estfix5';
fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const br = await chromium.launch();
try {
  const view = await LIB.act(D1, EST, { action: 'get', jobId: 'pW' });
  for (const [w, h, tag] of [[1440, 1000, 'desktop'], [390, 844, 'phone']]) {
    const pg = await br.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await pg.setContent('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:14px Inter,Arial,sans-serif;background:#f4f5f6}</style></head><body><div id="ca-preview"></div></body></html>');
    await pg.evaluate(v => { window.fetch = async () => ({ ok: true, json: async () => v }); }, view);
    await pg.addScriptTag({ content: fs.readFileSync(ROOT + '/autotakeoff-core.js', 'utf8') });
    await pg.addScriptTag({ content: fs.readFileSync(ROOT + '/autotakeoff-ui.js', 'utf8') });
    await pg.addScriptTag({ content: fs.readFileSync(ROOT + '/estfix5-ui.js', 'utf8') });
    await pg.evaluate(() => window._gcAutoTakeoff.open('pW', { title: '⚡ Auto takeoff — Sample Wash Building' }));
    await pg.waitForSelector('#gc-at-panel .tabs button');
    await pg.click('#gc-at-panel .tabs button[data-tab="metal"]');
    await pg.waitForSelector('#gc-at-panel .mk');
    const st = await pg.evaluate(() => ({ marks: document.querySelectorAll('#gc-at-panel .mk').length, scope: !!Array.from(document.querySelectorAll('#gc-at-panel h3')).find(h => /Scope prices/.test(h.textContent)), approve: !!document.querySelector('[data-p="sapprove"]'), wide: document.documentElement.scrollWidth }));
    ok(st.marks > 3 && st.scope && st.approve, 'P3 ' + tag + ': the auto takeoff review shows ✅ / ⚠ and the scope prices with Approve', st);
    await pg.screenshot({ path: `${OUT}/${tag}_autotakeoff_review.png` });
    await pg.evaluate(() => { document.getElementById('gc-at-panel').remove(); window._gcEstFix5.preview([{ id: 'a', desc: 'Metal building erection — price needed', reviewMark: '⚠', reviewWhy: 'price suggested — approve it', suggested: { mode: 'lump', amount: 21000, source: 'from your Sample Car Wash A proposal, 2026-03-02', confidence: 'low', note: 'a lump sum from another job — check the size before you approve' }, unit: '', cost: 0, qty: 1 }, { id: 'b', desc: 'Interior paint', reviewMark: '✅', reviewWhy: 'priced from rate book, quantity stated', cost: 30, qty: 10 }, { id: 'c', desc: 'Fire alarm — price needed', reviewMark: '⚠', reviewWhy: 'Price needed', cost: 0, qty: 1 }], document.getElementById('ca-preview')); });
    await pg.click('[data-ef5-use="a"]');
    const used = await pg.evaluate(() => { const l = window._gcEstFix5.lines().find(x => x.id === 'a'); return { cost: l.cost, mult: l.mult, mark: l.reviewMark, need: l.priceNeeded, wide: document.documentElement.scrollWidth }; });
    ok(used.cost === 21000 && used.mult === '1.0' && used.mark === '✅' && used.need === false && used.wide <= w, 'P4 ' + tag + ': "Use it" applies the suggested sell price (no markup on top) and the line turns ✅', used);
    await pg.screenshot({ path: `${OUT}/${tag}_autoestimate_review.png`, fullPage: true });
    await pg.close();
  }
} finally { await br.close(); }

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
