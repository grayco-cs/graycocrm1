/* test_TWOSAVE.mjs <build dir> — two people save at the same time, in the real CRM page (SAVEFAULT and LISTRACE2). Made-up data only. The office (an admin on a
   desktop) and a PM on another desktop, one job. The upload of one waits half way while the other one saves: nothing either of them did may get lost.
   1 both add an RFI in the same moment, then the PM takes his own off again (marked as deleted, the CRM's way; patch JOBITEMS)   2 two ticks on two items; one is taken back   3 no signal: a tick, the coworker's newer
   copy comes in first   4 the database answers with an error after the save landed   5 two people save a list of the second set (daily logs, payroll approvals)   7 no signal: a tick, he closes the page, the office saves the same job, he opens the page again */
import path from 'path'; import { pathToFileURL } from 'url';
const B = path.resolve(process.argv[2] || '.'), H = await import(pathToFileURL(path.join(B, 'tools/tests/lib/wN/harness_demo.mjs')).href);
let good = 0, bad = 0; const ok = (c, t, x) => { if (c) good++; else bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + t + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 2500))); };
const at = new Date(Date.now() - 864e5).toISOString(), EM = Object.keys(H.ACCOUNTS), AD = EM.find(e => H.ACCOUNTS[e].role === 'admin'), PM = EM.find(e => H.ACCOUNTS[e].role === 'staff'), I = (id, x) => Object.assign({ id, n: id, subject: 'Question ' + id, status: 'open' }, x || {});
H.resetCloud(); H.cset('users', [{ id: 'u1', name: 'Ada Admin', email: AD, role: 'Admin', active: true }, { id: 'u2', name: 'Pat Pm', email: PM, role: 'Project Manager', active: true }]);
const J = n => ({ id: 'P' + n, name: 'Demo Job ' + n, client: 'Zed ' + n, address: n + '00 Demo St', status: 'active', pm: 'Pat Pm', pmEmail: PM, autoPO: 'T200' + n, rfis: [I('R1'), I('R2')], createdAt: at, updatedAt: at });
H.cset('projects', [1, 2, 3, 4, 5].map(J)); H.cset('logs', [{ id: 'L1', text: 'first', updatedAt: at }]); H.cset('gc_office_tasks', JSON.stringify([{ id: 'TD1', title: 'Call Demo', addedAt: at }])); H.cset('gc_payroll_approvals', [{ id: 'A1', status: 'waiting', updatedAt: at }]);
const job = n => (H.cget('projects') || []).find(x => x.id === 'P' + n) || {}, ids = n => (job(n).rfis || []).filter(r => !r.deleted).map(r => r.id).sort().join(), st = (n, id) => ((job(n).rfis || []).find(r => r.id === id) || {}).status;
const until = async (f, s) => { for (let i = 0; i < s * 4; i++) { if (f()) return true; await H.sleep(250); } return false; };
const open = async (name, em) => { const c = await H.computer(name, { build: B, viewport: { width: 1300, height: 850 } }); await H.signIn(c, em, 1000); await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 4 && window._gcAut && window._gcxPatchJob, null, 90000); return c; };
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean), want = n => !ONLY.length || ONLY.includes(String(n));   /* ONLY=1,2: a part of it (a run has 7 minutes here) */
const a = await open('office', AD), p = await open('pm', PM); await H.sleep(14000);
/* SLOW=5: both computers five times slower, like an old phone */
if (+process.env.SLOW) for (const c of [a, p]) { const z = await c.ctx.newCDPSession(c.page()); await z.send('Emulation.setCPUThrottlingRate', { rate: +process.env.SLOW }); }
/* one save by a person on that computer: a real tap, then the job's own writer */
const rfis = async (c, n, how, id) => { await c.page().mouse.click(650, 4); await c.ev(([n, how, id]) => window._gcAut.saveProject('P' + n, q => { const L = q.rfis || []; q.rfis = how === 'add' ? L.concat([{ id, n: id, subject: 'Question ' + id, status: 'open' }]) : how === 'off' ? L.map(x => x.id === id ? Object.assign({}, x, { deleted: true, deletedAt: new Date().toISOString() }) : x) : L.map(x => x.id === id ? Object.assign({}, x, { status: how }) : x); }), [n, how, id]); };
const shows = (c, n, id, no) => H.waitFor(c, ([n, id, no]) => { const has = ((window._crm.projects.find(x => x.id === 'P' + n) || {}).rfis || []).some(r => r.id === id && !r.deleted); return no ? !has : has; }, [n, id, no], 60000);
/* the upload that carries `key` waits at the door until the other one is through */
let gate = null; const door = key => { let go; gate = { key, hit: 0, p: new Promise(r => { go = r; }) }; return () => { gate = null; go(); }; };
const isUp = (q, key) => q.method() !== 'GET' && /gc_kv/.test(q.url()) && ((q.postData() || '').includes('"key":"' + key + '"') || q.url().includes('key=eq.' + key + '&'));
let fault = 0; await p.page().route(/\/rest\/v1\/gc_kv/, async r => { const q = r.request(), g = gate; if (g && isUp(q, g.key)) { g.hit++; await g.p; }
  if (fault && isUp(q, 'projects')) { fault = 0; const u = new URL(q.url()), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''), b = JSON.parse(q.postData()), v = (Array.isArray(b) ? b[0] : b).value, row = H.cloud.get('projects');
    if (q.method() === 'PATCH' && row.updated_at === at || q.method() === 'POST') { H.cset('projects', v); await H.sleep(30); const L = H.cget('projects'), x = L.find(y => y.id === 'P4'); x.rfis.push(I('R9')); x.updatedAt = x.savedAt = new Date().toISOString(); H.cset('projects', L); console.log('   (' + q.method() + ' landed, a coworker saved after it, the answer was an error)'); return r.fulfill({ status: 504, body: '' }); } }
  return r.fallback(); });
if (want(1)) {
console.log('1. both add one in the same moment, then he takes his own off');
{ const go = door('projects'); await rfis(p, 1, 'add', 'MINE'); ok(await until(() => gate && gate.hit, 60), 'his upload is on its way'); await rfis(a, 1, 'add', 'THEIRS'); ok(await until(() => /THEIRS/.test(ids(1)), 60), 'the office saved in between', ids(1)); go();
  ok(await until(() => ids(1) === 'MINE,R1,R2,THEIRS', 60), 'both new ones are there', ids(1)); await H.sleep(9000); await rfis(p, 1, 'off', 'MINE'); await until(() => !/MINE/.test(ids(1)), 60); await H.sleep(12000);
  ok(ids(1) === 'R1,R2,THEIRS', 'he takes his off again: off for good, the office\'s stays', ids(1)); ok(await shows(a, 1, 'MINE', true), 'it is off on the office\'s screen too'); ok(await shows(p, 1, 'THEIRS'), 'and he sees the office\'s'); } }
if (want(2)) {
console.log('2. two ticks on two items, one is taken back');
{ const go = door('projects'); await rfis(p, 2, 'answered', 'R1'); await until(() => gate && gate.hit, 60); await rfis(a, 2, 'answered', 'R2'); await until(() => st(2, 'R2') === 'answered', 60); go();
  ok(await until(() => st(2, 'R1') === 'answered' && st(2, 'R2') === 'answered', 60), 'both ticks hold', job(2).rfis); await H.sleep(9000); await rfis(p, 2, 'open', 'R1'); await until(() => st(2, 'R1') === 'open', 60); await H.sleep(10000); ok(st(2, 'R1') === 'open' && st(2, 'R2') === 'answered', 'he takes his tick back: off, the office\'s stays', job(2).rfis); } }
if (want(3)) {
console.log('3. no signal: a tick, and the office changes the same job');
{ let off = true; const cut = r => off ? r.abort('internetdisconnected') : r.fallback(); await p.page().route(u => u.hostname === H.SBH, cut); await p.ctx.setOffline(true); await rfis(p, 3, 'answered', 'R1'); await H.sleep(3000);
  await rfis(a, 3, 'add', 'THEIRS'); ok(await until(() => /THEIRS/.test(ids(3)), 60), 'the office\'s is in', ids(3)); await H.sleep(3000); off = false; await p.ctx.setOffline(false); ok(await until(() => st(3, 'R1') === 'answered', 120), 'the signal is back: his tick reaches the office', [job(3).rfis.map(r => r.id + ' ' + r.status).join(), await p.ev(() => { const L = window._gcLocalSafe; return { kept: L.pending(), aside: L.parked(), sent: L._ob().sent.slice(-3), st: L.state().last, log: L._log().slice(-9) }; })]); ok(ids(3) === 'R1,R2,THEIRS', 'and the office\'s item stays', ids(3)); } }
if (want(4)) {
console.log('4. the database says error although the save landed');
{ fault = 1; await rfis(p, 4, 'add', 'MINE'); await until(() => !fault && /MINE/.test(ids(4)), 60); await H.sleep(15000); ok(ids(4) === 'MINE,R1,R2,R9', 'his and what a coworker saved right after it are both there', ids(4)); } }
if (want(5)) {
console.log('5. the second set of lists');
/* payroll approvals are the admins' alone (a PM's page never sends them): a second admin's computer for those */
const o2 = await open('office2', AD); await H.sleep(12000); await o2.page().route(/\/rest\/v1\/gc_kv/, async r => { const g = gate; if (g && isUp(r.request(), g.key)) { g.hit++; await g.p; } return r.fallback(); });
const ups = [], T0 = Date.now(); for (const [who, c] of [['office', a], ['pm', p], ['office2', o2]]) c.page().on('request', q => { if (q.method() === 'GET' || !/gc_kv/.test(q.url())) return; let k = ''; try { const b = JSON.parse(q.postData()); k = Array.isArray(b) ? b.map(r => r.key).join('+') : b.key || ''; } catch (e) {} const d = q.postData() || ''; ups.push(Math.round((Date.now() - T0) / 100) / 10 + ' ' + who + ' ' + q.method() + ' ' + (k || new URL(q.url()).search.slice(0, 90)) + ' ' + ['MINE', 'THEIRS'].filter(x => d.includes(x)).join('+')); });
for (const [key, id0, w] of [['logs', 'L1', p], ['gc_payroll_approvals', 'A1', o2]]) { const go = door(key), put = (c, id) => c.ev(([key, id]) => window.__gcTS([key, id]), [key, id]);
  for (const c of [a, w]) await c.ev(() => { window.__gcTS = async ([k, id]) => { const l = (await window.idbGet(k)) || [], n = l.concat([{ id, text: id, status: 'waiting', updatedAt: new Date().toISOString() }]); if (/^gc_/.test(k)) localStorage.setItem(k, JSON.stringify(n)); await window.idbSet(k, n); window._gcSyncDirty([k]); window._gcPushAll(); return 1; }; });
  await w.page().mouse.click(650, 4); await put(w, 'MINE'); const on = await until(() => gate && gate.hit, 60); await a.page().mouse.click(650, 4); await put(a, 'THEIRS'); const their = await until(() => /THEIRS/.test(JSON.stringify(H.cget(key))), 100); go(); await until(() => /MINE/.test(JSON.stringify(H.cget(key))), 60); await H.sleep(1500);
  const l = (H.cget(key) || []).map(x => x.id).sort().join(); ok(on && their && [id0, 'MINE', 'THEIRS'].every(x => l.split(',').includes(x)), key + ': both saves are there', { l, on, their, ups: ups.filter(x => x.includes(key)) }); } }
if (want(6)) {
console.log('6. the office to-do list: a tick, and the server puts a new one in at that moment');
{ const T = () => { const v = H.cget('gc_office_tasks'); return typeof v === 'string' ? JSON.parse(v) : v || []; }, go = door('gc_office_tasks'), now = () => new Date().toISOString();
  await p.page().mouse.click(650, 4); await p.ev(() => { const l = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]'), t = l.find(x => x.id === 'TD1'), n = new Date().toISOString(); window.__had = !!t; if (t) { t.done = true; t.doneAt = t.updatedAt = n; } localStorage.setItem('gc_office_tasks', JSON.stringify(l)); window._gcOfficeTasksPush(); });
  const on = await until(() => gate && gate.hit, 60); H.cset('gc_office_tasks', JSON.stringify(T().concat([{ id: 'portal_9', title: 'Approve & send demo', addedAt: now() }]))); go(); await until(() => (T().find(x => x.id === 'TD1') || {}).done, 60); await H.sleep(2000);
  ok(on && (T().find(x => x.id === 'TD1') || {}).done && T().some(x => x.id === 'portal_9'), 'the tick and the server\'s new to-do are both there', { on, had: await p.ev(() => window.__had), l: T().map(x => [x.id, !!x.done]) }); } }
if (want(7)) {
console.log('7. no signal: a tick, the page is closed, the office saves the same job, the page is opened again');
{ let off = true; await p.page().route(u => u.hostname === H.SBH, r => off ? r.abort('internetdisconnected') : r.fallback()); await p.ctx.setOffline(true); await rfis(p, 5, 'answered', 'R1'); await H.sleep(2500); await p.page().goto('about:blank').catch(() => {});
  await rfis(a, 5, 'answered', 'R2'); ok(await until(() => st(5, 'R2') === 'answered', 60), 'the office\'s tick is in', job(5).rfis); await H.sleep(2000); off = false; await p.ctx.setOffline(false); await p.goto(); await H.waitFor(p, () => (window._crm && window._crm.projects || []).length >= 4, null, 60000);
  ok(await until(() => st(5, 'R1') === 'answered', 75), 'opened again: his tick reaches the office', job(5).rfis); await H.sleep(8000); ok(st(5, 'R1') === 'answered' && st(5, 'R2') === 'answered', 'and both stay', job(5).rfis); } }
ok(a.errs.length === 0 && p.errs.length === 0, 'no page errors', a.errs.concat(p.errs)); ok(!a.dialogs.length && !p.dialogs.length, 'no pop-up', a.dialogs.concat(p.dialogs));
await a.close().catch(() => {}); await p.close().catch(() => {}); console.log('TWOSAVE ' + good + '/' + (good + bad)); process.exit(bad ? 1 : 0);
