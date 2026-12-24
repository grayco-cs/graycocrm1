// Auto takeoff (patch AUTOTAKEOFF): node tools/tests/test_AUTOTAKEOFF.mjs
// The pure takeoff (🔵 / 🟡 / blank, cross-checks, materials, "price needed"), the commercial schedules (opening schedule,
// room finish schedule with codes, finish key, … SCHEDULE), gaps ("Missing from PlanBuilder") + auto-build + promote, 🔎 Needs
// pricing, the server actions (approve, manual wins, marks, library, target, supplier / sub gates, sandbox), the auto-run
// policy (prime / Priority 8+), and an allow-list walk over every sub / supplier endpoint this patch touched.
// Writes docs/PLANBUILDER-GAPS.md from the plan sets it reads (+ the real sets' gaps when a local run left them).
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PB = ROOT + '/planbuilder/js/';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' — got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b));

const C = require(ROOT + '/autotakeoff-core.js');
const AT = await import(PB + 'autotakeoff.js');
const CM = await import(PB + 'commercial.js');
const LIB = require(ROOT + '/netlify/functions/_lib/autotakeoff.js');
const { withLists } = await import('./lib/confirmed.mjs');   /* patch WALLSTOP2: a material list is made from amounts a person confirmed */
const LISTS = (r, p) => withLists(AT, C, r, AT.DEFAULT_RULES, p);

// ---------------------------------------------------------------- 1. the pure takeoff on a small set
const sq = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const lib = await import(ROOT + '/planbuilder/vendor/pdfjs/pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = ROOT + '/planbuilder/vendor/pdfjs/pdf.worker.min.mjs';
const G = await import(ROOT + '/planbuilder/tests/plangen.mjs');
const { runAutoTakeoff } = await import(PB + 'autotakeoff-run.js');
const t0 = Date.now();
const H1 = await runAutoTakeoff({ lib, data: G.houseOne().bytes, meta: { matOnly: false /* the list of takeoffs saved before MATONLY; the new one: test_MATONLY_fn */, jobId: 'J1', planFiles: ['f1'] } });
const CS = await runAutoTakeoff({ lib, data: G.commercialSet().bytes, meta: { matOnly: false, jobId: 'JC', planFiles: ['c1'] } });
ok(Date.now() - t0 < 60000, 'two fixture sets read in under a minute (' + (Date.now() - t0) + ' ms)');
const rec = LISTS(H1.record), set1 = H1.set;
const all1 = Object.values(rec.trades).flatMap(t => t.items), allC = Object.values(CS.record.trades).flatMap(t => t.items);
ok(all1.some(i => i.confidence === 'yellow') && allC.some(i => i.confidence === 'blue') && all1.some(i => i.qty == null && i.confidence == null), '🔵 / 🟡 / blank all present');
ok(all1.filter(i => i.qty == null).every(i => i.question), 'every blank is a question');
const lvp = rec.trades.flooring.items.find(i => /LVP/.test(i.item));
ok(lvp && lvp.qty > 0 && lvp.confidence === 'yellow' && /measured/.test(lvp.method), 'floor area measured on the plan → 🟡');
ok(Object.values(rec.trades).every(t => t.materials.every(m => m.unitPrice == null)), 'no price source → no price is made up');
ok(rec.trades.flooring.flags.some(f => f.kind === 'price'), '"price needed" flagged');
ok(Object.values(rec.trades).every(t => t.laborHours == null), 'no labor without a Rate Book labor line');
const LVPB = { rateBook: [{ desc: 'LVP luxury vinyl plank', cost: 3.1, unit: 'SF', type: 'material' }] }, priced = LISTS(AT.buildRecord(set1, { jobId: 'J1' }, AT.DEFAULT_RULES, LVPB), LVPB);
const pm = priced.trades.flooring.materials.find(m => /LVP/.test(m.item));
ok(pm && pm.unitPrice == null && pm.suggested && pm.suggested.unitPrice === 3.1 && /^Rate Book LVP/.test(pm.suggested.source), 'ROUND 5: a Rate Book match is a suggestion (source named), never a price until approved');
ok(priced.trades.flooring.total == null && priced.trades.flooring.flags.some(f => f.kind === 'priceDraft'), 'ROUND 5: a suggested price is not in the total; flagged "approve each line or Approve all suggested"');
Object.values(priced.trades).forEach(t => C.approveSuggested(t, null, 'est@x', '2026-01-01T00:00:00Z'));   /* staff approve all suggested */
ok(pm.unitPrice === 3.1 && /^approved — Rate Book/.test(pm.priceSource) && pm.priceApproved && pm.priceApproved.by === 'est@x' && !pm.suggested, 'ROUND 5: approving a suggestion makes it the price, with who approved it');
// cross-check: a stated room SF that disagrees with the measured area → blank + flag, not picked
const mm = JSON.parse(JSON.stringify(set1)); mm.spec.rooms[0].sf = '5';
const mrec = AT.buildRecord(mm, { jobId: 'J2' });
ok(mrec.trades.flooring.items.some(i => i.qty == null && Array.isArray(i.alt) && i.alt.length) && mrec.trades.flooring.flags.some(f => f.kind === 'mismatch'), 'two methods disagree → blank + mismatch flag');
const dw = rec.trades.drywall.materials.find(m => /sheet/i.test(m.item)), board = rec.trades.drywall.items.filter(i => /board/i.test(i.item) && i.qty != null && i.confidence).reduce((a, i) => a + i.qty, 0);
ok(dw && dw.qty === Math.ceil(board * 1.05 / 48 - 1e-9), 'drywall sheets = SF × 1.05 ÷ 48 (' + (dw && dw.qty) + ')');
const man = AT.applyManual(JSON.parse(JSON.stringify(rec)), 'flooring', [{ id: lvp.id, qty: 640 }], 'est@x', '2026-01-01');
const mo = man.trades.flooring.items.find(i => i.id === lvp.id);
ok(mo && mo.qty === 640 && mo.method === 'manual', 'manual edit → method manual');
const merged = AT.mergeRun(man, AT.buildRecord(set1, { jobId: 'J1' }));
ok(merged.trades.flooring.items.find(i => i.id === lvp.id).qty === 640, 'a re-run keeps the manual quantity (manual wins)');
const { projectFromSet } = await import(PB + 'automodel.js');
const pf = projectFromSet(set1, rec, { jobId: 'J1', name: 'House' });
ok(pf.project && pf.project.levels.length === 1 && pf.model3d.walls > 0 && C.viewUrl('J1', '3d').startsWith('/planbuilder/'), 'the 3D model record is made and its url opens PlanBuilder');
ok(CS.record.trades.doors.items.some(i => /STOREFRONT/i.test(i.item)), 'commercial fixture: storefront doors from its schedule');

// ---------------------------------------------------------------- 2. commercial schedules (text in page points)
const T = (x, y, text, w) => ({ x, y, text, w: w || text.length * 5, h: 9 });
const opening = [T(1434, 56, 'OPENING LEGEND'), T(2157, 56, 'OPENING SCHEDULE - 1ST FLOOR'), T(1434, 86, '1.'), T(1465, 86, 'PROVIDE MOP / KICK PLATE'), T(1434, 152, '7.'), T(1465, 152, 'ADA DOOR OPENER W/ WIRELESS PUSHBUTTON'),
  T(2015, 79, 'DOOR'), T(2327, 79, 'FRAME'), T(1845, 97, 'SINGLE'), T(2527, 97, 'FIRE RATING'),
  T(1788, 113, 'OPENING'), T(1849, 113, '/ PAIR'), T(1906, 113, 'W', 8), T(1952, 113, 'H', 8), T(1993, 113, 'THK'), T(2039, 113, 'MTL'), T(2080, 113, 'TYPE'), T(2121, 113, 'GLAZING'), T(2177, 113, 'TYPE'), T(2220, 113, 'MTL'), T(2254, 113, 'GLAZING'), T(2545, 113, '/ STC'), T(2607, 113, 'CONTROL'), T(2676, 113, 'REMARKS'),
  ...['100A|P|6\' - 0"|7\' - 0"|AL|3|GL-2|AL|GL-2||AC|7', '102A|S|3\' - 0"|7\' - 0"|WD|2|GL-1|HM|---|60 MIN||1', '103A|S|3\' - 0"|7\' - 0"|HM|1|---|HM|---|||', '104A|S|10\' - 0"|10\' - 0"|OH COILING|5|---|STL|---|||'].flatMap((r, k) => {
    const [mk, p, w, h, mt, ty, gl, fm, fg, fire, ac, rem] = r.split('|'); const y = 130 + k * 13;
    return [T(1803, y, mk), T(1862, y, p, 6), T(1901, y, w), T(1946, y, h), T(2044, y, mt), T(2091, y, ty, 6), T(2135, y, gl), T(2224, y, fm), T(2268, y, fg), fire ? T(2546, y, fire) : null, ac ? T(2627, y, ac) : null, rem ? T(2700, y, rem) : null].filter(Boolean);
  })];
const finish = [T(1075, 88, 'ROOM FINISH SCHEDULE - 1ST FLOOR'), T(1146, 109, 'WALL'), T(1517, 109, 'CEILING'), T(717, 126, 'ROOM'),
  T(724, 141, 'NO.'), T(775, 141, 'ROOM NAME'), T(867, 141, 'FLOOR FINISH'), T(959, 141, 'BASE'), T(1025, 141, 'NORTH'), T(1114, 141, 'SOUTH'), T(1200, 141, 'EAST'), T(1271, 141, 'WEST'), T(1475, 141, 'MATERIAL'), T(1622, 141, 'REMARKS'),
  ...[['100', 'VESTIBULE', 'CPT-3', 'RB-1', 'PT-1', 'PT-1', 'PT-1', 'PT-1', 'ACT-1'], ['103', 'RESTROOM', 'PORC-1', 'TB-1', 'PORC-2; PT-1', 'PORC-2; PT-1', 'PT-1', 'PT-1', 'GYP'], ['105', 'OFFICE', 'CPT-1', 'RB-1', 'PT-1', 'PT-1', 'PT-1', 'PT-1', 'ACT-1'], ['106', 'MECH', 'XYZ-9', 'RB-1', 'PT-1', 'PT-1', 'PT-1', 'PT-1', 'GYP']].flatMap((r, k) => { const y = 154 + k * 13; return [T(716, y, r[0]), T(755, y, r[1]), T(864, y, r[2]), T(948, y, r[3]), T(1002, y, r[4]), T(1089, y, r[5]), T(1180, y, r[6]), T(1252, y, r[7]), T(1468, y, r[8])]; }),
  T(288, 900, 'FINISH KEY'),
  ...[['CPT-1', 'CARPET TILE', 'MOHAWK', 'FRACTAL FLUENCY'], ['CPT-3', 'WALK OFF CARPET TILE', 'MOHAWK', 'TUFF STRIDE'], ['PORC-1', 'PORCELAIN FLOOR TILE', 'AMERICAN OLEAN', 'STONE THEORY'], ['PORC-2', 'WALL TILE - RESTROOM', 'AMERICAN OLEAN', 'NOTION'], ['RB-1', 'RUBBER BASE', 'TARKETT', '4" COVE'], ['TB-1', 'PORCELAIN TILE BASE', 'AMERICAN OLEAN', 'ST BASE'], ['PT-1', 'PAINT - FIELD', 'SHERWIN WILLIAMS', 'SW9165'], ['ACT-1', 'ACOUSTICAL CEILING TILE', 'ARMSTRONG', 'ULTIMA'], ['MB-1', 'MARKERBOARD', 'CLARIDGE', 'LCS']].flatMap((r, k) => { const y = 960 + k * 13; return [T(716, y, r[0]), T(812, y, r[1]), T(1041, y, r[2]), T(1187, y, r[3])]; })];
const acc = [T(2334, 102, 'TOILET ACCESSORY SCHEDULE'), T(2331, 127, 'SYMBOL'), T(2434, 127, 'ACCESSORY'), T(2615, 127, 'MOUNTING HEIGHT'), T(2700, 127, 'QTY'),
  T(2345, 151, 'A', 6), T(2375, 151, '36" GRAB BAR (REAR OF WC)'), T(2705, 151, '4', 6), T(2345, 173, 'F', 6), T(2375, 173, 'MIRROR A'), T(2422, 173, '18" x 36"'), T(2345, 196, 'K', 6), T(2375, 196, 'HAND DRYER'), T(2420, 196, '12" x 10" x 7"'), T(2345, 218, 'L', 6), T(2375, 218, 'PROJECTOR SCREEN')];
const c1 = CM.readCommercial(opening), c2 = CM.readCommercial(finish), c3 = CM.readCommercial(acc);
eq(c1.doors.map(d => d.mark), ['100A', '102A', '103A', '104A'], 'opening schedule marks');
ok(c1.doors[0].pair === 'P' && c1.doors[0].material === 'AL' && c1.doors[0].frameMaterial === 'AL' && c1.doors[1].fire === '60 MIN', 'door / frame groups, pair, fire rating read');
ok(c1.remarks['7'] && /ADA DOOR OPENER/.test(c1.remarks['7']), 'numbered remarks read');
eq(c2.rooms.map(r => r.no + ' ' + r.name), ['100 VESTIBULE', '103 RESTROOM', '105 OFFICE', '106 MECH'], 'room finish schedule rows (N/S/E/W walls)');
ok(c2.rooms[1].wall === 'PORC-2, PT-1' && c2.rooms[0].ceiling === 'ACT-1', 'wall codes merged from N/S/E/W; ceiling column');
eq(c2.finishKey.map(k => k.code).slice(0, 3), ['CPT-1', 'CPT-3', 'PORC-1'], 'finish key codes');
eq(CM.codesIn('LVT-1,2,4; CPT-1'), ['LVT-1', 'LVT-2', 'LVT-4', 'CPT-1'], 'codes "LVT-1,2,4; CPT-1"');
eq(CM.codesIn('PLAM-1-3'), ['PLAM-1', 'PLAM-2', 'PLAM-3'], 'code range "PLAM-1-3"');
ok(c3.schedules.length === 1 && c3.schedules[0].entries.length === 4, 'toilet accessory schedule entries');
const set2 = { sheets: [{ number: 'A600', commercial: c1 }, { number: 'I600', commercial: c2 }, { number: 'A101', commercial: c3 }], levels: [], layers: {} };
const ct = CM.commercialTrades(set2);
const sf = ct.trades.doors.items.find(i => i.type === 'door-storefront'), hm = ct.trades.doors.items.find(i => i.type === 'door-hm'), coil = ct.trades.doors.items.find(i => i.type === 'door-coiling'), wd = ct.trades.doors.items.find(i => i.type === 'door-wood');
ok(sf && sf.qty === 1 && sf.confidence === 'blue' && /pair/.test(sf.item), 'storefront pair → 🔵 typed');
ok(hm && hm.qty === 1 && coil && coil.qty === 1 && wd && wd.fire === 60, 'HM / overhead coiling / 60-min wood typed');
ok(ct.trades.doors.items.some(i => i.type === 'hw-ada' && i.qty === 1), 'ADA operator from the remarks');
ok(ct.trades.doors.items.some(i => /leaves — total/.test(i.item) && i.qty === 5), 'leaves total: a pair counts 2');
const grab = ct.trades.specialties.items.find(i => i.type === 'sp-grabbar');
ok(grab && grab.qty === 4 && grab.confidence === 'blue', 'schedule QTY → 🔵 count');
const mirror = ct.trades.specialties.items.find(i => i.type === 'sp-mirror');
ok(mirror && mirror.qty == null, 'no QTY column value → blank (single-letter symbols are never counted)');
const fl = CM.finishNames(set2);
ok(/Carpet Tile — Mohawk/.test(fl['CPT-1'].label) && fl['CPT-1'].type.id === 'fin-carpet-tile', 'finish code → name + type');
ok(CM.typeOf('WALL COVERING TYPE II', 'finish').id === 'fin-wallcovering' && CM.typeOf('FRP', 'finish').id === 'fin-frp' && CM.typeOf('2X4 LED TROFFER', 'item').id === 'mep-troffer', 'typed objects: wallcovering / FRP / troffer');

// ---------------------------------------------------------------- 3. gaps + auto-build + promote
const gaps = CM.gapsOf(set2, { jobId: 'J1' });
const gMB = gaps.find(g => /MB-1/.test(g.what)), gX = gaps.find(g => /XYZ-9/.test(g.what)), gDry = gaps.find(g => /Hand Dryer/i.test(g.what)), gScreen = gaps.find(g => /Projector Screen/i.test(g.what));
ok(gMB && gMB.status === 'needs build' && gMB.kind === 'finish', 'unknown finish (markerboard) → gap, needs build');
ok(gX && gX.kind === 'finish-code', 'a code not in the finish key → gap');
ok(gDry && gDry.status === 'auto-built' && gDry.object && Math.abs(gDry.object.w - 1) < 1e-6 && Math.abs(gDry.object.h - 10 / 12) < 1e-3 && Math.abs(gDry.object.d - 7 / 12) < 1e-3 && gDry.object.unit === 'EA', 'schedule dims 12"×10"×7" → auto-built box, EA');
ok(gDry.object.conf.w === 'blue' && gDry.object.conf.d === 'blue', 'stated dims → 🔵');
ok(gScreen && gScreen.status === 'needs build' && !gScreen.object && /dimensions/.test(gScreen.needs), 'no dims → needs build (placeholder)');
let L = C.mergeGaps([], gaps, 'J1', '2026-01-01T00:00:00Z');
L = C.mergeGaps(L, gaps, 'J1', '2026-01-02T00:00:00Z');
ok(L.filter(g => g.key === gMB.key).length === 1 && L.find(g => g.key === gMB.key).count === 1, 'same job twice → recorded once, count 1');
L = C.mergeGaps(L, CM.gapsOf(set2, { jobId: 'J2' }), 'J2', '2026-01-03T00:00:00Z');
ok(L.find(g => g.key === gMB.key).count === 2, 'a second job → count 2');
const P = C.promote(L, gMB.key, 'est@x', '2026-01-04T00:00:00Z');
ok(P.type && P.type.price === null && P.list.find(g => g.key === gMB.key).status === 'built', 'promote → built, a type with no price');
const set3 = JSON.parse(JSON.stringify(set2));
ok(!CM.gapsOf(set3, {}, [P.type]).some(g => g.key === gMB.key), 'the promoted type is in the catalog: no longer a gap');
ok(CM.typeOf('MARKERBOARD', 'finish', [P.type]) && CM.typeOf('MARKERBOARD', 'finish', [P.type]).id === P.type.id, 'typeOf finds the promoted type');

// ---------------------------------------------------------------- 4. 🔎 Needs pricing
const recC = { trades: {} };
Object.entries(ct.trades).forEach(([k, t]) => { recC.trades[k] = { items: t.items, materials: [] }; });
recC.trades.flooring = { items: [{ item: 'Floor — CPT-1 · Carpet Tile', qty: 300, unit: 'SF', finishCodes: ['CPT-1'], ref: 'I600' }], materials: [{ item: 'Floor — CPT-1 (SY)', qty: 35, unit: 'SY', unitPrice: null }] };
const np = CM.needsPricing(recC, set2);
const npC = np.find(n => /CPT-1/.test(n.item) && n.trade === 'flooring');
ok(npC && npC.brand === 'MOHAWK' && /FRACTAL/.test(npC.model) && npC.whereToFind.some(w => w.source === 'spec' && w.name === 'MOHAWK'), 'brand + model from the finish key, the manufacturer as a "spec" source');
const npG = np.find(n => /Grab Bar/i.test(n.item));
ok(npG && npG.brand === CM.NO_BRAND, 'no brand on the plans → "brand not specified — basis of design needed"');
ok(np.every(n => !('unitPrice' in n) && !('amount' in n)), 'the review carries no price');

// ---------------------------------------------------------------- 5. server: a fake gc_kv
function fakeDeps(seed = {}) {
  const kv = new Map(Object.entries(seed).map(([k, v]) => [k, { value: JSON.parse(JSON.stringify(v)), at: 't0' }])); let n = 0;
  return { kv, secret: () => 'test-secret', now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, n++)).toISOString(),
    kvGet: async k => (kv.has(k) ? JSON.parse(JSON.stringify(kv.get(k))) : null),
    kvPut: async (k, v, prevAt) => { const cur = kv.get(k); if (cur && prevAt && cur.at !== prevAt) return false; kv.set(k, { value: JSON.parse(JSON.stringify(v)), at: 't' + (++n) }); return true; },
    kvList: async () => [] };
}
const EST = { email: 'est@grayco.test', role: 'Estimator' }, PM = { email: 'pm@grayco.test', role: 'Project manager' }, MKT = { email: 'm@grayco.test', role: 'marketing' };
const D1 = fakeDeps();
let r = await LIB.act(D1, MKT, { action: 'get', jobId: 'J1' }); ok(!r.ok && (r.code === 403 || /admins/.test(r.error)), 'marketing refused');
const recSave = JSON.parse(JSON.stringify(priced));
recSave.needsPricing = CM.needsPricing(recSave, null); recSave.gaps = gaps;
r = await LIB.act(D1, PM, { action: 'save', jobId: 'J1', record: recSave }); ok(r.ok, 'PM saves a run');
r = await LIB.act(D1, PM, { action: 'approve', jobId: 'J1', trade: 'flooring' }); ok(!r.ok, 'a PM cannot approve');
r = await LIB.act(D1, EST, { action: 'approve', jobId: 'J1', trade: 'flooring' }); ok(r.ok, 'an estimator approves');
r = await LIB.act(D1, EST, { action: 'get', jobId: 'J1' }); ok(r.ok && r.record.trades.flooring.approved && r.record.trades.flooring.approved.by, 'approval stored + verified');
ok(Array.isArray(r.record.needsPricing) && r.record.needsPricing.length > 0, 'needsPricing stored on the record');
r = await LIB.act(D1, PM, { action: 'np-status', jobId: 'J1', index: 0, status: 'requested', assignedTo: 'pm@grayco.test' }); ok(r.ok && r.item.status === 'requested', 'np-status → requested');
r = await LIB.act(D1, PM, { action: 'save', jobId: 'J1', record: recSave }); r = await LIB.act(D1, EST, { action: 'get', jobId: 'J1' });
ok(r.record.needsPricing[0].status === 'requested', 'a re-run keeps the pricing review status');
// gaps on the server
r = await LIB.act(D1, PM, { action: 'gaps-merge', jobId: 'J1', gaps }); ok(r.ok && r.list.length === gaps.length, 'gaps-merge');
r = await LIB.act(D1, PM, { action: 'gaps-merge', jobId: 'J2', gaps }); ok(r.list.find(g => g.key === gMB.key).count === 2, 'gaps counted across two jobs');
r = await LIB.act(D1, PM, { action: 'gaps-promote', key: gMB.key }); ok(!r.ok, 'a PM cannot promote');
r = await LIB.act(D1, EST, { action: 'gaps-promote', key: gMB.key }); ok(r.ok && r.type && r.type.price === null, 'estimator promotes → a type, price null');
r = await LIB.act(D1, PM, { action: 'gaps-list' }); ok(r.types.some(t => t.id === r.types[0].id) && r.list.find(g => g.key === gMB.key).status === 'built', 'promoted type listed for the next run');
ok(C.isInternalKey('gc_pb_gaps') && C.isInternalKey('gc_pb_catalog_promoted') && C.isInternalKey('gc_autotakeoff_J1'), 'gaps / promoted / records are internal keys');
// marks + library + object → manual
r = await LIB.act(D1, PM, { action: 'marks-save', jobId: 'J1', mark: { kind: 'note', text: 'Check this beam', layer: 'notes', geom: { at: { x: 1, y: 2, z: 3 } } } }); ok(r.ok, 'note saved');
r = await LIB.act(D1, PM, { action: 'marks-save', jobId: 'J1', mark: { kind: 'object', text: 'Bollard', layer: 'objects', geom: { at: { x: 0, y: 0, z: 0 } }, link: { trade: 'site', item: 'Bollard', qty: 4, unit: 'EA' } } }); ok(r.ok, 'object saved');
r = await LIB.act(D1, PM, { action: 'marks-save', jobId: 'J1', mark: { kind: 'repair', text: 'Cracked slab', layer: 'repairs', geom: { at: { x: 2, y: 0, z: 2 } }, repair: { type: 'concrete', severity: 'high' } } }); ok(r.ok, 'repair saved');
r = await LIB.act(D1, PM, { action: 'marks-list', jobId: 'J1' }); ok(r.ok && r.marks.length === 3, 'marks reload');
const noteId = r.marks.find(m => m.kind === 'note').id;
r = await LIB.act(D1, PM, { action: 'marks-archive', jobId: 'J1', id: noteId }); r = await LIB.act(D1, PM, { action: 'marks-list', jobId: 'J1', archived: true });
ok((r.marks || []).some(m => m.id === noteId), 'archive never purges');
r = await LIB.act(D1, EST, { action: 'get', jobId: 'J1' }); ok(r.record.trades.site && r.record.trades.site.items.some(i => i.method === 'manual' && i.qty === 4), 'a drawn object feeds the takeoff as manual');
r = await LIB.act(D1, PM, { action: 'library-save', item: { name: 'Bollard 6"', mark: { kind: 'object', text: 'Bollard', geom: { at: { x: 0, y: 0, z: 0 } } } } }); r = await LIB.act(D1, PM, { action: 'library-list' });
ok(r.ok && r.items.some(i => i.name === 'Bollard 6"'), 'save to library + reuse');
// 14. marks + library show the person's name from the staff list — never the e-mail
{ const DN = fakeDeps(); DN.staffNames = async emails => Object.fromEntries(emails.filter(e => e === 'pm@grayco.test').map(e => [e, 'Pat Manager']));
  const PMN = Object.assign({}, PM, { name: 'Pat Manager' });
  let q = await LIB.act(DN, PMN, { action: 'marks-save', jobId: 'J9', mark: { kind: 'note', text: 'x', geom: { p: [0, 0, 0] } } });
  ok(q.ok && q.marks[0].byName === 'Pat Manager', 'a new mark is signed with the staff-list name');
  q = await LIB.act(DN, EST, { action: 'marks-save', jobId: 'J9', mark: Object.assign({}, q.marks[0], { text: 'y', byName: 'Someone Else' }) });
  ok(q.marks[0].byName === 'Pat Manager', 'an edit keeps the author’s name');
  await DN.kvPut(C.keyMarks('J10'), { marks: [{ id: 'old1', kind: 'note', by: 'pm@grayco.test', geom: null }, { id: 'old2', kind: 'note', by: 'gone@grayco.test', geom: null }] }, '');
  q = await LIB.act(DN, EST, { action: 'marks-list', jobId: 'J10' });
  eq(q.marks.map(m => m.byName), ['Pat Manager', 'GrayCo staff'], 'older marks named from the staff list (unknown → “GrayCo staff”, not the e-mail)');
  q = await LIB.act(DN, PMN, { action: 'library-save', item: { name: 'Bench', mark: { kind: 'object', geom: { p: [0, 0, 0], w: 1, d: 1, h: 1 } } } });
  ok(q.ok && q.items.every(i => i.byName && !/@/.test(i.byName)), 'library items carry a name, never an e-mail');
  const ui = fs.readFileSync(PB + 'marks3d.js', 'utf8'); ok(!/esc\((m|it)\.by\b/.test(ui), 'the markup page never prints the by e-mail');
}
// 17. roof pitch only from a printed slope ratio
{ const PR = await import(PB + 'planreader.js');
  const sh = (number, title, texts) => ({ number, title, texts: texts.map((text, i) => ({ text, cx: 10, cy: 10 + i * 5 })) });
  let r = PR.roofPitchFrom([sh('A3.1', 'EXTERIOR ELEVATIONS', ['ROOF', '8:12', 'SCALE 1/4" = 1\'-0"']), sh('A2.1', 'ROOF PLAN', ['8/12 TYP.', '3/12'])]);
  ok(r && r.rise === 8 && r.sheet && r.others.includes(3), 'printed 8:12 / 8/12 → pitch 8 (other printed ratios kept)');
  ok(PR.roofPitchFrom([sh('A1.1', 'FLOOR PLAN', ['SLOPE', 'SEALED CONC.', '1/4" = 1\'-0"', '2X12 JOISTS'])]) === null, 'the word SLOPE / scales / lumber sizes are not a pitch → null (never a default)');
  ok(PR.roofPitchFrom([sh('A1.1', 'FLOOR PLAN', ['12 / 12 ', 'NOTE 6'])]) === null, 'a ratio far from roof words on a plan sheet is ignored');
}
// 18. stone veneer: named → a blank line; the height only when printed beside T.O. STONE
{ const sh = (number, title, texts) => ({ number, title, texts: texts.map(([text, x, y]) => ({ text, cx: x, cy: y })) });
  let L = AT.stoneLines({ sheets: [sh('A4.1', 'ELEVATIONS', [['CULTURED STONE', 100, 100], ['T.O. STONE', 400, 300], ['3\'-6"', 900, 300]]), sh('A8.1', 'INTERIOR ELEVATIONS', [['NATURAL THIN STONE', 50, 50], ['FIREPLACE SURROUND', 55, 58]])] });
  ok(L.length === 2 && L[0].height === null && /stone height/.test(L[0].needsInfo) && /hearth/.test(L[1].item), 'no dimension beside T.O. STONE → height left in Needs info (a far 3\'-6" is not used)');
  L = AT.stoneLines({ sheets: [sh('A4.1', 'ELEVATIONS', [['CULTURED STONE', 100, 100], ['T.O. STONE', 400, 300], ['3\'-6"', 405, 318]])] });
  ok(L[0].height === 3.5 && /3'-6"/.test(L[0].method), 'a dimension printed beside T.O. STONE → the height (still no area)');
  ok(AT.stoneLines({ sheets: [sh('A1', 'PLAN', [['WOOD SIDING', 1, 1]])] }).length === 0, 'no stone named → nothing');
}
// 19. dangling wall ends past the building edge (the edge 3 levels agree on) are cut back; joined walls are kept
{ const PR = await import(PB + 'planreader.js');
  const W = (x1, y1, x2, y2) => ({ a: { x: x1, y: y1 }, b: { x: x2, y: y2 }, t: 0.5 });
  const box = (x0, x1) => [W(x0, 0, x1, 0), W(x1, 0, x1, 40), W(x1, 40, x0, 40), W(x0, 40, x0, 0), W(x0, 20, x1, 20), W(x0 + 20, 0, x0 + 20, 40), W(x0 + 40, 0, x0 + 40, 40), W(x0 + 60, 0, x0 + 60, 40)];
  const P1 = { walls: box(40, 140).concat([W(24, 10, 60, 10)]), openings: [{ wall: 8, c: 30, width: 3 }], rooms: [{ name: 'Junk', points: [{ x: 26, y: 2 }, { x: 34, y: 2 }, { x: 34, y: 8 }, { x: 26, y: 8 }] }, { name: 'Real', points: [{ x: 45, y: 5 }, { x: 55, y: 5 }, { x: 55, y: 15 }, { x: 45, y: 15 }] }] };
  const P0 = { walls: box(20, 140), openings: [], rooms: [] };   // a wider ground floor: closed walls — never cut
  const P2 = { walls: box(40, 140), openings: [], rooms: [] }, P3 = { walls: box(40, 140), openings: [], rooms: [] };
  const tr = PR.trimDangling([P1, P2, P3]);
  const w = P1.walls[8]; ok(Math.abs(w.a.x - 40) < 0.01 && w.b.x === 60 && tr[0].some(x => x.type === 'wall end'), 'a loose wall end 16 ft past the edge is cut back to the wall it meets');
  ok(Math.abs(P1.openings[0].c - 14) < 0.01, 'its door stays where it was');
  ok(P1.rooms.map(r => r.name).join() === 'Real', 'a room left outside the walls is dropped');
  const tr2 = PR.trimDangling([P0, P2, P3]); ok(P0.walls[0].a.x === 20 && !tr2[0].length, 'a wider ground floor with joined walls is kept');
  ok(PR.trimDangling([P1, P2]).every(x => !x.length), 'fewer than 3 levels: nothing is cut');
  { const Q1 = { walls: box(40, 140).concat([W(24, 30, 60, 30), W(24, 30, 24, 33), W(25, 20, 25, 33), W(25, 20, 34, 20)]), openings: [], rooms: [] }, Q = [Q1, { walls: box(40, 140), openings: [], rooms: [] }, { walls: box(40, 140), openings: [], rooms: [] }];
    for (let i = 0; i < 8; i++) { if (!PR.trimDangling(Q).some(x => x.length)) break; }
    ok(Q1.walls.length === 9 && Math.abs(Q1.walls[8].a.x - 40) < 0.01, 'a chain of strays holding each other up peels off end by end; the wall they hung on is cut back'); }
}
// 20. discipline sheets line up by their walls; a grid misread the same way as on wall-aligned sheets is corrected
{ const PR = await import(PB + 'planreader.js');
  const W = (x1, y1, x2, y2) => ({ a: { x: x1, y: y1 }, b: { x: x2, y: y2 }, t: 0.5 });
  const walls = []; for (let i = 0; i <= 10; i++) walls.push(W(i * 13 + (i % 3), 0, i * 13 + (i % 3), 40)); [0, 17, 29, 40].forEach(y => walls.push(W(0, y, 131, y)));
  const lines = (dx, dy) => walls.flatMap(w => { const mx = (w.a.x + w.b.x) / 2, my = (w.a.y + w.b.y) / 2; return [[w.a.x - dx, w.a.y - dy, mx - dx, my - dy], [mx - dx, my - dy, w.b.x - dx, w.b.y - dy]]; }).concat(Array.from({ length: 4 }, (_, i) => [i * 7 - dx, 60 - dy, i * 7 - dx, 70 - dy]));
  const k = 1 / 9, levels = [{ n: 1, plan: { walls } }];
  const mk = (num, dx, dy, bg, res) => ({ number: num, scale: { ftPerPt: k }, bgLines: bg, grid: { xs: [1, 2], ys: [1], loose: [] }, _g: { m: [k, 0, 0, k, dx, dy - 9], residual: res, inliers: res > 6 ? 4 : 9 } });
  const S = [mk('P1', 10, 5, lines(10, 5), 43.75), mk('P2', 10, 5, lines(10, 5), 43.75), mk('M1', 20, 30, lines(20, 30).map((q, i) => i % 2 ? q : [q[0] + 3, q[1] + 2.5, q[2] + 3, q[3] + 2.5]).concat(Array.from({ length: 16 }, (_, i) => [i * 5, 90, i * 5, 99])), 43.75), mk('E1', 40, 2, null, 3)];
  const F = PR.alignPlan(S, levels, [1], () => 1, (g, gr, kk, s) => s._g);
  const at = n => F.get(S.find(s => s.number === n));
  ok(at('P1').by === 'walls' && Math.abs(at('P1').m[4] - 10) < 0.05 && Math.abs(at('P1').m[5] - 5) < 0.05, 'a P sheet lines up by its background walls (not the 9 ft-off grid)');
  ok(/corrected/.test(at('M1').by) && Math.abs(at('M1').m[5] - 30) < 0.05, 'an M sheet with a weak wall fit and the same misread grid → the grid corrected by the P sheets’ offset');
  ok(at('E1').by === 'grid' && at('E1').m[5] === -7, 'a good grid fit is used as is');
}
// 21. room outlines closed across gaps up to a wall thickness and through door gaps (a swing spans it); never a wall added
{ const PI = await import(PB + 'planimport.js'), PR = await import(PB + 'planreader.js');
  const W = (x1, y1, x2, y2, t = 0.5) => ({ a: { x: x1, y: y1 }, b: { x: x2, y: y2 }, t });
  const box = short => [W(0, 0, 20, 0), W(20, 0, 20, 15), W(20, 15, 0, 15), W(0, 15, 0, short)];   // the west wall stops short of the corner
  ok(PI.findRooms(box(0.6)).rooms.length === 0 && PI.findRooms(box(0.6), { bridge: true }).rooms.length === 1 && PI.bridgeGaps(box(0.6))[0].why === 'gap', 'a 0.6 ft gap (about a wall thickness) is closed → the room is found');
  ok(PI.bridgeGaps(box(3)).length === 0 && PI.findRooms(box(3), { bridge: true }).rooms.length === 0, 'a 3 ft gap with no door drawn stays open');
  const arc = { c: { x: 0, y: 0 }, r: 2.8, sweep: Math.PI / 2 };
  ok(PI.bridgeGaps(box(3), [arc]).map(b => b.why).join() === 'door' && PI.findRooms(box(3), { bridge: true, arcs: [arc] }).rooms.length === 1, 'a door gap (a swing hinged at the corner spanning it) is closed');
  const P = { walls: box(0.9).map(w => ({ ...w, t: 1 })), rooms: [], openings: [] };
  const r = PR.reroom(P, [{ named: true, name: 'Lobby', no: '101', at: { x: 10, y: 7 } }], [1, 0, 0, 1, 0, 0]);
  ok(r.before === 0 && r.after === 1 && r.gaps === 1 && r.thick === 1 && P.rooms[0].name === 'Lobby' && P.rooms[0].named && Math.abs(P.rooms[0].area - 300) < 6 && P.rooms[0].wherePt, 'rooms found again on the walls as they stand (gap up to the level’s wall thickness), name carried over');
  ok(P.walls.length === 4, 'no wall is added to close it');
}
// 22. casework from an interior elevation (drawn length only), a deck's planks + railing, stair tread lines
{ const CW = await import(PB + 'casework.js'), AT2 = await import(PB + 'autotakeoff.js');
  const k = 1 / 36, F = ft => ft / k, S = (x1, y1, x2, y2, w = 0.24) => ({ x1, y1, x2, y2, w, g: 0 });
  const fl = 600, x0 = 100, segs = [];
  const box = (a, b, y0, y1) => { segs.push(S(a, y0, b, y0), S(a, y1, b, y1), S(a, y0, a, y1), S(b, y0, b, y1)); };
  segs.push(S(x0 - 20, fl, x0 + F(14), fl));                                        // floor
  [0, 2, 4, 6, 8].forEach(i => box(x0 + F(i), x0 + F(i + 2), fl - F(34.5 / 12), fl - F(4 / 12)));   // base cabinets 10'
  segs.push(S(x0, fl - F(36 / 12), x0 + F(10), fl - F(36 / 12)), S(x0, fl - F(34.5 / 12), x0 + F(10), fl - F(34.5 / 12)));   // countertop edge
  [0, 3].forEach(i => box(x0 + F(i), x0 + F(i + 3), fl - F(8), fl - F(4.5)));      // uppers 6'
  box(x0 + F(7), x0 + F(10), fl - F(7.5), fl - F(4.5)); segs.push(S(x0 + F(7), fl - F(6), x0 + F(10), fl - F(6)));   // a window (glass divided across)
  const texts = [{ text: '1', x: 100, y: 700, cy: 700, w: 8, h: 14 }, { text: 'KITCHEN - SINK', x: 115, y: 700, cy: 700, w: 90, h: 9 }, { text: '1/2" = 1\'-0"', x: 115, y: 712, cy: 712, w: 50, h: 5 },
    { text: 'NOTE', x: 900, y: 100, cy: 100, w: 20, h: 5 }, { text: 'A', x: 910, y: 110, cy: 110, w: 5, h: 5 }];
  const sh = { number: 'A5.1', i: 8, W: 1200, H: 800, texts };
  const c = CW.readCasework(sh, { segs })[0];
  ok(c && c.counterLF === 10 && c.upperLF === 6 && c.scale, 'interior elevation: countertop 10 LF and uppers 6 LF as drawn (the window is not an upper)');
  ok(CW.readCasework({ ...sh, texts: texts.filter(t => !/=/.test(t.text)) }, { segs })[0].counterLF === null, 'no scale printed with the view → no number');
  // deck: plank lines 6" apart, 20' x 10', railing pair on three sides, the house wall heavy on the fourth
  const kp = 1 / 12, G = ft => ft / kp, ds = [];
  for (let i = 0; i <= 20; i++) ds.push(S(100, 100 + G(i * 0.5), 100 + G(20), 100 + G(i * 0.5)));
  [[0.3, 0.7]].forEach(([a, b]) => { ds.push(S(100, 100 - G(a), 100 + G(20), 100 - G(a)), S(100, 100 - G(b), 100 + G(20), 100 - G(b)));
    ds.push(S(100 - G(a), 100, 100 - G(a), 100 + G(10)), S(100 - G(b), 100, 100 - G(b), 100 + G(10)), S(100 + G(20) + G(a), 100, 100 + G(20) + G(a), 100 + G(10)), S(100 + G(20) + G(b), 100, 100 + G(20) + G(b), 100 + G(10))); });
  ds.push(S(80, 100 + G(11.5), 100 + G(22), 100 + G(11.5), 0.72));
  const dk = CW.readDecks([{ text: '(COMPOSITE DECKING)', x: 100 + G(8), y: 100 + G(5), cy: 100 + G(5), w: 30 }], { segs: ds }, kp)[0];
  ok(dk && Math.abs(dk.sf - 210) < 12 && dk.railLF >= 39 && dk.railLF <= 42, 'deck: area from the planks drawn, railing along the three open sides only (not the house side)');
  const st = []; for (let i = 0; i < 12; i++) st.push(S(500, 300 + G(i * 10 / 12), 500 + G(3), 300 + G(i * 10 / 12)));
  const sr = CW.readStairs({ segs: st }, kp);
  ok(sr.length === 1 && sr[0].risers === 12 && sr[0].treads === 11 && sr[0].widthFt === 3, 'stair: 12 tread lines 10" apart, 3\' wide → 12 risers / 11 treads');
  const L2 = AT2.siteLines({ sheets: [{ number: 'A2.1', texts: [{ text: 'CABLE RAILING' }] }], casework: [{ ...c, counted: true }, { title: 'BATH', num: '9', sheet: 'A5.1', counterLF: null, upperLF: null, why: 'no floor line found in this view' }],
    autoSite: { decks: [{ ...dk, sheet: 'A1.2', levelName: 'Deck level' }], stairs: [{ ...sr[0], sheet: 'A1.2', levelName: 'Ground', alsoOn: [] }] } });
  ok(L2.some(x => x.trade === 'casework' && x.unit === 'LF' && x.qty === 10) && L2.some(x => x.flag && /not counted/.test(x.flag)) && L2.some(x => /Cable Railing/.test(x.item || '')) && L2.some(x => x.item && /risers/.test(x.item) && x.qty === 12) && !L2.some(x => 'unitPrice' in x || 'price' in x), 'takeoff lines: LF / SF / EA as drawn, a view not measured is flagged, no prices');
}
// 16. 🎨 finish picker: options, plan prefill (🔵 finish key / 🟡 words), where a tap landed, saved finishes → Needs pricing (never priced)
{ const FP = await import(PB + 'finishpick.js');
  const ids = s => FP.FINISH_OPTIONS[s].map(o => o.id);
  ok(['paint', 'wallcovering', 'wallpaper', 'tile-wall', 'frp', 'panel', 'veneer', 'glass', 'protection'].every(i => ids('wall').includes(i)) && FP.optionOf('wall', 'paint').variants.join() === 'flat,eggshell,satin,semi-gloss,epoxy' && FP.optionOf('wall', 'wallcovering').variants.join() === 'Type I,Type II', 'wall options (paint sheens, vinyl Type I / II, tile wainscot …)');
  ok(['lvt', 'vct', 'sheet-vinyl', 'carpet', 'tile-floor', 'concrete', 'epoxy', 'rubber', 'wood', 'terrazzo'].every(i => ids('floor').includes(i)) && ids('base').join() === 'base-rubber,base-tile,base-wood' && ['act', 'gwb', 'exposed', 'specialty'].every(i => ids('ceiling').includes(i)), 'floor / base / ceiling options');
  ok(FP.optionOf('wall', 'tile-wall').height && !FP.optionOf('wall', 'paint').height, 'wall tile asks a wainscot height; paint does not');
  const rec = { finishLegend: [{ code: 'PT-1', label: 'PT-1 Paint, eggshell', desc: 'PAINT EGGSHELL', type: 'fin-paint', sheet: 'A600' }, { code: 'CPT-1', label: 'CPT-1 Carpet tile', desc: 'CARPET TILE', type: 'fin-carpet-tile', sheet: 'A600' }],
    trades: { paint: { items: [{ item: 'Wall paint — PT-1', rooms: ['Lounge 101'], finishCodes: ['PT-1'], ref: 'A600' }] }, flooring: { items: [{ item: 'Floor — CPT-1', rooms: ['Lounge 101'], finishCodes: ['CPT-1'] }, { item: 'Floor — sealed concrete', rooms: ['Mech 102'], ref: 'A101' }] }, ceilings: { items: [] } } };
  let pf = FP.prefillFor(rec, 'wall', 'LOUNGE 101'); ok(pf && pf.option === 'paint' && pf.variant === 'eggshell' && pf.conf === 'blue' && /PT-1/.test(pf.from), 'walls named by the finish key → 🔵 paint, eggshell');
  pf = FP.prefillFor(rec, 'floor', 'Lounge 101'); ok(pf && pf.option === 'carpet' && pf.variant === 'carpet tile' && pf.conf === 'blue', 'floor from the finish key → 🔵 carpet tile');
  pf = FP.prefillFor(rec, 'floor', 'Mech 102'); ok(pf && pf.option === 'concrete' && pf.variant === 'sealed' && pf.conf === 'yellow', 'floor from the finish words only → 🟡 sealed concrete');
  rec.trades.flooring.items.push({ item: 'Floor — PORC-1 · Porcelain Floor Tile', rooms: ['Bath'], finishCodes: ['PORC-1'] }); rec.finishLegend.push({ code: 'PORC-1', label: 'PORC-1 Porcelain floor tile', desc: 'PORCELAIN FLOOR TILE', mfr: 'American Olean', product: 'Stone Theory', type: 'fin-tile-floor' });
  ok(FP.prefillFor(rec, 'wall', 'Bath') === null && FP.prefillFor(rec, 'floor', 'Bath').brand === 'American Olean', 'a floor tile line never prefills the walls; the plans’ maker carries into the brand');
  ok(C.finishPricing([{ id: 'a', kind: 'finish', finish: { surface: 'floor', option: 'lvt', label: 'LVT', where: [], source: 'plans' }, target: { room: 'r' } }]).length === 0 && C.finishPricing([{ id: 'b', kind: 'finish', finish: { surface: 'floor', option: 'lvt', label: 'LVT', where: ['Floor & Decor'], source: 'plans' }, target: { room: 'r' } }]).length === 1, 'a finish confirmed as the plans say adds no line (the plans’ line covers it) unless staff add where to find it');
  ok(FP.prefillFor(rec, 'ceiling', 'Lounge 101') === null && FP.prefillFor(rec, 'wall', 'Office 999') === null, 'nothing on the plans → no prefill (staff picks)');
  ok(FP.optionFromType('fin-act', 'ACT 2X4 TEGULAR').variant === '2×4 tegular' && FP.optionFromType('fin-wallcovering', 'VINYL WALLCOVERING TYPE II').variant === 'Type II', 'grid / type read from the finish text');
  eq([FP.surfaceOfHit({ x: 0, y: 1, z: 0 }, 0.01, 'flooring'), FP.surfaceOfHit({ x: 0, y: -1, z: 0 }, 9, 'drywall'), FP.surfaceOfHit({ x: 1, y: 0, z: 0 }, 4, 'paint'), FP.surfaceOfHit({ x: 1, y: 0, z: 0 }, 0.2, 'trim')], ['floor', 'ceiling', 'wall', 'base'], 'the surface a tap hit');
  const P = { levels: [{ id: 'L1', name: 'First', elevation: 0, height: 10, rooms: [{ id: 'r1', name: 'Lounge 101', points: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 15 }, { x: 0, y: 15 }] }], walls: [{ id: 'w1', a: { x: 0, y: 0 }, b: { x: 20, y: 0 }, thickness: 0.5 }] },
    { id: 'L2', name: 'Second', elevation: 12, height: 10, rooms: [{ id: 'r2', name: 'Room 201', points: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 15 }, { x: 0, y: 15 }] }], walls: [] }] };
  let at = FP.locate(P, { x: 5, y: 4, z: 0.25 }, { x: 0, y: 0, z: 1 }); ok(at.level.id === 'L1' && at.room.id === 'r1' && at.wall.id === 'w1', 'a wall tap → its level, the room it faces and the wall');
  at = FP.locate(P, { x: 5, y: 12.01, z: 5 }); ok(at.level.id === 'L2' && at.room.id === 'r2' && !at.wall, 'a floor tap upstairs → the upper level’s room');
  ok(FP.finishText({ surface: 'wall', option: 'tile-wall', variant: 'porcelain' }) === 'Walls: Ceramic / porcelain tile — porcelain (height not set)', 'wall tile with no height says so — never guessed');
  ok(/✎ chosen by staff — Pat/.test(FP.pickerHtml({ surface: 'wall', option: 'wallpaper', prefill: { option: 'paint', label: 'PT-1', conf: 'blue', from: 'finish key PT-1' }, byName: 'Pat', where: [] })) && /🔵 named by the plans/.test(FP.pickerHtml({ surface: 'wall', option: 'paint', variant: 'eggshell', prefill: { option: 'paint', variant: 'eggshell', label: 'PT-1', conf: 'blue', from: 'x' }, where: [] })), 'the picker shows 🔵 when it matches the plans and ✎ chosen by staff when changed');
  ok(!/\$|price|cost/i.test(FP.pickerHtml({ surface: 'floor', option: 'lvt', where: [] }).replace(/no price is set here|Needs pricing/g, '')), 'no price anywhere on the picker');
  // server: a finish mark is cleaned, signed with the staff name, and lands in 🔎 Needs pricing with brand / where to find (no qty, no price)
  const DF = fakeDeps(); DF.staffNames = async emails => Object.fromEntries(emails.map(e => [e, 'Pat Manager'])); const PMN = Object.assign({}, PM, { name: 'Pat Manager' });
  await DF.kvPut(C.key('J20'), { v: 1, jobId: 'J20', trades: {}, needsPricing: [{ item: 'Carpet tile', trade: 'flooring', brand: 'Shaw', whereToFind: [], status: 'requested' }] }, '');
  const fm = { kind: 'finish', geom: { p: [1, 0, 1] }, target: { level: 'L1', levelName: 'First', room: 'r1', roomName: 'Lounge 101' }, finish: { surface: 'wall', option: 'tile-wall', label: 'Ceramic / porcelain tile', variant: 'porcelain', brand: 'Daltile', model: 'Volume 1.0', where: ['Floor & Decor'], prefill: { option: 'paint', label: 'PT-1', conf: 'blue', from: 'finish key PT-1' }, source: 'staff', price: 99 } };
  let q = await LIB.act(DF, PMN, { action: 'marks-save', jobId: 'J20', mark: fm });
  ok(q.ok && q.marks[0].kind === 'finish' && q.marks[0].layer === 'finishes' && q.marks[0].finish.option === 'tile-wall' && q.marks[0].finish.price === undefined && q.marks[0].byName === 'Pat Manager', 'a finish mark is kept (no price field), signed with the staff name');
  let rr = (await DF.kvGet(C.key('J20'))).value, np = rr.needsPricing.find(n => n.mark);
  ok(np && /^Walls finish — Ceramic \/ porcelain tile — porcelain — Lounge 101/.test(np.item) && np.brand === 'Daltile' && np.qty == null && np.chosenBy === 'Pat Manager' && np.whereToFind[0].name === 'Floor & Decor' && np.whereToFind[0].source === 'staff choice' && np.needsInfo === 'wainscot height not set', 'the chosen finish → a Needs pricing line: brand, where to find, chosen by staff, height Needs info, no qty');
  ok(rr.needsPricing.find(n => n.item === 'Carpet tile').status === 'requested' && !JSON.stringify(np).match(/price"?\s*:\s*\d/), 'the plans’ own lines are kept; no price is set');
  q = await LIB.act(DF, PMN, { action: 'marks-archive', jobId: 'J20', ids: [q.marks[0].id] });
  ok(!(await DF.kvGet(C.key('J20'))).value.needsPricing.some(n => n.mark), 'archiving the finish takes its line out of Needs pricing');
  ok(C.cleanMark({ kind: 'finish', finish: { surface: 'roof', option: 'x' }, target: { room: 'r1' } }, PM, 'now') === null && C.cleanMark({ kind: 'finish', finish: { surface: 'wall', option: 'paint' }, target: {} }, PM, 'now') === null, 'a finish needs a known surface and a room / wall');
  ok(C.cleanMark({ kind: 'finish', finish: { surface: 'floor', option: 'lvt' }, target: { room: 'r1' }, visibleToSubs: false }, PM, 'now').visibleToSubs === false, 'finishes stay internal unless shown to subs');
  const ui = fs.readFileSync(PB + 'marks3d.js', 'utf8') + fs.readFileSync(PB + 'finishpick.js', 'utf8'); ok(!/\balert\(|\bconfirm\(|\bprompt\(/.test(ui), 'no alert / confirm / prompt in the picker');
}
// 12. door swings drawn as polylines (cabin + dorm export arcs as short straight pieces) + a swing on a wall with no gap
{ const VP = await import(PB + 'vectorplan.js');
  const poly = (cx, cy, r, a0, a1, n) => { const out = []; for (let i = 0; i < n; i++) { const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n; out.push({ x1: cx + r * Math.cos(t0), y1: cy + r * Math.sin(t0), x2: cx + r * Math.cos(t1), y2: cy + r * Math.sin(t1), w: 0.5 }); } return out; };
  const segs = poly(100, 100, 27, 0, Math.PI / 2, 12).concat(poly(300, 100, 27, 0, Math.PI, 20), [{ x1: 0, y1: 0, x2: 500, y2: 0, w: 1 }], poly(400, 300, 9, 0, Math.PI / 2, 8));
  segs.reverse();   // order does not matter: pieces chain by their ends
  const pa = VP.polyArcs(segs, 1.2 * 9, 4.4 * 9);
  ok(pa.length === 1 && Math.abs(pa[0].r - 27) < 0.5 && Math.abs(Math.abs(pa[0].a1 - pa[0].a0) - Math.PI / 2) < 0.05 && pa[0].poly, 'polyline quarter arc → one 3 ft swing (half circle and a 1 ft arc are not swings)');
  const walls = [{ a: { x: 0, y: 0 }, b: { x: 20, y: 0 }, t: 0.5 }], ops = [];
  const arcs = [{ c: { x: 5, y: 0 }, r: 3, e1: { x: 8, y: 0 }, e2: { x: 5, y: 3 }, sweep: Math.PI / 2 }, { c: { x: 11, y: 0 }, r: 3, e1: { x: 14, y: 0 }, e2: { x: 11, y: 3 }, sweep: Math.PI / 2 }, { c: { x: 17, y: 0 }, r: 3, e1: { x: 14, y: 0 }, e2: { x: 17, y: 3 }, sweep: Math.PI / 2 }];
  const n = VP.swingDoors(walls, ops, arcs);
  ok(n === 2 && Math.abs(ops[0].c - 6.5) < 0.01 && Math.abs(ops[0].width - 3) < 0.01 && ops[0].hinge === 'left' && ops[0].swing && ops[0].fromSwing, 'a swing on a wall with no gap → a 3 ft door at the hinge');
  ok(ops[1].pair && Math.abs(ops[1].width - 6) < 0.01 && Math.abs(ops[1].c - 14) < 0.01, 'two leaves meeting → one pair door');
  const ops2 = [{ wall: 0, c: 6.5, width: 3.4, ink: 0 }]; VP.swingDoors(walls, ops2, arcs.slice(0, 1)); ok(ops2.length === 1, 'no second door where a gap already is');
}
// 13. a section's "CEILING HEIGHT" dimension (cabin A3.1: 9'-6 3/4") → the lowest level's ceiling
{ const PR = await import(PB + 'planreader.js');
  const T = (text, x, y) => ({ text, x, y, h: 8 });
  const sc = PR.sectionCeiling([{ number: 'A3.1', texts: [T('CEILING HEIGHT', 800, 1371), T(`9'-6 3/4"`, 789, 1354), T('T.O. STONE', 418, 1369)] }]);
  ok(sc && Math.abs(sc.h - 9.5625) < 1e-6 && sc.level === 1 && sc.sheet === 'A3.1', 'section ceiling height read (9.5625 ft, first floor)');
  ok(PR.sectionCeiling([{ number: 'A3.1', texts: [T('CEILING HEIGHT', 800, 1371), T(`9'-6 3/4"`, 789, 1354)] }, { number: 'A3.2', texts: [T('CEILING HEIGHT', 80, 100), T(`8'-0"`, 80, 90)] }]) === null, 'two different section ceilings → none (a question, not a guess)');
}
// 15. PDF layers (OCGs): strokes carry their layer; walls from the architect's wall layer on another sheet; doubtful plan lines
{ const PV = await import(PB + 'pdfvector.js'), PR = await import(PB + 'planreader.js');
  const OPS = { save: 1, restore: 2, transform: 3, constructPath: 4, moveTo: 5, lineTo: 6, stroke: 7, beginMarkedContent: 8, beginMarkedContentProps: 9, endMarkedContent: 10, setLineWidth: 11 };
  const path = (x1, y1, x2, y2) => [[OPS.constructPath, [[OPS.moveTo, OPS.lineTo], [x1, y1, x2, y2]]], [OPS.stroke, null]];
  const ops = [[OPS.beginMarkedContentProps, ['OC', { type: 'OCG', id: '12R' }]], ...path(0, 0, 100, 0), [OPS.endMarkedContent, null], ...path(0, 10, 100, 10),
    [OPS.beginMarkedContentProps, ['OC', { type: 'OCG', id: '13R' }]], [OPS.beginMarkedContent, ['Span']], ...path(0, 20, 100, 20), [OPS.endMarkedContent, null], [OPS.endMarkedContent, null]];
  const g = PV.geometryFromOps(ops.map(o => o[0]), ops.map(o => o[1]), OPS, [1, 0, 0, 1, 0, 0], { layerNames: { '12R': '26.001 - 1ST FLOOR PLAN|A-WALL', '13R': 'A-ANNO-NOTE' } });
  eq(g.segs.map(q => q.ly || null), ['26.001 - 1ST FLOOR PLAN|A-WALL', null, 'A-ANNO-NOTE'], 'each stroke carries its PDF layer (nested marked content inherits it)');
  eq(PR.layerBase('26.001 - 1ST FLOOR PLAN|A-WALL'), 'A-WALL', 'an xref background layer name → its base layer');
  const info = PR.pdfLayerInfo(g, 1 / 9); ok(info && info.wallSegs === 1 && info.walls.length === 1 && info.counts['A-ANNO-NOTE'] === 1, 'layer counts + the wall-layer lines');
  ok(PR.pdfLayerInfo({ segs: [{ x1: 0, y1: 0, x2: 9, y2: 0 }] }, 1) === null, 'a set with no layers → null (line weight is used)');
  // a level's walls vs. a layer plan shifted by (−63.25, −4.5) ft: found back by the walls; plan lines nothing backs are doubtful
  const W = (x1, y1, x2, y2) => ({ a: { x: x1, y: y1 }, b: { x: x2, y: y2 }, t: 0.5 });
  const base = [W(0, 0, 60, 0), W(0, 30, 60, 30), W(0, 0, 0, 30), W(60, 0, 60, 30), W(20, 0, 20, 30), W(40, 0, 40, 30), W(0, 15, 60, 15), W(10, 0, 10, 15), W(20, 22, 60, 22), W(5, 40, 5, 70)];
  const k = 1 / 9, lay = base.slice(0, 9).map(w => ({ a: { x: w.a.x + 63.25, y: w.a.y + 4.5 }, b: { x: w.b.x + 63.25, y: w.b.y + 4.5 }, t: 0.5 }));
  const al = PR.alignByWalls(base, lay, k); ok(al && Math.abs(al.dx + 63.25) < 0.05 && Math.abs(al.dy + 4.5) < 0.05 && al.score >= 0.9, 'layer plan lined up by its walls (dx −63.25, dy −4.5)');
  ok(PR.backedBy(base[0], lay.map(w => ({ a: { x: w.a.x - 63.25, y: w.a.y - 4.5 }, b: { x: w.b.x - 63.25, y: w.b.y - 4.5 }, t: 0.5 }))) && !PR.backedBy(base[9], lay.map(w => ({ a: { x: w.a.x - 63.25, y: w.a.y - 4.5 }, b: { x: w.b.x - 63.25, y: w.b.y - 4.5 } }))), 'a backed wall is solid; a stray plan line is doubtful');
  ok(PR.alignByWalls(base, [W(0, 0, 1, 0)], k) === null, 'too few walls to line up → null');
  { const ob = PR.extentOf(base.slice(0, 8), 10); ok(PR.inExtent({ x: 65, y: 35 }, ob) && !PR.inExtent({ x: 120, y: 15 }, ob) && PR.extentOf([], 1) === null, 'the plan extent that layer walls must fall in (a border line 60 ft off is dropped)'); }
  const rec = AT.buildRecord({ levels: [{ name: 'First floor', sheet: 'A100', plan: { walls: [], openings: [], rooms: [], wallsFrom: 'P101 — the architect’s wall layer (A-WALL / I-WALL)' }, wallCheck: { from: 'P101', walls: 99, planWalls: 180, doubtful: 80 }, height: 10 }],
    sheets: [{ number: 'P101', title: 'PLUMBING', pdfLayers: { '26.001 - 1ST FLOOR PLAN|A-WALL': 900, 'P-SANR-FIXT': 40 }, ocWalls: [[0, 0, 1, 1]] }], spec: { rooms: [], doors: [], windows: [], notes: {} }, layers: {}, questions: [], cantRead: [] }, { jobId: 'L1' }, AT.DEFAULT_RULES || {}, {});
  ok(rec.pdfLayers && rec.pdfLayers.sheets[0].layers[0].name === 'A-WALL' && /A-WALL/.test(rec.pdfLayers.levels[0].wallsFrom), 'the record carries the PDF layers report');
  { const DL = fakeDeps(); const sv = await LIB.act(DL, PM, { action: 'save', jobId: 'J30', record: Object.assign({}, rec, { pdfLayers: Object.assign({}, rec.pdfLayers, { total: 217 }) }) }); const g = await LIB.act(DL, EST, { action: 'get', jobId: 'J30' });
    ok(sv.ok && g.record.pdfLayers && g.record.pdfLayers.total === 217 && g.record.pdfLayers.sheets[0].layers[0].name === 'A-WALL' && g.record.pdfLayers.levels[0].check.doubtful === 80, 'the saved run keeps the PDF layers report'); }
  ok(/function layersHtml/.test(fs.readFileSync(ROOT + '/autotakeoff-ui.js', 'utf8')) && /📑 PDF layers/.test(fs.readFileSync(ROOT + '/autotakeoff-ui.js', 'utf8')), 'the ⚡ panel has a 📑 PDF layers tab');
}
// 11. ✏️ markup page: repair photos (own staff-only key, "mkp:" ref) + the page's pure undo / redo log (marks3d.js)
{ const PX = 'data:image/jpeg;base64,' + Buffer.from('fakejpeg').toString('base64');
  let q = await LIB.act(D1, MKT, { action: 'marks-photo-save', jobId: 'J1', data: PX }); ok(!q.ok, 'marketing cannot add a repair photo');
  q = await LIB.act(D1, PM, { action: 'marks-photo-save', jobId: 'J1', data: 'data:text/html;base64,PHNjcmlwdD4=' }); ok(!q.ok, 'only images are kept as photos');
  q = await LIB.act(D1, PM, { action: 'marks-photo-save', jobId: 'J1', markId: 'mk_1', data: PX }); ok(q.ok && /^mkp:p[0-9a-z]+$/.test(q.ref), 'photo saved → mkp: ref');
  const ref = q.ref; ok(C.isInternalKey(C.keyMarks('J1') + '__photo_' + ref.slice(4)), 'the photo key is staff-only');
  q = await LIB.act(D1, PM, { action: 'marks-photo-get', jobId: 'J1', ref }); ok(q.ok && q.data === PX, 'photo reads back');
  q = await LIB.act(D1, PM, { action: 'marks-photo-get', jobId: 'J1', ref: 'mkp:../x' }); ok(!q.ok, 'a bad photo ref is refused');
  const m = C.cleanMark({ kind: 'repair', repair: { type: 'Leak', severity: 'high', photos: [ref, 'mkp:bad ref', 'javascript:x'] } }, PM, '2026-12-11T00:00:00Z');
  eq(m.repair.photos, [ref], 'cleanMark keeps the mkp: photo, drops the rest');
  const sub = C.subModelView({ levels: [{ id: 'L1', walls: [] }] }, null, [Object.assign({}, m, { visibleToSubs: true })]);
  ok(!JSON.stringify(sub).includes('mkp:') && !JSON.stringify(sub).includes('severity'), 'subs never get repair photos or severity');
  const src = fs.readFileSync(PB + 'marks3d.js', 'utf8').replace("import * as THREE from 'three';", 'const THREE = {};').replace("from './finishpick.js'", 'from ' + JSON.stringify(PB + 'finishpick.js'));
  const tmp = path.join(fs.mkdtempSync(path.join((await import('os')).tmpdir(), 'mk3d-')), 'marks3d.mjs'); fs.writeFileSync(tmp, src);
  const MK = await import(tmp);
  const H = new MK.MarkHistory(), a1 = { id: 'a', kind: 'note', text: '1' }, a2 = Object.assign({}, a1, { text: '2' });
  H.push([{ id: 'a', before: null, after: a1 }]); H.push([{ id: 'a', before: a1, after: a2 }]);
  let s1 = H.undo(); eq(MK.stepCalls(s1), { save: [a1], restore: [], archive: [] }, 'undo an edit → save the old version');
  s1 = H.undo(); eq(MK.stepCalls(s1), { save: [], restore: [], archive: ['a'] }, 'undo a create → archive (never purge)');
  s1 = H.redo(); eq(MK.stepCalls(s1), { save: [], restore: [a1], archive: [] }, 'redo a create → restore from the archive');
  ok(H.canRedo && H.canUndo, 'undo + redo both open'); H.push([{ id: 'b', before: null, after: a1 }]); ok(!H.canRedo, 'a new change clears redo');
  eq(MK.boxNumbers({ w: 4, d: 2, h: 3 }), { sf: 8, cf: 24, faces: 36, lf: 12 }, 'object box numbers');
  ok(!/\balert\(|\bconfirm\(|\bprompt\(/.test(src + fs.readFileSync(ROOT + '/planbuilder/autotakeoff.html', 'utf8') + fs.readFileSync(ROOT + '/subportal/model3d.html', 'utf8')), 'no alert / confirm / prompt on the markup or sub 3D pages');
  const sp = fs.readFileSync(ROOT + '/subportal/model3d.html', 'utf8'); ok(sp.includes("action: 'shared-model3d'") && sp.includes('readOnly: true') && sp.includes('subView: true') && sp.includes('bid from the plans and specs'), 'sub page: shared-model3d only, view only, the reference notice');
  ok(fs.readFileSync(ROOT + '/planbuilder/index.html', 'utf8').includes("location.replace('autotakeoff.html'"), '?autotakeoff=<job> opens the markup page');
}
// target estimate
const D2 = fakeDeps(); const recP = JSON.parse(JSON.stringify(priced));
await LIB.act(D2, PM, { action: 'save', jobId: 'J3', record: recP });
r = await LIB.act(D2, EST, { action: 'estimate3d', jobId: 'J3' });
const tot = r.estimate && r.estimate.total;
r = await LIB.act(D2, PM, { action: 'target-approve', jobId: 'J3' }); ok(!r.ok, 'a PM cannot approve a target');
r = await LIB.act(D2, EST, { action: 'target-approve', jobId: 'J3', total: tot });
if (tot > 0) { ok(r.ok, 'estimator approves a tentative target'); const v = await LIB.autotakeoffFor('J3', D2); ok(C.targetOk(v.record.targetEstimate) && v.record.targetEstimate.source === '3d', 'targetEstimate exposed via autotakeoffFor'); await LIB.act(D2, EST, { action: 'target-supersede', jobId: 'J3', why: 'estimate adopted' }); const v2 = await LIB.autotakeoffFor('J3', D2); ok(!C.targetOk(v2.record.targetEstimate) && v2.record.targetEstimate.superseded, 'superseded when the real estimate is adopted'); }
else ok(!r.ok, 'no priced total → no target');
// sandbox ownership
const sb = C.sandboxId(PM.email);
r = await LIB.act(D1, EST, { action: 'get', jobId: sb }); ok(!r.ok, 'another person\'s sandbox is refused');
r = await LIB.act(D1, PM, { action: 'get', jobId: sb }); ok(r.ok, 'my own sandbox opens');

// ---------------------------------------------------------------- 6. auto-run policy
const role = l => l.bidRole;
ok(!C.autoRunWanted({ bidRole: 'prime' }, role).run && C.autoRunWanted({ bidRole: 'prime', priority: 8 }, role).first, 'prime alone → no auto run; at Priority 8–10 it goes first (AUTOP8, owner 12/22)');
ok(C.autoRunWanted({ bidRole: 'sub', priority: 8 }, role).run, 'priority 8 sub → runs');
ok(!C.autoRunWanted({ bidRole: 'sub', priority: 7 }, role).run, 'priority 7 sub → no auto run');
const D3 = fakeDeps();
let q = await LIB.onPlansArrived(D3, { jobId: 'P7', planFiles: ['f'], source: 'test', lead: { id: 'P7', bidRole: 'sub', priority: 7 } }, { roleFn: role });
ok(!(q && q.queued), 'priority 7: not queued');
r = await LIB.act(D3, PM, { action: 'save', jobId: 'P7', record: recSave }); ok(r.ok, '…but the manual run works');
q = await LIB.onPlansArrived(D3, { jobId: 'P8', planFiles: ['f'], source: 'test', lead: { id: 'P8', bidRole: 'sub', priority: 8 } }, { roleFn: role }); ok(q && q.queued, 'priority 8: queued');
q = await LIB.onBidJob(D3, { id: 'B1', crmLeadId: 'PR1', bidRole: 'prime', files: [{ name: 'set.pdf', id: 'p1' }] }, 'post', { roleFn: () => 'prime', lead: { id: 'PR1', bidRole: 'prime' } }); ok(!(q && q.queued), 'prime posted with plans, no priority → not queued');
q = await LIB.onPlansArrived(D3, { jobId: 'PR1', planFiles: ['p1'], source: 'test', lead: { id: 'PR1', bidRole: 'prime', priority: 8 } }, { roleFn: role }); ok(q && q.queued, 'a prime bid at Priority 8 → queued');
const queue = (await D3.kvGet(C.QUEUE_KEY)).value.list; ok(C.nextQueued(queue, '2026-01-01T00:00:00Z').jobId === 'PR1', 'prime first in the queue');
q = await LIB.onBidJob(D3, { id: 'B2', crmLeadId: 'SB1', bidRole: 'sub', files: [{ name: 'set.pdf', id: 'p2' }] }, 'post', { roleFn: () => 'sub', lead: { id: 'SB1', bidRole: 'sub', priority: 3 } }); ok(!(q && q.queued), 'a sub is not forced by the bid-portal hook');

// ---------------------------------------------------------------- 7. supplier + sub gates, allow-list walk
const SUP = { email: 's@sup.test', isSupplier: true, isSub: true, approved: true, profile: { id: 'sup1', email: 's@sup.test' } };
const SUBA = { email: 'a@sub.test', isSub: true, approved: true, profile: { id: 'subA', email: 'a@sub.test' } }, SUBB = { email: 'b@sub.test', isSub: true, approved: true, profile: { id: 'subB', email: 'b@sub.test' } };
const CUST = { email: 'c@cust.test', customer: true };
r = await LIB.supplierTakeoff(D1, SUBA, 'J1', true); ok(!r.ok, 'a sub is refused the takeoff');
r = await LIB.supplierTakeoff(D1, CUST, 'J1', true); ok(!r.ok, 'a customer is refused the takeoff');
r = await LIB.supplierTakeoff(D1, SUP, 'J1', true); ok(!r.ok, 'supplier, not shared → refused');
r = await LIB.act(D1, EST, { action: 'share-suppliers', jobId: 'J1', trade: 'flooring' }); ok(r.ok, 'share the approved list with suppliers');
const tk = await LIB.supplierTakeoff(D1, SUP, 'J1', false);
ok(tk.ok && tk.notice === C.SUPPLIER_NOTICE && /do your own takeoff/.test(tk.notice) && tk.download.allowed === false, 'supplier sees it + the notice; download needs the tick');
ok((await LIB.supplierTakeoff(D1, SUP, 'J1', true)).download.allowed === true, 'ticked → download allowed');
const MONEY = /price|cost|amount|total|labor|rate|margin|markup|unitPrice|estimate|target|bid|offer|confidence|method|alt|approved|sig|secret/i;
function walk(o, where, bad = []) { if (o && typeof o === 'object') Object.keys(o).forEach(k => { if (MONEY.test(k) && !/^(notice|ack|ackRequired)$/.test(k)) bad.push(where + '.' + k); walk(o[k], where + '.' + k, bad); }); return bad; }
eq(walk(tk, 'supplier'), [], 'supplier payload: no money / internal keys');
r = await LIB.act(D1, EST, { action: 'unshare-suppliers', jobId: 'J1', trade: 'flooring' }); ok(!(await LIB.supplierTakeoff(D1, SUP, 'J1', true)).ok, 'revoked → refused');
// sub 3D
await LIB.act(D1, PM, { action: 'model-save', jobId: 'J1', project: { id: 'P', name: 'X', levels: [{ id: 'L1', name: 'First', walls: [{ id: 'w', a: { x: 0, y: 0 }, b: { x: 1, y: 0 }, cost: 99, price: 5 }], openings: [], rooms: [{ id: 'r', name: 'Office', points: sq(0, 0, 1, 1), estimate: 7 }] }], estimate: { total: 1 } }, model3d: { levels: 1 } });
r = await LIB.subModel(D1, SUBA, 'J1', true); ok(!r.ok, 'default off → refused');
await LIB.act(D1, EST, { action: 'share-subs3d', jobId: 'J1', mode: 'selected', add: [{ email: 'a@sub.test', id: 'subA' }] });
r = await LIB.subModel(D1, SUBA, 'J1', true); ok(r.ok && r.note === C.SUB_NOTE, 'sub A allowed + the note');
ok(!(await LIB.subModel(D1, SUBB, 'J1', true)).ok, 'sub B refused');
eq(walk(r, 'sub3d').filter(k => !/\.note$/.test(k)), [], 'sub 3D payload: no money / internal keys');
await LIB.act(D1, EST, { action: 'share-subs3d', jobId: 'J1', mode: 'all' });
ok((await LIB.subModel(D1, SUBB, 'J1', true)).ok && !(await LIB.subModel(D1, SUBB, 'J1', false)).ok, 'all subs bidding: bidding allowed, not invited refused');
ok(!(await LIB.subModel(D1, SUP, 'J1', true)).ok, 'a supplier is not shown the sub 3D');
await LIB.act(D1, EST, { action: 'share-subs3d', jobId: 'J1', mode: 'selected', revoke: [{ email: 'a@sub.test', id: 'subA' }] });
ok(!(await LIB.subModel(D1, SUBA, 'J1', true)).ok, 'revoke works');
// the subportal endpoint itself (allow-list walk over what it returns)
const SP = require(ROOT + '/netlify/functions/subportal.js')._atGate;
await LIB.act(D1, EST, { action: 'share-suppliers', jobId: 'J1', trade: 'flooring' });
await LIB.act(D1, EST, { action: 'share-subs3d', jobId: 'J1', mode: 'all' });
const scope = { jobs: { B9: { data: { crmLeadId: 'J1' } } }, invites: [{ job_id: 'B9' }], myBids: [] };
const e1 = await SP.atShared(SUP, { jobId: 'B9', ack: true }, 'shared-takeoff', { scope, deps: D1 }); eq(walk(e1, 'shared-takeoff'), [], 'subportal shared-takeoff: allow-listed');
const e2 = await SP.atShared(SUBA, { jobId: 'B9' }, 'shared-model3d', { scope, deps: D1 }); eq(walk(e2, 'shared-model3d').filter(k => !/\.note$/.test(k)), [], 'subportal shared-model3d: allow-listed');
{ const pr = await SP.atShared(SUBA, { jobId: 'B9', probe: true }, 'shared-model3d', { scope, deps: D1 }); eq(pr, { ok: true, shared: true }, 'the bid app’s 3D probe answers yes without the model'); }
{ const app = fs.readFileSync(ROOT + '/subportal-app/src/App.jsx', 'utf8'); ok(app.includes("api('shared-model3d', { jobId: job.id, probe: true })") && app.includes("'model3d.html?job='"), 'the bid app shows 🧊 3D model only after the probe says shared'); }
let threw = 0; try { await SP.atShared(SUBA, { jobId: 'B9' }, 'shared-takeoff', { scope, deps: D1 }); } catch (e) { threw = e.status; } ok(threw === 403, 'a sub asking for the takeoff → 403');
threw = 0; try { await SP.atShared(SUBA, { jobId: 'NOPE' }, 'shared-model3d', { scope, deps: D1 }); } catch (e) { threw = e.status; } ok(threw === 404, 'a job not visible → 404');
ok(JSON.stringify(e1).indexOf('"offer') < 0 && JSON.stringify(e2).indexOf('"offer') < 0, 'my endpoints never return an offer amount');
// the portals' gc_kv reads never ask for internal keys
const realFetch = globalThis.fetch; let asked = '';
globalThis.fetch = async (u) => { asked = String(u); return { ok: true, json: async () => [] }; };
process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'https://example.invalid'; process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'x';
for (const f of ['portal.js', 'subportal.js']) { asked = ''; try { await require(ROOT + '/netlify/functions/' + f)._atGate.kvRead(['projects', 'gc_autotakeoff_J1', 'gc_model_marks_J1', 'gc_pb_gaps']); } catch (e) {} ok(asked.indexOf('gc_autotakeoff') < 0 && asked.indexOf('gc_model_marks') < 0 && asked.indexOf('gc_pb_gaps') < 0, f + ' kvRead never reads internal keys'); }
globalThis.fetch = realFetch;

// ---------------------------------------------------------------- 9. round 2: registration, not placed, room tags → schedule
{
  const PR = await import(PB + 'planreader.js'), VP = await import(PB + 'vectorplan.js');
  // a grid line drawn as many short dashes (no dash pattern) is still a grid line
  const segs = []; for (let y = 60; y < 600; y += 12) segs.push({ x1: 100, y1: y, x2: 100, y2: y + 8, w: 0.24 });
  for (let x = 60; x < 600; x += 12) segs.push({ x1: x, y1: 700, x2: x + 8, y2: 700, w: 0.24 });
  for (let y = 60; y < 600; y += 12) segs.push({ x1: 300, y1: y, x2: 300, y2: y + 8, w: 0.24 });
  for (let x = 60; x < 600; x += 12) segs.push({ x1: x, y1: 500, x2: x + 8, y2: 500, w: 0.24 });
  const geom = { segs, circles: [{ cx: 100, cy: 30, r: 18 }, { cx: 300, cy: 30, r: 18 }, { cx: 630, cy: 700, r: 18 }, { cx: 630, cy: 500, r: 18 }] };
  const texts = [{ text: '1', x: 97, y: 26, cx: 100, cy: 30, h: 19 }, { text: '2', x: 297, y: 26, cx: 300, cy: 30, h: 19 }, { text: 'A', x: 627, y: 696, cx: 630, cy: 700, h: 19 }, { text: 'B', x: 627, y: 496, cx: 630, cy: 500, h: 19 }];
  const g = VP.findGrid(geom, texts);
  eq([g.xs.map(x => x.label + '@' + Math.round(x.x)).join(' '), g.ys.map(y => y.label + '@' + Math.round(y.y)).join(' ')], ['1@100 2@300', 'B@500 A@700'], 'dashed grid lines found (two views can line up by labels)');
  // the footprint parks strays: a wall far outside is "not placed", not drawn floating
  const W = (ax, ay, bx, by) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, t: 0.5 });
  const P = { walls: [W(0, 0, 100, 0), W(100, 0, 100, 40), W(100, 40, 0, 40), W(0, 40, 0, 0), W(50, 0, 50, 40), W(0, 20, 100, 20), W(25, 0, 25, 40), W(75, 0, 75, 40), W(400, 300, 404, 300)], openings: [{ wall: 8, c: 2, width: 1 }, { wall: 4, c: 10, width: 3 }], rooms: [{ c: { x: 10, y: 10 }, points: [] }, { c: { x: 410, y: 300 }, points: [] }], columns: [{ x: 500, y: 500 }] };
  const fp = PR.footprintOf([P]); const parked = PR.parkOutside(P, fp, 'A100');
  ok(P.walls.length === 8 && parked.some(x => x.type === 'wall' && x.sheet === 'A100') && P.openings.length === 1 && P.openings[0].wall === 4 && P.rooms.length === 1 && !P.columns.length, 'outside the footprint → parked as not placed (openings re-indexed)');
  const H = { walls: [W(0, 0, 10, 0), W(0, 0, 0, 10), W(10, 0, 10, 10), W(0, 10, 10, 10), W(0, 5, 10, 5), W(5, 0, 5, 10), W(1, 1, 9, 9), W(1, 9, 9, 1), W(3, 1, 9, 7), W(1, 3, 7, 9), W(1, 7, 7, 1), W(3, 9, 9, 3), ...Array.from({ length: 30 }, (_, i) => W(20 + i, 0, 20 + i, 10))], openings: [] };
  ok(PR.dropHatch(H, 'A100').length >= 4 && H.walls.every(w => Math.abs(Math.sin(2 * Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x))) < 0.1), 'crossing diagonal hatch lines are not walls');
  // room tag numbers → the schedule row (by number), then the wall finish SF from the side lengths × height (🟡)
  const room = { points: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 10 }, { x: 0, y: 10 }], name: 'Ac', named: true };
  const L = { n: 1, name: 'First floor', height: 9, heightSrc: 'sections', sheet: { number: 'A100', m: [1, 0, 0, 1, 0, 0], texts: [{ text: 'RESTROOM', x: 6, y: 4, cx: 10, cy: 4 }, { text: '105', x: 9, y: 5, cx: 10, cy: 5 }, { text: '106', x: 15, y: 5, cx: 16, cy: 5 }], scale: { ftPerPt: 1 } }, plan: { walls: [], openings: [], rooms: [room] } };
  const st = PR.matchRooms([L], [{ no: '105', name: 'RESTROOM' }, { no: '106', name: 'CORRIDOR' }]);
  ok(st.byNumber === 1 && room.name === 'Restroom' && room.no === '105' && room.nameSrc === 'schedule', 'plan room tag 105 → schedule row 105 RESTROOM (the misread name is replaced); a bare 106 with no name beside it (a door mark) is not a room tag');
  const set = { levels: [{ n: 1, name: 'First floor', height: 9, plan: L.plan }], sheets: [{ number: 'I600', commercial: { doors: [], rooms: [{ no: '105', name: 'RESTROOM', wallN: 'WT-1', wallS: 'PT-1', wallE: 'WT-1', wallW: 'WT-1; PT-1' }], finishKey: [{ code: 'WT-1', desc: 'Ceramic wall tile' }, { code: 'PT-1', desc: 'Paint' }], schedules: [], remarks: {} } }] };
  const sl = CM.sideLengths(set);
  eq([sl.length, sl[0] && sl[0].len.wallN, sl[0] && sl[0].len.wallE, sl[0] && sl[0].H], [1, 20, 10, 9], 'side lengths N 20 / E 10, height 9');
  const T2 = {}; CM.applyCommercial(T2, set, []);
  const wt = Object.values(T2).flatMap(t => t.items).find(i => /Wall finish/.test(i.item) && (i.finishCodes || []).includes('WT-1'));
  ok(wt && wt.qty == null && wt.alt && wt.alt[0].qty === (20 + 10) * 9, 'wall tile: N + E measured (270 SF), the W side names tile + paint → blank with the measured part as the alternate');
}

// ---------------------------------------------------------------- 10. MEP schedules → tags counted on the plans → placed
{
  const sch = [{ x: 100, y: 80, text: 'POWER VENTILATOR SCHEDULE' }, { x: 100, y: 110, text: 'TAG' }, { x: 160, y: 104, text: 'MANUFACTURER' }, { x: 165, y: 114, text: '& MODEL NO.' }, { x: 300, y: 110, text: 'CFM' },
    { x: 160, y: 136, text: 'COOK' }, { x: 100, y: 140, text: 'EF-1' }, { x: 300, y: 140, text: '100' }, { x: 160, y: 144, text: 'GCVF-180' },
    { x: 160, y: 166, text: 'COOK' }, { x: 100, y: 170, text: 'EF-2' }, { x: 300, y: 170, text: '80' }, { x: 160, y: 174, text: 'GCVF-100' }];
  const c = CM.readCommercial(sch), e = c.schedules[0] && c.schedules[0].entries;
  eq(e && e.map(x => [x.tag, x.mfr]), [['EF-1', 'COOK GCVF-180'], ['EF-2', 'COOK GCVF-100']], 'a wrapped schedule row (maker above the tag, model below) is one entry');
  const plan = (n, lv, tags) => ({ number: n, disc: 'M', kind: 'mep', level: lv, m: [1, 0, 0, 1, 0, 0], texts: tags.map(([t, x, y]) => ({ text: t, x, y, cx: x, cy: y })) });
  const set = { sheets: [{ number: 'M601', disc: 'M', kind: 'schedule', commercial: c, texts: sch }, plan('M101', 1, [['EF-1', 10, 10], ['EF-1', 30, 10], ['EF-2', 50, 10]]), plan('M201', 1, [['EF-1', 10, 10]]), plan('M102', 2, [['EF-1', 12, 12]])], layers: {}, levels: [] };
  const ct = CM.tagCount(set, 'EF-1', ['M']);
  ok(ct && ct.n === 3 && ct.at.length === 3, 'EF-1: floor 1 counts the sheet showing it most (2, not 2 + 1), floor 2 adds 1 → 3');
  ok(CM.tagCount(set, 'A', ['M']) === null, 'a single-letter tag is never counted');
  const { trades } = CM.commercialTrades(set, []);
  const ef1 = trades.hvac.items.find(i => i.tag === 'EF-1');
  ok(ef1 && ef1.qty === 3 && ef1.confidence === 'blue' && ef1.brand === 'COOK GCVF-180', 'EF-1: 3 EA 🔵 from the plan tags, maker from the schedule');
  CM.placeTagged(set, trades);
  ok(set.layers.M && set.layers.M.items.filter(i => i.tag === 'EF-1').length === 3, 'each counted tag is placed in the 3D (M layer) where it is printed');
}

// ---------------------------------------------------------------- 9. PBSHELL: the shell's numbers, the build sequence, the price gate
{
  const SH = await import(PB + 'pbshell-core.js');
  const drawnL = ['framing', 'drywall', 'flooring', 'doors', 'windows', 'roofing', 'concrete'];
  const staff = SH.systemsOf(priced, drawnL, { prices: true }), noP = SH.systemsOf(priced, drawnL, { prices: false });
  const fin = staff.find(r => r.id === 'finishes');
  ok(fin && fin.amount > 0 && fin.materials.some(m => m.unitPrice === 3.1), 'staff: a system carries $ only from a priced line (Rate Book LVP)');
  ok(staff.filter(r => r.id !== 'finishes').every(r => r.amount == null), 'no price source → the system amount is blank (Needs pricing), never made up');
  ok(noP.every(r => r.amount == null && r.materials.every(m => m.unitPrice == null && m.amount == null && !m.priceSource)), 'without the price role no $ (or unit price) reaches the shell');
  const tot = SH.totalOf(priced, staff, { prices: true });
  ok(tot.amount === fin.amount && tot.source === 'Priced lines only' && tot.needPricing > 0, 'TOTAL = the priced lines only, with how many still need pricing');
  ok(SH.totalOf(Object.assign({}, priced, { targetEstimate: { total: 12345, approvedBy: 'est@x', gate: 2 } }), staff, { prices: true }).amount === 12345 && SH.totalOf(Object.assign({}, priced, { targetEstimate: { total: 12345, approvedBy: 'est@x' } }), staff, { prices: true }).amount !== 12345, 'TOTAL = the approved tentative target when there is one');
  ok(SH.totalOf(priced, staff, { prices: false }).amount === null, 'TOTAL hidden without the role');
  const tiles = SH.keyTiles(rec), tid = tiles.map(t => t.id);
  ok(!tid.includes('cy') && !tid.includes('tn'), 'no concrete CY / steel TN tile when the takeoff has none (blank, not guessed)');
  ok(tiles.every(t => t.value != null && isFinite(t.value)), 'every tile is a quantity from the takeoff');
  const ph = SH.phasesOf([]); ok(ph.length === 16 && ph[0].name === 'Site Prep' && ph[15].name === 'Site + Landscape', 'no CRM schedule → the 16 standard phases');
  const sch = [{ title: 'Excavation + layout', date: '2027-01-04' }, { title: 'Footings pour', date: '2027-01-11' }, { title: 'Framing', date: '2027-02-01' }, { title: 'Roofing', date: '2027-03-01' }, { title: 'Drywall hang + finish', date: '2027-04-01' }, { title: 'Paint + flooring', date: '2027-05-01' }, { title: 'Owner walkthrough', type: 'meeting', date: '2027-05-20' }];
  const ps = SH.phasesOf(sch, '2027-02-15');
  ok(ps.length === 6 && ps[2].name === 'Framing' && ps[2].today && !ps[0].standard, 'CRM schedule → its phases in date order, "Today" from the date (words it cannot place are left out)');
  const rows = SH.systemsOf(rec, drawnL, { prices: false }); const seq = SH.sequenceFor(rows, [], '');
  let prevN = -1, mono = true; for (let i = 0; i <= seq.length; i++) { const n = SH.inPlace(rows, seq, i).size; if (n < prevN) mono = false; prevN = n; }
  ok(mono && SH.inPlace(rows, seq, 0).size === 0 && SH.inPlace(rows, seq, seq.length).size === rows.length, 'build sequence: nothing before work, everything at the end, never going backwards');
  const fr = rows.find(r => r.id === 'framing'), rf = rows.find(r => r.id === 'roofing'); ok(fr && rf && fr.step < rf.step, 'the frame goes up before the roof');
  ok(SH.inPlaceAmount(staff, seq, seq.length, { prices: true }) === tot.amount && SH.inPlaceAmount(staff, seq, seq.length, { prices: false }) === null, '"in place $" at the end = the priced total; none without the role');
  const PM3 = { levels: [{ id: 'L1', planSrc: { sheet: 'A2.1', m: [0.074, 0, 0, 0.074, -18.3, -22.6], page: 10 }, rooms: [] }] }, mp = SH.sheetMap(PM3)['A2.1'], q2 = mp.toSheet(...Object.values(mp.toFeet(400, 300)));
  ok(Math.abs(q2.x - 400) < 1e-6 && Math.abs(q2.y - 300) < 1e-6, 'sheet ↔ model: a line opens its sheet at the same spot (round trip)');
  eq(SH.firstRef('A2.1, A2.2'), 'A2.1', 'first sheet of a ref'); eq(SH.ftIn(12.5), '12\'-6"', 'feet-inches');
  ok(SH.grossSF({ levels: [{ rooms: [{ points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 20 }, { x: 0, y: 20 }] }] }] }) === 200 && SH.grossSF({ levels: [{ rooms: [] }] }) === null, 'floor area from the rooms (blank when none)');
  // the price gate on the server
  ok(C.canSeePrices(EST) && C.canSeePrices(PM) && !C.canSeePrices(MKT) && !C.canSeePrices({ email: 's@x', role: 'Estimator', isSub: true }), 'prices: a staff role (estimator / PM), never marketing or a sub — by role, not name');
  ok(C.noPriceText('Patch $1,250 at the door; about 300 dollars; room 101') === 'Patch [price removed] at the door; about [price removed]; room 101', '"$" amounts are taken out of text shared out');
  const sv = C.subModelView({ name: 'Job $9,000', levels: [{ id: 'L1', name: 'First', walls: [], rooms: [{ id: 'r', name: 'Office $40', points: [] }] }] }, null, [{ id: 'm1', kind: 'note', text: 'allow $2,500 here', visibleToSubs: true }]);
  ok(!/\$\s?\d/.test(JSON.stringify(sv)) && !/unitPrice|amount|targetEstimate/.test(JSON.stringify(sv)), 'the sub 3D model carries no price (server-side, keys and text)');
  ok(JSON.stringify(C.stripPrices({ a: { unitPrice: 2, total: 5, item: 'x', list: [{ price: 1, cost: 2, qty: 3 }] } })) === '{"a":{"item":"x","list":[{"qty":3}]}}', 'stripPrices drops every price key');
  const D9 = fakeDeps(); await LIB.act(D9, PM, { action: 'save', jobId: 'J9', record: JSON.parse(JSON.stringify(priced)) });
  let g9 = await LIB.act(D9, PM, { action: 'get', jobId: 'J9' });
  ok(g9.ok && g9.can.prices === true && g9.settings.customerPrices === false && Array.isArray(g9.schedule), 'get: the price role, the customer-prices switch (off by default) and the schedule');
  ok((await LIB.act(D9, PM, { action: 'customer-prices', jobId: 'J9', on: true })).ok === false, 'a PM cannot turn on customer prices');
  ok((await LIB.act(D9, EST, { action: 'customer-prices', jobId: 'J9', on: false })).ok, 'an estimator can set it (left off)');
  const D10 = fakeDeps(); D10.kvList = async k => (k === 'schedule' ? [{ id: 's1', pid: 'J10', title: 'Footings', date: '2027-01-02' }, { id: 's2', pid: 'OTHER', title: 'Roofing', date: '2027-01-03' }, { id: 's3', pid: 'J10', title: 'Walk', type: 'meeting', date: '2027-01-04' }, { id: 's4', pid: 'J10', title: 'Old', deleted: true }] : []);
  await LIB.act(D10, PM, { action: 'save', jobId: 'J10', record: JSON.parse(JSON.stringify(priced)) });
  const g10 = await LIB.act(D10, PM, { action: 'get', jobId: 'J10' }); eq(g10.schedule.map(x => x.title), ['Footings'], 'the build sequence reads this job’s CRM schedule (no meetings, nothing archived, no other job)');
  const sh = fs.readFileSync(PB + 'pbshell.js', 'utf8') + fs.readFileSync(PB + 'pbsheet.js', 'utf8') + fs.readFileSync(PB + 'rough.js', 'utf8') + fs.readFileSync(PB + 'glbio.js', 'utf8');
  ok(!/\b(alert|confirm|prompt)\s*\(/.test(sh) && !/setInterval\s*\(/.test(sh) && !/fetch\s*\(/.test(sh), 'shell: no alert / confirm / prompt, no interval timers, no network calls of its own');
  ok(!/navy|#000080|#0a1f44|#1b2a4a/i.test(sh + fs.readFileSync(ROOT + '/planbuilder/autotakeoff.html', 'utf8')), 'no navy');
  ok(/o\.userData = \{\}/.test(fs.readFileSync(PB + 'glbio.js', 'utf8')) && /exportCleanGLB/.test(fs.readFileSync(PB + 'view3d.js', 'utf8')), 'GLB export drops every userData (no quantities, notes or prices in a shared .glb)');
  ok(/secondOpinion/.test(fs.readFileSync(PB + 'glbio.js', 'utf8')) && /raycast = \(\) => \{\}/.test(fs.readFileSync(PB + 'glbio.js', 'utf8')), 'GLB import is a second-opinion layer: not pickable, never in the takeoff');
  const R = await import(PB + 'rough.js'); eq([R.parseFeet("42' 6\""), R.parseFeet('30'), R.parseFeet('x')], [42.5, 30, null], 'rough model width parser');
  const ro = await R.roughFromPdf({ lib, data: G.houseOne().bytes, page: 2, detail: 'basic' });
  ok(ro.project && ro.project.roughModel.detail === 'basic' && ro.project.levels[0].walls.length > 0 && ro.project.levels.every(L => !L.rooms.length) && !ro.project.roofs.length, 'rough model from one PDF page, Basic = walls + openings only');
  const ro2 = await R.roughFromPdf({ lib, data: G.houseOne().bytes, page: 2, detail: 'standard' });
  ok(ro2.project && ro2.project.levels[0].rooms.length > 0, 'rough model Standard adds rooms');
}

// ---------------------------------------------------------------- 11. ROUND 5: rooms, doors / windows, heights, finishes, symbols, pricing draft, meeting ink
{
  const VP = await import(PB + 'vectorplan.js'), PS = await import(PB + 'plansheets.js'), SY = await import(PB + 'symbols.js');
  // room names: a two-line name, a unit tag, a junk tag, a guess by size
  const tx = (fx, fy, text, h = 0.5) => ({ fx, fy, text, h, rot: 0 });
  const rooms = [{ points: sq(0, 0, 14, 12) }, { points: sq(20, 0, 34, 12) }, { points: sq(40, 0, 44, 5) }, { points: sq(50, 0, 51, 0) && sq(50, 0, 66, 12) }];
  VP.nameRoomsFromText(rooms, [tx(5, 5, 'PRIMARY'), tx(5, 5.6, 'BEDROOM'), tx(25, 5, 'UNIT'), tx(25, 5.9, '2825-3'), tx(41, 2, 'XB.1.2.1'), tx(55, 4, 'CLEAR')]);
  ok(rooms[0].name === 'Primary Bedroom' && rooms[0].named, 'a name printed on two lines (PRIMARY / BEDROOM) is one room name');
  ok(rooms[1].name === 'Unit 2825-3' && rooms[1].unit === '2825-3', 'a unit tag (UNIT + 2825-3) names the room and carries the unit number');
  ok(rooms[2].name === 'Closet' && rooms[2].named === false && /no label/.test(rooms[2].nameGuess), 'a junk tag (XB.1.2.1) is not a name; a 20 SF space is guessed "Closet" for review');
  ok(rooms[3].name === 'Room' && !rooms[3].named, 'a note (CLEAR) is not a name; a big unlabeled space stays "Room" (a question)');
  // level marks: a value printed under the label's right end; the datum floor; a note is not a mark
  const lm = PS.levelMarks([{ x: 1332, y: 572, w: 70, h: 9, text: 'SECOND FLOOR' }, { x: 1385, y: 582, w: 30, h: 9, text: `9' - 2"` }, { x: 1294, y: 655, w: 110, h: 9, text: 'FIRST FLOOR (280.00 FF)' }, { x: 1353, y: 491, w: 60, h: 9, text: 'Roof Bearing' }, { x: 1380, y: 501, w: 30, h: 9, text: `18' - 2"` }, { x: 900, y: 726, w: 90, h: 9, text: 'AREAS UNDER ROOF.' }, { x: 905, y: 736, w: 9, h: 9, text: `1'-0"` }]);
  const hs = PS.levelHeights(lm);
  ok(hs.get(1) && Math.abs(hs.get(1).f2f - 55 / 6) < 1e-6 && hs.get(2) && Math.abs(hs.get(2).f2f - 9) < 1e-6 && !lm.some(m => /UNDER/.test(m.name)), 'section marks → first floor 9\'-2" level to level (datum 0), second floor 9\'-0" to the roof bearing; a note is not a mark');
  // door type schedule with a sideways DOOR # header, numbered notes "3) …", the not-in-scope note
  const D = (x, y, text, rot = 0) => ({ x, y, text, w: text.length * 5, h: 9, rot });
  const sched = [D(1661, 94, 'DOOR SCHEDULE'), D(1414, 116, 'DOOR'), D(1678, 116, 'FRAME'), D(1227, 155, 'DOOR #', -Math.PI / 2), D(1258, 152, 'HEIGHT'), D(1324, 152, 'WIDTH'), D(1389, 152, 'TYPE'), D(1434, 152, 'MATERIAL'), D(1623, 152, 'TYPE'), D(1672, 152, 'MATERIAL FINISH'), D(2162, 152, 'REMARKS'),
    D(1193, 169, 'E1'), D(1265, 169, `6' - 8"`), D(1328, 169, `3' - 0"`), D(1401, 169, 'A'), D(1456, 169, 'HM'), D(1694, 169, 'HM'), D(2092, 169, '3,7'),
    D(1193, 187, 'G1'), D(1265, 187, `6' - 8"`), D(1328, 187, `2' - 8"`),
    D(1239, 395, '2) ALL INTERIOR [LABELED G1-5] NOT IN SCOPE OF THESE DOCUMENTS, FOR FRAMING PURPOSES ONLY'), D(1239, 414, '3) DOORS TO HAVE WEATHER STRIPPING'), D(1239, 472, '7) DOORS TO HAVE KICK PLATE')];
  const rc = CM.readCommercial(sched);
  ok(rc.doors.length === 2 && rc.doors[0].mark === 'E1' && rc.doors[0].width === `3' - 0"` && rc.doors[0].material === 'HM', 'a door schedule whose DOOR # header is printed sideways is read (E1 3\'-0" x 6\'-8" HM)');
  ok(rc.remarks['7'] && /KICK/.test(rc.remarks['7']) && rc.scope.marks.join() === 'G1,G2,G3,G4,G5', 'numbered notes "7) …" are read; "LABELED G1-5 NOT IN SCOPE" → G1 … G5 framing only');
  // window types legend (letters over elevations, words under them); "T = TEMPERED" is a key, not a type
  const wt = CM.readWindowTypes([D(117, 90, 'WINDOW TYPES'), D(127, 131, 'T'), D(145, 131, '= TEMPERED GLAZING'), D(125, 153, 'NOTE: ALL EXTERIOR FRAMES SHALL'), D(223, 456, 'A'), D(395, 456, 'B'), D(180, 481, 'NAILFIN SINGLE HUNG'), D(348, 481, 'NAILFIN SLIDING')]);
  eq(wt.map(w => w.mark + ':' + w.desc), ['A:NAILFIN SINGLE HUNG', 'B:NAILFIN SLIDING'], 'window types legend → A / B with their descriptions');
  // a type schedule: each mark counted from its tags on the floor plans; G1 (not in scope) → a rough opening under Framing; window letters
  // counted small (a grid bubble letter is bigger)
  const plan = (n, lv, list) => ({ number: n, disc: 'A', kind: 'plan', level: lv, W: 2592, H: 1728, texts: list });
  const tg = (x, text, h = 9.6) => ({ x, y: 700, w: 6, h, text });
  const setR5 = { sheets: [{ number: 'A6.1', disc: 'A', kind: 'schedule', W: 2592, H: 1728, texts: sched }, { number: 'A7.1', disc: 'A', kind: 'detail', W: 2592, H: 1728, texts: [D(117, 90, 'WINDOW TYPES'), D(223, 456, 'A'), D(395, 456, 'B'), D(180, 481, 'NAILFIN SINGLE HUNG'), D(348, 481, 'NAILFIN SLIDING')] },
    plan('A2.1', 1, [tg(400, 'E1'), tg(500, 'E1'), tg(600, 'G1'), tg(650, 'G1'), tg(700, 'G1'), tg(800, 'A'), tg(900, 'A'), tg(1000, 'B'), tg(1100, 'A', 18.9), tg(1200, 'a')]), plan('A2.2', 2, [tg(400, 'E1'), tg(600, 'G1'), tg(800, 'A')])], levels: [] };
  const ct = CM.commercialTrades(setR5, []);
  const e1 = ct.trades.doors.items.find(i => i.mark === 'E1'), g1 = ct.trades.framing.items.find(i => i.mark === 'G1'), wa = ct.trades.windows.items.find(i => i.mark === 'A'), wb = ct.trades.windows.items.find(i => i.mark === 'B');
  ok(ct.C.typeSched && e1 && e1.qty === 3 && e1.confidence === 'yellow' && /floor 1: 2 \(A2\.1\), floor 2: 1 \(A2\.2\)/.test(e1.method), 'door type E1 = its tags on the floor plans (2 + 1), not one schedule row');
  ok(g1 && g1.qty === 4 && /not in scope/.test(g1.item) && !ct.trades.doors.items.some(i => i.mark === 'G1'), 'G1 (not in scope per the note) → 4 rough openings under Framing, no door line');
  ok(wa && wa.qty === 3 && wb && wb.qty === 1, 'window A = 3 small tags (the big grid letter and the lowercase title-strip letter are left out), B = 1');
  const kick = ct.trades.doors.items.find(i => /Kick/.test(i.item)); ok(kick && kick.qty === 3, 'hardware from the numbered notes × the tag count (kick plates 3)');
  // finishes: a general note instead of a finish schedule → primer per room; the other finishes flagged out of scope
  const nf = JSON.parse(JSON.stringify(set1)); nf.spec.rooms = []; (nf.sheets || []).forEach(x => { if (x.commercial) x.commercial.rooms = []; });
  const lvSheet = nf.sheets.find(x => x.number === nf.levels[0].sheet); lvSheet.texts.push({ x: 300, y: 1500, w: 600, h: 12, text: 'NOTE: CONTRACTOR TO PROVIDE 1 COAT OF PRIMER ON ALL INTERIOR WALLS. NO OTHER INTERIOR' }, { x: 320, y: 1528, w: 500, h: 12, text: 'FINISHES WITHIN UNITS ARE WITHIN SCOPE OF THIS PROJECT' });
  const nfT = AT.tradesFromSet(nf, {}).trades, primer = nfT.paint.items.find(i => /^Primer/.test(i.item));
  ok(primer && primer.qty > 0 && primer.perRoom.length > 0 && /1 coat/.test(primer.item) && nfT.flooring.flags.some(f => f.kind === 'scope') && !nfT.flooring.flags.some(f => f.kind === 'noSchedule'), 'a general note → primer SF per room (perimeter × height − openings); the other finishes flagged out of scope, not blank');
  // no height anywhere → ONE "Confirm wall height" review item
  const nh = JSON.parse(JSON.stringify(set1)); nh.levels.forEach(L => { L.heightSrc = 'standard (not on plans)'; });
  const nhF = AT.tradesFromSet(nh, {}).trades.framing;
  ok(nhF.items.filter(i => /Confirm wall height/.test(i.item)).length === 1 && !nhF.items.some(i => /^Wall height —/.test(i.item) && i.qty == null) && nhF.flags.filter(f => f.kind === 'height').length === 1, 'no wall height on the plans → one "Confirm wall height" review item, not a blank per level');
  // symbols: the legend's filled dot and open ring, matched on a plan at the plan's own symbol size; typical unit views left out
  const ringAt = (x, y, r) => Array.from({ length: 12 }, (_, i) => { const a0 = i / 12 * 2 * Math.PI, a1 = (i + 1) / 12 * 2 * Math.PI; return { x1: x + r * Math.cos(a0), y1: y + r * Math.sin(a0), x2: x + r * Math.cos(a1), y2: y + r * Math.sin(a1) }; });
  const dotAt = (x, y, d, g) => ({ pts: [[x - d / 2, y - d / 2], [x + d / 2, y - d / 2], [x + d / 2, y + d / 2], [x - d / 2, y + d / 2]], g });
  const legG = { segs: [...ringAt(378, 220, 2.9), ...ringAt(378, 242, 2.95)], fills: [dotAt(378, 220, 5.8, 0.3)], circles: [] };
  const leg = SY.legendSymbols(SY.smallPrims(legG), [D(352, 196, 'SYMBOL'), D(513, 224, 'STANDARD COVERAGE QUICK RESPONSE RECESSED PENDENT'), D(516, 245, 'STANDARD COVERAGE QUICK RESPONSE BRASS UPRIGHT'), D(350, 268, 'NOTES:'), D(375, 283, 'CONTRACTOR SHALL COORDINATE ALL TEMPERATURE REQUIREMENTS')]);
  eq(leg.map(e => e.kind), ['dot', 'ring'], 'SYMBOL legend rows → a filled dot (pendent) and an open ring (upright); the notes under the table are not symbols');
  const heads = [[300, 300], [340, 300], [380, 300], [420, 320], [1800, 300], [1840, 300]], ups = [[500, 500], [540, 500], [1900, 400]];
  const planG = { segs: [...heads.flatMap(([x, y]) => ringAt(x, y, 2.2)), ...ups.flatMap(([x, y]) => ringAt(x, y, 2.25))], fills: heads.map(([x, y]) => dotAt(x, y, 4.4, 0)), circles: [] };
  const fpTexts = [{ x: 450, y: 800, w: 300, h: 13, text: '1ST FLOOR PLAN - FIRE PROTECTION' }, { x: 1750, y: 800, w: 300, h: 13, text: 'TYPICAL UNIT PLAN - FIRE PROTECTION' }];
  const cnt = SY.countOnSheet(SY.smallPrims(planG), leg[0], { W: 2592, texts: fpTexts }, t => PS.levelFromText(t.toUpperCase()));
  ok(cnt.n === 4 && Math.abs(cnt.size - 4.4) < 0.3 && cnt.byView.some(v => v.skipped && v.n === 2), 'pendent heads counted at the plan\'s symbol size (4.4 vs the legend\'s 5.8): 4 on the floor plan, the typical unit view left out');
  const up = SY.countOnSheet(SY.smallPrims(planG), leg[1], { W: 2592, texts: fpTexts }, () => 1);
  ok(up.n === 2, 'open rings (uprights) are the rings with no dot inside: 2 on the floor plan');
  const symRec = AT.tradesFromSet(Object.assign(JSON.parse(JSON.stringify(set1)), { symbols: [{ disc: 'FP', desc: 'RECESSED PENDENT', kind: 'dot', legendSheet: 'FP0.1', n: 4, per: ['floor 1: 4 (FP1.1)'], sheets: ['FP1.1'], skipped: [] }, { disc: 'FP', desc: 'BRASS UPRIGHT', kind: 'ring', legendSheet: 'FP0.1', n: 2, per: ['floor 1: 2 (FP1.1)'], sheets: ['FP1.1'], skipped: [] }] }), {}).trades.fire.items;
  ok(symRec.some(i => /pendent/i.test(i.item) && i.qty === 4 && i.confidence === 'yellow') && symRec.some(i => /upright/i.test(i.item) && i.qty == null && i.review && i.alt[0].qty === 2), 'a dot symbol is counted (🟡); a plain ring goes to review with its count shown, never filled in');
  // pricing draft on the server: suggestions approved per line / all (Admin / estimator), kept on a re-run, remembered for other jobs
  const sug = LISTS(AT.buildRecord(set1, { jobId: 'J11' }, AT.DEFAULT_RULES, LVPB), LVPB);
  const D11 = fakeDeps();
  await LIB.act(D11, PM, { action: 'save', jobId: 'J11', record: JSON.parse(JSON.stringify(sug)) });
  const s11 = (await LIB.act(D11, EST, { action: 'get', jobId: 'J11' })).record.trades.flooring, li = s11.materials.findIndex(m => m.suggested);
  ok(li > -1 && s11.materials[li].unitPrice == null && s11.priceSuggested >= 1, 'the server keeps the suggestion as a suggestion (no price, counted as suggested)');
  ok((await LIB.act(D11, PM, { action: 'price-approve', jobId: 'J11', trade: 'flooring', index: li })).ok === false, 'a PM cannot approve suggested prices');
  const ap11 = await LIB.act(D11, EST, { action: 'price-approve', jobId: 'J11', trade: 'flooring', index: li, jobName: 'Fixture house' });
  const m11 = ap11.record && ap11.record.trades.flooring.materials[li];
  ok(ap11.ok && ap11.approved === 1 && m11.unitPrice === 3.1 && /^approved — Rate Book/.test(m11.priceSource) && m11.priceApproved.by === EST.email, 'an estimator approves one suggested line → it is the price, stamped by the server');
  ok((await LIB.act(D11, EST, { action: 'price-approve', jobId: 'J11', all: true })).ok === false, '"Approve all suggested" with nothing left → nothing to approve');
  await LIB.act(D11, PM, { action: 'save', jobId: 'J11', record: JSON.parse(JSON.stringify(sug)) });
  const r11 = (await LIB.act(D11, EST, { action: 'get', jobId: 'J11' })).record.trades.flooring.materials[li];
  ok(r11.unitPrice === 3.1 && r11.priceApproved, 'a re-run keeps the price staff approved on the same line');
  await LIB.act(D11, PM, { action: 'save', jobId: 'J12', record: JSON.parse(JSON.stringify(sug)) });
  const g12 = await LIB.act(D11, EST, { action: 'get', jobId: 'J12' });
  ok(!g12.pastPrices, 'ESTFIX6 rule A: other jobs never get another job\'s approved price as a source (no pastPrices sent)');
  const lm11 = sug.trades.flooring.materials[li], fromPast = AT.priceMaterial({ item: lm11.item, key: lm11.key, unit: lm11.unit }, { past: g12.pastPrices });
  ok(fromPast.unitPrice == null && !(fromPast.suggested && /^Job /.test(fromPast.suggested.source)), 'ESTFIX6 rule A: a past job\'s price is neither applied nor suggested');
  const noRole = await LIB.act(D11, { email: 'sub@x.test', role: 'Project manager', isSub: true }, { action: 'get', jobId: 'J12' });
  ok(!noRole.pastPrices && !/"suggested"|"unitPrice"|"priceApproved"/.test(JSON.stringify((noRole.record || {}).trades || {})), 'without the price role: no suggestions, no past prices (server-side)');
  ok(!('suggested' in C.stripPrices({ suggested: { unitPrice: 2 } })), 'stripPrices drops suggestions too');
  // meeting ink: each pen stroke is laid on the model and saved as a drawing markup
  const shs = fs.readFileSync(PB + 'pbshell.js', 'utf8');
  ok(/function saveInk/.test(shs) && /M\._mk\('draw'/.test(shs) && /M\._commit\(/.test(shs) && /canEdit/.test(shs), 'meeting-mode pen strokes are saved to the job (a 3D drawing markup through the markups store, staff who may mark up only)');
}

// ---------------------------------------------------------------- 8. docs/PLANBUILDER-GAPS.md
let all = C.mergeGaps([], gaps, 'fixture-commercial', new Date().toISOString(), 'fixture');
const SCR = process.env.AUTOTAKEOFF_REAL_GAPS || '';
for (const f of SCR.split(',').filter(Boolean)) { try { const g = JSON.parse(fs.readFileSync(f, 'utf8')); all = C.mergeGaps(all, g, path.basename(f).replace(/^gaps_|\.json$/g, ''), new Date().toISOString()); } catch (e) {} }
const real = path.join(ROOT, 'docs', 'PLANBUILDER-GAPS.real.json');
if (fs.existsSync(real)) { try { JSON.parse(fs.readFileSync(real, 'utf8')).forEach(x => { all = C.mergeGaps(all, x.gaps, x.job, new Date().toISOString(), x.job); }); } catch (e) {} }
fs.writeFileSync(path.join(ROOT, 'docs', 'PLANBUILDER-GAPS.md'), C.gapsMarkdown(all));
ok(fs.readFileSync(path.join(ROOT, 'docs', 'PLANBUILDER-GAPS.md'), 'utf8').includes('Missing from PlanBuilder'), 'docs/PLANBUILDER-GAPS.md written');

console.log(fail ? `AUTOTAKEOFF: ${fail} failed, ${pass} passed` : `AUTOTAKEOFF: all ${pass} passed`);
process.exit(fail ? 1 : 0);
