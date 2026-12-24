// WALLSTOP2: node tools/tests/test_WALLSTOP2_fn.mjs — an amount nobody proved stays on the page, marked, and goes nowhere by itself:
// no estimate, material list, purchase order, bid scope, supplier or customer, until a person typed or confirmed it (name and date kept).
// Lines that are already in an open estimate are marked when it is shown; the nightly check counts those estimates. Made-up data only.
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), PB = ROOT + '/planbuilder/js/';
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  FAIL ' + m, x === undefined ? '' : JSON.stringify(x).slice(0, 500)); } };
const lib = await import(ROOT + '/planbuilder/vendor/pdfjs/pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = ROOT + '/planbuilder/vendor/pdfjs/pdf.worker.min.mjs';
const { runAutoTakeoff } = await import(PB + 'autotakeoff-run.js'), AT = await import(PB + 'autotakeoff.js'), { projectFromSet } = await import(PB + 'automodel.js'), TK = await import(PB + 'takeoff.js'), PT = await import(PB + 'pbtrades-core.js'), EB = await import(PB + 'ebsync.js');
const { DEFAULT_CATALOG } = await import(PB + 'catalog.js'), S = await import('./wallstop_sheets.mjs'), C = require(ROOT + '/autotakeoff-core.js'), LIB = require(ROOT + '/netlify/functions/_lib/autotakeoff.js');
const cp = v => JSON.parse(JSON.stringify(v)), it = (r, k, re) => ((r.trades[k] || {}).items || []).filter(i => re.test(i.item)), idx = fs.readFileSync(ROOT + '/index.html', 'utf8');

console.log('1. what is proven');
const Q = (o) => Object.assign({ item: 'x', qty: 100, unit: 'SF', confidence: 'yellow', method: 'measured' }, o);
ok(C.unproven(Q()) && !C.unproven(Q({ qty: null })) && !C.unproven(Q({ method: 'manual', confidence: 'manual' })) && !C.unproven(Q({ confidence: 'blue', method: 'schedule QTY column' })), 'measured once: not proven; typed by a person or printed on the sheet: proven');
ok(C.unproven(Q({ confidence: 'blue', unit: 'EA', method: 'tag "EF-1" printed on the plans, counted: floor 1: 1' })), 'a tag counted on the plan is one way only');
ok(!C.unproven(Q({ unit: 'EA', qty: 8, alt: [{ method: 'door swings', qty: 8 }, { method: 'tags on the plan', qty: 8 }] })) && C.unproven(Q({ unit: 'EA', qty: 8, alt: [{ method: 'door swings', qty: 8 }, { method: 'tags on the plan', qty: 7 }] })) && C.unproven(Q({ unit: 'EA', qty: 8, alt: [{ method: 'tags', qty: 8 }, { method: 'tags', qty: 8 }] })), 'two different ways with the same count: proven; one apart, or the same way twice: not');
ok(!C.unproven(Q({ qty: 1000, alt: [{ method: 'printed on A1', qty: 1009 }] })) && C.unproven(Q({ qty: 1000, alt: [{ method: 'printed on A1', qty: 1020 }] })) && C.unproven(Q({ alt: [{ room: 'Bath', qty: 100 }, { room: 'Hall', qty: 100 }] })), 'an area within 1 % of the printed one: proven; 2 % off: not; two rooms are not two ways');
ok(C.NOT_PROVEN === 'Not proven: measure before you use this' && C.OLD_SRC === 'old, not proven', 'the words');

console.log('2. a clear set, straight from the computer');
const good = await runAutoTakeoff({ lib, data: S.sheetSet({ thin: false }), meta: { jobId: 'J1' } }), g = good.record, all = r => Object.keys(r.trades).flatMap(k => r.trades[k].items.map(i => [k, i])), wait = all(g).filter(([, i]) => C.unproven(i));
ok(wait.length > 8 && wait.every(([k, i]) => i.qty > 0 && C.lineNote(g, k, i) === C.NOT_PROVEN), wait.length + ' amounts stay visible with the mark');
ok(!it(g, 'drywall', /^Wall board/).some(i => !C.unproven(i)) && !g.trades.drywall.materials.length && !g.trades.framing.materials.length, 'no sheets, studs or screws are listed from them');
ok(g.trades.drywall.gate === 1 && g.trades.drywall.flags.some(f => f.kind === 'notProven' && /not in the material list until a person/.test(f.text)), 'the list says why it is empty');
{ const p = C.provenOnly(g); ok(all(p).every(([, i]) => !C.unproven(i)) && all(p).filter(([, i]) => i.waits && i.qty === null).length === wait.length, 'what may leave the page has none of them'); ok(all(g).filter(([, i]) => C.unproven(i)).length === wait.length, 'and the record itself is not changed'); }
{ const e = C.estimate3d(g), p = C.prelimEstimate(g); ok(!e.lines.some(l => l.qty > 0 && /board|wall|floor/i.test(l.desc || l.item || '')) && !p.trades.some(t => t.lines.some(l => l.waits && l.qty != null)), 'the 3D estimate and the first estimate have no such amount', e.lines.slice(0, 4)); }
{ const sc = C.scopeOf(g), L = sc.trades.flatMap(t => t.lines).filter(l => l.waits); ok(L.length && L.every(l => l.qty === null) && L.some(l => l.show > 0) && /quantity: not proven, measure first/.test(sc.text) && !new RegExp('Wall board[^\\n]*' + it(g, 'drywall', /^Wall board/)[0].qty).test(sc.text), 'the written scope says "not proven, measure first"; only the page shows the number'); }
{ const sv = C.supplierView(g, { trades: Object.fromEntries(Object.keys(g.trades).map(k => [k, {}])) }); ok(!JSON.stringify(sv).includes('"qty":' + it(g, 'drywall', /^Wall board/)[0].qty), 'a supplier never gets it'); }
{ const SJ = require(ROOT + '/netlify/functions/_lib/srvjobs.js')._t.takeoffLines(g); ok(SJ.length && SJ.every(l => l.qty === null) && SJ.some(l => /^Wall board/.test(l.desc) && l.staffNote === C.NOT_PROVEN) && !SJ.some(l => /not proven/i.test(l.desc)), 'a draft purchase order shows the line without an amount, the words apart', SJ.slice(0, 3));
  const P = require(ROOT + '/netlify/functions/_lib/popaper.js'), po = { id: 'PO1', poNo: 'T-1', supplier: 'Sample Supply', status: 'draft', items: SJ.map(l => ({ ...l, qty: 10 })) }, m = P.model(po, { job: { name: 'Demo' }, company: { name: 'GrayCo' }, all: [po] }, { copy: 'supplier', today: '2026-12-24' });
  ok(!/proven|measure/i.test(JSON.stringify(m)) && !/proven|measure/i.test(P.html(m, {})), 'a person types the amount and sends it: the supplier\'s paper has none of the words'); }
{ // the "needs pricing" list goes to suppliers: always the amount the takeoff has now (found in review: 17 doors stayed after a person typed 12)
  const mk = o => ({ jobId: 'J1', at: '2026-12-24T12:00:00Z', trades: { doors: Object.assign({ items: [{ id: 'd', item: 'Doors 3-0', qty: 17, unit: 'EA', confidence: 'yellow', method: 'counted on the plan' }], materials: [{ item: 'Door slab 3-0', qty: 17, unit: 'EA' }], flags: [], scopePrices: [{ item: 'Doors 3-0 — labor / install', qty: 17 }] }, o) }, needsPricing: [{ trade: 'doors', item: 'Doors 3-0', qty: 17, unit: 'EA', status: 'new' }, { trade: 'doors', item: 'Door slab 3-0', qty: 17, unit: 'EA', status: 'new' }, { trade: 'paint', item: 'Wall finish', qty: null, unit: '', mark: 'm1' }] }), q = r => C.provenOnly(r).needsPricing.map(n => n.qty);
  ok(q(mk({})).join() === ',,' && q(mk({ gate: 1, materials: [] })).join() === ',,', 'needs pricing: nothing proven, no amount, also for the materials'); ok(C.provenOnly(mk({ gate: 1 })).trades.doors.scopePrices[0].qty === null, 'nor in the scope lines of the trade');
  const m = mk({ gate: 1, approved: { by: 'Demo' } }); Object.assign(m.trades.doors.items[0], { qty: 12, method: 'manual', confidence: 'manual', manual: { by: 'Demo', at: 'x' } }); m.trades.doors.materials[0].qty = 12; const sv = C.supplierView(m, { trades: { doors: { at: 'x' } } });
  ok(q(m).join() === '12,12,' && !JSON.stringify(sv).includes('17'), 'a person typed 12 for 17: the supplier sees 12 everywhere', sv.trades); }
{ const o = cp(g); Object.values(o.trades).forEach(t => { delete t.gate; }); o.trades.drywall.materials = [{ item: 'Drywall sheets', qty: 90, unit: 'SHEET', unitPrice: 2 }]; o.trades.drywall.total = 180; const p = C.provenOnly(o).trades.drywall, o2 = cp(o); o2.trades.drywall.approved = { by: 'est@grayco.test', at: 'x' };
  ok(p.materials[0].qty === null && p.total === null && p.measure, 'a list made before this rule waits too'); ok(C.provenOnly(o2).trades.drywall.materials[0].qty === 90, 'unless a person approved it by name'); }

console.log('3. a person confirms, with name and date');
{ const kv = new Map(); let n = 0; const D = { secret: () => 'k', now: () => new Date(Date.UTC(2026, 11, 24, 12, 0, n++)).toISOString(), kvGet: async k => (kv.has(k) ? cp(kv.get(k)) : null), kvPut: async (k, v, at) => { const c = kv.get(k); if (c && at && c.at !== at) return false; kv.set(k, { value: cp(v), at: 't' + (++n) }); return true; }, kvList: async () => [] };
  const EST = { email: 'est@grayco.test', role: 'Estimator' }, get = async () => (await LIB.act(D, EST, { action: 'get', jobId: 'J1' })).record;
  await LIB.act(D, EST, { action: 'save', jobId: 'J1', record: cp(g) }); let r = await get(); ok(r.trades.drywall.gate === 1, 'the server keeps the mark of a proven-only list');
  let a = await LIB.act(D, EST, { action: 'approve', jobId: 'J1', trade: 'drywall' }); ok(!a.ok, 'an empty or unproven list cannot be approved', a.error);
  const t = cp(r.trades.drywall), wb = t.items.find(i => /^Wall board/.test(i.item)), q0 = wb.qty; Object.assign(wb, { auto: { qty: q0 }, method: 'manual', confidence: 'manual', manual: { confirmed: true } });
  const t2 = AT.repriceTrade('drywall', t, AT.DEFAULT_RULES, {}); ok(t2.materials.some(m => /sheet/i.test(m.item) && m.qty === Math.ceil(q0 * 1.05 / 48 - 1e-9)), 'the material list follows the confirmed amount', t2.materials);
  a = await LIB.act(D, EST, { action: 'manual', jobId: 'J1', trade: 'drywall', tradeRecord: t2 }); r = await get(); const x = it(r, 'drywall', /^Wall board/)[0];
  ok(a.ok && x.qty === q0 && x.manual.by === 'est@grayco.test' && /^2026-12-24/.test(x.manual.at) && x.manual.confirmed === true, 'who confirmed it and when are kept', x);
  ok(C.scopeOf(r).trades.flatMap(y => y.lines).some(l => /wall board/i.test(l.desc) && l.qty === q0) && r.trades.drywall.materials.length > 0, 'now it goes on');
  await LIB.act(D, EST, { action: 'save', jobId: 'J1', record: cp(g) }); r = await get(); ok(it(r, 'drywall', /^Wall board/)[0].manual, 'a new run that finds the same number keeps the confirmation');
  const g2 = cp(g); it(g2, 'drywall', /^Wall board/)[0].qty = q0 + 200; await LIB.act(D, EST, { action: 'save', jobId: 'J1', record: g2 }); r = await get(); ok(C.unproven(it(r, 'drywall', /^Wall board/)[0]) && it(r, 'drywall', /^Wall board/)[0].qty === q0 + 200, 'one that finds another number asks again', it(r, 'drywall', /^Wall board/)[0]);
  const typed = cp(r.trades.drywall), w = typed.items.find(i => /^Wall board/.test(i.item)); Object.assign(w, { qty: 1234, method: 'manual', confidence: 'manual' }); await LIB.act(D, EST, { action: 'manual', jobId: 'J1', trade: 'drywall', tradeRecord: typed }); await LIB.act(D, EST, { action: 'save', jobId: 'J1', record: cp(g) }); r = await get(); ok(it(r, 'drywall', /^Wall board/)[0].qty === 1234, 'a typed amount always stays'); }

{ const prev = cp(g), w = prev.trades.drywall.items.find(i => /^Wall board/.test(i.item)), fresh = cp(g); Object.assign(w, { method: 'manual', confidence: 'manual', manual: { by: 'est@grayco.test', at: '2026-12-24T12:00:00Z', confirmed: true } });
  const k = AT.keepLists(prev, fresh, {}); ok(k.trades.drywall.materials.some(m => /sheet/i.test(m.item) && m.qty > 0) && !k.trades.framing.materials.length, 'a new run makes the material list with what a person confirmed'); }

console.log('4. PlanBuilder');
const P = projectFromSet(good.set, g, { jobId: 'J1' }).project; P.settings.placeholderPrices = 'count'; P.extraLines = [{ id: 'e1', name: 'Dumpster', qty: 1, unit: 'EA', cost: 100, category: 'other', labor: 0, price: 100 }];
const t1 = TK.computeTakeoff(P, DEFAULT_CATALOG), H = t1.lines.filter(l => l.held);
ok(t1.held.length === P.levels.length && H.length > 3 && H.every(l => l.qty > 0) && !t1.lines.some(l => l.qty > 0 && !l.held && !l.extraId), 'the amounts read from the sheet stay on the screen, all marked', t1.lines.filter(l => !l.held).map(l => l.name));
{ const w = TK.waitNames(t1); ok(w.n === t1.lines.filter(TK.waits).length && w.names.length && w.names.every(x => x === x.toLowerCase()), 'the short list for the question: ' + w.n + ' lines: ' + w.names.join(', ')); }
{ const e = EB.ebLines(t1, P.settings).lines, h = e.filter(l => l.hold); ok(h.length && !e.some(l => !l.hold && l.qty > 0 && !/Dumpster/.test(l.desc)), 'the Estimate Builder gets them as waiting', e.filter(l => !l.hold).map(l => l.desc)); }
ok(!EB.scopeLines(t1).some(l => !/Dumpster/.test(l.name || l.desc)), 'a bid scope gets none', EB.scopeLines(t1).slice(0, 3));
{ const c = TK.lineItemsCSV(P, t1), e = TK.estimateCSV(P, t1); ok(/Not proven: measure before you use this/.test(c) && /Not proven/.test(e), 'the files for the office carry the mark'); }
{ const v = TK.provenTotal(t1, P.settings); ok(v >= 0 && v < t1.totals.grand, 'the total that goes on leaves them out', [v, t1.totals.grand]); }
{ const src = fs.readFileSync(PB + 'app.js', 'utf8'), f = new Function('waits', 'return ' + /forCustomer = (groups => .*);/.exec(src)[1])(TK.waits), x = f(t1.groups); ok(!x.some(y => y.lines.some(TK.waits)), 'the customer view leaves them out'); }
{ const a = { answers: { ['wallHeight_' + P.levels[0].id]: { value: "9'" } } }, tt = PT.tradeTakeoff(P, DEFAULT_CATALOG, a), L = tt.trades.flatMap(t => t.lines); ok(tt.held.length && L.some(l => l.read > 0) && !L.some(l => l.status === 'measured') && L.filter(l => l.read != null).every(l => l.qty === 0 && l.why.startsWith(TK.NOT_PROVEN)), 'the trades sheet shows the number and sends the line without it');
  P.levels.forEach(l => { l.wallsRead = Object.assign({}, l.wallsRead, { ok: { by: 'PM', at: 'now' } }); }); const t3 = TK.computeTakeoff(P, DEFAULT_CATALOG), t4 = PT.tradeTakeoff(P, DEFAULT_CATALOG, a).trades.flatMap(t => t.lines);
  ok(!t3.held.length && !t3.lines.some(l => l.held) && EB.ebLines(t3, P.settings).lines.every(l => !l.hold) && t4.some(l => l.status === 'measured'), 'after a person checked the walls they go on'); }
{ const D0 = cp(P); D0.levels.forEach(l => { delete l.planSrc; delete l.wallsRead; }); ok(!TK.computeTakeoff(D0, DEFAULT_CATALOG).held.length, 'a plan drawn by hand is never held'); }

console.log('5. the estimate of a plan');
const cut = (a, b) => { const i = idx.indexOf(a); if (i < 0) throw new Error('not found: ' + a); return idx.slice(i, idx.indexOf(b, i)); };
const PBx = {}; new Function('PB', 'W', 's', 'arr', 'nowIso', 'money', 'hash', 'FIELDS', cut('function lineFrom(x, plan, mult){', '/* ── the estimate for a plan: made'))(PBx, {}, v => String(v == null ? '' : v), v => (Array.isArray(v) ? v : []), () => '2026-12-24T12:00:00Z', v => '$' + v, x => String(x).length.toString(36), ['desc', 'cost', 'qty', 'cat', 'type', 'mult']);
const plan = (lines, gate) => ({ id: 'P1', name: 'Plan', est: { gate, mult: 1, lines } }), ln = (k, q, o) => Object.assign({ pbKey: k, desc: k, cost: 2, qty: q, unit: 'SF', cat: k, type: 'material' }, o);
{ const e = { lines: [] }; PBx.mergeLines(e, plan([ln('drywall', 900, { hold: true }), ln('paint', 400, { hold: true }), ln('door', 3)], 1), 'x');
  ok(e.lines.length === 1 && e.lines[0].desc === 'door' && e.lines[0].pb.ok === 1 && e.pbWait.length === 2 && e.pbWait.map(x => x.name).join() === 'drywall,paint', 'a line that is not proven is not put in; the estimate knows what waits', e);
  PBx.mergeLines(e, plan([ln('drywall', 880), ln('paint', 400), ln('door', 3)], 1), 'x'); ok(e.lines.length === 3 && e.pbWait.length === 0 && e.lines.every(l => l.pb.ok), 'after the check they come in, nothing waits'); }
{ const e = { lines: [] }; PBx.mergeLines(e, plan([ln('drywall', 900), ln('hand', 5)]), 'x'); ok(e.lines.length === 2 && !e.lines[0].pb.ok, 'an estimate made before the rule'); const before = cp(e.lines[0]);
  PBx.mergeLines(e, plan([ln('drywall', 700, { hold: true })], 1), 'x'); const d = e.lines.find(l => l.pb.key === 'drywall'); ok(d && d.qty === before.qty && !e.pbArchived.some(a => a.pb.key === 'drywall') && !e.pbDeleted.length, 'its line is left alone: not changed, not archived, not deleted', e); }

{ const e = { lines: [] }, p = plan([ln('door', 3)], 1); p.est.anyway = [{ at: 'T1', by: 'PM', how: 'printed', n: 2, names: ['drywall', 'paint'] }]; PBx.mergeLines(e, p, 'x'); PBx.mergeLines(e, p, 'x'); ok(e.sentAnyway.length === 1 && e.sentAnyway[0].by === 'PM' && e.sentAnyway[0].missing.join() === 'drywall,paint', 'a note made in PlanBuilder goes to the estimate, once', e.sentAnyway); }
ok(!/sentAnyway|pbWait/.test(fs.readFileSync(ROOT + '/netlify/functions/portal.js', 'utf8')), 'the portal knows nothing of the note');

console.log('6. lines already in an open estimate');
const RP = { P1: 1 }, L = o => Object.assign({ id: 'a', qty: 900, unit: 'per SF', pb: { planId: 'P1', key: 'k' } }, o);
ok(C.estOld(L(), RP) && C.OLD_EST === 'From an old takeoff. Measure before you use this.', 'a line from a plan read before the check is marked');
ok(!C.estOld(L({ pbEdited: { qty: { by: 'x' } } }), RP) && !C.estOld(L({ pbOk: { by: 'x', at: 'y' } }), RP) && !C.estOld(L({ pb: { planId: 'P1', ok: 1 } }), RP) && !C.estOld(L({ qty: 0 }), RP), 'gone when a person changes the amount, taps "Measured" or checked the walls');
ok(!C.estOld(L({ pb: { planId: 'P2' } }), RP) && !C.estOld({ id: 'b', qty: 5 }, RP), 'a plan drawn by hand and a typed line are never marked');
const K = o => ({ id: 'c', qty: 5, unit: 'per SF', calc: Object.assign({ key: 'pbtrades:drywall', from: 'planbuilder', planId: 'P1' }, o) }); ok(C.estOld(K(), RP) && !C.estOld(K({ ok: 1 }), RP) && !C.estOld(K({ key: 'drywallCalc' }), RP), 'the trades sheet: the same; a calculator line is a person\'s own');
const plans = [{ id: 'P1', data: { levels: [{ planSrc: { sheet: 'A1' }, walls: [{}] }] } }, { id: 'P2', data: { levels: [{ walls: [{}] }] } }], E = [{ id: 1, status: 'Draft', lines: [L()] }, { id: 2, status: 'Submitted', lines: [L()] }, { id: 3, status: 'Draft', archived: true, lines: [L()] }, { id: 4, status: 'Draft', lines: [L({ pb: { planId: 'P2' } })] }, { id: 5, lines: [L({ pbOk: {} }), K()] }];
ok(C.oldEstimates(E, plans) === 2, 'open estimates only: 2 of 5', C.oldEstimates(E, plans));
{ const DC = require(ROOT + '/netlify/functions/_lib/datacheck.js'), kv = { estimates: E, gc_pb_plans: JSON.stringify(plans), gc_office_tasks: [], projects: [], leads: [], customers: [] }, up = [], asked = [], core = { kvRead: async k => { asked.push(...k); return Object.fromEntries(k.map(x => [x, kv[x] || []])); }, kvListUpdate: async (k, f) => { const r = f(cp(kv[k] || [])); up.push([k, r]); if (r) kv[k] = r.list; return { ok: true }; } };
  delete process.env.SUPABASE_SERVICE_KEY; delete process.env.SUPABASE_SERVICE_ROLE_KEY; const r = await DC.run(core, Date.UTC(2026, 11, 24)); const rep = kv.gc_datafull_report && kv.gc_datafull_report[0];
  ok(r.ok && r.jobs && r.jobs.oldEst === 2 && rep.oldEst === 2, 'the nightly check writes the number', [r, rep]); ok(!JSON.stringify(kv.gc_office_tasks).includes('takeoff') && up.every(u => ['gc_datafull_report', 'gc_office_tasks'].includes(u[0])), 'no To-Do, no estimate is written');
  kv.estimates = [{ id: 9, lines: [{ id: 'x', qty: 1 }] }]; asked.length = 0; await DC.run(core, Date.UTC(2026, 11, 25)); ok(kv.gc_datafull_report[0].oldEst === 0 && !asked.includes('gc_pb_plans'), 'without such lines the plans are not even read'); }

console.log('7. the page');
const block = fs.readFileSync(ROOT + '/tools/wallstop2_block.js', 'utf8').trimEnd(); ok(idx.split(block).length === 2, 'the block is in the page word for word');
ok(/already patched/.test(execFileSync('python3', [ROOT + '/tools/patch_WALLSTOP2.py'], { encoding: 'utf8' })), 'the patch is idempotent');
{ const W = { GCAutoTakeoffCore: C, idbGet: async () => plans }, ctx = vm.createContext({ window: W, document: { querySelectorAll: () => [], getElementById: () => null }, console, Promise, Date }); vm.runInContext(block.replace(/<\/?script[^>]*>/g, ''), ctx);
  const A = W._gcEstWait, e = { id: 'E', fromPlan: 'P1', pbWait: [{ name: 'Drywall' }, { name: 'Paint' }, { name: 'Base' }], lines: [L({ cat: 'Siding' })] }; A.seen(plans[0]); const x = A.of(e), t = A.text(x);
  ok(t[0] === '3 lines are not measured yet and are missing here: drywall, paint, base' && t[1] === '1 line is from an old takeoff and not measured: siding', 'what the staff member reads', t); ok(!A.gate({ id: 'F', lines: [{ id: 'z', qty: 1 }] }, () => {}), 'an estimate without such lines is sent without a question'); }
{ const words = idx.split('From an old takeoff. Measure').length - 1; ok(words === 1, 'the words are in the page only in the note above the block (never in a proposal)', words); }
{ const app = fs.readFileSync(PB + 'app.js', 'utf8'); ok(/not measured yet/.test(app) && /'Measure now'/.test(app) && /'Open anyway'/.test(app) && /'Print anyway'/.test(app) && /modal'\)\.hidden && this\.toast\('Sent this job off/.test(app), 'PlanBuilder asks before a customer print; "Sent this job off?" waits while a window is open'); }
console.log(`\nWALLSTOP2 ${pass}/${pass + fail}${fail ? ' — ' + fail + ' FAILED' : ''}`); process.exit(fail ? 1 : 0);
