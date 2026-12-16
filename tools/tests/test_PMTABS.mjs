// test_PMTABS.mjs <build-dir> — patch PMTABS, Projects: one tab per PM / APM for admins + the 🕘 Recent activity default order
// (owner 12/16: "as admin i want to see all my PMs' projects next to these [tabs] … we will hire 2 more coming up" and "the most
// recent one with manual info and activity from the PM gets put to the top of their list …").
// Offline harness, made-up people and jobs only:
//   1. admin: tabs for two PMs and an APM, by name, with the right counts (the APM's count includes the job where they are the APM);
//      no tab for an inactive PM, a superintendent or the admin; the year row (2026 / All) works on a PM tab
//   2. admin: a PM added in the people list gets a tab by itself
//   3. admin's All Projects: the admin's own latest change first (before a newer change by someone else); the admin edits an old
//      job → it goes to the top
//   4. phone: the tab row scrolls sideways, the page does not
//   5. a PM: no other PMs' tabs; his list in Recent activity order (no manual data → bottom, an "auto" status row does not count);
//      he edits an old job → it jumps to the top; an automatic save (no person) does not move a job and is not stamped;
//      clicking STARTED still sorts by start date; 🕘 Recent activity brings the order back
//   6. no page errors
// Usage: node tools/tests/test_PMTABS.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const SHOTS = process.env.PMTABS_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/pmtabs';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.');
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const byId = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const ADM = byId('u-wesley'), PM = byId('u-pm');
const now = Date.now(), iso = d => new Date(now - d * 864e5).toISOString();
const USERS = [
  { id: 'u1', name: 'Alex Owner', email: ADM, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Pat Quill', email: PM, role: 'Project Manager', active: true },
  { id: 'u4', name: 'Lee Marsh', email: 'lee.marsh@example.test', role: 'Project Manager', active: true },
  { id: 'u5', name: 'Robin Vale', email: 'robin.vale@example.test', role: 'Assistant Project Manager', active: true },
  { id: 'u6', name: 'Sam Gone', email: 'sam.gone@example.test', role: 'Project Manager', active: false },
  { id: 'u7', name: 'Dana Field', email: 'dana.field@example.test', role: 'Superintendent', active: true }];
const job = (id, name, pm, created, start, extra) => Object.assign({ id, name, client: 'Sample Client', address: '1 Sample St', status: 'active', pm, created, startDate: start, createdAt: created + 'T12:00:00.000Z', updatedAt: iso(30) }, extra || {});
const JOBS = () => [
  job('P0', 'QA Pat Zero', 'Pat Quill', '2025-05-01', '2025-05-10'),
  job('P1', 'QA Pat One', 'Pat Quill', '2026-01-05', '2026-01-10', { statusLog: [{ from: 'bidding', to: 'active', at: iso(0.05), by: 'auto' }], updatedAt: iso(0.02) }),
  job('P2', 'QA Pat Two', 'Pat Quill', '2026-03-01', '2026-03-10', { statusLog: [{ from: 'bidding', to: 'active', at: iso(5), by: 'Pat Quill' }] }),
  job('P3', 'QA Pat Three', 'Pat Quill', '2026-06-01', '2026-06-10', { gcTouch: { at: iso(2), by: 'Pat Quill', email: PM, who: { [PM]: iso(2) } } }),
  job('L1', 'QA Lee One', 'Lee Marsh', '2026-02-01', '2026-02-10', { gcTouch: { at: iso(1), by: 'Lee Marsh', email: 'lee.marsh@example.test', who: { 'lee.marsh@example.test': iso(1) } } }),
  job('L2', 'QA Lee Two', 'Lee Marsh', '2026-04-01', '2026-04-10', { apm: 'Robin Vale', gcTouch: { at: iso(10), by: 'Alex Owner', email: ADM, who: { [ADM]: iso(10) } } }),
  job('R1', 'QA Robin One', 'Robin Vale', '2026-02-15', '2026-02-20'),
  job('S1', 'QA Sam One', 'Sam Gone', '2026-05-01', '2026-05-10')];
const INIT = () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); localStorage.removeItem('gc_proj_subtab'); } catch (e) {} };

async function boot(email, mobile){
  const A = await computer(email, { build, mobile: !!mobile, init: INIT });
  await signIn(A, email, 20000);
  await waitFor(A, () => (window._crm && window._crm.projects || []).some(p => p.id === 'P3') && !!window._gcPmTabs, null, 120000, 500);
  await sleep(4000);
  await A.ev(() => { const b = document.querySelector('#gc-ra-desk [data-ra-a=full]'); if (b && b.offsetParent) b.click(); }); await sleep(800);
  await openProjects(A);
  return A;
}
async function openProjects(A){
  await A.ev(() => window._setView('dashboard')); await sleep(600);
  await A.ev(() => window._setView('projects'));
  return waitFor(A, () => !!document.querySelector('#root tbody > tr[data-gc-jo]') && !!document.querySelector('[data-gc-sortnote]'), null, 30000);
}
const tabs = A => A.ev(() => { const r = document.querySelector('[data-gc-pmtabs]'); return r ? [...r.querySelectorAll('button')].map(b => ({ t: b.textContent.trim(), k: b.getAttribute('data-pmtab') || '' })) : null; });
const rows = A => A.ev(() => [...document.querySelectorAll('#root tbody > tr[data-gc-jo]')].filter(r => r.getClientRects().length).map(r => ((r.querySelector('b') || r).textContent || '').trim()));
const years = A => A.ev(() => { const r = document.querySelector('[data-gc-pmtabs]'); const y = r && r.nextElementSibling; return y ? [...y.querySelectorAll('button')].map(b => b.textContent.trim()) : null; });
const yearAll = A => A.ev(() => { const r = document.querySelector('[data-gc-pmtabs]'); const y = r && r.nextElementSibling; const bs = y ? [...y.querySelectorAll('button')] : []; const b = bs[bs.length - 1]; if (b) b.click(); return b ? b.textContent : null; });
/* a person's edit: a real click on the page, then the job saved the way the CRM saves the list */
async function personEdit(A, id, field){
  await A.page().locator('[data-gc-sortnote] span').first().click();
  await A.ev(([id, field]) => { const L = (window._crm.projects || []).map(p => p.id === id ? Object.assign({}, p, { [field]: 'edited ' + Date.now(), updatedAt: new Date().toISOString() }) : p);
    window._setProjects(L); return window._gcSaveForGood ? window._gcSaveForGood('projects', L) : window.idbSet('projects', L); }, [id, field]);
  await sleep(1500);
}
async function autoSave(A, id){
  await sleep(7000);   /* no click for longer than the person window */
  await A.ev(id => { const L = (window._crm.projects || []).map(p => p.id === id ? Object.assign({}, p, { lastPhotoAt: new Date().toISOString(), ccNote: 'synced ' + Date.now(), updatedAt: new Date().toISOString() }) : p);
    window._setProjects(L); return window._gcSaveForGood ? window._gcSaveForGood('projects', L) : window.idbSet('projects', L); }, id);
  await sleep(1500);
}
const touchOf = (A, id) => A.ev(id => { const p = (window._crm.projects || []).find(x => x.id === id); return p && p.gcTouch ? { by: p.gcTouch.by, email: p.gcTouch.email } : null; }, id);

try {
  resetCloud(); cset('users', USERS); cset('projects', JOBS());
  console.log('1 · admin: one tab per PM / APM');
  const A = await boot(ADM);
  let T = await tabs(A);
  const pmT = (T || []).filter(t => t.k);
  ok(pmT.map(t => t.t).join(' | ') === '👤 Lee (2) | 👤 Pat (4) | 👤 Robin (2)', 'tabs for the two PMs and the APM, by name, with counts (APM incl. the job they are APM on)', T);
  ok(T && /All Projects \(8\)/.test(T[0].t) && T.some(t => /My Projects/.test(t.t)), 'All Projects and My Projects are still there', T);
  ok(!(T || []).some(t => /Sam|Dana|Alex/.test(t.t)), 'no tab for the inactive PM, the superintendent or the admin');
  await A.ev(() => { const b = document.querySelector('[data-pmtab*="u3"]'); b && b.click(); }); await sleep(800);
  let Y = await years(A), R = await rows(A);
  ok(Y && Y.includes('2026 (3)') && Y.includes('2025 (1)') && Y.includes('All (4)'), 'Pat tab: the year row counts his jobs (2026 3, 2025 1, All 4)', Y);
  ok(R.length === 3 && R.every(n => /^QA Pat/.test(n)), 'Pat tab, 2026: his three 2026 jobs only', R);
  await yearAll(A); await sleep(600); R = await rows(A);
  ok(R.length === 4 && R.every(n => /^QA Pat/.test(n)), 'Pat tab, All years: his four jobs', R);
  await A.page().screenshot({ path: SHOTS + '/pmtabs_desktop.png' });

  console.log('2 · a new PM gets a tab by itself');
  await A.ev(() => window._setUsers(prev => (prev || []).concat([{ id: 'u9', name: 'Casey Newhire', email: 'casey.new@example.test', role: 'Project Manager', active: true }]))); await waitFor(A, () => !!document.querySelector('[data-pmtab="pm:u9"]'), null, 10000);
  T = await tabs(A);
  ok((T || []).filter(t => t.k).map(t => t.t).join(' | ') === '👤 Casey (0) | 👤 Lee (2) | 👤 Pat (4) | 👤 Robin (2)', 'Casey (new PM) has a tab, in name order', T);

  console.log('3 · admin All Projects: Recent activity');
  await A.ev(() => document.querySelector('[data-gc-pmtabs] > button').click()); await sleep(600); await yearAll(A); await sleep(600);
  const note = await A.ev(() => (document.querySelector('[data-gc-sortnote]') || {}).textContent || '');
  ok(/Recent activity ▼/.test(note), 'the default order reads "🕘 Recent activity ▼"', note);
  R = await rows(A);
  ok(R[0] === 'QA Lee Two' && R[1] === 'QA Lee One', 'the admin\'s own latest change first, then everyone\'s newest', R);
  await personEdit(A, 'R1', 'notes');
  R = await rows(A);
  ok(R[0] === 'QA Robin One' && R[1] === 'QA Lee Two', 'the admin edits an old job → it is on top', R);
  const t1 = await touchOf(A, 'R1');
  ok(t1 && t1.email === ADM.toLowerCase() && t1.by === 'Alex Owner', 'the job carries the admin\'s stamp', t1);
  ok(!A.errs.length, 'no page errors (admin desktop)', A.errs);
  await A.close();

  console.log('4 · admin phone');
  const M = await boot(ADM, true);
  const ph = await M.ev(() => { const r = document.querySelector('[data-gc-pmtabs]'); const cs = r && getComputedStyle(r); return { page: document.documentElement.scrollWidth, vw: window.innerWidth, row: r ? r.scrollWidth : 0, rowW: r ? r.clientWidth : 0, ox: cs && cs.overflowX, n: r ? r.querySelectorAll('button').length : 0 }; });
  ok(ph.page <= ph.vw + 1, 'no sideways page scroll on a phone', ph);
  ok(ph.ox === 'auto' && ph.n >= 5 && ph.rowW <= ph.vw, 'the tab row scrolls sideways inside the screen', ph);
  await M.page().screenshot({ path: SHOTS + '/pmtabs_phone.png' });
  ok(!M.errs.length, 'no page errors (admin phone)', M.errs);
  await M.close();

  console.log('5 · a PM');
  cset('users', USERS); cset('projects', JOBS());
  const P = await boot(PM);
  T = await tabs(P);
  ok(T && !T.some(t => t.k) && !T.some(t => /All Projects/.test(t.t)), 'a PM sees no other PMs\' tabs (and no All Projects)', T);
  await yearAll(P); await sleep(600);
  R = await rows(P);
  ok(R.join('|') === 'QA Pat Three|QA Pat Two|QA Pat One|QA Pat Zero', 'his list: newest manual change first; no manual data at the bottom, the oldest last; an auto row does not count', R);
  await personEdit(P, 'P1', 'notes');
  R = await rows(P);
  ok(R[0] === 'QA Pat One', 'the PM edits an old job → it jumps to the top of his list', R);
  await autoSave(P, 'P2');
  R = await rows(P);
  const t2 = await touchOf(P, 'P2');
  ok(R.join('|') === 'QA Pat One|QA Pat Three|QA Pat Two|QA Pat Zero' && !t2, 'an automatic save (no person) does not move the job and is not stamped', { R, t2 });
  console.log('    (clicked ' + await P.ev(() => { const th = [...document.querySelectorAll('[data-gc-pl100] thead th')].find(x => /^Started/i.test((x.textContent || '').trim())); if (th) th.click(); return th ? th.textContent : 'none'; }) + ')'); await sleep(600);
  R = await rows(P);
  ok(R.join('|') === 'QA Pat Zero|QA Pat One|QA Pat Two|QA Pat Three', 'clicking STARTED still sorts by start date', R);
  await P.ev(() => document.querySelector('[data-gc-sort-recent]').click()); await sleep(600);
  R = await rows(P);
  ok(R[0] === 'QA Pat One', '🕘 Recent activity brings the order back', R);
  ok(!P.errs.length, 'no page errors (PM)', P.errs);
  await P.close();
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
console.log('PMTABS ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
