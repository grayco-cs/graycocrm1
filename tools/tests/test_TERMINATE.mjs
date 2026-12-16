// test_TERMINATE.mjs <build-dir> — patch TERMINATE in the browser (offline harness, Chromium; made-up people only; nothing leaves
// this computer). The server's rules are tested in test_TERMINATE_fn.mjs; here exec-admin answers from a small fake.
//   1. an Owner: ⚙ Admin has 📥 To assign; it lists the open items of the terminated person grouped under "<Title> <First>", each with a
//      person picker and Assign; Assign with nobody picked → a note in place (no pop-up, no call); picked → exec-admin term-assign with
//      that item and person, the list reloads; no sideways scroll at phone width
//   2. an Executive: no 📥 To assign section (Owners only)
//   3. no pop-ups, no page errors
import path from 'path';
const BUILD = path.resolve(process.argv[2] || '.');
const SP0 = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
const { cset, resetCloud, sleep } = H;
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };

H.ACCOUNTS['gm@grayco-cs.com'] = { id: 'u-gm', name: 'Demo GM', role: 'admin' };
const USERS = [
  { id: 'u-a', name: 'Owner Demo A', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', title: 'Owner 1', active: true },
  { id: 'u-b', name: 'Owner Demo B', email: 'ngray@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u-gm', name: 'Demo GM', email: 'gm@grayco-cs.com', role: 'Admin', adminTier: 'executive', execTitle: 'General Manager', active: true },
  { id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }];
resetCloud();
cset('users', USERS);
cset('projects', [{ id: 'P1', name: 'Sample Reroof', client: 'Pat Sample', address: '1 Sample Ln', pm: '', status: 'Active', autoPO: 'T101' }]);
cset('gc_automation_pause', { on: false });

const CALLS = [];
let OPEN = [
  { id: 'OA_TABCD_job_P1', code: 'TABCD', kind: 'job', recId: 'P1', label: 'T101 Sample Reroof', roles: ['PM'], wasTitle: 'Superintendent', wasFirst: 'Sam', at: new Date().toISOString(), status: 'open' },
  { id: 'OA_TABCD_todo_T1', code: 'TABCD', kind: 'todo', recId: 'T1', label: 'Call the adjuster', roles: ['To-do'], wasTitle: 'Superintendent', wasFirst: 'Sam', at: new Date().toISOString(), status: 'open' }];
H.onFn('exec-admin', async ({ body, query, method, A }) => {
  CALLS.push({ who: A.name, method, action: (body && body.action) || query.action, body });
  if (method === 'GET' && query.action === 'me') return { ok: true, tier: {}, executives: ['gm@grayco-cs.com'] };
  if (method === 'GET' && query.action === 'toassign') return { ok: true, open: OPEN, recent: [], terminations: [{ code: 'TABCD', at: new Date().toISOString(), title: 'Superintendent', first: 'Sam', n: 2, status: 'done', notDone: [] }],
    people: [{ name: 'Demo PM', email: 'pm@grayco-cs.com', title: 'Project Manager' }, { name: 'Owner Demo B', email: 'ngray@grayco-cs.com', title: 'Owner' }] };
  if (body && body.action === 'term-assign') { OPEN = OPEN.filter(x => x.id !== body.id); return { ok: true, id: body.id, assignedTo: 'Demo PM', left: OPEN.length }; }
  if (method === 'GET' && query.action === 'list') return { ok: true, ready: true, owners: [], executives: [], grants: [] };
  return { ok: true };
});
H.onFn('staff-admin', async ({ query }) => query.action === 'list' ? { staff: [] } : { email: '', role: 'admin' });
const tierInit = grants => `(() => { const F = window.fetch; window.fetch = function(u, o){ const p = F.apply(this, arguments); try { if (String(u && u.url || u).indexOf('/rest/v1/gc_staff') > -1 && /gm%40grayco-cs\\.com|gm@grayco-cs\\.com/.test(String(u && u.url || u))) {
  return p.then(r => r.clone().json().then(rows => { (Array.isArray(rows) ? rows : []).forEach(x => { if (x && x.email === 'gm@grayco-cs.com') Object.assign(x, { admin_tier: 'executive', exec_title: 'General Manager', exec_code: 'XGM12', exec_grants: ${JSON.stringify(grants)} }); });
    return new Response(JSON.stringify(rows), { status: r.status, headers: { 'Content-Type': 'application/json' } }); }, () => r)); } } catch (e) {} return p; }; })();`;
const errsOf = A => A.errs.filter(e => !/ResizeObserver|Script error/.test(e));
const ready = A => H.waitFor(A, () => !!(window.__gcExec && window.__gcExec.me().known && window._gcAdm && window._gcTermUI && (window._gcAdmCustom || []).some(c => c.id === 'termassign')), null, 90000);
const secs = A => A.ev(() => window._gcAdm.sections().map(s => s.id));

/* ── 1. an Owner ── */
const O = await H.computer('wjohnson@grayco-cs.com', { build: BUILD });
await H.signIn(O, 'wjohnson@grayco-cs.com', 20000);
await ready(O); await sleep(1500);
ok('1a. ⚙ Admin has 📥 To assign for an Owner', (await secs(O)).includes('termassign'), await secs(O));
await O.ev(() => { const box = document.createElement('div'); box.id = 'zz-term-box'; box.style.cssText = 'position:fixed;left:0;top:0;width:390px;max-height:100vh;overflow:auto;background:#fff;z-index:2147483600'; document.body.appendChild(box); window._gcAdmCustom.find(c => c.id === 'termassign').render(box); });
const v = await H.waitFor(O, () => { const b = document.getElementById('zz-term-box'); if (!b || !b.querySelector('[data-q]')) return null;
  return { text: b.innerText, rows: b.querySelectorAll('[data-q]').length, sel: b.querySelectorAll('[data-q] select').length, opts: [...b.querySelector('[data-q] select').options].map(o => o.value), wide: b.scrollWidth > b.clientWidth + 2 }; }, null, 20000);
ok('1b. the items grouped under "<Title> <First>" with a picker each', v && v.rows === 2 && v.sel === 2 && /Superintendent Sam/.test(v.text) && /T101 Sample Reroof/.test(v.text) && /was PM/.test(v.text) && /Call the adjuster/.test(v.text) && v.opts.includes('pm@grayco-cs.com'), v);
ok('1c. no sideways scroll at phone width', v && !v.wide, v);
const n0 = CALLS.filter(c => c.action === 'term-assign').length;
await O.ev(() => document.querySelector('#zz-term-box [data-q="OA_TABCD_job_P1"] [data-a="assign"]').click());
await sleep(500);
ok('1d. Assign with nobody picked → a note in place, nothing sent', /Pick the person first/.test(await O.ev(() => document.getElementById('zz-term-box').innerText)) && CALLS.filter(c => c.action === 'term-assign').length === n0);
await O.ev(() => { const r = document.querySelector('#zz-term-box [data-q="OA_TABCD_job_P1"]'); r.querySelector('select').value = 'pm@grayco-cs.com'; r.querySelector('[data-a="assign"]').click(); });
await H.waitFor(O, () => /Assigned to Demo PM/.test((document.getElementById('zz-term-box') || {}).innerText || ''), null, 10000);
const ta = CALLS.filter(c => c.action === 'term-assign').pop();
ok('1e. one tap → exec-admin term-assign with that item and person; the list reloads without it', ta && ta.body.id === 'OA_TABCD_job_P1' && ta.body.email === 'pm@grayco-cs.com' && await O.ev(() => document.querySelectorAll('#zz-term-box [data-q]').length === 1), ta);
ok('1f. the Owner: no pop-ups, no page errors', O.dialogs.length === 0 && errsOf(O).length === 0, { d: O.dialogs, e: errsOf(O) });
await O.close();

/* ── 2. an Executive ── */
const G = await H.computer('gm@grayco-cs.com', { build: BUILD, init: tierInit({}) });
await H.signIn(G, 'gm@grayco-cs.com', 20000);
await H.waitFor(G, () => !!(window.__gcExec && window.__gcExec.me().known && window._gcAdm && window._gcTermUI), null, 90000); await sleep(1500);
const gm = await G.ev(() => window.__gcExec.me());
ok('2a. an Executive (signed in as one) has no 📥 To assign section', gm.exec && !(await secs(G)).includes('termassign'), { gm, s: await secs(G) });
ok('2b. no pop-ups, no page errors', G.dialogs.length === 0 && errsOf(G).length === 0, { d: G.dialogs, e: errsOf(G) });
await G.close();

const failed = R.filter(x => !x).length;
console.log((failed ? 'FAILED ' : 'OK ') + (R.length - failed) + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
