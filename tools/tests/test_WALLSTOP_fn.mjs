// WALLSTOP: node tools/tests/test_WALLSTOP_fn.mjs — a plan whose walls could not be read for sure gives no wall amount.
// The owner's real set (12/24) had floor dots, tag diamonds and dimension strings in the thinnest pen; they were read as walls: 2.7 times
// too much drywall. The same kind of sheet is drawn here (wallstop_sheets.mjs) with walls we know to the foot. Made-up data only.
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), PB = ROOT + '/planbuilder/js/';
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  FAIL ' + m, x === undefined ? '' : JSON.stringify(x).slice(0, 400)); } };
const lib = await import(ROOT + '/planbuilder/vendor/pdfjs/pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = ROOT + '/planbuilder/vendor/pdfjs/pdf.worker.min.mjs';
const { runAutoTakeoff } = await import(PB + 'autotakeoff-run.js'), { projectFromSet } = await import(PB + 'automodel.js'), TK = await import(PB + 'takeoff.js'), { tradeTakeoff } = await import(PB + 'pbtrades-core.js'), { ebLines } = await import(PB + 'ebsync.js').catch(() => ({}));
const { DEFAULT_CATALOG } = await import(PB + 'catalog.js'), G = await import(ROOT + '/planbuilder/tests/plangen.mjs'), S = await import('./wallstop_sheets.mjs'), C = require(ROOT + '/autotakeoff-core.js');
const read = data => runAutoTakeoff({ lib, data, meta: { matOnly: false /* the list of takeoffs saved before MATONLY; the new one: test_MATONLY_fn */, jobId: 'J1' } }), it = (r, k, re) => ((r.trades[k] || {}).items || []).filter(i => re.test(i.item)), T = S.truthOf();
const wallItems = r => Object.keys(r.trades).flatMap(k => r.trades[k].items.filter(i => C.wallLine(k, i.item)).map(i => [k, i]));

console.log('1. dots, tags and dimension strings in the thinnest pen');
const bad = await read(S.sheetSet()), B = bad.record, W0 = B.wallsRead.levels[0];
ok(B.wallsRead.sure === false && W0.sheet === 'A1.0', 'the walls are "not sure"');
ok(W0.why.length >= 2, 'and it says why', W0.why);
ok(wallItems(B).length >= 7 && wallItems(B).every(([, i]) => i.qty === null && i.measure && /^Needs measuring: the walls on this sheet could not be read for sure/.test(i.method)), 'drywall, primer, framing, insulation, siding, house wrap: the line stays, "Needs measuring", no amount', wallItems(B).map(([k, i]) => [k, i.item, i.qty]));
ok(['framing', 'drywall', 'insulation', 'paint', 'siding'].every(k => wallItems(B).some(([t]) => t === k)), 'every wall trade has its line');
ok(['framing', 'drywall', 'insulation', 'paint', 'siding'].every(k => !B.trades[k].materials.length), 'no studs, sheets, gallons or bags are ordered from it');
ok(it(B, 'framing', /^Wall height/)[0].qty === 9, 'the printed height stays');
ok(it(B, 'doors', /total/)[0].qty === null && it(B, 'windows', /total/)[0].qty === null && it(B, 'framing', /^Doors/)[0].qty === null, 'doors and windows counted only from the lines (2 and 1 read, 8 and 8 true) stop too', [it(B, 'doors', /total/), it(B, 'framing', /^Doors/)]);
ok(!JSON.stringify(B).match(/"qty":0[,}]/), 'never a zero that looks like an amount');
{ const sc = C.scopeOf(B); ok(/quantity: needs measuring/.test(sc.text) && !/Wall board[^\n]*\d{3} SF/.test(sc.text), 'the written scope says "needs measuring"'); }

{ // the outline: a set with a finish schedule, tags, a roof pitch; its walls marked not sure by hand (the amounts are the reader's own)
  const { buildRecord } = await import(PB + 'autotakeoff.js');
  for (const [n, mk] of [['house', () => G.houseTwo().bytes], ['commercial', () => G.commercialSet().bytes]]) {
    const r0 = await read(mk()); const a = r0.record; r0.set.levels.forEach(L => { L.wallsRead = Object.assign({}, L.wallsRead, { sure: false, why: ['test'] }); }); const b = buildRecord(r0.set, { jobId: 'J' });
    const all = r => Object.keys(r.trades).flatMap(k => r.trades[k].items.filter(i => i.qty != null).map(i => [k, i.item, i.qty])), left = all(b), gone = all(a).filter(x => !left.some(y => y[0] === x[0] && y[1] === x[1]));
    ok(gone.length > 5 && !left.some(([k, i]) => /^(slab on grade|ceiling board|act ceiling|roof plan area over|roof surface|roofing squares|drip edge|base —|wall)/i.test(i) && !/^Wall height/.test(i)), n + ': roof, slab, ceilings and walls stop with the outline', left.slice(0, 20));
    ok(left.filter(([k]) => k === 'flooring').every(([, item]) => b.trades.flooring.items.find(i => i.item === item).proven), n + ': a floor stays only when the sheet prints its area and ours is within 1 %', left.filter(x => x[0] === 'flooring'));
    const tagged = a.trades.doors.items.filter(i => i.mark && i.alt && i.alt.length > 1 && i.qty != null).length; ok(b.trades.doors.items.filter(i => i.alt && i.alt.length > 1 && i.qty != null).length >= Math.min(1, tagged), n + ': doors counted from their tags stay', b.trades.doors.items.map(i => [i.item, i.qty]));
  }
  ok(C.offWalls('concrete', { item: 'Slab on grade — First floor', qty: 3684, alt: [{ method: 'measured', qty: 3684 }, { method: 'printed on A2.1', qty: 4004 }] }) && !C.offWalls('concrete', { item: 'Slab on grade — First floor', qty: 3990, alt: [{ method: 'printed on A2.1', qty: 4004 }] }), 'a slab 8 % off the printed area stops, one within 1 % stays');
  ok(C.offWalls('roofing', { item: 'Roof surface (plan area × slope factor)', qty: 9 }, { items: [{ item: 'Roof plan area over the First floor walls (no overhangs or porch roofs)' }] }) && !C.offWalls('roofing', { item: 'Roof surface (plan area × slope factor)', qty: 9 }, { items: [{ item: 'Roof plan area (roof plan outline, overhangs and porch roofs included)' }] }), 'a roof over the walls stops, a roof measured on the roof plan stays');
}

console.log('2. a clear plan goes through as before');
const { withLists } = await import('./lib/confirmed.mjs'), AT = await import(PB + 'autotakeoff.js');
const good = await read(S.sheetSet({ thin: false })), g = withLists(AT, C, good.record);   /* patch WALLSTOP2: the material lists a person's confirmation makes */
ok(g.wallsRead.sure && !g.flags.some(f => f.kind === 'wallsNotSure'), 'the same house without the thin pen: sure', g.wallsRead);
ok(it(g, 'framing', /^Exterior wall$/)[0].qty === T.ext && it(g, 'framing', /^Interior wall$/)[0].qty === T.int, 'its walls are the true feet', [T, it(g, 'framing', /wall$/).map(i => i.qty)]);
ok(g.trades.drywall.materials.length && g.trades.framing.materials.length, 'and its materials are there');
for (const [n, d] of [['a house', G.houseOne().bytes], ['one pen for everything', G.houseOne({ uniform: true }).bytes], ['filled walls', G.houseOne({ poche: 0.6 }).bytes], ['no dimensions', G.houseOne({ dims: false }).bytes], ['two floors', G.houseTwo().bytes], ['a commercial set', G.commercialSet().bytes], ['two bedrooms not named', G.houseOne({ unnamed: ['BEDROOM 2', 'LAUNDRY'] }).bytes]]) { const r = await read(d); ok(r.record.wallsRead.sure && r.record.wallsRead.levels.length, n + ': not stopped', r.record.wallsRead); }

console.log('3. one bad sign is enough');
for (const [n, o, re] of [['an outside wall is missing', { thin: false, dropWalls: [1] }, /close no space/], ['the longest dimension is longer than the walls', { thin: false, overall: 80 }, /80 ft for the building/], ['rooms without names', { thin: false, names: false }, /no room name/]]) { const r = (await read(S.sheetSet(o))).record; ok(!r.wallsRead.sure && r.wallsRead.levels[0].why.some(w => re.test(w)) && wallItems(r).every(([, i]) => i.qty === null), n, r.wallsRead); }

console.log('4. PlanBuilder and the Estimate Builder');
const P = projectFromSet(bad.set, B, { jobId: 'J1' }).project, wl = P.levels[0]; P.settings.placeholderPrices = 'count';
const t1 = TK.computeTakeoff(P, DEFAULT_CATALOG), m1 = t1.lines.filter(l => l.measure);
ok(t1.wallsNotSure.length === 1 && t1.wallsNotSure[0].sheet === 'A1.0', 'the plan built from it knows its walls are not sure');
ok(m1.length >= 2 && m1.every(l => l.qty === 0 && l.total === 0 && l.needPrice && /needs measuring/.test(l.name)), 'its wall lines wait for measuring and are never priced', m1.map(l => l.name));
ok(!t1.lines.some(l => !l.measure && l.qty > 0 && !/placed items/.test((l.sources || []).join() + l.source)), 'no wall, floor, ceiling, roof, door or window amount in the estimate', t1.lines.filter(l => !l.measure).map(l => [l.name, l.qty]));
ok(t1.totals.grand === 0 || !t1.lines.some(l => l.measure && l.total), 'and none in its total', t1.totals.grand);
{ const Q = JSON.parse(JSON.stringify(P)); Q.settings.includeStructure = true; const x = TK.computeTakeoff(Q, DEFAULT_CATALOG).lines.filter(l => !l.measure && l.qty > 0); ok(!x.some(l => /slab|truss|framing|footing|sheath|HVAC system|Electrical rough/i.test(l.name)), 'structure lines the same', x.map(l => [l.name, l.qty])); }
if (ebLines) { const eb = ebLines(t1, P.settings).lines.filter(l => /needs measuring/.test(l.desc)); ok(eb.length >= 2 && eb.every(l => !l.cost && !l.qty && l.needPrice), 'the Estimate Builder gets the line without an amount', eb.slice(0, 2)); }
const tt = tradeTakeoff(P, DEFAULT_CATALOG, { answers: { ['wallHeight_' + wl.id]: { value: "9'" } } }), L2 = tt.trades.flatMap(t => t.lines.map(l => [t.id, l]));
ok(L2.filter(([, l]) => l.status === 'needs-info' && /^Needs measuring/.test(l.why)).length >= 5 && !L2.some(([, l]) => l.status === 'measured'), '"Send to Estimate Builder": every wall line needs measuring', L2.filter(([, l]) => l.status === 'measured').map(([k, l]) => k + ' ' + l.desc));
{ const src = require('fs').readFileSync(PB + 'app.js', 'utf8'), f = new Function('waits', 'return ' + /forCustomer = (groups => .*);/.exec(src)[1])(TK.waits), g2 = f(t1.groups); ok(g2.every(x => x.lines.length && x.lines.every(l => !l.measure && !/needs measuring|not sure/i.test(l.name))) && /this\.customer \? '' : 'Walls not sure/.test(src) && (src.match(/forCustomer\(/g) || []).length === 2, 'a customer view and its print leave these lines out, with no word about them'); }
wl.wallsRead.ok = { at: 'now', by: 'PM' }; ok(!TK.computeTakeoff(P, DEFAULT_CATALOG).lines.some(l => l.measure), 'after a person fixed and measured the walls the amounts come back');
{ const P2 = projectFromSet(good.set, g, { jobId: 'J2' }).project; ok(!TK.computeTakeoff(P2, DEFAULT_CATALOG).lines.some(l => l.measure), 'a clear plan has every amount'); delete P2.levels[0].wallsRead; const t3 = TK.computeTakeoff(P2, DEFAULT_CATALOG); ok(t3.wallsUnchecked.length === 1 && !t3.lines.some(l => l.measure), 'a plan read before the check is marked, its numbers are not changed'); }

console.log('5. a takeoff saved before the check');
const old = JSON.parse(JSON.stringify(g)); delete old.wallsRead; Object.values(old.trades).forEach(t => { delete t.gate; }); Object.values(old.trades).forEach(t => { t.total = 100; t.materials.forEach(m => { m.unitPrice = 2; m.priceSource = 'Rate Book'; }); }); old.trades.drywall.approved = { by: 'x' }; old.trades.framing.approved = { by: 'x' };
ok(C.wallsState(old) === 'old' && C.wallNote(old, 'drywall', it(old, 'drywall', /^Wall board/)[0]) === 'Made before December 24. Measure the walls before you use this.', 'its wall lines carry the words');
ok(C.wallNote(old, 'framing', it(old, 'framing', /^Wall height/)[0]) === '' && C.wallNote(old, 'roofing', { item: 'Roofing squares (surface ÷ 100, no waste)', qty: 40 }) === C.WALLS_OLD && C.wallNote(old, 'doors', it(old, 'doors', /total/)[0]) === '', 'the height and the doors do not');
ok(C.wallsState(g) === 'ok' && C.wallsSafe(g) === g, 'a checked takeoff is left alone');
{ const e = C.estimate3d(old), p = C.prelimEstimate(old); ok(e.total == null && e.lines.length && e.lines.every(l => l.need === 'needs measuring'), 'the 3D estimate does not count it', e); ok(p.total == null && p.trades.some(t => t.lines.some(l => l.measure)), 'nor the first estimate on the lead'); }
{ const sv = C.supplierView(old, { trades: { drywall: {}, framing: {} } }); ok(sv.trades.length === 2 && sv.trades.every(t => !t.materials.length && !t.items.some(i => /wall board|(ex|in)terior wall/i.test(i.item))), 'a supplier never gets it', sv.trades); }
ok(!/Wall board[^\n]*\d SF/.test(C.scopeOf(old).text) && /Wall board[^\n]*needs measuring/.test(C.scopeOf(old).text), 'nor a written scope');
{ const SJ = require(ROOT + '/netlify/functions/_lib/srvjobs.js')._t.takeoffLines(old); ok(SJ.length && SJ.every(l => l.qty === null), 'a draft purchase order gets the line without an amount', SJ.slice(0, 3)); }
{ const t = JSON.parse(JSON.stringify(old)), i = it(t, 'drywall', /^Wall board/)[0]; Object.assign(i, { qty: 4090, method: 'manual', confidence: 'manual' }); const s = C.wallsSafe(t); ok(it(s, 'drywall', /^Wall board/)[0].qty === 4090 && s.trades.drywall.materials.every(m => m.qty === null), 'an amount a person typed stays; the old sheet count waits for the next run'); }

{ // the owner's case: every wall amount of an old takeoff was typed by a person
  const t = JSON.parse(JSON.stringify(old)); let q = 100; const typed = {}; Object.keys(t.trades).forEach(k => t.trades[k].items.forEach(i => { if (C.wallLine(k, i.item)) { q += 11; Object.assign(i, { qty: q, method: 'manual', confidence: 'manual', manual: { by: 'est@grayco.test', at: '2026-12-01T10:00:00Z' } }); typed[k + '|' + i.item] = q; } }));
  const n = Object.keys(typed).length, same = r => Object.keys(typed).every(x => { const [k, item] = x.split('|'), i = r.trades[k].items.find(y => y.item === item); return i && i.qty === typed[x] && !i.measure && C.wallNote(r, k, i) === ''; });
  ok(n >= 7 && same(t) && same(C.wallsSafe(t)) && C.wallsTyped(t) && !C.wallsTyped(old), n + ' typed wall amounts on an old takeoff: all stay, none marked');
  const sc = C.scopeOf(t).trades.flatMap(x => x.lines); ok(sc.filter(l => /wall board/i.test(l.desc)).every(l => l.qty === typed['drywall|' + it(t, 'drywall', /^Wall board/)[0].item] && !l.measure), 'the written scope uses them');
  ok(same(C.keepManual(t, JSON.parse(JSON.stringify(B)))), 'a new run on a sheet that is not sure does not blank them'); ok(same(C.keepManual(t, JSON.parse(JSON.stringify(g)))), 'nor a new run on a clear sheet'); }

console.log('6. the server');
{ const LIB = require(ROOT + '/netlify/functions/_lib/autotakeoff.js'), kv = new Map(); let n = 0; const cp = v => JSON.parse(JSON.stringify(v));
  const D = { secret: () => 'k', now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, n++)).toISOString(), kvGet: async k => (kv.has(k) ? cp(kv.get(k)) : null), kvPut: async (k, v, at) => { const c = kv.get(k); if (c && at && c.at !== at) return false; kv.set(k, { value: cp(v), at: 't' + (++n) }); return true; }, kvList: async () => [] };
  const EST = { email: 'est@grayco.test', role: 'Estimator' };
  await LIB.act(D, EST, { action: 'save', jobId: 'J1', record: cp(B) }); let r = (await LIB.act(D, EST, { action: 'get', jobId: 'J1' })).record;
  ok(r.wallsRead.sure === false && r.wallsRead.levels[0].why.length >= 2 && it(r, 'drywall', /^Wall board/)[0].measure === true && it(r, 'drywall', /^Wall board/)[0].qty === null, 'a saved takeoff keeps "walls not sure" and the reasons');
  r = await LIB.act(D, EST, { action: 'manual', jobId: 'J1', trade: 'drywall', tradeRecord: Object.assign(cp(r.trades.drywall), { items: r.trades.drywall.items.map(i => (/^Wall board/.test(i.item) ? Object.assign({}, i, { qty: 4090, method: 'manual', confidence: 'manual' }) : i)) }) });
  await LIB.act(D, EST, { action: 'save', jobId: 'J1', record: cp(B) }); r = (await LIB.act(D, EST, { action: 'get', jobId: 'J1' })).record; ok(it(r, 'drywall', /^Wall board/)[0].qty === 4090, 'an amount a person typed survives the next run', it(r, 'drywall', /^Wall board/));
  const o = cp(old); Object.values(o.trades).forEach(t => { t.approved = null; }); kv.set(C.key('J2'), { value: o, at: 'x' });
  r = await LIB.act(D, EST, { action: 'approve', jobId: 'J2', trade: 'drywall' }); ok(!r.ok && /Measure the walls first/.test(r.error), 'an unchecked wall list cannot be approved', r);
  await LIB.act(D, EST, { action: 'save', jobId: 'J2', record: cp(g) }); r = await LIB.act(D, EST, { action: 'approve', jobId: 'J2', trade: 'drywall' }); ok(r.ok, 'after a new run on a clear plan it can', r.error); }
console.log(`\nWALLSTOP ${pass}/${pass + fail}${fail ? ' — ' + fail + ' FAILED' : ''}`); process.exit(fail ? 1 : 0);
