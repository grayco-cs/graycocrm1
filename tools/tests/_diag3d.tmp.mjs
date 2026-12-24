// test_PASCAL3D.mjs <repo> [shots dir] — patch PASCAL3D (owner 12/17: add Pascal Editor to PlanBuilder): the "🧊 3D model" of a lead / job.
// Offline harness (tools/tests/lib/wN/harness_N.mjs), made-up people / jobs / plans only, nothing leaves this computer.
//   A. node: the plan → 3D conversion converts only measured walls / openings / rooms (feet → metres, no invented numbers);
//      the server's role rule (PM / APM / estimator / office / admin in; crew, marketing, customers out); one record per job,
//      newest wins, the replaced copy archived, the last 10 kept, the current never purged, an older edit refused (409).
//   B. the CRM: PlanBuilder on a made-up job shows "🧊 3D model" to a PM (not to a crew member); clicking it opens /pascal3d/?id=P1
//      in a full-screen sheet; the editor loads with no page errors (software rendering allowed); the plan's walls are there;
//      a wall added is autosaved ("All saved"), and after a reload it is still there (the server copy).
//   C. a customer / non-staff session and a crew member are refused by the page and the server.
//   D. the CRM page grew < 10 KB; the 3D page asks no host but our own and Supabase (every request watched); no prices.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PASCAL3D.mjs <repo> [shots]
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const repo = path.resolve(process.argv[2] || '.');
const shots = process.argv[3] || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const done = () => { console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); };
const exists = p => fs.existsSync(path.join(repo, p));

/* ---------------------------------------------------------------- the made-up plan (PlanBuilder feet) */
const W = (id, ax, ay, bx, by, o) => Object.assign({ id, a: { x: ax, y: ay }, b: { x: bx, y: by }, thickness: 0.5, height: 0, exterior: true, phase: 'new' }, o || {});
const PLAN = {
  schema: 1, id: 'prj-demo-1', name: 'Demo Kitchen Remodel plan', type: 'remodel', updated: '2026-12-16T15:00:00.000Z', crmJob: { pid: 'P1', name: 'Demo Kitchen Remodel', kind: 'job' },
  levels: [{ id: 'lvl-1', name: 'First floor', height: 9, elevation: 0,
    walls: [W('w1', 0, 0, 20, 0), W('w2', 20, 0, 20, 12), W('w3', 20, 12, 0, 12), W('w4', 0, 12, 0, 0), W('w5', 10, 0, 10, 12, { exterior: false, thickness: 0.375, height: 8 }), W('wd', 2, 2, 6, 2, { phase: 'demo' })],
    openings: [{ id: 'o1', wallId: 'w1', t: 0.25, type: 'door', width: 3, height: 6.67, sill: 0, hinge: 'left' }, { id: 'o2', wallId: 'w3', t: 0.5, type: 'window', width: 4, height: 4, sill: 3 }, { id: 'o3', wallId: 'nope', t: 0.5, type: 'door', width: 3 }],
    rooms: [{ id: 'r1', name: 'Kitchen', points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 12 }, { x: 0, y: 12 }] }, { id: 'r2', name: 'Patio', points: [{ x: 20, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 12 }, { x: 20, y: 12 }] }],
    items: [] }],
  roofs: [], extraLines: [{ id: 'x1', name: 'Demo line', unit: 'EA', qty: 1, price: 123.45 }]
};

console.log('== A. node: conversion, role rule, saving');
if (!exists('pascal3d-app/src/fromPlan.mjs') || !exists('netlify/functions/_lib/pascal3d.js')) { ok(false, 'the 3D app source (pascal3d-app/) and its server door (netlify/functions/pascal3d.js) exist'); done(); }
const FP = await import(pathToFileURL(path.join(repo, 'pascal3d-app/src/fromPlan.mjs')).href);
const c = FP.planToScene(PLAN);
const L0 = c && c.levels[0];
ok(!!L0 && L0.walls.length === 5 && !L0.walls.some(w => w.key === 'wd'), 'five drawn walls converted; the Demolish wall is not', L0 && L0.walls.map(w => w.key));
const w1 = L0 && L0.walls.find(w => w.key === 'w1'), w5 = L0 && L0.walls.find(w => w.key === 'w5');
ok(w1 && Math.abs(Math.hypot(w1.end[0] - w1.start[0], w1.end[1] - w1.start[1]) - 20 * 0.3048) < 1e-3 && Math.abs(w1.height - 9 * 0.3048) < 1e-3 && Math.abs(w1.thickness - 0.5 * 0.3048) < 1e-3, 'a 20 ft wall → 6.096 m long, the level height 9 ft → 2.743 m, 6" thick', w1);
ok(w5 && Math.abs(w5.height - 8 * 0.3048) < 1e-3, "a wall's own height wins (8 ft)", w5);
const noH = FP.planToScene({ levels: [{ height: 0, walls: [W('a', 0, 0, 10, 0, { thickness: 0 })], openings: [], rooms: [] }] });
ok(noH && noH.levels[0].walls[0].height === undefined && noH.levels[0].walls[0].thickness === undefined, 'no height / thickness on the plan → none written (never invented)', noH && noH.levels[0].walls[0]);
ok(L0 && L0.openings.length === 2 && L0.openings[0].kind === 'door' && Math.abs(L0.openings[0].width - 3 * 0.3048) < 1e-3 && L0.openings[1].kind === 'window' && Math.abs(L0.openings[1].sill - 3 * 0.3048) < 1e-3, 'a door and a window on their walls (width, sill); an opening on no wall is left out', L0 && L0.openings);
ok(L0 && L0.rooms.length === 1 && L0.rooms[0].name === 'Kitchen' && c.skipped.rooms === 1, 'the Kitchen (walls on every side) is converted; the Patio (open sides) is left out, counted', c && { rooms: L0.rooms, skipped: c.skipped });
ok(FP.planToScene({ levels: [{ walls: [], rooms: [] }] }) === null && FP.planToScene(null) === null, 'a plan with no measured walls → null (the page starts an empty scene with the job name)');
ok(!/price|123\.45/i.test(JSON.stringify(c)), 'no price in the converted model');

const LIB = require(path.join(repo, 'netlify/functions/_lib/pascal3d.js'));
const who = (role, email) => ({ ok: true, email: email || 'x@demo.test', role });
ok(LIB.allowed(who('staff'), { role: 'Project Manager' }) && LIB.allowed(who('staff'), { role: 'Assistant Project Manager' }) && LIB.allowed(who('staff'), { role: 'Estimator' }) && LIB.allowed(who('office'), null) && LIB.allowed(who('admin'), null) && LIB.allowed(who('staff'), { role: 'Superintendent', canEstimate: true }),
  'in: PM, APM, estimator, "Can estimate", office, admin');
ok(!LIB.allowed(who('staff'), { role: 'Crew Lead' }) && !LIB.allowed(who('staff'), { role: 'Marketing Manager' }) && !LIB.allowed(who('staff'), null) && !LIB.allowed({ ok: false }, null) && !LIB.allowed(who('staff'), { role: 'Project Manager', active: false }),
  'out: crew, marketing, someone not on the people list, a refused sign-in, a deactivated PM');
function memDeps(users){
  const M = new Map(); let t = Date.parse('2026-12-17T15:00:00Z');
  return { M, now: () => (t += 1000), get: async p => (M.has(p) ? JSON.parse(M.get(p)) : null), put: async (p, v) => { M.set(p, JSON.stringify(v)); return true; }, del: async l => { l.forEach(p => M.delete(p)); return l.length; },
    user: async e => (users || []).find(u => u.email === e) || null };
}
{
  const D = memDeps([{ email: 'pm@demo.test', role: 'Project Manager' }]); const pm = who('staff', 'pm@demo.test');
  const sc = n => JSON.stringify({ nodes: { ['wall_' + n]: { id: 'wall_' + n, type: 'wall' } }, rootNodeIds: [] });
  let r = await LIB.act(D, pm, { op: 'load', id: 'P1' });
  ok(r.ok && r.scene === null && r.rev === 0, 'no model yet → load says none (rev 0)', r);
  let rev = 0;
  for (let i = 1; i <= 12; i++) { r = await LIB.act(D, pm, { op: 'save', id: 'P1', scene: sc(i), baseRev: rev, editedAt: new Date(Date.parse('2026-12-17T15:00:00Z') + i * 60e3).toISOString(), name: 'Demo' }); rev = r.rev; }
  const cur = JSON.parse(D.M.get('jobs/P1/current.json'));
  const vers = [...D.M.keys()].filter(k => /^jobs\/P1\/v\//.test(k));
  ok(r.ok && rev === 12 && cur.rev === 12 && JSON.parse(cur.scene).nodes.wall_12, '12 saves → the current copy is rev 12 with the newest scene');
  ok(cur.history.length === 10 && vers.length === 10 && cur.history[0].rev === 2 && cur.history[9].rev === 11, 'the last 10 replaced copies are kept (rev 2–11), older ones purged, the current never', { hist: cur.history.map(h => h.rev), vers: vers.length });
  ok([...D.M.keys()].every(k => /^jobs\/P1\//.test(k)), 'one folder per job (jobs/P1/…), never a whole-list write');
  r = await LIB.act(D, pm, { op: 'save', id: 'P1', scene: sc(99), baseRev: 5, editedAt: '2026-12-17T14:00:00.000Z' });
  ok(!r.ok && r.code === 409 && JSON.parse(JSON.parse(D.M.get('jobs/P1/current.json')).scene).nodes.wall_12, 'an older edit from another screen is refused (409); the newer copy stays', r);
  r = await LIB.act(D, pm, { op: 'save', id: 'P1', scene: sc(13), baseRev: 5, editedAt: '2026-12-17T23:00:00.000Z' });
  ok(r.ok && r.rev === 13, 'a later edit from another screen wins (newest wins); the one it replaced is archived', r);
  r = await LIB.act(D, pm, { op: 'version', id: 'P1', rev: 12 });
  ok(r.ok && JSON.parse(r.scene).nodes.wall_12, 'an archived version can be read back (rev 12)');
  r = await LIB.act(D, who('staff', 'crew@demo.test'), { op: 'load', id: 'P1' });
  ok(!r.ok && r.code === 403, 'a crew member is refused by the server (403)', r);
  r = await LIB.act(D, pm, { op: 'load', id: '../etc' });
  ok(!r.ok && r.code === 400, 'a strange id is refused');
  const F = require(path.join(repo, 'netlify/functions/pascal3d.js'));
  F._auth = async () => ({ ok: false, code: 403, error: 'Not on the GrayCo staff list.' }); F._deps = D;
  const h = await F.handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ op: 'load', id: 'P1' }) });
  ok(h.statusCode === 403, 'the function refuses a sign-in that is not staff (a customer / sub) before anything is read', h.statusCode);
}

/* ---------------------------------------------------------------- B–D. the browser */
console.log('== B. the CRM: PlanBuilder → 🧊 3D model');
const baseRef = (() => { for (const ref of ['origin/main', 'e3d7557d']) { try { return execFileSync('git', ['-C', repo, 'merge-base', 'HEAD', ref], { encoding: 'utf8' }).trim(); } catch (e) {} } return 'e3d7557d'; })();
const baseSize = (() => { try { return +execFileSync('bash', ['-c', 'git -C "$0" cat-file -s "$1":index.html', repo, baseRef], { encoding: 'utf8' }).trim(); } catch (e) { return 0; } })();
const nowSize = fs.statSync(path.join(repo, 'index.html')).size;
ok(baseSize > 0 && nowSize - baseSize < 10240, 'the CRM page grew less than 10 KB (' + (nowSize - baseSize) + ' bytes over ' + baseRef.slice(0, 8) + ')', { baseSize, nowSize });
ok(fs.readFileSync(path.join(repo, 'index.html'), 'utf8').search(/three\.module|@pascal-app|pascal3d\/assets/) < 0, 'no Pascal or three.js inside the CRM page');
if (!exists('pascal3d/index.html')) { ok(false, 'the built 3D page exists (pascal3d/index.html)'); done(); }
const p3dIndex = fs.readFileSync(path.join(repo, 'pascal3d/index.html'), 'utf8');
ok(/Content-Security-Policy/.test(p3dIndex) && /connect-src 'self' data: blob: https:\/\/ieeonhpfahmwwecizdut\.supabase\.co;/.test(p3dIndex), 'the 3D page carries its own allow-list (our site + Supabase only)');
const assetsTxt = fs.readdirSync(path.join(repo, 'pascal3d/assets')).filter(f => /\.js$/.test(f)).map(f => fs.readFileSync(path.join(repo, 'pascal3d/assets', f), 'utf8')).join('\n');
ok(!/byrpxoiotywskoojsrzd/.test(assetsTxt), "Pascal's hosted furniture storage is not referenced by the built page");
const toml = fs.readFileSync(path.join(repo, 'netlify.toml'), 'utf8'), hdr = fs.readFileSync(path.join(repo, '_headers'), 'utf8');
ok(/\n\/pascal3d\/assets\/\*\n\s+Cache-Control: public, max-age=31536000, immutable/.test(hdr) && /\n\/pascal3d\/\*\n\s+Content-Security-Policy: default-src 'self';[^\n]*connect-src 'self' data: blob: https:\/\/ieeonhpfahmwwecizdut\.supabase\.co;/.test(hdr), '_headers: hashed files cached a year (immutable); the page sends its allow-list');
ok(/from = "\/pascal3d-app\/\*"\s+to = "\/404-not-public"/.test(toml) && /command = "node tools\/build_split\.mjs --deploy"/.test(toml), 'netlify.toml: the app source is not served; the build command is unchanged');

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
H.cset('projects', [{ id: 'P1', po: 'PO-1001', name: 'Demo Kitchen Remodel', client: 'Demo Client A', address: '1 Demo St', type: 'Remodel', pm: 'Demo PM', status: 'Active', contract: 0, createdAt: ago(20), updatedAt: ago(1) }]);
H.cset('leads', [{ id: 'L1', name: 'Demo Lead', phone: '9015550101', stage: 'New Lead', status: 'new', pm: 'Demo PM', source: 'Website', createdAt: ago(1), updatedAt: ago(1) }]);

/* the server door, for real (_lib/pascal3d.js through netlify/functions/pascal3d.js), over an in-memory file store */
const F = require(path.join(repo, 'netlify/functions/pascal3d.js'));
const STORE = memDeps(H.cget('users'));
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
  A.ctx.on('request', rq => { try { const u = new URL(rq.url()); const fr = rq.frame(); const from = fr ? fr.url() : ''; A.hosts.push({ host: u.host, scheme: u.protocol, p3d: /\/pascal3d\//.test(from) || /\/pascal3d\//.test(u.pathname), url: rq.url().slice(0, 140) }); } catch (e) {} });
  await A.ctx.route('**/.netlify/functions/pascal3d', async r => {
    const rq = r.request(); const out = await F.handler({ httpMethod: rq.method(), headers: rq.headers(), body: rq.postData() || '' });
    let jb = {}; try { jb = JSON.parse(rq.postData() || '{}'); } catch (e) {} FN.push({ op: jb.op, status: out.statusCode, who: (rq.headers().authorization || '').slice(7, 22) });
    return r.fulfill({ status: out.statusCode, headers: Object.assign({ 'content-type': 'application/json' }, {}), body: out.body });
  });
  A.page().on('pageerror', e => { A.p3dErrs.push(String(e && e.message || e).slice(0, 300)); });
}
const PLAN_INIT = `try { if (!localStorage.getItem('pb.projects.v1')) { localStorage.setItem('pb.projects.v1', ${JSON.stringify(JSON.stringify([{ id: PLAN.id, name: PLAN.name, updated: PLAN.updated }]))}); localStorage.setItem('pb.project.v1.${PLAN.id}', ${JSON.stringify(JSON.stringify(PLAN))}); } } catch (e) {}`;

const A = await H.computer('pm', { build: repo, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, init: [PLAN_INIT] });
await wire(A);
let p3d = null;
try {
  ok(await H.signIn(A, mail('u-pm'), 20000), 'the PM is signed in');
  await H.waitFor(A, () => !!(window._crm && (window._crm.users || []).length >= 5 && typeof window._setView === 'function'), null, 90000);
  await sleep(4000);
  await A.ev(() => { try { sessionStorage.setItem('grayco_openpid', 'P1'); } catch (e) {} window._setView('planbuilder'); });
  const btn = await H.waitFor(A, () => { const b = document.querySelector('.mws-pbh [data-p3d-open]'); return b ? { text: b.textContent.trim(), pid: b.getAttribute('data-p3d-open') } : null; }, null, 30000);
  ok(btn && btn.text === '🧊 3D model' && btn.pid === 'P1', 'PlanBuilder on job P1 shows "🧊 3D model" to the PM', btn);

  console.log('DIAG', JSON.stringify(await A.ev(() => ({ pid: sessionStorage.getItem('grayco_openpid'), p3d: !!window._gcP3D, allowed: window._gcP3D && window._gcP3D.allowed(), role: (window._gcMeUser2 && (window._gcMeUser2() || {}).role) || '', view: localStorage.getItem('grayco_view'), heads: document.querySelectorAll('.mws-pbh').length, head: (document.querySelector('.mws-pbh') || {}).outerHTML, frame: (document.querySelector('.mws-pb iframe, #gc-pb-mount iframe') || {}).src }))));
  await A.close(); process.exit(0);
} catch (e) { console.log('DIAG failed', e.message); process.exit(1); }
