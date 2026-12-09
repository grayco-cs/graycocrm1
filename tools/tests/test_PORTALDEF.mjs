// test_PORTALDEF.mjs <build-dir> — patch PORTALDEF (owner 12/9: "show me the default for what customers, GCs, anyone in portal sees,
// I want to edit the default"), the CRM side on the offline harness (GC_HARNESS) with the real portal-cfg / portal functions
// (custportal_world.mjs: in-memory Supabase, nothing leaves the machine; made-up data).
//   A. ⚙ Admin → 🌐 Portal defaults: kinds × items, Sees / Hidden, 🔒 Never rows (disabled); the Owner taps a cell → saved in the ONE
//      gc_kv row, the history grows; no navy, no popups. Screenshot (deviceScaleFactor 2) → $GC_SHOT (scratchpad/shots/portaldef.png)
//   B. the job: "Using defaults" → a job cell → "Custom for this job" (project.portalDefaults through the person-edit path) → ↺ back
//   C. add-on: the shared per-paper "In portal" switch window._gcPortalDoc.{isOn, set, renderSwitch, post, item} — defaulted from the
//      grid, a tap saves project.paperPortal (nothing else on the job), the 📄 Paperwork card rows carry it
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
const SHOT = process.env.GC_SHOT || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots/portaldef.png';
try { fs.mkdirSync(path.dirname(SHOT), { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const W = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href);
const PD = require(path.join(build, 'portaldef-core.js'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = W.S;
const H = await import(pathToFileURL(HARNESS).href);
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADMIN = byId('u-wesley');
W.setDay(); W.seedSample({ photos: 4, crmDocs: false });
{
  const jobs = W.get('projects'), j = jobs.find(x => x.id === S.pid);
  Object.assign(j, { pm: 'Wesley Johnson', portalUrl: 'https://portal.grayco-cs.com/#t=' + S.link, portalAt: '2026-11-20T12:00:00Z', updatedAt: '2026-11-25T12:00:00Z' });
  W.put('projects', jobs);
  W.put('users', W.get('users').concat([{ id: 'u1', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true }]));
  W.resetCaches();
  /* demo: two earlier Owner changes so the grid and its history show something */
  for (const [k, i] of [['ins', 'money'], ['guest', 'messages']]) await W.handlerCall('portal-cfg', { action: 'pd-set', kind: k, item: i, value: 'hide' }, { Authorization: 'Bearer good-admin' });
  H.resetCloud();
  for (const k of Object.keys(W.KV)) H.cset(k, W.get(k));
}
const LIST_KEYS = ['projects', 'projectDocs', 'users', 'customers', 'schedule', 'estimates', 'invs', 'cos', 'changeOrders', 'subs', 'leads'];
const synced = new Map();
function sync(){ let n = 0; for (const k of LIST_KEYS) { const r = H.cloud.get(k); if (!r) continue; if (synced.get(k) === r.updated_at) continue; synced.set(k, r.updated_at); W.put(k, r.value); n++; } if (n) W.resetCaches(); }
const REAL = new Set(['portal-cfg', 'portal', 'portal-access', 'portal-sign']);
let ipn = 0;
const A = await H.computer('Admin', { build, viewport: { width: 1366, height: 900 } });
await A.ctx.route(u => /\/\.netlify\/functions\//.test(String(u.href || u)), async route => {
  const rq = route.request(); const u = new URL(rq.url()); const name = (u.pathname.split('/')[3] || '').replace(/[^a-z0-9-]/gi, '');
  const f = path.join(W.FNDIR, name + '.js');
  if (!REAL.has(name) || !fs.existsSync(f)) return route.fallback();
  sync();
  const hd = Object.assign({}, rq.headers()); hd.authorization = 'Bearer good-admin';
  hd.origin = 'https://crm.grayco-cs.com'; hd['x-forwarded-for'] = '10.8.' + (++ipn % 250) + '.1';
  let out; try { out = await require(f).handler({ httpMethod: rq.method(), headers: hd, body: rq.postData() || '', queryStringParameters: Object.fromEntries(u.searchParams), path: u.pathname }); }
  catch (e) { out = { statusCode: 500, body: JSON.stringify({ ok: false, error: String(e && e.message) }) }; }
  return route.fulfill({ status: out.statusCode || 200, contentType: 'application/json', body: typeof out.body === 'string' ? out.body : JSON.stringify(out.body || {}) });
});
const cloudJob = () => (H.cget('projects') || []).find(x => x.id === S.pid) || {};
async function until(fn, ms){ const t0 = Date.now(); while (Date.now() - t0 < (ms || 20000)) { const v = await fn(); if (v) return v; await sleep(300); } return null; }
try {
  ok(await H.signIn(A, ADMIN, 20000), 'the Owner signs in');
  await H.waitFor(A, () => !!window._gcPortalDef && !!window._gcAdm && !!window._gcPortalDoc && (window._crm && window._crm.projects || []).length >= 1, null, 45000); await sleep(2500);

  console.log('A. ⚙ Admin → 🌐 Portal defaults');
  ok(await A.ev(() => (window._gcAdm.sections() || []).some(x => (x.id || x) === 'portaldef')), 'the Admin hub lists 🌐 Portal defaults');
  await A.ev(() => window._gcAdm.open('portaldef'));
  await H.waitFor(A, () => document.querySelectorAll('[data-pd-admin] [data-pd-cell]').length > 0, null, 20000);
  const g = await A.ev(() => { const box = document.querySelector('[data-pd-admin]'); const cells = [...box.querySelectorAll('[data-pd-cell]')];
    return { n: cells.length, kinds: [...new Set(cells.map(c => c.getAttribute('data-k')))], items: [...new Set(cells.map(c => c.getAttribute('data-i')))],
      never: cells.filter(c => /🔒 Never/.test(c.textContent)).map(c => (c.disabled ? 'd:' : '') + c.getAttribute('data-i')),
      hidden: cells.filter(c => c.getAttribute('data-v') === 'hide').map(c => c.getAttribute('data-k') + ':' + c.getAttribute('data-i')),
      role: (box.querySelector('[data-pd-role]') || {}).textContent, text: box.innerText }; });
  ok(g.kinds.join() === 'home,gc,pm,ins,guest,team' && g.items.length === PD.ITEMS.length && g.n === 6 * PD.ITEMS.length, 'six kinds (columns) × every item (rows)', { kinds: g.kinds, n: g.n });
  ok(g.never.length === 12 && g.never.every(x => /^d:(costs|bidforms)$/.test(x)), 'two 🔒 Never rows (costs / margins / sub prices, staff-only bid forms), not tappable', g.never);
  ok(['home:logs', 'ins:money', 'guest:messages'].every(x => g.hidden.includes(x)) && g.hidden.length === 8, 'Hidden: daily logs for everyone (the start) + the two earlier Owner changes', g.hidden);
  ok(/Owner/.test(g.role) && /Homeowner/.test(g.text) && /Property manager/.test(g.text) && /adjuster/i.test(g.text) && /portal\.grayco-cs\.com/.test(g.text), 'Owner chip; titles in words; portal.grayco-cs.com', g.role);
  await A.ev(() => document.querySelector('[data-pd-admin] [data-pd-cell][data-k="pm"][data-i="schedule"]').click());
  const row = await until(() => { const t = W.get(PD.KV_KEY); return t && t.cells.pm && t.cells.pm.schedule === 'hide' ? t : null; });
  ok(!!row && row.log.length === 3, 'a tap → Property manager · Schedule: Hidden, saved in the one gc_kv row (gc_portal_defaults), 3 changes logged', row && row.log);
  await H.waitFor(A, () => /Saved/.test((document.querySelector('[data-pd-msg]') || {}).textContent || ''), null, 10000);
  const after = await A.ev(() => ({ msg: document.querySelector('[data-pd-msg]').textContent, hist: (document.querySelector('[data-pd-hist]') || {}).textContent || '', v: document.querySelector('[data-pd-cell][data-k="pm"][data-i="schedule"]').getAttribute('data-v') }));
  ok(after.v === 'hide' && /Nothing was sent/.test(after.msg) && /Every change \(3\)/.test(after.hist), 'the grid says Hidden, "Saved … Nothing was sent", the history shows 3', after);
  const navy = await A.ev(() => [...document.querySelectorAll('[data-pd-admin], [data-pd-admin] *')].some(e => { const c = getComputedStyle(e); return /rgb\(15, 29, 47\)/.test(c.backgroundColor + c.color + c.borderTopColor); }));
  ok(!navy, 'no navy');
  const cdp = await A.ctx.newCDPSession(A.page());
  /* the whole grid in one picture: a tall window, the page's own fixed bars / banners / tips out of the way */
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 2400, deviceScaleFactor: 2, mobile: false });
  await A.ev(() => { const box = document.querySelector('[data-pd-admin]'); const st = document.createElement('style'); st.id = 'pdShotCss'; document.head.appendChild(st);
    [...document.querySelectorAll('body *')].forEach(e => { const p = getComputedStyle(e).position; if ((p === 'fixed' || p === 'sticky') && !box.contains(e) && !e.contains(box)) e.setAttribute('data-pd-shot-hide', '1'); });
    for (let e = box.parentElement; e && e !== document.body; e = e.parentElement) { const c = getComputedStyle(e); if (/(auto|scroll|hidden)/.test(c.overflow + c.overflowY) || c.maxHeight !== 'none') e.setAttribute('data-pd-shot-open', '1'); }
    st.textContent = '[data-pd-shot-hide]{visibility:hidden!important}[data-pd-shot-open]{overflow:visible!important;max-height:none!important;height:auto!important}'; });
  await sleep(800);
  await A.ev(() => document.querySelector('[data-pd-admin]').scrollIntoView({ block: 'start' }));
  await A.page().locator('[data-pd-admin]').screenshot({ path: SHOT });
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  await A.ev(() => { document.getElementById('pdShotCss').remove(); document.querySelectorAll('[data-pd-shot-hide]').forEach(e => e.removeAttribute('data-pd-shot-hide')); document.querySelectorAll('[data-pd-shot-open]').forEach(e => e.removeAttribute('data-pd-shot-open')); });
  ok(fs.existsSync(SHOT), 'screenshot (deviceScaleFactor 2) → ' + SHOT);

  console.log('B. the job: Using defaults / Custom for this job');
  await A.ev(pid => { const d = document.createElement('div'); d.id = 'pdTestJob'; d.innerHTML = window._gcPortalDef.jobBlock(pid); document.body.appendChild(d); }, S.pid);
  await H.waitFor(A, () => !!document.querySelector('#pdTestJob [data-pd-badge]'), null, 10000);
  ok(/Using defaults/.test(await A.ev(() => document.querySelector('#pdTestJob [data-pd-badge]').textContent)), 'the job says "Using defaults"');
  await sleep(6000);   /* the CRM's own start-up work on the job (e-sign status, logs) settles first */
  const before = await A.ev(id => JSON.parse(JSON.stringify((window._crm.projects || []).find(p => p.id === id) || {})), S.pid);
  await A.ev(() => { const d = document.querySelector('#pdTestJob details'); if (d) d.open = true; document.querySelector('#pdTestJob [data-pd-cell][data-k="home"][data-i="logs"]').click(); });
  const sv = await until(() => { const p = cloudJob(); return p.portalDefaults && p.portalDefaults.cells && p.portalDefaults.cells.home && p.portalDefaults.cells.home.logs === 'see' ? p : null; });
  ok(!!sv && Array.isArray(sv.portalDefaultsLog) && sv.portalDefaultsLog.length === 1, 'a job cell (Homeowner · Daily logs → Sees) saves project.portalDefaults + its history', sv && sv.portalDefaults);
  if (sv) { const now = await A.ev(id => JSON.parse(JSON.stringify((window._crm.projects || []).find(p => p.id === id) || {})), S.pid);   /* fields the CRM itself filled meanwhile (e-sign status, job year, CompanyCam link) are not ours */
    const diff = Object.keys(Object.assign({}, before, sv)).filter(k => !/^(portalDefaults|portalDefaultsLog|updatedAt|updatedBy|_fe|_lastEdit|savedAt|_v|_rev)$/.test(k) && JSON.stringify(before[k]) === JSON.stringify(now[k]) && JSON.stringify(before[k]) !== JSON.stringify(sv[k])); ok(diff.length === 0, '…and nothing else on the job changed', diff); }
  await H.waitFor(A, () => /Custom for this job/.test((document.querySelector('#pdTestJob [data-pd-badge]') || {}).textContent || ''), null, 10000);
  ok(/Custom for this job/.test(await A.ev(() => document.querySelector('#pdTestJob [data-pd-badge]').textContent)), 'the job now says "Custom for this job"');
  sync();
  const v = (await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': S.link })).data;
  ok(v.ok && Array.isArray(v.dailyLogs), 'the customer\'s portal now gets the (cleaned) daily logs on this job only');
  await A.ev(() => document.querySelector('#pdTestJob [data-pdj-act="reset"]').click());
  const rs = await until(() => { const p = cloudJob(); return p.portalDefaults && !Object.keys(p.portalDefaults.cells || {}).length ? p : null; });
  ok(!!rs, '↺ Use defaults → the job\'s cells cleared', cloudJob().portalDefaults);

  console.log('C. add-on: the per-paper "In portal" switch (window._gcPortalDoc)');
  const api = await A.ev(pid => { const D = window._gcPortalDoc; return { fns: ['isOn', 'set', 'renderSwitch', 'post', 'item'].filter(k => typeof D[k] === 'function'), prop: D.isOn(pid, 'proposal'), item: D.item('lien'), html: D.renderSwitch(pid, 'warranty', 'Warranty Certificate') }; }, S.pid);
  ok(api.fns.length === 5 && api.prop === true && api.item === 'doc_lien', 'isOn / set / renderSwitch / post / item; proposal is in the portal by default (grid: Sees)', api);
  ok(/type="checkbox"/.test(api.html) && /data-pd-paper-in/.test(api.html) && /In portal/.test(api.html) && / checked/.test(api.html), 'renderSwitch: a small "In portal" checkbox (no popup), on from the grid', api.html.slice(0, 300));
  await A.ev(pid => { const d = document.createElement('div'); d.id = 'pdTestPaper'; d.innerHTML = window._gcPortalDoc.renderSwitch(pid, 'warranty', 'Warranty Certificate'); document.body.appendChild(d); }, S.pid);
  await A.ev(() => document.querySelector('#pdTestPaper [data-pd-paper-in]').click());
  const pp = await until(() => { const p = cloudJob(); return p.paperPortal && p.paperPortal.sel && p.paperPortal.sel.warranty === false ? p : null; });
  ok(!!pp && pp.paperPortalLog && pp.paperPortalLog.length >= 1, 'a tap → project.paperPortal.sel.warranty = false (+ history), through the person-edit path', pp && pp.paperPortal);
  ok(await A.ev(pid => window._gcPortalDoc.isOn(pid, 'warranty') === false && window._gcPortalDoc.isOn(pid, 'co') === true, S.pid), 'isOn follows the job\'s choice; the others still follow the grid');
  const crm = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  ok(/W\._gcPortalDoc \? W\._gcPortalDoc\.renderSwitch\(pid, d\.id\)/.test(crm) && /Put selected in portal/.test(crm) && /nothing is e-mailed or texted/.test(crm), 'the 📄 Paperwork rows carry the switch; the strip: "Put selected in portal" (posts only, nothing e-mailed or texted)');
  ok(/starter password = ' \+ esc\(info\.starterSays \|\| 'first name'\)/.test(crm) && /starter password = ' \+ esc\(loginInfo\.starterSays/.test(crm) && /Reset to starter password/.test(crm), 'add-on (accounts): the staff strip says "starter password = first word of company name" for a company (server: starterSays)');
  ok(await A.ev(() => window.gcGreetName.starter({ client: 'Moser Construction, LLC' }, []).word === 'Moser'), 'the CRM page and the server share greetname.js starter()');
  ok(!A.dialogs.length, 'no popups', A.dialogs);
  ok(!A.errs.length, 'CRM: no page errors', A.errs.slice(0, 5));
} finally { try { await A.b.close(); } catch (e) {} }
console.log((fail ? 'FAILED ' : 'OK ') + pass + '/' + (pass + fail) + '   screenshot: ' + SHOT);
process.exit(fail ? 1 : 0);
