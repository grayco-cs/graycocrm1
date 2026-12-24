// test_P3DELEC.mjs <repo> [shots dir] — patch P3DELEC (owner 12/18: "Fix the electrical, make panels, sizes and circuits etc."):
// the ⚡ Electrical layer of the job's 🧊 3D model (GrayCo's own copy of Pascal Editor). Made-up people, jobs and plans only;
// offline harness (tools/tests/lib/wN/harness_N.mjs), nothing leaves this computer.
//   A. node: wire sizes from the breaker; the panel schedule (odd left / even right, a 2-pole takes two spaces, legs balanced);
//      the GFCI / AFCI / small-appliance warnings; the NEC 220 standard and optional dwelling calculations for a made-up
//      2,000 sq ft house against the hand-worked numbers below; an r274 scene (no electrical) → an empty model; the server's
//      "handoff" op (no prices, null for an old scene); the CRM's merge (qty + unit from the model, price from the price book only).
//   B. the browser: a PM opens a made-up job's 3D model from PlanBuilder, opens ⚡ Electrical, places a 200 A 120/240 V 40-space
//      main panel on a wall, 6 receptacles + 2 GFCI in the kitchen + 1 range point (by clicking the plan), makes two 20 A
//      small-appliance circuits and a 50 A 2-pole range circuit and assigns the devices by clicking them; checks the suggested
//      wire (12 AWG, 6 AWG), the schedule's numbering and balance, the 2-pole breaker on two spaces, the GFCI warning when a
//      kitchen receptacle goes on a non-GFCI circuit, the load calc from the model's room areas, the quantities against what was
//      drawn and the measured runs, "Send to estimate" (no prices), save + reload, and the CRM's "⚡ Electrical → estimate".
//   C. an r274 scene (saved before the electrical existed) still opens, with an empty electrical layer.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_P3DELEC.mjs <repo> [shots]
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const repo = path.resolve(process.argv[2] || '.');
const shots = process.argv[3] || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const done = () => { console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); };
const exists = p => fs.existsSync(path.join(repo, p));
const FT = 0.3048, IN = 0.0254;

console.log('== A. node: the electrical rules');
if (!exists('pascal3d-app/src/elec/nec.mjs')) { ok(false, 'the ⚡ Electrical rules exist (pascal3d-app/src/elec/nec.mjs)'); }
if (!exists('pascal3d-elec-crm.js')) ok(false, 'the CRM side exists (pascal3d-elec-crm.js: "⚡ Electrical → estimate")');
if (!exists('tools/patch_P3DELEC.py')) ok(false, 'index.html is changed by tools/patch_P3DELEC.py');
if (!exists('pascal3d-app/src/elec/nec.mjs')) done();
const N = await import(pathToFileURL(path.join(repo, 'pascal3d-app/src/elec/nec.mjs')).href);

ok([15, 20, 30, 40, 50, 60].map(N.wireFor).join(',') === '14,12,10,8,6,6', 'wire from the breaker: 15 A → 14 AWG, 20 → 12, 30 → 10, 40 → 8, 50 → 6, 60 → 6 (copper)', [15, 20, 30, 40, 50, 60].map(N.wireFor));
{
  const m = N.emptyModel(); const p = N.makePanel({ amps: 200, system: '120/240-1', spaces: 40, main: 'breaker' }); m.panels.push(p);
  const kit = [[0, 0], [6, 0], [6, 4], [0, 4]], liv = [[0, 4], [6, 4], [6, 9], [0, 9]];
  const rooms = [{ id: 'k', name: 'Kitchen', kind: 'kitchen', polygon: kit, sqft: 1 }, { id: 'l', name: 'Living room', kind: 'living', polygon: liv, sqft: 1 }];
  const g1 = N.makeDevice('gfci', { pos: [1, 0.1] }), k1 = N.makeDevice('duplex', { pos: [2, 0.1] }), g2 = N.makeDevice('gfci', { pos: [3, 0.1] }), k2 = N.makeDevice('duplex', { pos: [4, 0.1] }), rg = N.makeDevice('range', { pos: [5, 3.9] });
  m.devices.push(g1, k1, g2, k2, rg);
  const sa1 = N.makeCircuit(p.id, { desc: 'SA1', kind: 'sa', amps: 20, protection: 'AFCI', deviceIds: [g1.id, k1.id] });
  const sa2 = N.makeCircuit(p.id, { desc: 'SA2', kind: 'sa', amps: 20, protection: 'AFCI', deviceIds: [g2.id, k2.id] });
  const rc = N.makeCircuit(p.id, { desc: 'Range', kind: 'dedicated', amps: 50, poles: 2, deviceIds: [rg.id] });
  m.circuits.push(sa1, sa2, rc);
  const s = N.schedule(m, p.id), R = id => s.rows.find(r => r.circuit.id === id);
  ok(R(rc.id).spaces.join() === '1,3' && R(rc.id).legs.join() === 'A,B', 'the 50 A 2-pole range breaker takes two spaces (1 + 3), one on each leg', R(rc.id) && { sp: R(rc.id).spaces, legs: R(rc.id).legs });
  ok(R(sa1.id).spaces.join() === '2' && R(sa2.id).spaces.join() === '4' && R(sa1.id).legs[0] === 'A' && R(sa2.id).legs[0] === 'B' && s.used === 4, 'the 1-pole breakers go on the even (right) side, one per leg: 2 (A) and 4 (B); 4 spaces used', s.rows.map(r => [r.circuit.desc, r.spaces, r.legs]));
  ok(Math.abs(s.legs.A - s.legs.B) < 1e-6 && Math.abs(s.legs.A - (6000 + 360)) < 1e-6, 'legs balanced: A = B = 6,000 (half the range) + 360 VA', s.legs);
  ok(N.circuitWire(m, sa1).cable === '12/2 NM-B w/ ground' && N.circuitWire(m, rc).cable === '6/3 NM-B w/ ground', 'wire: 12/2 NM-B for the 20 A circuits, 6/3 NM-B for the range (needs a neutral)', [N.circuitWire(m, sa1).text, N.circuitWire(m, rc).text]);
  m.settings.occupancy = 'commercial';
  ok(/THHN/.test(N.circuitWire(m, rc).text) && N.circuitWire(m, rc).conductors === 4, 'commercial: THHN in conduit (3 current-carrying + ground)', N.circuitWire(m, rc).text);
  m.settings.occupancy = 'residential';
  let W = N.allWarnings(m, rooms);
  ok(!W.some(w => w.code === 'gfci' || w.code === 'afci' || w.code === 'sa2'), 'no GFCI / AFCI / small-appliance warning when every kitchen receptacle is after a GFCI on an AFCI 20 A SA circuit', W);
  const gen = N.makeCircuit(p.id, { desc: 'General', kind: 'general', amps: 20, protection: 'std', deviceIds: [k1.id] }); sa1.deviceIds = [g1.id]; m.circuits.push(gen);
  W = N.allWarnings(m, rooms);
  ok(W.some(w => w.code === 'gfci' && w.circuit === gen.id) && W.some(w => w.code === 'afci' && w.circuit === gen.id), 'a kitchen receptacle on a plain circuit → "needs GFCI (NEC 210.8)" and AFCI (210.12) warnings', W.map(w => w.code));
  m.circuits = m.circuits.filter(c => c.id !== gen.id && c.id !== sa2.id);
  ok(N.allWarnings(m, rooms).some(w => w.code === 'sa2'), 'only one small-appliance circuit → "the kitchen needs at least two 20 A small-appliance circuits"');
  const big = N.makeCircuit(p.id, { desc: 'Lots', amps: 15, kind: 'general' }); for (let i = 0; i < 9; i++) { const d = N.makeDevice('duplex', { pos: [1 + i * 0.3, 8.9] }); m.devices.push(d); big.deviceIds.push(d.id); } m.circuits.push(big);
  ok(N.circuitWarnings(m, big, rooms).some(w => w.code === 'count' && w.level === 'warn'), '9 outlets on a 15 A general circuit → a warning (typical 8), not an error');
  const wh = N.makeDevice('water_heater', { pos: [0.1, 6] }); m.devices.push(wh); const whc = N.makeCircuit(p.id, { desc: 'WH', amps: 20, poles: 2, kind: 'dedicated', deviceIds: [wh.id] }); m.circuits.push(whc);
  ok(N.circuitWarnings(m, whc, rooms).some(w => w.code === 'cont80'), 'a 4,500 VA water heater (continuous) on 20 A / 240 V → over 80 % warning');
  const tiny = N.makePanel({ spaces: 20, amps: 100 }); const mm = N.emptyModel(); mm.panels.push(tiny); for (let i = 0; i < 11; i++) mm.circuits.push(N.makeCircuit(tiny.id, { amps: 30, poles: 2 }));
  ok(N.schedule(mm, tiny.id).warnings.some(w => w.code === 'spaces'), 'a 20-space panel with 11 two-pole breakers → "out of spaces"');
}
/* NEC 220 standard method, made-up 2,000 sq ft house (hand-worked):
     general lighting   2,000 sq ft × 3 VA ............................. 6,000 VA
     small appliance    2 × 1,500 .......................................... 3,000
     laundry            1 × 1,500 .......................................... 1,500
                                                                    subtotal 10,500
     Table 220.42       first 3,000 at 100 % = 3,000; next 7,500 at 35 % = 2,625 → 5,625
     fixed appliances   water heater 4,500 + dishwasher 1,200 + disposal 1,176 + microwave 1,500 = 8,376; 4 or more × 75 % → 6,282
     dryer              larger of 5,000 or nameplate 5,000 ...................... 5,000
     range              one 12 kW range, Table 220.55 column C .................. 8,000
     HVAC               larger of heat 9,600 or cooling 5,000 ................... 9,600
     total              5,625 + 6,282 + 5,000 + 8,000 + 9,600 = 34,507 VA ÷ 240 V = 143.8 A → 150 A service and panel
   NEC 220.82 optional method, same house:
     general 6,000 + 3,000 + 1,500 + appliances at nameplate (12,000 + 5,000 + 4,500 + 1,200 + 1,176 + 1,500 = 25,376) = 35,876
     first 10,000 at 100 % + 25,876 at 40 % = 10,000 + 10,350.4 = 20,350.4
     HVAC larger of cooling 5,000 at 100 % or heat 9,600 at 65 % = 6,240 → total 26,590.4 VA ÷ 240 = 110.8 A → 125 A */
{
  const inp = { sqft: 2000, saCircuits: 2, laundryCircuits: 1, fixed: [{ va: 4500 }, { va: 1200 }, { va: 1176 }, { va: 1500 }], ranges: [{ va: 12000 }], dryers: [{ va: 5000 }], heat: [{ va: 9600 }], cool: [{ va: 5000 }], ev: [] };
  const st = N.dwellingStandard(inp);
  ok(st.totalVA === 34507 && st.amps === 143.8 && st.service === 150, 'NEC 220 standard, 2,000 sq ft house: 34,507 VA = 143.8 A → 150 A (hand-worked above)', { total: st.totalVA, amps: st.amps, service: st.service });
  ok(st.steps.map(x => x.va).join(',') === '6000,3000,1500,5625,6282,5000,8000,9600', 'each step of the working matches the hand calculation', st.steps.map(x => x.va));
  ok(/licensed electrician/.test(st.disclaimer) && /local code may differ/.test(st.disclaimer), 'labelled "Estimate to guide planning — final design and permit by a licensed electrician; local code may differ."');
  const op = N.dwellingOptional(inp);
  ok(op.totalVA === 26590 && op.amps === 110.8 && op.service === 125, 'NEC 220.82 optional: 26,590 VA = 110.8 A → 125 A (hand-worked above)', { total: op.totalVA, amps: op.amps, service: op.service });
  const D = { DEVICE_TYPES: N.DEVICE_TYPES };
  ok(D.DEVICE_TYPES.duplex.h === 16 && D.DEVICE_TYPES.switch.h === 48 && D.DEVICE_TYPES.counter.h === 42 && D.DEVICE_TYPES.range.va === 12000 && D.DEVICE_TYPES.range.volts === 240, 'standard heights 16" / 48" / 42"; a range point is 12,000 VA at 240 V (all editable)');
}
{
  const e = N.normalize(undefined);
  ok(e.v === 1 && !e.panels.length && !e.devices.length && !e.circuits.length && e.handoff === null, 'an r274 scene (no electrical) → an empty electrical model');
}
/* the server's "handoff" op */
const LIB = require(path.join(repo, 'netlify/functions/_lib/pascal3d.js'));
function memDeps(users){
  const M = new Map(); let t = Date.parse('2026-12-18T15:00:00Z');
  return { M, now: () => (t += 1000), get: async p => (M.has(p) ? JSON.parse(M.get(p)) : null), put: async (p, v) => { M.set(p, JSON.stringify(v)); return true; }, del: async l => { l.forEach(p => M.delete(p)); return l.length; },
    user: async e => (users || []).find(u => u.email === e) || null };
}
{
  const D = memDeps([{ email: 'pm@demo.test', role: 'Project Manager' }]), pm = { ok: true, email: 'pm@demo.test', role: 'staff' };
  const old = JSON.stringify({ nodes: { wall_1: { id: 'wall_1', type: 'wall' } }, rootNodeIds: [] });
  await LIB.act(D, pm, { op: 'save', id: 'P7', scene: old, baseRev: 0, editedAt: '2026-12-18T15:00:00.000Z' });
  let r = await LIB.act(D, pm, { op: 'handoff', id: 'P7' });
  ok(r.ok && r.handoff === null, 'handoff of an r274 scene (no electrical) → null', r);
  const withH = JSON.stringify({ nodes: {}, rootNodeIds: [], gcElectrical: { v: 1, handoff: { at: '2026-12-18T16:00:00.000Z', lines: [{ key: 'device:gfci', desc: 'GFCI receptacle', qty: 2, unit: 'EA', group: 'Devices', price: 99, cost: 12 }] } } });
  await LIB.act(D, pm, { op: 'save', id: 'P7', scene: withH, baseRev: 1, editedAt: '2026-12-18T16:00:00.000Z' });
  r = await LIB.act(D, pm, { op: 'handoff', id: 'P7' });
  ok(r.ok && r.handoff && r.handoff.lines.length === 1 && r.handoff.lines[0].qty === 2 && !/price|cost/i.test(JSON.stringify(r.handoff)), 'handoff returns quantities + units only (a stray price field never passes)', r);
  r = await LIB.act(D, { ok: true, email: 'crew@demo.test', role: 'staff' }, { op: 'handoff', id: 'P7' });
  ok(!r.ok && r.code === 403, 'a crew member is refused the handoff (same rule as the 3D model)');
}
/* the CRM's merge (pure) */
if (exists('pascal3d-elec-crm.js')) {
  const src = fs.readFileSync(path.join(repo, 'pascal3d-elec-crm.js'), 'utf8');
  const win = { document: { addEventListener() {} }, addEventListener() {} }; new Function('window', 'document', 'localStorage', 'fetch', src)(win, win.document, { getItem: () => null }, null);
  const est = { id: 'e1', lines: [{ desc: 'Framing', cost: 5, qty: 10, cat: 'Carpentry' }, { desc: 'GFCI receptacle', cost: 31, qty: 1, unit: 'per EA', p3de: { key: 'device:gfci' } }, { desc: 'Old thing', cost: 0, qty: 1, p3de: { key: 'device:gone' } }] };
  const h = { at: 'x', lines: [{ key: 'device:gfci', desc: 'GFCI receptacle', qty: 2, unit: 'EA' }, { key: 'device:duplex', desc: 'Duplex receptacle', qty: 6, unit: 'EA' }, { key: 'wire:12/2 NM-B w/ ground', desc: '12/2 NM-B w/ ground', qty: 120, unit: 'LF' }] };
  const res = win._gcP3DE.merge(est, h, [{ desc: 'Duplex receptacle', unit: 'EA', cost: 2.5 }], '2026-12-18T17:00:00.000Z');
  const L = k => est.lines.find(l => l.p3de && l.p3de.key === k);
  ok(L('device:gfci').qty === 2 && L('device:gfci').cost === 31 && L('device:duplex').cost === 2.5 && L('wire:12/2 NM-B w/ ground').cost === 0 && /price needed/.test(L('wire:12/2 NM-B w/ ground').notes) && L('wire:12/2 NM-B w/ ground').unit === 'per LF',
    'CRM merge: qty + unit from the model; price from the Rate Book or a price a person typed, else 0 "price needed"', est.lines);
  ok(est.lines.some(l => l.desc === 'Framing') && !L('device:gone') && est.p3deArchived.length === 1 && res.archived === 1, 'other lines untouched; a line that left the model is archived, not deleted', res);
}

/* ---------------------------------------------------------------- B. the browser */
console.log('== B. the browser: ⚡ Electrical in the 3D model');
if (!exists('pascal3d/index.html')) { ok(false, 'the built 3D page exists'); done(); }
const H = await import(pathToFileURL(path.join(repo, 'tools/tests/lib/wN/harness_N.mjs')).href);
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.resetCloud();
H.cset('users', [
  { id: 'u1', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Office Demo', email: mail('u-office'), role: 'Office Admin', active: true },
  { id: 'u5', name: 'Demo Estimator', email: mail('u-sbiffle'), role: 'Estimator', active: true },
  { id: 'u4', name: 'Demo PM', email: mail('u-pm'), role: 'Project Manager', active: true },
  { id: 'u6', name: 'Demo Crew', email: mail('u-crew'), role: 'Crew Lead', active: true }]);
H.cset('projects', [{ id: 'P1', po: 'PO-1001', name: 'Demo House Wiring', client: 'Demo Client A', address: '1 Demo St', type: 'Remodel', pm: 'Demo PM', status: 'Active', contract: 0, createdAt: ago(20), updatedAt: ago(1) },
  { id: 'P2', po: 'PO-1002', name: 'Demo Old Model', client: 'Demo Client B', address: '2 Demo St', type: 'Remodel', pm: 'Demo PM', status: 'Active', contract: 0, createdAt: ago(20), updatedAt: ago(1) }]);
/* the made-up plan: a 30 × 30 ft house — Kitchen 20 × 12, Dining 10 × 12, Living 30 × 18 (900 sq ft of rooms), 9 ft walls */
const W = (id, ax, ay, bx, by, o) => Object.assign({ id, a: { x: ax, y: ay }, b: { x: bx, y: by }, thickness: 0.5, height: 0, exterior: true, phase: 'new' }, o || {});
const PLAN = {
  schema: 1, id: 'prj-elec-1', name: 'Demo House plan', type: 'remodel', updated: '2026-12-18T15:00:00.000Z', crmJob: { pid: 'P1', name: 'Demo House Wiring', kind: 'job' },
  levels: [{ id: 'lvl-1', name: 'First floor', height: 9, elevation: 0,
    walls: [W('w1', 0, 0, 30, 0), W('w2', 30, 0, 30, 30), W('w3', 30, 30, 0, 30), W('w4', 0, 30, 0, 0), W('w5', 0, 12, 30, 12, { exterior: false, thickness: 0.375 }), W('w6', 20, 0, 20, 12, { exterior: false, thickness: 0.375 })],
    openings: [],
    rooms: [{ id: 'r1', name: 'Kitchen', points: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 12 }, { x: 0, y: 12 }] }, { id: 'r2', name: 'Dining', points: [{ x: 20, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 12 }, { x: 20, y: 12 }] },
      { id: 'r3', name: 'Living room', points: [{ x: 0, y: 12 }, { x: 30, y: 12 }, { x: 30, y: 30 }, { x: 0, y: 30 }] }],
    items: [] }],
  roofs: [], extraLines: []
};
const M = (x, y) => [(x - 15) * FT, (y - 15) * FT];   /* PlanBuilder feet → the 3D model's metres (the plan is centred on its walls) */

const F = require(path.join(repo, 'netlify/functions/pascal3d.js'));
const STORE = memDeps([]);
STORE.user = async e => (H.cget('users') || []).find(u => String(u.email).toLowerCase() === String(e).toLowerCase()) || null;
F._deps = STORE;
F._auth = async ev => {
  const t = String((ev.headers || {}).authorization || '').replace(/^Bearer\s+/i, ''); const m = /^utok-(u-[a-z0-9]+)-\d+$/.exec(t);
  const email = m ? mail(m[1]) : ''; if (!email) return { ok: false, code: 403, error: 'Not on the GrayCo staff list.' };
  const a = H.ACCOUNTS[email]; return { ok: true, email, name: a.name, role: a.role, admin: a.role === 'admin', office: a.role === 'office' };
};
const FN = [];
async function wire(A){
  A.hosts = []; A.p3dErrs = [];
  A.ctx.on('request', rq => { try { const u = new URL(rq.url()); const fr = rq.frame(); const from = fr ? fr.url() : ''; A.hosts.push({ host: u.host, scheme: u.protocol, p3d: /\/pascal3d\//.test(from) || /\/pascal3d\//.test(u.pathname) }); } catch (e) {} });
  await A.ctx.route('**/.netlify/functions/pascal3d', async r => {
    const rq = r.request(); const out = await F.handler({ httpMethod: rq.method(), headers: rq.headers(), body: rq.postData() || '' });
    let jb = {}; try { jb = JSON.parse(rq.postData() || '{}'); } catch (e) {} FN.push({ op: jb.op, status: out.statusCode });
    return r.fulfill({ status: out.statusCode, headers: { 'content-type': 'application/json' }, body: out.body });
  });
  A.page().on('pageerror', e => { A.p3dErrs.push(String(e && e.message || e).slice(0, 300)); });
}
const PLAN_INIT = `try { if (!localStorage.getItem('pb.projects.v1')) { localStorage.setItem('pb.projects.v1', ${JSON.stringify(JSON.stringify([{ id: PLAN.id, name: PLAN.name, updated: PLAN.updated }]))}); localStorage.setItem('pb.project.v1.${PLAN.id}', ${JSON.stringify(JSON.stringify(PLAN))}); } } catch (e) {}`;
const cur = id => { const v = STORE.M.get('jobs/' + id + '/current.json'); return v ? JSON.parse(v) : null; };
const shot = async (A, name) => { if (shots) { try { await A.page().screenshot({ path: path.join(shots, name) }); } catch (e) { console.log('     (screenshot ' + name + ' failed: ' + e.message + ')'); } } };

const A = await H.computer('pm', { build: repo, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, init: [PLAN_INIT] });
await wire(A);
let fr = null;
const frame = () => A.page().frames().find(f => /\/pascal3d\//.test(f.url()));
const fe = (fn, arg) => fr.evaluate(fn, arg);
const fwait = (fn, arg, ms) => fr.waitForFunction(fn, arg, { timeout: ms || 30000 }).then(() => true, () => false);
async function clickPlan(x, z){
  await fe(() => { const s = document.querySelector('[data-p3e-plan]'); if (s) s.scrollIntoView({ block: 'center' }); });
  await sleep(150);
  const p = await fe(([a, b]) => window.__p3dElec.planPoint(a, b), [x, z]);
  if (!p) throw new Error('no plan on screen');
  await A.page().mouse.click(p.x, p.y);
  await sleep(250);
}
async function tab(k){ await fr.click('[data-p3e-tab="' + k + '"]'); await sleep(300); }
async function place(type, xft, yft){
  const before = await fe(() => window.__p3dElec.model().devices.length);
  await fr.click('[data-p3e-place="' + type + '"]'); await sleep(150);
  await clickPlan(...M(xft, yft));
  const after = await fe(() => window.__p3dElec.model().devices.length);
  return after === before + 1 ? await fe(() => { const d = window.__p3dElec.model().devices; return d[d.length - 1]; }) : null;
}
async function makeCircuit(o){
  await tab('circuits');
  await fr.selectOption('[data-p3e-cf="kind"]', o.kind);
  await fr.fill('[data-p3e-cf="desc"]', o.desc);
  await fr.selectOption('[data-p3e-cf="amps"]', String(o.amps));
  await fr.selectOption('[data-p3e-cf="poles"]', String(o.poles));
  await fr.selectOption('[data-p3e-cf="protection"]', o.protection);
  await fr.click('[data-p3e-mkckt]'); await sleep(300);
  return fe(d => window.__p3dElec.model().circuits.find(c => c.desc === d), o.desc);
}
async function assign(cid, devs){
  await tab('circuits');
  await fr.click('[data-p3e-assign="' + cid + '"]'); await sleep(300);
  for (const d of devs) await clickPlan(d.pos[0], d.pos[1]);
  await fr.click('[data-p3e-tool="select"]').catch(() => {});
}
try {
  ok(await H.signIn(A, mail('u-pm'), 20000), 'the PM is signed in');
  await H.waitFor(A, () => !!(window._crm && (window._crm.users || []).length >= 5 && typeof window._setView === 'function'), null, 90000);
  await sleep(4000);
  await A.ev(() => { try { sessionStorage.setItem('grayco_openpid', 'P1'); } catch (e) {} window._setView('planbuilder'); });
  const btns = await H.waitFor(A, () => { const a = document.querySelector('.mws-pbh [data-p3d-open]'), b = document.querySelector('.mws-pbh [data-p3de-pull]'); return a ? { p3d: !!a, pull: b ? b.textContent.trim() : '' } : null; }, null, 30000);
  ok(btns && btns.pull === '⚡ Electrical → estimate', 'PlanBuilder shows "⚡ Electrical → estimate" next to "🧊 3D model" for the PM', btns);
  await A.ev(() => { document.querySelectorAll('#_dailyDig,#_gcHelpWelcome').forEach(o => o.remove()); });
  await H.mclick(A.page(), '.mws-pbmore > summary'); /* patch PBSIMPLE */ await H.mclick(A.page(), '.mws-pbh [data-p3d-open]');
  for (let i = 0; i < 120 && !fr; i++) { await sleep(500); fr = frame(); }
  const ready = fr && await fwait(() => window.__p3d && window.__p3d.conversion() && window.__p3d.walls().length >= 6 && /All saved/.test(window.__p3d.status().text), null, 180000);
  ok(ready, 'the 3D model opened from the plan and saved (6 walls)', fr && await fe(() => window.__p3d && { conv: window.__p3d.conversion(), st: window.__p3d.status() }).catch(e => String(e)));
  /* ⚡ Electrical */
  const has = fr && await fr.$('[data-p3d-elec]');
  ok(!!has, 'the 3D page has an "⚡ Electrical" button');
  if (!has) throw new Error('no electrical');
  await fr.click('[data-p3d-elec]');
  ok(await fwait(() => !!document.querySelector('[data-p3e-drawer]') && !!window.__p3dElec), 'it opens the Electrical drawer');
  const g = await fe(() => window.__p3dElec.geo());
  ok(g.rooms.length === 3 && Math.abs(g.rooms.reduce((t, r) => t + r.sqft, 0) - 900) < 1, 'the plan shows the model\'s 3 rooms (900 sq ft)', g.rooms.map(r => [r.name, Math.round(r.sqft)]));
  /* the panel */
  await tab('panels');
  await fr.click('[data-p3e-pkind="main"]');
  await fr.selectOption('[data-p3e-pf="amps"]', '200'); await fr.selectOption('[data-p3e-pf="system"]', '120/240-1'); await fr.selectOption('[data-p3e-pf="spaces"]', '40'); await fr.selectOption('[data-p3e-pf="main"]', 'breaker');
  await fr.click('[data-p3e-placepanel]'); await sleep(300);
  await clickPlan(...M(0.4, 26));
  const panel = await fe(() => window.__p3dElec.model().panels[0]);
  ok(panel && panel.amps === 200 && panel.system === '120/240-1' && panel.spaces === 40 && panel.main === 'breaker' && panel.wallId && Math.abs(panel.pos[0] - M(0, 0)[0]) < 0.2, 'a 200 A 120/240 V 40-space main-breaker panel is placed on the living-room wall', panel);
  await shot(A, 'p3delec_panel.png');
  /* the devices */
  const gf1 = await place('gfci', 4, 0.4), gf2 = await place('gfci', 12, 0.4);
  const k1 = await place('duplex', 0.4, 4), k2 = await place('duplex', 0.4, 9);
  const d1 = await place('duplex', 25, 0.4), d2 = await place('duplex', 29.6, 6);
  const l1 = await place('duplex', 0.4, 20), l2 = await place('duplex', 15, 29.6);
  const rg = await place('range', 16, 11.6);
  const devs = [gf1, gf2, k1, k2, d1, d2, l1, l2, rg];
  ok(devs.every(Boolean), 'all 9 devices placed by clicking the plan (2 GFCI, 6 receptacles, 1 range point)', devs.map(d => d && d.type));
  ok(gf1 && gf1.h === 42 && k1.h === 42 && l1.h === 16 && rg && rg.va === 12000 && rg.volts === 240, 'kitchen receptacles at 42" (counter), living-room at 16"; the range point 12,000 VA at 240 V', devs.map(d => d && [d.type, d.h, d.room]));
  ok(gf1 && gf1.room === 'Kitchen' && d1.room === 'Dining' && l2.room === 'Living room' && rg.room === 'Kitchen', 'each device knows its room from the model', devs.map(d => d && d.room));
  await shot(A, 'p3delec_devices.png');
  /* the circuits */
  const sa1 = await makeCircuit({ kind: 'sa', desc: 'Small appliance 1', amps: 20, poles: 1, protection: 'AFCI' });
  await assign(sa1.id, [gf1, k1, d1]);
  const sa2 = await makeCircuit({ kind: 'sa', desc: 'Small appliance 2', amps: 20, poles: 1, protection: 'AFCI' });
  await assign(sa2.id, [gf2, k2, d2]);
  const rc = await makeCircuit({ kind: 'dedicated', desc: 'Range', amps: 50, poles: 2, protection: 'std' });
  await assign(rc.id, [rg]);
  let mdl = await fe(() => window.__p3dElec.model());
  const C = id => mdl.circuits.find(c => c.id === id);
  ok(C(sa1.id).deviceIds.join() === [gf1.id, k1.id, d1.id].join() && C(sa2.id).deviceIds.join() === [gf2.id, k2.id, d2.id].join() && C(rc.id).deviceIds.join() === rg.id, 'devices assigned by clicking them (GFCI first on each small-appliance circuit)', mdl.circuits.map(c => [c.desc, c.deviceIds.length]));
  await tab('circuits');
  const cards = await fe(() => [...document.querySelectorAll('[data-p3e-ckt]')].map(c => ({ id: c.getAttribute('data-p3e-ckt'), breaker: (c.querySelector('[data-p3e-breaker]') || {}).textContent, wire: (c.querySelector('[data-p3e-wire]') || {}).textContent, len: (c.querySelector('[data-p3e-len]') || {}).textContent, warns: [...c.querySelectorAll('[data-p3e-cwarn]')].map(w => w.getAttribute('data-p3e-cwarn')) })));
  const card = id => cards.find(c => c.id === id) || {};
  ok(/^12\/2 NM-B/.test(card(sa1.id).wire) && /^12\/2 NM-B/.test(card(sa2.id).wire) && /^6\/3 NM-B/.test(card(rc.id).wire), 'suggested wire on screen: 12 AWG (12/2 NM-B) for the 20 A circuits, 6 AWG (6/3 NM-B) for the 50 A range', cards.map(c => c.wire));
  ok(card(rc.id).breaker === '50 A 2-pole breaker' && card(sa1.id).breaker === '20 A 1-pole AFCI breaker', 'breakers: 50 A 2-pole, 20 A 1-pole AFCI', cards.map(c => c.breaker));
  ok(cards.every(c => !c.warns.includes('gfci')) && !(await fe(() => window.__p3dElec.warnings().some(w => w.code === 'sa2'))), 'no GFCI warning (each kitchen receptacle is after a GFCI) and no "two small-appliance circuits" warning');
  /* the run: measured from the model — up from the panel to the 9 ft ceiling, square along it, down to each device */
  const runs = await fe(() => window.__p3dElec.runs());
  const Hc = await fe(() => Math.max(...window.__p3d.walls().map(w => w.height || 0)));
  const byHand = (c) => { let t = 0, a = { pos: panel.pos, h: (+panel.h || 60) * IN }; c.deviceIds.forEach(id => { const d = mdl.devices.find(x => x.id === id), b = { pos: d.pos, h: d.h * IN }; t += (Hc - a.h) + Math.abs(b.pos[0] - a.pos[0]) + Math.abs(b.pos[1] - a.pos[1]) + (Hc - b.h); a = b; }); return t / FT; };
  const run = id => runs.find(r => r.id === id).ft;
  ok(Math.abs(Hc - 9 * FT) < 0.01 && [sa1.id, sa2.id, rc.id].every(id => Math.abs(run(id) - byHand(C(id))) < 0.05) && run(rc.id) > 20, 'each run\'s length = up to the 9 ft ceiling + along it + down, from the model (range run ' + run(rc.id).toFixed(1) + ' ft)', { runs, hand: [sa1.id, sa2.id, rc.id].map(id => byHand(C(id))) });
  ok(/ft run/.test(card(rc.id).len) && Math.abs(parseFloat(card(rc.id).len) - run(rc.id)) < 0.11, 'the run length shows in feet on the circuit', card(rc.id).len);
  await tab('circuits'); await fr.click('[data-p3e-assign="' + rc.id + '"]'); await sleep(400);
  await shot(A, 'p3delec_circuit_run.png');
  await fr.click('[data-p3e-tool="select"]').catch(() => {});
  /* the schedule */
  const sch = await fe(pid => window.__p3dElec.schedule(pid), panel.id);
  const S = id => sch.rows.find(r => r.id === id) || {};
  ok(S(rc.id).spaces && S(rc.id).spaces.join() === '1,3' && S(rc.id).legs.join() === 'A,B', 'schedule: the 2-pole range breaker takes spaces 1 and 3 (legs A and B)', sch.rows);
  ok(S(sa1.id).spaces && S(sa1.id).spaces.join() === '2' && S(sa2.id).spaces.join() === '4' && S(sa1.id).legs[0] === 'A' && S(sa2.id).legs[0] === 'B' && sch.used === 4 && sch.free === 36, 'the 20 A breakers on 2 (A) and 4 (B) — even on the right; 4 of 40 spaces used', sch.rows.map(r => [r.desc, r.spaces, r.legs]));
  ok(Math.abs(sch.legs.A - sch.legs.B) < 1e-6 && Math.abs(sch.legs.A - 6540) < 1e-6, 'legs balanced: A = B = 6,540 VA (half the range + 3 × 180)', sch.legs);
  await tab('schedule');
  const grid = await fe(() => [...document.querySelectorAll('[data-p3e-row]')].slice(0, 3).map(r => [...r.children].map(td => td.textContent.trim())));
  ok(grid.length === 3 && grid[0][0] === '1' && grid[0][1] === 'Range' && grid[0][2] === '50/2P' && grid[0][3] === '6 AWG' && grid[0][6] === '2' && grid[0][7] === 'Small appliance 1' && grid[0][9] === '12 AWG' && grid[1][0] === '3' && grid[1][1] === '↑ Range' && grid[1][4] === '4' && grid[1][5] === 'Small appliance 2', 'the printed schedule: 1 Range | 2 Small appliance; 3 ↑ Range (same breaker) | 4 …', grid);
  ok(await fe(() => !!document.querySelector('[data-p3e-print]') && /licensed electrician/.test(document.querySelector('[data-p3e-schedule]').innerText)), 'Print / save as PDF button; the schedule carries the planning disclaimer');
  await shot(A, 'p3delec_schedule.png');
  /* the GFCI warning: a kitchen receptacle on a plain (non-GFCI) circuit */
  const gen = await makeCircuit({ kind: 'general', desc: 'Test general', amps: 20, poles: 1, protection: 'std' });
  await assign(gen.id, [k1]);
  await tab('circuits');
  const gw = await fe(id => [...document.querySelectorAll('[data-p3e-ckt="' + id + '"] [data-p3e-cwarn]')].map(w => ({ c: w.getAttribute('data-p3e-cwarn'), t: w.textContent })), gen.id);
  ok(gw.some(w => w.c === 'gfci' && /Kitchen/.test(w.t) && /210\.8/.test(w.t)), 'a kitchen receptacle put on a non-GFCI circuit → "needs GFCI protection (NEC 210.8)" shows', gw);
  await assign(sa1.id, [k1]);
  await tab('circuits');
  await fr.click('[data-p3e-delckt="' + gen.id + '"]'); await sleep(400);
  mdl = await fe(() => window.__p3dElec.model());
  ok(!mdl.circuits.find(c => c.id === gen.id) && C(sa1.id).deviceIds.includes(k1.id) && !(await fe(() => window.__p3dElec.warnings().some(w => w.code === 'gfci'))), 'back on its GFCI-protected circuit, the warning is gone; the test circuit deleted');
  /* the load calc from the model: 900 sq ft × 3 = 2,700 + 3,000 + 1,500 = 7,200 → 3,000 + 4,200 × 35 % = 4,470; range 8,000 → 12,470 VA ÷ 240 = 52 A → 100 A minimum */
  await tab('calc');
  const calc = await fe(() => ({ sqft: (document.querySelector('[data-p3e-sqft]') || {}).textContent, total: (document.querySelector('[data-p3e-total]') || {}).textContent, service: (document.querySelector('[data-p3e-service]') || {}).textContent, disc: (document.querySelector('[data-p3e-disclaimer]') || {}).textContent }));
  ok(calc.sqft === '900' && calc.total === '12,470' && /100 A/.test(calc.service), 'load calc from the model\'s rooms: 900 sq ft → 12,470 VA → 100 A service and panel', calc);
  ok(/Estimate to guide planning — final design and permit by a licensed electrician; local code may differ\./.test(calc.disc), 'the calc is labelled "Estimate to guide planning — final design and permit by a licensed electrician; local code may differ."', calc.disc);
  await shot(A, 'p3delec_load_calc.png');
  /* quantities: exactly what was drawn */
  await tab('qty');
  const q = await fe(() => window.__p3dElec.quantities());
  const Q = desc => (q.lines.find(l => l.desc === desc) || {}).qty;
  const runsNow = await fe(() => window.__p3dElec.runs());
  const rn = id => runsNow.find(r => r.id === id).ft;
  const w12 = Math.ceil((rn(sa1.id) + rn(sa2.id)) * 1.1), w6 = Math.ceil(rn(rc.id) * 1.1);
  ok(Q('200 A 120/240 V single-phase 40-space main-breaker panel') === 1 && Q('20 A 1-pole AFCI breaker') === 2 && Q('50 A 2-pole breaker') === 1 && Q('Duplex receptacle') === 6 && Q('GFCI receptacle') === 2 && Q('Range point') === 1,
    'quantities: 1 panel, 2 × 20 A AFCI + 1 × 50 A 2-pole breakers, 6 receptacles, 2 GFCI, 1 range point', q.lines.map(l => [l.desc, l.qty, l.unit]));
  ok(Q('12/2 NM-B w/ ground') === w12 && Q('6/3 NM-B w/ ground') === w6 && q.lines.length === 8, 'wire by gauge = the measured runs + 10 %: 12/2 ' + w12 + ' LF, 6/3 ' + w6 + ' LF; nothing else invented', q.lines.length);
  const txt = await fe(() => document.querySelector('[data-p3e-qty]').innerText);
  ok(!/\$\s?\d|price:|cost:/i.test(txt) && !/\$\s?\d/.test(await fe(() => document.body.innerText)), 'no prices on the quantities list or anywhere on the 3D page');
  await shot(A, 'p3delec_quantities.png');
  /* Send to estimate */
  const revBefore = await fe(() => window.__p3d.rev());
  await fr.click('[data-p3e-send]');
  const sent = await fwait(b => window.__p3d.rev() > b && !window.__p3d.saving() && /All saved/.test(window.__p3d.status().text), revBefore, 60000);
  const c1 = cur('P1'), sc = c1 && JSON.parse(c1.scene);
  ok(sent && sc && sc.gcElectrical && sc.gcElectrical.handoff && sc.gcElectrical.handoff.lines.length === 8, 'Send to estimate: the payload is saved with the scene (8 lines), through the same save (rev ' + (c1 && c1.rev) + ')', sc && sc.gcElectrical && sc.gcElectrical.handoff);
  ok(sc && !/"(price|unitPrice|cost|uc)"\s*:/.test(c1.scene), 'no price fields anywhere in the saved scene');
  ok(c1 && (c1.history || []).length >= 1, 'the replaced copy is in the version archive', c1 && c1.history.length);
  /* reload: everything is still there */
  await fe(() => location.reload()); await sleep(1500); fr = frame();
  const back = fr && await fwait(() => window.__p3d && window.__p3d.walls().length >= 6 && /All saved/.test(window.__p3d.status().text) && window.__p3dElec, null, 180000);
  const m2 = back && await fe(() => window.__p3dElec.model());
  ok(m2 && m2.panels.length === 1 && m2.devices.length === 9 && m2.circuits.length === 3 && m2.handoff && m2.handoff.lines.length === 8 && m2.circuits.find(c => c.id === rc.id).deviceIds[0] === rg.id, 'after a reload: 1 panel, 9 devices, 3 circuits and the handoff are back (the saved copy)', m2 && { p: m2.panels.length, d: m2.devices.length, c: m2.circuits.length });
  const sch2 = back && await fe(pid => window.__p3dElec.schedule(pid), panel.id);
  ok(sch2 && JSON.stringify(sch2.rows.map(r => [r.id, r.spaces])) === JSON.stringify(sch.rows.filter(r => r.id !== gen.id).map(r => [r.id, r.spaces])), 'the schedule is the same after the reload');
  ok(await fe(() => !window.__p3dElec.ui().open), 'the drawer starts closed (the 3D model first)');
  const errs = A.p3dErrs.filter(e => !/WebGPU|GPUAdapter|software|swiftshader|webgl/i.test(e));
  ok(!errs.length, 'no page errors', A.p3dErrs);
  /* the 3D layer is in the scene (headless may draw it blank — the scene graph is checked) */
  await fr.click('[data-p3d-close]').catch(() => {});
  await H.waitFor(A, () => !document.getElementById('gc-p3d-sheet'), null, 8000);
  /* the CRM's button: into the job's estimate, no prices from the model */
  await A.ev(() => { try { sessionStorage.setItem('grayco_openpid', 'P1'); } catch (e) {} window._setView('planbuilder'); });
  await H.waitFor(A, () => !!document.querySelector('.mws-pbh [data-p3de-pull]'), null, 20000);
  await H.mclick(A.page(), '.mws-pbmore > summary'); /* patch PBSIMPLE */ await H.mclick(A.page(), '.mws-pbh [data-p3de-pull]');
  const noteTxt = await H.waitFor(A, () => { const n = window._gcP3DE && window._gcP3DE.lastNote(); return n && /electrical lines/.test(n) ? n : null; }, null, 30000);
  ok(!!noteTxt, 'the CRM button says how many electrical lines went into the estimate', noteTxt || await A.ev(() => window._gcP3DE && window._gcP3DE.lastNote()));
  const est = await A.ev(async () => { const PB = window._gcPBEST; const L = (window._crm && window._crm.estimates) || []; let e = L.find(x => x && /^est_p3de_P1$/.test(x.id)); if (!e && PB && PB._newestEst) e = await PB._newestEst('est_p3de_P1'); return e ? { id: e.id, pid: e.pid, name: e.name, lines: (e.lines || []).map(l => ({ desc: l.desc, qty: l.qty, unit: l.unit, cost: l.cost, notes: l.notes, cat: l.cat, key: l.p3de && l.p3de.key })) } : null; });
  const hl = sc.gcElectrical.handoff.lines;
  ok(est && est.pid === 'P1' && est.lines.length === 8 && hl.every(h => est.lines.some(l => l.key === h.key && l.qty === h.qty && l.unit === 'per ' + h.unit && l.cat === 'Electrical')), 'the job\'s estimate has the 8 Electrical lines with the model\'s quantity and unit', est);
  ok(est && est.lines.every(l => l.cost === 0 && /price needed/.test(l.notes)), 'no prices came from the model: each line waits for the price book ("price needed" — this made-up Rate Book has none)', est && est.lines.map(l => [l.desc, l.cost, l.notes]));
  const bad = A.hosts.filter(h => h.p3d && !/^(data|blob):$/.test(h.scheme) && h.host !== 'app.local' && h.host !== H.SBH);
  ok(!bad.length, 'the 3D page asked no host but our own and Supabase', bad.slice(0, 8));
} catch (e) { ok(false, 'section B ran without throwing', String(e && e.stack || e).slice(0, 900)); }
await A.close();

/* ---------------------------------------------------------------- C. an r274 scene (no electrical) still opens */
console.log('== C. an r274 scene (saved before the electrical) still opens');
{
  const old = cur('P1') ? JSON.parse(cur('P1').scene) : null;
  if (old) { delete old.gcElectrical; await STORE.put('jobs/P2/current.json', { v: 1, id: 'P2', name: 'Demo Old Model', rev: 3, at: '2026-12-17T20:00:00.000Z', by: mail('u-pm'), editedAt: '2026-12-17T20:00:00.000Z', scene: JSON.stringify(old), history: [] }); }
  const B = await H.computer('pm2', { build: repo, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await wire(B);
  try {
    ok(await H.signIn(B, mail('u-pm'), 20000), 'signed in');
    await B.page().goto('http://app.local/pascal3d/?id=P2&name=Demo%20Old%20Model', { waitUntil: 'domcontentloaded' });
    const st = await H.waitFor(B, () => (window.__p3d && window.__p3d.walls().length >= 6 && /All saved/.test(window.__p3d.status().text) && window.__p3dElec) ? { walls: window.__p3d.walls().length, m: window.__p3dElec.model() } : null, null, 180000);
    ok(st && st.walls >= 6 && st.m.panels.length === 0 && st.m.devices.length === 0 && st.m.circuits.length === 0, 'the r274 scene opens with its walls and an empty electrical layer', st && { walls: st.walls, p: st.m.panels.length });
    await B.page().click('[data-p3d-elec]');
    const empty = await H.waitFor(B, () => { const d = document.querySelector('[data-p3e-drawer]'); return d ? d.innerText.slice(0, 200) : null; }, null, 10000);
    ok(!!empty, 'its Electrical drawer opens (nothing drawn yet)');
    const errs = B.p3dErrs.filter(e => !/WebGPU|GPUAdapter|software|swiftshader|webgl/i.test(e));
    ok(!errs.length, 'no page errors on the old scene', B.p3dErrs);
    ok(cur('P2').rev === 3, 'opening an old scene does not rewrite it', cur('P2').rev);
  } catch (e) { ok(false, 'section C ran without throwing', String(e && e.stack || e).slice(0, 600)); }
  await B.close();
}
done();
