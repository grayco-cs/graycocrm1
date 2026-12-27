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
/* The rule: the 3D editor stays out of the CRM page; only its button and its loader line are there. The check used to be the growth of the whole
   page since main, so every other feature on the branch counted too (12/24: 14 KB, of which the 3D model had 1 KB). It counts this feature's own lines now. */
const ownBytes = fs.readFileSync(path.join(repo, 'index.html'), 'utf8').split('\n').filter(l => /pascal3d|_gcP3D\b/i.test(l)).reduce((a, l) => a + Buffer.byteLength(l) + 1, 0);
ok(ownBytes > 0 && ownBytes < 10240, 'the 3D model puts less than 10 KB on the CRM page (' + ownBytes + ' bytes)', ownBytes);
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
  /* the CRM's own once-a-day pop-ups (daily digest, welcome) can sit over the page at this hour: out of the way first */
  await A.ev(() => { document.querySelectorAll('#_dailyDig,#_gcHelpWelcome').forEach(o => o.remove()); });
  await H.waitFor(A, () => !!document.querySelector('.mws-pbmore > summary'), null, 30000); await H.mclick(A.page(), '.mws-pbmore > summary');   /* patch PBSIMPLE: it is in More */
  const btn = await H.waitFor(A, () => { const b = document.querySelector('.mws-pbh [data-p3d-open]'); return b ? { text: b.textContent.trim(), pid: b.getAttribute('data-p3d-open') } : null; }, null, 30000);
  ok(btn && btn.text === '🧊 3D model' && btn.pid === 'P1', 'PlanBuilder on job P1 shows "🧊 3D model" to the PM', btn);
  /* the line was written before the CRM knew who is signed in (a slow start): the button is there the next time More opens */
  await H.mclick(A.page(), '.mws-pbmore > summary'); await A.ev(() => document.querySelectorAll('.mws-pbh [data-p3d-open]').forEach(b => b.remove())); await sleep(300); await H.mclick(A.page(), '.mws-pbmore > summary');
  ok(await H.waitFor(A, () => { const b = document.querySelector('.mws-pbmore[open] [data-p3d-open]'); return !!(b && b.getClientRects().length && document.querySelectorAll('.mws-pbh [data-p3d-open]').length === 1); }, null, 10000), 'after a slow start it is there as soon as More is opened');
  if (shots) await A.page().screenshot({ path: path.join(shots, 'p3d_planbuilder_button_desktop.png') });
  ok(await A.ev(() => !document.querySelector('script[src*="pascal3d/assets"]') && !window.THREE && !window.__p3d), 'nothing of the 3D editor is loaded on the CRM page');
  await H.mclick(A.page(), '.mws-pbh [data-p3d-open]');
  const sheet = await H.waitFor(A, () => { const s = document.getElementById('gc-p3d-sheet'); const f = s && s.querySelector('iframe'); return f ? { src: f.getAttribute('src'), full: s.getBoundingClientRect().width >= innerWidth - 1 && s.getBoundingClientRect().height >= innerHeight - 1 } : null; }, null, 10000);
  ok(sheet && /^\/pascal3d\/\?id=P1&name=Demo%20Kitchen%20Remodel$/.test(sheet.src) && sheet.full, 'clicking it opens /pascal3d/?id=P1 in a full-screen sheet', sheet);
  for (let i = 0; i < 120 && !p3d; i++) { await sleep(500); p3d = A.page().frames().find(f => /\/pascal3d\//.test(f.url())); }
  let ready = null;
  if (p3d) { try { await p3d.waitForFunction(() => window.__p3d && window.__p3d.conversion() && window.__p3d.walls().length > 0, null, { timeout: 150000 }); ready = await p3d.evaluate(() => ({ conv: window.__p3d.conversion(), walls: window.__p3d.walls().length, gfx: window.__p3dGfx, job: (document.querySelector('[data-p3d-job]') || {}).textContent })); } catch (e) { ready = { err: String(e.message).slice(0, 300) }; } }
  ok(ready && ready.conv && ready.conv.from === 'plan' && ready.walls >= 5 && ready.conv.walls === 5, 'the editor loaded and started from the PlanBuilder plan: 5 walls', ready);
  ok(ready && ready.conv && ready.conv.openings >= 1 && ready.job === 'Demo Kitchen Remodel', "openings converted; the job's name is on the bar", ready && { o: ready.conv && ready.conv.openings, r: ready.conv && ready.conv.rooms, sk: ready.conv && ready.conv.skipped, errs: ready.conv && ready.conv.errors, job: ready.job });
  console.log('     (graphics in this browser: ' + JSON.stringify(ready && ready.gfx) + ')');
  const saved1 = p3d && await p3d.waitForFunction(() => window.__p3d && window.__p3d.rev() >= 1 && !window.__p3d.saving() && /All saved/.test(window.__p3d.status().text) && /All saved/.test((document.querySelector('[data-p3d-save]') || {}).textContent || ''), null, { timeout: 60000 }).then(() => p3d.evaluate(() => ({ rev: window.__p3d.rev(), pill: (document.querySelector('[data-p3d-save]') || {}).textContent }))).catch(() => null);
  ok(saved1 && saved1.rev >= 1 && /All saved/.test(saved1.pill), 'the started model is autosaved: "All saved" (rev ' + (saved1 && saved1.rev) + ')', saved1);
  if (shots) { await sleep(8000); await A.page().screenshot({ path: path.join(shots, 'p3d_editor_desktop.png') }); }
  /* add a wall, wait for the autosave, reload, still there */
  const before = p3d ? await p3d.evaluate(() => ({ rev: window.__p3d.rev(), walls: window.__p3d.walls().length })) : null;
  const add = p3d ? await p3d.evaluate(() => { const r = window.__p3d.addWall([9, 6], [12, 6], 2.4); return { r: r && (r.error || r.wallId || 'ok') }; }) : null;
  const saved2 = p3d && await p3d.waitForFunction(b => window.__p3d.rev() > b && !window.__p3d.saving() && /All saved/.test(window.__p3d.status().text), before.rev, { timeout: 60000 }).then(() => p3d.evaluate(() => ({ rev: window.__p3d.rev(), walls: window.__p3d.walls().length }))).catch(() => null);
  ok(saved2 && saved2.walls === before.walls + 1, 'a wall added → autosaved (rev ' + (before && before.rev) + ' → ' + (saved2 && saved2.rev) + ', walls ' + (before && before.walls) + ' → ' + (saved2 && saved2.walls) + ')', { add, saved2 });
  const cur = STORE.M.get('jobs/P1/current.json') ? JSON.parse(STORE.M.get('jobs/P1/current.json')) : null;
  ok(cur && cur.rev === (saved2 && saved2.rev) && cur.by === mail('u-pm') && (cur.history || []).length >= 1, 'the server copy is that rev, saved by the PM, the previous one archived', cur && { rev: cur.rev, by: cur.by, hist: (cur.history || []).length });
  ok(cur && !/"(price|unitPrice|cost)"\s*:/.test(cur.scene) && !/123\.45/.test(cur.scene), 'no prices in the saved model');
  await p3d.evaluate(() => location.reload());
  await sleep(1500);
  p3d = A.page().frames().find(f => /\/pascal3d\//.test(f.url()));
  const after = p3d && await p3d.waitForFunction(() => window.__p3d && window.__p3d.walls().length > 0 && /All saved/.test(window.__p3d.status().text), null, { timeout: 150000 }).then(() => p3d.evaluate(() => ({ walls: window.__p3d.walls(), rev: window.__p3d.rev(), conv: window.__p3d.conversion() }))).catch(e => ({ err: String(e.message).slice(0, 200) }));
  ok(after && after.walls && after.walls.length === saved2.walls && after.walls.some(w => Math.abs(w.start[0] - 9) < 0.01 && Math.abs(w.end[0] - 12) < 0.01) && after.conv === null, 'after a reload the added wall is still there (opened from the saved copy, not re-converted)', after && { n: after.walls && after.walls.length, rev: after.rev, conv: after.conv, err: after.err });
  const errs = A.p3dErrs.filter(e => !/WebGPU|GPUAdapter|software|swiftshader|webgl/i.test(e));
  ok(!errs.length, 'no page errors (software rendering allowed)', A.p3dErrs);
  /* about + licence + no prices on screen */
  if (p3d) {
    await p3d.click('[data-p3d-about]').catch(() => {});
    const ab = await p3d.evaluate(() => { const b = document.querySelector('[data-p3d-aboutbox]'); return b ? b.innerText : ''; }).catch(() => '');
    ok(/MIT License/.test(ab) && /Pascal Group Inc/.test(ab) && /no Pascal account/.test(ab), 'About shows the MIT licence notice and says it runs locally');
    const txt = await p3d.evaluate(() => document.body.innerText).catch(() => '');
    ok(!/\$\s?\d/.test(txt), 'no prices anywhere on the 3D page');
    await p3d.click('[data-p3d-aboutbox] .p3d-btn.pri').catch(() => {});
    await p3d.click('[data-p3d-close]').catch(() => {});
    ok(await H.waitFor(A, () => !document.getElementById('gc-p3d-sheet'), null, 5000), 'Close takes the sheet away (back on PlanBuilder)');
  }
  const bad = A.hosts.filter(h => h.p3d && !/^(data|blob):$/.test(h.scheme) && h.host !== 'app.local' && h.host !== H.SBH);
  ok(A.hosts.filter(h => h.p3d).length > 5 && !bad.length, 'the 3D page asked no host but our own and Supabase (' + A.hosts.filter(h => h.p3d).length + ' requests watched)', bad.slice(0, 10));
  const blocked = p3d ? await p3d.evaluate(() => window.__p3dBlocked || []).catch(() => []) : [];
  console.log('     (attempts stopped inside the page before any request: ' + JSON.stringify(blocked.slice(0, 8)) + ')');
} catch (e) { ok(false, 'section B ran without throwing', String(e && e.stack || e).slice(0, 600)); }
await A.close();

console.log('== C. refused: a customer / non-staff session, a crew member');
{
  const C2 = await H.computer('crew', { build: repo, viewport: { width: 1440, height: 900 } });
  await wire(C2);
  try {
    ok(await H.signIn(C2, mail('u-crew'), 20000), 'the crew member is signed in to the CRM');
    await H.waitFor(C2, () => !!(window._crm && (window._crm.users || []).length >= 5 && typeof window._setView === 'function'), null, 90000);
    await sleep(3000);
    await C2.ev(() => { try { sessionStorage.setItem('grayco_openpid', 'P1'); } catch (e) {} window._setView('planbuilder'); });
    await H.waitFor(C2, () => !!document.querySelector('.mws-pbh'), null, 20000);
    await H.mclick(C2.page(), '.mws-pbmore > summary'); await sleep(500);
    ok(await C2.ev(() => !!document.querySelector('.mws-pbmore[open]') && !document.querySelector('[data-p3d-open]')), 'no "🧊 3D model" button for a crew member');
    await C2.page().goto('http://app.local/pascal3d/?id=P1', { waitUntil: 'domcontentloaded' });
    const m = await H.waitFor(C2, () => { const x = document.querySelector('[data-p3d-msg]:not([data-p3d-msg="info"])'); return x ? { kind: x.getAttribute('data-p3d-msg'), t: x.innerText.slice(0, 200) } : null; }, null, 30000);
    ok(m && m.kind === 'refused' && /PMs, APMs, estimators/.test(m.t), 'the 3D page refuses the crew member (the server says no)', m);
    ok(await C2.ev(() => !window.__p3d && ![...document.scripts].some(s => /EditorHost/.test(s.src))), 'the 3D editor itself was never loaded for them');
    /* a customer / sub: a sign-in that is not on the staff list */
    await C2.ev(() => { localStorage.setItem('gc_auth_v1', JSON.stringify({ access_token: 'cust-portal-token', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, email: 'customer@demo.test' })); });
    await C2.page().goto('http://app.local/pascal3d/?id=P1', { waitUntil: 'domcontentloaded' });
    const m2 = await H.waitFor(C2, () => { const x = document.querySelector('[data-p3d-msg]:not([data-p3d-msg="info"])'); return x ? { kind: x.getAttribute('data-p3d-msg'), t: x.innerText.slice(0, 200) } : null; }, null, 30000);
    ok(m2 && m2.kind === 'refused' && /staff list/.test(m2.t), 'a customer / sub sign-in is refused', m2);
    await C2.ev(() => { localStorage.removeItem('gc_auth_v1'); });
    await C2.page().goto('http://app.local/pascal3d/?id=P1', { waitUntil: 'domcontentloaded' });
    const m3 = await H.waitFor(C2, () => { const x = document.querySelector('[data-p3d-msg]:not([data-p3d-msg="info"])'); return x ? x.getAttribute('data-p3d-msg') : null; }, null, 20000);
    ok(m3 === 'signin', 'signed out → "Sign in to the CRM first"', m3);
    ok(FN.some(f => f.status === 403), 'the server answered 403 to the refused sign-ins', FN.slice(-4));
  } catch (e) { ok(false, 'section C ran without throwing', String(e && e.stack || e).slice(0, 600)); }
  await C2.close();
}

console.log('== D. the phone');
{
  const P = await H.computer('phone', { build: repo, mobile: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, init: [PLAN_INIT] });
  await wire(P);
  try {
    ok(await H.signIn(P, mail('u-sbiffle'), 20000), 'the estimator is signed in on a phone');
    await H.waitFor(P, () => !!(window._crm && (window._crm.users || []).length >= 5 && typeof window._setView === 'function'), null, 90000);
    await sleep(3000);
    await P.ev(() => { try { sessionStorage.setItem('grayco_openpid', 'P1'); } catch (e) {} window._setView('planbuilder'); });
    await P.ev(() => { document.querySelectorAll('#_dailyDig,#_gcHelpWelcome').forEach(o => o.remove()); });
    /* the phone app has no builder (owner 12/23, patch PHONELIGHT): the plan page there says so and takes a note; the saved model itself still opens on the phone (next check) */
    const b = await H.waitFor(P, () => /This is built on the computer/.test(document.body.innerText) ? { note: [...document.querySelectorAll('textarea')].some(e => e.getClientRects().length > 0), builder: [...document.querySelectorAll('iframe[src*="/planbuilder/"],.mws-pbmore')].some(e => e.getClientRects().length > 0) } : null, null, 30000);
    ok(b && b.note && !b.builder, 'on the phone the plan page says "This is built on the computer" with a box for a note, and no builder', b);
    if (shots) await P.page().screenshot({ path: path.join(shots, 'p3d_planbuilder_button_phone.png') });
    await P.page().goto('http://app.local/pascal3d/?id=P1&name=Demo%20Kitchen%20Remodel', { waitUntil: 'domcontentloaded' });
    const st = await H.waitFor(P, () => (window.__p3d && window.__p3d.walls().length > 0 && /All saved/.test(window.__p3d.status().text)) ? { note: !!document.querySelector('[data-p3d-phone]'), wide: document.documentElement.scrollWidth - innerWidth } : null, null, 150000);
    ok(st && st.note && st.wide <= 1, 'the viewer opens the saved model on a phone, with the "editing works best on a computer" note, no sideways scroll', st);
    if (shots) { await sleep(8000); await P.page().screenshot({ path: path.join(shots, 'p3d_editor_phone.png') }); }
    const errs = P.p3dErrs.filter(e => !/WebGPU|GPUAdapter|software|swiftshader|webgl/i.test(e));
    ok(!errs.length, 'no page errors on the phone', P.p3dErrs);
    const bad = P.hosts.filter(h => h.p3d && !/^(data|blob):$/.test(h.scheme) && h.host !== 'app.local' && h.host !== H.SBH);
    ok(!bad.length, 'the phone page asked no host but our own and Supabase', bad.slice(0, 10));
  } catch (e) { ok(false, 'section D ran without throwing', String(e && e.stack || e).slice(0, 600)); }
  await P.close();
}
done();
