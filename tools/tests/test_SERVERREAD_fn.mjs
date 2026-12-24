// test_SERVERREAD_fn.mjs: owner 12/23 — auto takeoffs "should be ready within 4 hours after posting plans into our CRM as soon as we get the lead".
// Plans land on a Priority 9 lead while NOBODY has the CRM open → the server reads them with the real reader and the takeoff, scope, material
// list and 3D model are on the lead. Too big / a link only → left for an open page; still not ready after 4 hours → one office To-Do, closed by itself.
// ROOT=<dir with only the shipped files> runs the reader from there (what Netlify ships). Made-up plans; no network.
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url'; import zlib from 'zlib';
const require = createRequire(import.meta.url), R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
if (process.env.ROOT) process.env.LAMBDA_TASK_ROOT = process.env.ROOT;
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 600))); };
process.env.SUPABASE_SERVICE_KEY = 'test-key';
const AR = require(R + '/netlify/functions/_lib/autoread.js'), A = require(R + '/netlify/functions/_lib/autotakeoff.js'), C = require(R + '/autotakeoff-core.js');
AR.fill(); const G = await import(R + '/planbuilder/tests/plangen.mjs');
let T = Date.parse('2026-12-23T15:00:00Z'); const v = {}, lists = {}; let tick = 0;
const deps = { kvGet: async k => (v[k] ? JSON.parse(JSON.stringify(v[k])) : null), kvList: async k => JSON.parse(JSON.stringify(lists[k] || [])), kvPut: async (k, val, at) => { if ((v[k] ? v[k].at : undefined) !== (at || undefined) && at) return false; if (!at && v[k]) return false; v[k] = { value: JSON.parse(JSON.stringify(val)), at: 'v' + (++tick) }; return true; }, now: () => new Date(T).toISOString(), secret: () => 's' };
const REF = 'sb:crm-files/' + 'a'.repeat(64) + '.pdf', REF2 = 'sb:crm-files/' + 'b'.repeat(64) + '.pdf', plan = G.houseOne().bytes; let asked = [], tasks = [];
AR._D.now = () => T; AR._D.file = async (b, p) => { asked.push(b + '/' + p.slice(0, 4)); if (p[0] === 'b') { const e = new Error('The plan set is too big for the server.'); e.page = true; throw e; } return new Uint8Array(plan); };
AR._D.tasks = async () => tasks; AR._D.upd = async m => { const x = m(tasks); if (x) tasks = x.list; return { ok: true }; };
const lead = (id, o) => Object.assign({ id, name: 'Demo ' + id, stage: 'New Lead', priority: 9, bidDue: '2027-01-05', files: [{ ref: REF, name: 'Plan set.pdf', kind: 'plans', size: 5e6 }] }, o);
lists.leads = [lead('L1'), lead('L2', { files: [{ ref: REF2, name: 'Plans big.pdf', kind: 'plans', size: 2e8 }] }), lead('L3', { priority: 5 })];
v.__est__gc_rates_v3 = { at: 'r', value: [{ id: 'r1', type: 'material', desc: 'Drywall 1/2 4x8 sheet', cost: 14.5, unit: 'sheet', updatedAt: '2026-12-01' }, { id: 'r2', type: 'labor', desc: 'Hang drywall', cost: 40, unit: 'hr' }] };
let sw = await A.sweepLeads(deps, { leads: lists.leads, keep: {} }, { roleFn: () => 'sub' }); ok(sw.queued === 2, 'the plans of the two Priority 9 leads are queued, the Priority 5 one is not', sw);
const EST = { ok: true, email: 'e@grayco-cs.com', role: 'Estimator', name: 'Demo Est', staff: true };
let pg = await A.act(deps, EST, { action: 'queue-claim' }); ok(!pg.item, 'an open page does not take it: the server goes first (no work on people\'s computers)', pg);
let kicked = 0; const kick = async () => { kicked++; return true; };
let w = await AR.watch({ deps, leads: lists.leads, kick }); ok(w.waiting === 2 && kicked === 1 && !tasks.length, 'something waits → the reader is started, nobody is told anything', w);
const t0 = Date.now(), real = AR._D.now; AR._D.now = () => T + (Date.now() - t0);
let r = await AR.run({ deps }); console.log('   read in ' + (Date.now() - t0) + ' ms on node ' + process.version, JSON.stringify(r)); AR._D.now = real;
ok(r.read === 1 && r.toPage === 1 && !r.failed, 'one read, the one that is too big left for a page', r);
const rec = v[C.key('L1')] && v[C.key('L1')].value; ok(rec && Object.keys(rec.trades).length > 3 && rec.status.state === 'ready' && rec.by === 'auto@server', 'the takeoff is on the lead, ready', rec && [Object.keys(rec.trades), rec.status, rec.by]);
ok(rec && rec.plansAt === new Date(T).toISOString(), 'when the plans came is kept', rec && rec.plansAt);
ok(rec && rec.model3d && rec.model3d.levels > 0 && v[C.key3d('L1')], 'with the 3D model', rec && rec.model3d);
const sc = C.scopeOf(rec || {}); ok(sc.trades.length > 2 && !/\$\s?\d/.test(sc.text), 'and the written scope, no prices in it', sc.text.slice(0, 200));
const pe = C.prelimEstimate(rec || {}); console.log('   estimate: ' + pe.priced + ' priced, ' + pe.priceNeeded + ' need a price, total ' + pe.total);
ok(pe.trades.length > 2 && pe.trades.every(t => t.labor === 'Sub needed') && (pe.priceNeeded > 0 || pe.held > 0) && pe.total === null, 'a preliminary estimate: amounts nobody counted wait, labor = Sub needed', pe.trades.map(t => t.name));
{ const AT = await import(R + '/planbuilder/js/autotakeoff.js'), x = AT.applyManual(rec, 'drywall', [{ item: 'Wall board, 1/2 in', qty: 640, unit: 'SF' }], 'Est Demo'); x.trades.drywall = AT.repriceTrade('drywall', x.trades.drywall, rec.rulesUsed || {}, {}); const p2 = C.prelimEstimate(x), d = p2.trades.find(t => t.k === 'drywall'); ok(p2.priceNeeded > 0 && d && d.lines.length && d.lines.every(l => l.qty > 0 && l.amount === null), 'a typed amount with no price in our books = "price needed", never a made-up price', d); }
ok(pe.trades.every(t => t.lines.every(l => l.amount == null || /Rate Book|Products/.test(l.from))), 'every price says which of our books it came from');
ok(!Object.values((rec || {}).trades || {}).some(t => (t.materials || []).some(m => m.unitPrice != null)), 'nothing is an approved price by itself');
pg = await A.act(deps, EST, { action: 'queue-claim' }); ok(pg.item && pg.item.jobId === 'L2', 'an open page takes the big one', pg);
await A.act(deps, EST, { action: 'queue-done', id: pg.item.id, failed: true, why: 'Scanned pages only.' });
const rv = await A.act(deps, EST, { action: 'review', jobId: 'L1' }); ok(rv.ok && v[C.key('L1')].value.reviewed.name === 'Demo Est', '"I checked it" keeps who and when', rv);
const mk = await A.act(deps, { ok: true, email: 'm@grayco-cs.com', role: 'Marketing Manager', staff: true }, { action: 'review', jobId: 'L1' }); ok(!mk.ok, 'marketing cannot');
await A.act(deps, EST, { action: 'save', jobId: 'L1', record: rec }); ok(!v[C.key('L1')].value.reviewed, 'a new run needs a new look');
T += 3 * 3600e3; await AR.watch({ deps, leads: lists.leads, kick }); ok(!tasks.length, '3 hours: no To-Do yet');
T += 1.1 * 3600e3; w = await AR.watch({ deps, leads: lists.leads, kick }); ok(tasks.length === 1 && /Demo L2/.test(tasks[0].label) && /Scanned pages only/.test(tasks[0].note) && tasks[0].leadId === 'L2', '4 hours and still not ready → one office To-Do that says why', tasks);
await AR.watch({ deps, leads: lists.leads, kick }); ok(tasks.length === 1, 'ten minutes later: not a second one');
v[C.QUEUE_KEY].value.list.find(x => x.jobId === 'L2').state = 'done'; await AR.watch({ deps, leads: lists.leads, kick }); ok(tasks[0].done && tasks.length === 1, 'the takeoff got ready → it closes by itself', tasks);
const bad = await AR.handler({ httpMethod: 'POST', headers: {} }); ok(bad.statusCode === 401, 'nobody else can start the reader');
const ts = String(Date.now()); ok(AR.handoffOk({ 'x-ar-ts': ts, 'x-ar-sig': AR.sig(ts) }) && !AR.handoffOk({ 'x-ar-ts': ts, 'x-ar-sig': 'f'.repeat(64) }), 'only our own signed hand-off');
console.log('SERVERREAD ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
