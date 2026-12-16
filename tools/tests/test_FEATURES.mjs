// test_FEATURES.mjs <build-dir> [shot-dir] — patch FEATURES (owner 12/13): feature switches. Made-up people / jobs only (example.test).
//   part 1 (node): the registry + rule (no record = all on, GrayCo = all on, a Starter company = only its tier, switches win, core
//          never off); the server gate (OPTIONS / no key / missing table / read error = on; off = 403; a scheduled run is skipped;
//          lien's signing link passes); netlify/functions/features.js (staff read, owners only write, "Run docs/features.sql first");
//   part 2 (browser, the offline harness): before the SQL everything shows and ⚙ Admin → 🧩 Plan & modules says to run the SQL;
//          with GrayCo's row everything shows; an Owner turns RoofScout off (asked in the page) → its tab is gone, a link to it goes
//          to the Dashboard; Change orders off → the job's COs tab is gone; back on → back; a PM sees the page read-only; no dialogs.
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

/* ═════ part 1: node ═════ */
console.log('part 1 — rule + server');
const F = require(path.join(build, 'features-core.js'));
const ids = F.MODULES.map(m => m.id);
ok(ids.length >= 25 && new Set(ids).size === ids.length, 'registry: ' + ids.length + ' modules, unique ids');
for (const want of ['leads', 'estimates', 'planbuilder', 'bidportal', 'subportal', 'custportal', 'schedule', 'changeorders', 'payapps', 'lienwaivers', 'rfis', 'permits', 'timeclock', 'payroll', 'accounting', 'marketing', 'roofscout', 'texting', 'environmental', 'warranty', 'costcodes', 'bidleveling', 'submittals', 'cashflow'])
  if (!F.mod(want)) ok(false, 'registry has ' + want);
ok(F.MODULES.every(m => m.name && m.desc && F.RANK[m.tier]), 'every module has a name, description, tier');
/* patch POPAPER (QBRETIRE, owner 12/13): the QuickBooks sync module is RETIRED — off for every company whatever the record says */
const RET = F.MODULES.filter(m => m.retired).map(m => m.id), LIVE = F.MODULES.filter(m => !m.retired);
ok(RET.length >= 1 && RET.includes('quickbooks'), 'QBRETIRE: QuickBooks sync is the retired module', RET);
ok(LIVE.every(m => F.isOn(null, m.id)) && RET.every(id => !F.isOn(null, id)), 'no record → everything on but the retired module(s)');
const GRAY = { company_id: 'grayco', tier: 'enterprise', default_on: true, modules: {} };
ok(LIVE.every(m => F.isOn(GRAY, m.id)) && JSON.stringify(F.offList(GRAY)) === JSON.stringify(RET), 'GrayCo row → everything on but the retired module(s) (QBRETIRE)', F.offList(GRAY));
ok(F.isOn({ tier: 'starter', default_on: true }, 'roofscout'), 'default_on wins over the tier');
const ST = { company_id: 'x', tier: 'starter', default_on: false, modules: {} };
ok(F.isOn(ST, 'leads') && F.isOn(ST, 'core') && !F.isOn(ST, 'roofscout') && !F.isOn(ST, 'bidportal'), 'Starter company: its tier on, the rest off', F.offList(ST));
ok(F.isOn({ tier: 'starter', default_on: false, modules: { roofscout: true } }, 'roofscout'), 'a switch turns an add-on on');
ok(!F.isOn(Object.assign({}, GRAY, { modules: { roofscout: false } }), 'roofscout'), 'a switch turns a module off for GrayCo');
ok(F.isOn({ tier: 'starter', default_on: false, modules: { core: false } }, 'core'), 'core can never be off');
ok(F.isOn(ST, 'nope'), 'an unknown id is never blocked');
ok(!F.tabOn(Object.assign({}, GRAY, { modules: { roofscout: false } }), 'roofscout') && F.tabOn(GRAY, 'roofscout') && F.tabOn(ST, 'dashboard'), 'tab mapping');
ok(!F.jobTabOn({ modules: { changeorders: false } }, 'cos') && F.jobTabOn({ modules: { changeorders: false } }, 'overview'), 'job tab mapping');
const ap = F.apply(GRAY, { modules: { roofscout: false, core: false, bogus: true }, tier: 'pro' });
ok(ap.modules.roofscout === false && !('core' in ap.modules) && !('bogus' in ap.modules) && ap.tier === 'pro', 'apply(): switches kept, core / unknown ignored', ap);
ok(!('roofscout' in F.apply(ap, { modules: { roofscout: null } }).modules), 'apply(): null = back to the plan');

/* server helper with a fake database */
const FL = require(path.join(build, 'netlify/functions/_lib/features.js'));
let DB = { table: true, row: null, fail: false, writes: [], log: [] };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  url = String(url); init = init || {};
  if (url.includes('/auth/v1/user')) { const t = String((init.headers || {}).Authorization || ''); const e = t.includes('tok-owner') ? 'owner@example.test' : t.includes('tok-pm') ? 'pm@example.test' : ''; return new Response(JSON.stringify(e ? { id: 'u', email: e } : {}), { status: e ? 200 : 401 }); }
  if (url.includes('/rest/v1/gc_staff')) { const e = decodeURIComponent(url.split('email=eq.')[1] || ''); const row = e === 'owner@example.test' ? { email: e, name: 'Owner Demo', role: 'admin', active: true } : e === 'pm@example.test' ? { email: e, name: 'PM Demo', role: 'staff', active: true } : null; return new Response(JSON.stringify(row ? [row] : []), { status: 200 }); }
  if (url.includes('/rest/v1/gc_company_plan')) {
    if (DB.fail) return new Response('{"message":"boom"}', { status: 503 });
    if (!DB.table) return new Response('{"code":"PGRST205","message":"Could not find the table \'public.gc_company_plan\' in the schema cache"}', { status: 404 });
    if ((init.method || 'GET') === 'POST') { const b = JSON.parse(init.body); DB.row = b; DB.writes.push(b); return new Response(JSON.stringify([b]), { status: 201 }); }
    return new Response(JSON.stringify(DB.row ? [DB.row] : []), { status: 200 });
  }
  return new Response('{}', { status: 404 });
};
const inner = async (ev) => ({ statusCode: 200, body: JSON.stringify({ ran: true, m: ev.httpMethod || 'scheduled' }) });
const g = FL.gate('roofscout', inner);
delete process.env.SUPABASE_SERVICE_KEY; FL._reset();
ok((await g({ httpMethod: 'POST', body: '{}' })).statusCode === 200, 'gate: no service key → on');
process.env.SUPABASE_SERVICE_KEY = 'test-key';
DB.table = false; FL._reset();
ok((await g({ httpMethod: 'POST', body: '{}' })).statusCode === 200 && FL.tableState() === false, 'gate: table not made yet → on');
DB.table = true; DB.row = null; FL._reset();
ok((await g({ httpMethod: 'POST', body: '{}' })).statusCode === 200, 'gate: no row → on');
DB.row = Object.assign({}, GRAY); FL._reset();
ok((await g({ httpMethod: 'POST', body: '{}' })).statusCode === 200, 'gate: GrayCo row → on');
DB.row = Object.assign({}, GRAY, { modules: { roofscout: false, lienwaivers: false, marketing: false } }); FL._reset();
const r403 = await g({ httpMethod: 'POST', body: '{}' });
ok(r403.statusCode === 403 && JSON.parse(r403.body).gated === true && JSON.parse(r403.body).module === 'roofscout', 'gate: switched off → 403 gated', r403);
ok((await g({ httpMethod: 'OPTIONS' })).statusCode === 200 && JSON.parse((await g({ httpMethod: 'OPTIONS' })).body).ran, 'gate: OPTIONS always passes');
const sch = await FL.gate('marketing', inner)({});
ok(sch.statusCode === 200 && JSON.parse(sch.body).skipped === true, 'gate: a scheduled run is skipped', sch);
const lienG = FL.gate('lienwaivers', inner, { skip: e => e.httpMethod === 'GET' || /^(sign|upload)$/.test(JSON.parse(e.body || '{}').action || '') });
ok(JSON.parse((await lienG({ httpMethod: 'GET' })).body).ran && JSON.parse((await lienG({ httpMethod: 'POST', body: '{"action":"sign"}' })).body).ran && (await lienG({ httpMethod: 'POST', body: '{"action":"list"}' })).statusCode === 403, 'gate: lien signing link passes, staff list refused');
DB.fail = true; FL._reset();
ok((await g({ httpMethod: 'POST', body: '{}' })).statusCode === 200, 'gate: database error with nothing cached → on');
DB.fail = false;
/* the wired functions really are gated */
for (const [fn, id] of [['roofscout-scan', 'roofscout'], ['roofscout-skiptrace', 'roofscout'], ['qb-proxy', 'quickbooks'] /* QBRETIRE: gated on the retired quickbooks module (was accounting) */, ['mkt', 'marketing'], ['mkt-scheduled', 'marketing'], ['lien', 'lienwaivers']]) {
  const src = fs.readFileSync(path.join(build, 'netlify/functions', fn + '.js'), 'utf8');
  ok(new RegExp("gate\\('" + id + "', exports\\.handler").test(src), fn + '.js is gated on ' + id);
  ok(F.MODULES.some(m => m.id === id && m.server.indexOf(fn) >= 0), fn + ' is listed in the registry under ' + id);
}
/* the endpoint */
let EP = null; try { EP = require(path.join(build, 'netlify/functions/features.js')); } catch (e) { ok(false, 'features.js loads', String(e && e.message)); }
if (EP) {
  const call = (tok, body) => EP.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + tok, origin: 'https://crm.grayco-cs.com' }, body: JSON.stringify(body) }).then(r => ({ code: r.statusCode, d: JSON.parse(r.body || '{}') }));
  DB.row = Object.assign({}, GRAY); FL._reset();
  let r = await call('tok-pm', { action: 'get' });
  ok(r.code === 200 && r.d.canEdit === false && r.d.on.length === LIVE.length, 'endpoint: a PM reads the plan (read-only)', r);
  r = await call('tok-pm', { action: 'set', modules: { roofscout: false } });
  ok(r.code === 403 && DB.writes.length === 0, 'endpoint: a PM cannot change it', r);
  r = await call('nobody', { action: 'get' });
  ok(r.code === 401, 'endpoint: not signed in → refused');
  r = await call('tok-owner', { action: 'set', modules: { roofscout: false } });
  ok(r.code === 200 && r.d.canEdit && DB.row.modules.roofscout === false && DB.row.default_on === true && /Owner Demo/.test(DB.row.updated_by), 'endpoint: an Owner switches RoofScout off', r);
  r = await call('tok-owner', { action: 'set', modules: { core: false } });
  ok(r.code === 400, 'endpoint: core cannot be switched off');
  DB.table = false; FL._reset();
  r = await call('tok-owner', { action: 'get' });
  ok(r.code === 200 && r.d.plan === null && r.d.table === false && r.d.on.length === LIVE.length, 'endpoint: before the SQL → no plan, everything on (but the retired module)');
  r = await call('tok-owner', { action: 'set', modules: { roofscout: false } });
  ok(r.code === 409 && r.d.needSql, 'endpoint: before the SQL a save says "Run docs/features.sql first"', r);
  DB.table = true;
}
globalThis.fetch = realFetch;
/* the SQL file */
const sql = fs.readFileSync(path.join(build, 'docs/features.sql'), 'utf8');
ok(/enable row level security/.test(sql) && /gc_is_admin\(\)/.test(sql) && /on conflict \(company_id\) do nothing/.test(sql) && /'grayco', 'enterprise', true/.test(sql) && /create table if not exists/.test(sql) && /'OK'/.test(sql), 'docs/features.sql: idempotent, RLS, owners only, GrayCo all on, OK checks');

/* ═════ part 2: the browser ═════ */
console.log('part 2 — the CRM');
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
if (!process.env.NODE_PATH) process.env.NODE_PATH = '/opt/node22/lib/node_modules';
const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const OW = 'owner-a@example.test', PM = 'pm-c@example.test';
H.ACCOUNTS[OW] = { id: 'u-owna', name: 'Owner Alpha', role: 'admin' };
H.ACCOUNTS[PM] = { id: 'u-pmc', name: 'Demo PM', role: 'staff' };
const ago = new Date(Date.now() - 864e5).toISOString();
H.resetCloud();
H.cset('users', [
  { id: 'u1', name: 'Owner Alpha', email: OW, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', payType: 'salary_commission', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen Job', client: 'Sample Homeowner A', address: '101 Demo St', type: 'Residential Reno', pm: 'Demo PM', status: 'Active', contractSigned: true, updatedAt: ago }]);
/* the features function, as the server answers it (an in-memory plan) */
const SRV = { table: false, plan: null, sets: [] };
H.onFn('features', ({ body, A }) => {
  const owner = A.name === 'owner'; const b = body || {};
  const out = () => ({ ok: true, plan: SRV.plan, table: SRV.table, canEdit: owner, on: F.MODULES.filter(m => F.isOn(SRV.plan, m.id)).map(m => m.id) });
  if (b.action === 'get') return out();
  if (!owner) return { status: 403, body: { ok: false, error: 'Only an Owner changes the plan & modules.' } };
  if (SRV.table === false) return { status: 409, body: { ok: false, needSql: true, error: 'Run docs/features.sql first — until then every module is on.' } };
  SRV.sets.push(b); SRV.plan = F.apply(SRV.plan, b); return out();
});
const INIT = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const navIds = A => A.ev(() => { const a = document.querySelector('aside'); if (!a) return []; return [...a.querySelectorAll('button[draggable="true"],a[draggable="true"]')].filter(b => b.offsetParent !== null).map(b => { for (const k in b) if (k.indexOf('__reactFiber') === 0) return String(b[k].key); return ''; }); });
const openPlan = async A => { await A.ev(() => window._setView && window._setView('admin')); await sleep(900); await A.ev(() => window._gcAdm && window._gcAdm.open('features')); return H.waitFor(A, () => { const b = document.querySelector('[data-gcft-box]'); return b && b.offsetParent !== null; }, null, 15000); };
const shot = async (A, n) => { if (SHOTS) { await A.page().screenshot({ path: path.join(SHOTS, n) }); } };
const fullShot = async (A, n) => { if (SHOTS) { const el = await A.page().$('[data-gcft-box]'); if (el) await el.screenshot({ path: path.join(SHOTS, n) }); } };

let O = null, P = null, M = null;
try {
  O = await H.computer('owner', { build, init: INIT, viewport: { width: 1440, height: 900 } });
  await O.page().evaluate(() => {}).catch(() => {});
  ok(await H.signIn(O, OW, 30000), 'owner signs in');
  await H.waitFor(O, () => !!window._gcFeatures && !!window.GCFeatures, null, 15000);
  await H.waitFor(O, () => window._gcFeatures.state().loaded, null, 15000);
  let st = await O.ev(() => window._gcFeatures.state());
  ok(st.plan === null && st.table === false && st.off.length === 0, 'before the SQL: no plan, nothing off', st);
  await H.waitFor(O, () => !!document.querySelector('aside'), null, 15000);
  let nav = await navIds(O);
  ok(nav.indexOf('roofscout') >= 0 && nav.indexOf('leads') >= 0, 'before the SQL: RoofScout and Leads are in the menu', nav);
  ok(await openPlan(O), '⚙ Admin → 🧩 Plan & modules opens');
  let txt = await O.ev(() => document.querySelector('[data-gcft-box]').innerText);
  ok(/Run docs\/features\.sql first/.test(txt), 'before the SQL: the page says to run docs/features.sql');
  ok(await O.ev(() => [...document.querySelectorAll('[data-gcft-sw]')].every(b => b.disabled)), 'before the SQL: the switches cannot be used');
  await shot(O, 'desktop_before_sql.png');

  /* the SQL was run: GrayCo's row (everything on) */
  SRV.table = true; SRV.plan = { company_id: 'grayco', tier: 'enterprise', default_on: true, modules: {} };
  await O.ev(() => window._gcFeatures.load());
  await sleep(400);
  txt = await O.ev(() => document.querySelector('[data-gcft-box]').innerText);
  ok(/everything on/i.test(txt) && /Retired/.test(txt) && !/Run docs/.test(txt), 'GrayCo row: everything on (the retired QuickBooks module shows "Retired" — QBRETIRE)');
  const nSw = await O.ev(() => document.querySelectorAll('[data-gcft-sw]').length);
  ok(nSw === LIVE.length - 1 /* core has no switch; QBRETIRE: the retired module has none */ && await O.ev(() => [...document.querySelectorAll('[data-gcft-sw]')].every(b => b.classList.contains('on') && !b.disabled)), 'every module has a switch, all on, usable by an Owner', nSw);
  await shot(O, 'desktop_plan_modules.png');
  await fullShot(O, 'desktop_plan_modules_full.png');

  /* RoofScout off — asked in the page first */
  await O.page().click('[data-gcft-sw="roofscout"]');
  await sleep(200);
  ok(await O.ev(() => !!document.querySelector('[data-gcft-yes="roofscout"]')) && SRV.sets.length === 0, 'turning off asks in the page first (nothing saved yet)');
  await shot(O, 'desktop_turn_off_ask.png');
  await O.page().click('[data-gcft-yes="roofscout"]');
  await H.waitFor(O, () => window._gcFeatures.state().off.indexOf('roofscout') >= 0, null, 8000);
  ok(SRV.sets.length === 1 && SRV.sets[0].modules.roofscout === false, 'saved: roofscout false', SRV.sets);
  await sleep(500);
  nav = await navIds(O);
  ok(nav.indexOf('roofscout') < 0 && nav.indexOf('leads') >= 0 && nav.indexOf('admin') >= 0, 'RoofScout is gone from the menu (the rest stays)', nav);
  ok(await O.ev(() => !window.gcFeature('roofscout') && window.gcFeature('leads') && window.gcFeature('core')), 'gcFeature(): roofscout off, leads on');
  await O.ev(() => { const d = document.createElement('button'); d.id = 'ft-probe'; d.setAttribute('data-gc-feature', 'roofscout'); d.textContent = 'probe'; document.body.appendChild(d); });
  ok(await O.ev(() => getComputedStyle(document.getElementById('ft-probe')).display === 'none'), 'a [data-gc-feature="roofscout"] button is hidden (still in the page)');
  await O.ev(() => window._setView('roofscout'));
  ok(await H.waitFor(O, () => (localStorage.getItem('grayco_view') === 'dashboard') && /not part of this company/.test(document.body.innerText), null, 6000), 'a link straight to RoofScout goes to the Dashboard with a note');
  ok(await O.ev(() => window._gcViewAllowed('roofscout') === false && window._gcViewAllowed('leads') !== false), 'the screen guard refuses RoofScout (owners included)');

  /* Change orders off → the job's COs tab is gone */
  await openPlan(O);
  await O.page().click('[data-gcft-sw="changeorders"]'); await sleep(150); await O.page().click('[data-gcft-yes="changeorders"]');
  await H.waitFor(O, () => window._gcFeatures.state().off.indexOf('changeorders') >= 0, null, 8000);
  await O.ev(() => { window._setView('projects'); });
  await sleep(700);
  await O.ev(() => { const p = (window._crm.projects || []).find(x => x.id === 'P1'); if (p && window._crm.openProject !== p) { try { window._openJobDetail && window._openJobDetail(p); } catch (e) {} } });
  await sleep(1200);
  const jt = await O.ev(() => [...document.querySelectorAll('button')].map(b => (b.textContent || '').trim()).filter(t => /^(COs|Inspections|Overview|Logs) ?\(/.test(t) || t === 'Overview'));
  ok(jt.some(t => /^Inspections/.test(t)) && !jt.some(t => /^COs \(/.test(t)), 'the job page has no COs tab while Change orders is off (Inspections stays)', jt);
  await shot(O, 'desktop_job_no_cos.png');
  ok(await O.ev(() => { const L = window.gcFeatureJobTabs([{ id: 'overview' }, { id: 'cos' }, { id: 'inspections' }]); return L.length === 2 && !L.some(t => t.id === 'cos'); }), 'gcFeatureJobTabs() takes COs out');

  /* back on */
  await openPlan(O);
  await O.page().click('[data-gcft-sw="roofscout"]');
  await H.waitFor(O, () => window._gcFeatures.state().off.indexOf('roofscout') < 0, null, 8000);
  await sleep(500);
  nav = await navIds(O);
  ok(nav.indexOf('roofscout') >= 0, 'turned back on: RoofScout is back in the menu (nothing was deleted)', nav);
  ok(await O.ev(() => getComputedStyle(document.getElementById('ft-probe')).display !== 'none'), 'the probe button is back');
  await O.page().click('[data-gcft-sw="changeorders"]');
  await H.waitFor(O, () => window._gcFeatures.state().off.length === 0, null, 8000);
  ok(O.dialogs.length === 0, 'no browser dialogs', O.dialogs);
  const errs = O.errs.filter(e => !/WebSocket|ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e));
  ok(!errs.some(e => /gcFeature|GCFeatures|gcft|features/i.test(e)), 'no page errors from the feature switches', errs.slice(0, 5));

  /* phone shots (owner), with RoofScout off to show the off state */
  SRV.plan = F.apply(SRV.plan, { modules: { roofscout: false } });
  M = await H.computer('owner', { build, init: INIT, viewport: { width: 390, height: 844 }, mobile: true });
  ok(await H.signIn(M, OW, 30000), 'owner signs in on a phone');
  await H.waitFor(M, () => window._gcFeatures && window._gcFeatures.state().loaded, null, 15000);
  if (await openPlan(M)) { await sleep(300); await shot(M, 'phone_plan_modules.png'); await M.ev(() => { const r = document.querySelector('[data-gcft-row="roofscout"]'); if (r) r.scrollIntoView({ block: 'center' }); }); await sleep(200); await shot(M, 'phone_roofscout_off.png'); }
  ok(await M.ev(() => document.documentElement.scrollWidth <= window.innerWidth + 2), 'phone: no sideways scroll', await M.ev(() => [document.documentElement.scrollWidth, window.innerWidth]));
  SRV.plan = F.apply(SRV.plan, { modules: { roofscout: null } });

  /* a PM: read-only */
  P = await H.computer('pm', { build, init: INIT, viewport: { width: 1440, height: 900 } });
  ok(await H.signIn(P, PM, 30000), 'PM signs in');
  await H.waitFor(P, () => window._gcFeatures && window._gcFeatures.state().loaded, null, 15000);
  ok(await P.ev(() => window._gcFeatures.state().canEdit === false && window.gcFeature('roofscout')), 'PM: everything on, cannot edit');
  await P.ev(() => { const b = document.createElement('div'); b.id = 'ft-pm'; document.body.appendChild(b); window._gcFeatures.render(b); });
  await sleep(300);
  ok(await P.ev(() => /Only an Owner changes the plan/.test(document.getElementById('ft-pm').innerText) && [...document.querySelectorAll('#ft-pm [data-gcft-sw]')].every(b => b.disabled)), 'PM: the page is read-only');
} catch (e) { ok(false, 'browser part ran', String(e && e.stack || e).slice(0, 600)); }
finally { for (const c of [O, P, M]) try { c && await c.close(); } catch (e) {} }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
