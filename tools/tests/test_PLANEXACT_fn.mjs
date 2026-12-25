// PLANEXACT (owner, 12/25: "make sure my takeoffs are accurate"): 39 made-up plans whose true amounts are known, each with one thing that trips
// a reader up. Rule: every amount given is within 1 % of the truth, or it is held back ("Needs measuring"). Never wrong and given.
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PLANEXACT_fn.mjs [repo root]
import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { P } from './planexact_sheets.mjs';
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')), at = p => pathToFileURL(path.join(ROOT, p)).href;
const lib = await import(at('planbuilder/vendor/pdfjs/pdf.min.mjs')); lib.GlobalWorkerOptions.workerSrc = at('planbuilder/vendor/pdfjs/pdf.worker.min.mjs');
const { runAutoTakeoff } = await import(at('planbuilder/js/autotakeoff-run.js')), AT = await import(at('planbuilder/js/autotakeoff.js')), CM = await import(at('planbuilder/js/commercial.js'));
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; if (!c) console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x)); };
const items = (R, tr, re) => ((R.record.trades[tr] || {}).items || []).filter(i => re.test(i.item));
const LINES = [['ext', 'framing', /^exterior wall$/i], ['int', 'framing', /^interior wall$/i], ['doors', 'doors', /^Doors — total|^Doors in/], ['windows', 'windows', /^Windows — total/], ['floor', 'flooring', /^floor/i]];
// plans the software must still read (holding everything back would also be "never wrong")
const READS = ['base', 'noScaleDims', 'nearDims', 'angled', 'rcpElec', 'site', 'rotated', 'demoAndNew', 'porch', 'poche', 'mirror', 'twoStorey', 'barOnly', 'doorTypeH', 'cutStair'];
const count = { right: 0, held: 0, wrong: 0 }, runs = {};
for (const k of Object.keys(P).filter(k => k !== 'numbered')) {
  const [bytes, T] = P[k](), R = runs[k] = await runAutoTakeoff({ lib, data: new Uint8Array(bytes), meta: { jobId: 'J', planFiles: ['made-up.pdf'] } }); R.T = T;
  for (const [q, tr, re] of LINES) {
    const g = items(R, tr, re).filter(i => i.qty != null), all = items(R, tr, re), v = g.reduce((a, i) => a + i.qty, 0);
    if (!g.length) { count.held++; ok(`${k}: ${q} is read`, !(READS.includes(k) && !(k === 'doorTypeH' && q === 'doors')), 'held'); continue; }
    const right = g.length === all.length && Math.abs(v - T[q]) <= T[q] * 0.01; count[right ? 'right' : 'wrong']++;
    ok(`${k}: ${q} within 1 % or held`, right, { says: Math.round(v * 10) / 10, truth: Math.round(T[q] * 10) / 10 });
  }
}
// a held floor says why, in plain words
const why = k => ((runs[k].record.wallsRead || {}).levels || []).flatMap(l => l.why).join(' ');
ok('half-size print: says nothing proves the scale', /only the scale note/.test(why('halfSizeNoDims')), why('halfSizeNoDims'));
ok('6 % shrunk print: says the dimensions do not measure', /do not measure/.test(why('oddShrinkDims')), why('oddShrinkDims'));
ok('bar against note', /scale bar and the scale note/.test(why('shrunkBar')), why('shrunkBar'));
ok('typical floors: says it stands for more floors', /more than one floor/.test(why('typicalFloors')), why('typicalFloors'));
ok('two sheets of one floor', /drawn on 2 sheets/.test(why('sameFloorTwice')), why('sameFloorTwice'));
ok('two floors on one sheet', /more than one floor plan/.test(why('twoFloorsOneSheet')), why('twoFloorsOneSheet'));
// a wrong scale answered by a person is taken
// door schedule: a door of type H or W is a door, not the next table; no SINGLE / PAIR column = no leaf total
{ const R = runs.doorTypeH, rows = items(R, 'doors', /^Hollow metal door/).reduce((a, i) => a + (i.qty || 0), 0), leaves = items(R, 'doors', /^Door leaves/)[0];
  ok('door schedule: all 8 rows read past the type H and W doors', rows === 8, rows); ok('door leaves held without a SINGLE / PAIR column', leaves && leaves.qty == null, leaves && leaves.qty); }
{ const h = items(runs.twoPlates, 'framing', /height/i); ok('two plates of different height: no wall height given', h.length && h.every(i => i.qty == null), h.map(i => [i.item, i.qty])); }
{ const h = items(runs.cutStair, 'framing', /^Wall height/); ok('one plate: the height is read', h.length === 1 && h[0].qty > 0, h.map(i => i.qty)); const st = items(runs.cutStair, 'stairs', /Interior stair/); ok('a stair cut on the plan: no riser count', st.length >= 2 && st.every(i => i.qty == null), st.map(i => [i.item, i.qty])); }
// a tenant's layout sheet numbered SD-1 is a floor plan (it was taken for a structural sheet and nothing was read) · a page a person picks as the
// floor plan is read as one, whatever its number · a page with no words is named by its own page number
{ const { houseOneTruth, Pdf } = await import('../../planbuilder/tests/plangen.mjs'); const run = (bytes, o = {}) => runAutoTakeoff({ lib, data: new Uint8Array(bytes), meta: { jobId: 'J', planFiles: ['made-up.pdf'] }, ...o });
  const [b1] = P.numbered('SD1K', 'LAYOUT FLOOR PLAN'), R1 = await run(b1), e1 = items(R1, 'framing', /^exterior wall$/i)[0]; ok('SD1K layout floor plan: read, 176 LF', e1 && Math.abs(e1.qty - 176) < 1.8, e1 && e1.qty);
  const [b2] = P.numbered('S105', 'FIRST FLOOR BRACED WALL PLAN'), R0 = await run(b2), R2 = await run(b2, { pages: [1], forceKind: 'plan' }), e2 = items(R2, 'framing', /^exterior wall$/i)[0]; ok('S105 alone: not taken for a floor plan', !R0.set.levels.length); ok('S105 picked by a person: read as the plan', e2 && Math.abs(e2.qty - 176) < 1.8, e2 && e2.qty);
  const d = new Pdf(), pg = d.page(1224, 792); houseOneTruth().walls.forEach(w => pg.line(100 + w.a[0] * 9, 100 + w.a[1] * 9, 100 + w.b[0] * 9, 100 + w.b[1] * 9, 1)); const R3 = await run(d.save()), f = (R3.record.flags || []).find(x => x.kind === 'unreadable'); ok('a page with no words: named page 1, no amount given', f && /page 1 \(/.test(f.text) && !Object.values(R3.record.trades).some(t => t.items.some(i => i.qty != null)), f && f.text); }
// tags: twice at one opening · a washer and dryer · one unit on two views of a sheet
const T = (text, x, y, h = 6) => ({ text, x, y, cx: x, cy: y, w: 8, h }), sheet = (o, texts) => ({ number: 'A1.0', disc: 'A', kind: 'plan', level: 1, W: 2592, H: 1728, scale: { ftPerPt: 1 / 18 }, texts, ...o });
{ const c = CM.tagCount({ sheets: [sheet({}, [T('E1', 500, 500), T('E1', 527, 500), T('E1', 1200, 500)])] }, 'E1', ['A']); ok('the same tag 1.5 ft apart: doubtful', c.n === 3 && !!c.doubt, c && c.doubt); }
{ const c = CM.tagCount({ sheets: [sheet({}, [T('E1', 500, 500), T('E1', 900, 500)])] }, 'E1', ['A']); ok('two doors far apart: sure', c.n === 2 && !c.doubt, c && c.doubt); }
{ const c = CM.letterTagCount({ sheets: [sheet({}, [T('D', 500, 500), T('W', 545, 500), T('D', 1500, 500)])] }, 'D'); ok('W and D side by side: a washer and dryer', !!(c && c.doubt), c && c.doubt); }
{ const c = CM.letterTagCount({ sheets: [sheet({}, [T('D', 500, 500), T('A', 545, 500), T('D', 1500, 500)])] }, 'D'); ok('window D next to window A: sure', c && c.n === 2 && !c.doubt, c && c.doubt); }
{ const v = [T('HVAC LOFT PLAN', 500, 900), T('1/4" = 1\'-0"', 500, 915), T('POWER LOFT PLAN', 1500, 900), T('1/4" = 1\'-0"', 1500, 915)], c = CM.tagCount({ sheets: [sheet({ disc: 'M', kind: 'mep' }, [T('AHU-1', 500, 500), T('AHU-1', 1500, 500), ...v])] }, 'AHU-1', ['M']); ok('one unit on two views: doubtful', !!(c && c.doubt), c && c.doubt); }
// the same unit from three sources: one line with the count · floors that match but for one type
if (AT.onceEach) {
  const L = (item, qty, o = {}) => ({ item, qty, confidence: 'yellow', method: 'counted', ref: 'M1.1', ...o });
  const X = { hvac: { items: [L('Unit AHU-2', 1), L('AHU-2 — Air handler', 1, { tag: 'AHU-2' }), L('AHU-2 — Circuit 1', 1, { tag: 'AHU-2' }), L('Unit HP-1', 1)] }, plumbing: { items: [L('Fixture WC', 3), L('Toilet (drawn)', 4, { fromShapes: true }), L('WC-1 — closet', 2, { tag: 'WC-1' }), L('WC-2 — closet', 1, { tag: 'WC-2' })] } }; AT.onceEach(X);
  ok('AHU-2 is counted once', X.hvac.items.filter(i => /AHU-2/.test(i.item) && i.qty != null).length === 1 && X.hvac.items.some(i => i.item === 'Unit HP-1' && i.qty === 1), X.hvac.items.map(i => [i.item, i.qty]));
  ok('toilets: 3 once, the 4 drawn held', X.plumbing.items.reduce((a, i) => a + (i.qty || 0), 0) === 3 && X.plumbing.items.some(i => /Toilet/.test(i.item) && i.qty == null), X.plumbing.items.map(i => [i.item, i.qty]));
  const per = (a, b) => `tags counted: floor 1: ${a} (A2.1), floor 2: ${b} (A2.2)`, Y = { doors: { items: [L('Door E2', 8, { mark: 'E2', method: per(4, 4) }), L('Door G1', 32, { mark: 'G1', method: per(16, 16) }), L('Door G3', 8, { mark: 'G3', method: per(4, 4) }), L('Door G4', 8, { mark: 'G4', method: per(4, 4) }), L('Door E3', 5, { mark: 'E3', method: per(2, 3) }), L('Doors in scope — total', 61, { total: true })] } }; AT.twinFloors(Y);
  const q = re => Y.doors.items.find(i => re.test(i.item)).qty; ok('floors alike but for E3: E3 and the total held, the rest kept', q(/E3/) == null && q(/total/) == null && q(/G1/) === 32, Y.doors.items.map(i => i.qty));
} else ok('the same unit from three sources is counted once', false, 'no such check');
console.log(`made-up plans: ${Object.keys(P).length - 1} · amounts right ${count.right} · held back ${count.held} · WRONG and given ${count.wrong}`);
console.log(`test_PLANEXACT_fn: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
