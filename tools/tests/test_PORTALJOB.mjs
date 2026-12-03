// test_PORTALJOB.mjs [build-dir] — patch PORTALJOB (owner 12/3: "If I change a customer's portal, that means for all the customer's
// jobs. If I want to edit only the job and not all the customer's portal with that feature, let me click a little button when editing it.")
// Offline: the REAL netlify/functions/portal-cfg.js, portal.js and portal-plus.js on an in-memory Supabase (the harness cloud); the CRM
// (index.html) on the offline harness (GC_HARNESS). Made-up data only; nothing leaves this computer, nothing live is written.
//   U. _lib/portalcfg.js: job pick > customer pick > Automatic; the customer key; job-only set / reset (history kept, never purged)
//   S. the server: staff only, by role (admins / the office / the job's PM; only admins and the office change all jobs); a customer
//      change reaches both of the customer's jobs in the portal, a job-only pick one job only, the reset brings it back; no sub data
//   B. the CRM: ✏️ Edit portal → 👤 What the customer sees (all jobs by default, "Only this job", Job only chip, ↺ Use the customer's
//      setting, history), the job's 🏠 Customer portal sheet (Only this job by default), a PM (this job only), an estimator (nothing),
//      no page errors, no blocking dialogs
import path from 'path';
import { createRequire } from 'module';
import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const HARN = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const HN = await import(pathToFileURL(HARN).href);
const byId = id => Object.keys(HN.ACCOUNTS).find(e => HN.ACCOUNTS[e].id === id);
const ADMIN = byId('u-wesley'), OFFICE = byId('u-office'), PMM = byId('u-pm'), EST = byId('u-sbiffle');
const OUTSIDER = 'someone' + '@' + 'outside.test';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', PORTAL_MAIL_OFF: '1' });
const em = (u, d) => u + '@' + d;
const clone = v => JSON.parse(JSON.stringify(v));

/* ═════ the made-up CRM ═════ */
const SUB = { id: 'SUBzedd1', name: 'Zedd Drywall LLC', company: 'Zedd Drywall LLC', contact: 'Zed Zedd', phone: '901-555-0141', email: em('zed', 'zedd.test'), isSub: true, trade: 'Drywall' };
const CUST = { id: 'CUSTpat', name: 'Pat Demo', firstName: 'Pat', email: em('pat', 'cust.test'), phone: '901-555-0190' };
const OTHER = { id: 'CUSTlee', name: 'Lee Other', firstName: 'Lee', email: em('lee', 'cust.test') };
const tok = c => c.repeat(43);
const job = (id, name, extra) => Object.assign({ id, name, address: id + ' Demo St, Memphis, TN', client: 'Pat Demo', clientEmail: CUST.email, type: 'Residential', jobType: 'Residential', status: 'active', pm: 'Demo PM',
  portalUrl: 'https://portal.test/portal.html#t=' + tok(id.slice(-1)), portalAt: '2026-11-20T12:00:00Z', createdAt: '2026-10-01T12:00:00Z', updatedAt: '2026-11-25T12:00:00Z' }, extra || {});
const J1 = job('PJA', 'Pat Kitchen', { customerId: CUST.id, subs: [{ id: 'r1', subId: SUB.id, name: SUB.name, trade: 'Drywall', status: 'Awarded' }], subCustomerContact: false });
const J2 = job('PJB', 'Pat Garage');   /* no customerId: the same customer by name */
const J3 = job('PJC', 'Lee Porch', { client: 'Lee Other', customerId: OTHER.id, clientEmail: OTHER.email, pm: 'Someone Else' });
const USERS = [{ id: 'u1', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
  { id: 'u3', name: 'Demo PM', email: PMM, role: 'Project Manager', active: true },
  { id: 'u4', name: 'Office Demo', email: OFFICE, role: 'Office', active: true }];
const STAFF = [{ email: ADMIN, role: 'admin', active: true, name: 'Wesley Johnson' }, { email: EST, role: 'staff', active: true, name: 'Demo Estimator' },
  { email: PMM, role: 'staff', active: true, name: 'Demo PM' }, { email: OFFICE, role: 'office', active: true, name: 'Office Demo' }];
function seed(){
  HN.resetCloud();
  HN.cset('users', USERS); HN.cset('projects', [J1, J2, J3].map(clone)); HN.cset('customers', [CUST, OTHER]); HN.cset('vendors', [SUB]); HN.cset('subs', []);
  HN.cset('gc_portal_settings', { autoSend: false, plans: true, text: false });
}
seed();

/* ═════ the in-memory Supabase for the functions (node): gc_kv = the harness cloud ═════ */
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
const dv = v => decodeURIComponent(String(v || ''));
const KVW = [];
global.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/auth/v1/user') { const a = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+/i, ''); const mm = /^staff:(.+)$/.exec(a); return mm ? res(200, { id: 'u', email: mm[1] }) : res(401, {}); }
  if (u.pathname === '/rest/v1/gc_staff') { const e = dv(q.get('email')).replace(/^eq\./, ''); return res(200, STAFF.filter(x => x.email === e)); }
  if (u.pathname === '/rest/v1/gc_kv') {
    const k = dv(q.get('key') || '');
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(x => { KVW.push(x.key); HN.cset(x.key, x.value); }); return res(201, [b]); }
    if (m === 'PATCH') {
      const key = k.replace(/^eq\./, ''), r0 = HN.cloud.get(key), st = q.get('updated_at');
      if (!r0 || (st && dv(st).replace(/^eq\./, '') !== r0.updated_at)) return res(200, []);
      const b = JSON.parse(init.body); KVW.push(key); HN.cset(key, b.value); return res(200, [{ key }]);
    }
    const keys = k.startsWith('in.') ? k.slice(3).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [k.replace(/^eq\./, '')];
    return res(200, keys.filter(x => HN.cloud.has(x)).map(x => { const r = HN.cloud.get(x); return { key: x, value: clone(r.value), updated_at: r.updated_at }; }));
  }
  return res(200, []);
};
const PC = require(path.join(FN, '_lib/portalcfg.js'));
const CFG = require(path.join(FN, 'portal-cfg.js'));
const core = require(path.join(FN, 'portal.js'))._core;
const PORTAL = require(path.join(FN, 'portal.js'));
const X = require(path.join(FN, 'portal-plus.js'))._x9;
const call = async (who, body) => { const r = await CFG.handler({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://crm.grayco-cs.com' }, who ? { authorization: 'Bearer staff:' + who } : {}), body: JSON.stringify(body) }); return { status: r.statusCode, body: JSON.parse(r.body) }; };
async function shows(pid){ PC._reset(); const d = await core.crmData(true); return core.portalShowFor(d, core.findProject(d, pid)); }
async function plusView(pid){ PC._reset(); const A = await X.readAll(); return X.view(A, A.data.projects.find(p => p.id === pid)); }
const setJob = (pid, f) => { const l = HN.cget('projects'); const p = l.find(x => x.id === pid); f(p); HN.cset('projects', l); };

/* ═════ U. the helper ═════ */
{
  const p = { id: 'x', client: 'Pat Demo', portalOverrides: { plans: 'on', review: 'auto', by: 'A', at: 'T' }, portalShow: { heard: 'off', plans: 'off' } };
  const L = PC.layer(p, { show: { plans: 'off', pay: 'off', review: 'off' } });
  ok('U1 the job\'s own pick wins over the customer\'s (plans on > customer off)', L.plans.m === 'on' && L.plans.src === 'job');
  ok('U1 the older per-job pick (portalShow) counts as the job\'s own pick', L.heard.m === 'off' && L.heard.src === 'job' && L.heard.legacy === true);
  ok('U1 the customer\'s pick when the job has none (pay off)', L.pay.m === 'off' && L.pay.src === 'customer');
  ok('U1 the company default (Automatic) for the rest', L.photos.m === 'auto' && L.photos.src === 'company');
  ok('U1 a job pick of Automatic beats the customer\'s Hide', L.review.m === 'auto' && L.review.src === 'job');
  const A = PC.apply(p, { show: { pay: 'off' } });
  ok('U1 apply(): portalShow = the picks that win (by / at never leak in)', JSON.stringify(A.portalShow) === JSON.stringify({ plans: 'on', heard: 'off', pay: 'off' }), A.portalShow);
  ok('U1 apply() leaves the job record alone', p.portalShow.plans === 'off' && !('pay' in p.portalShow));
  ok('U1 Automatic alone when asked (_pcfgAuto)', PC.apply(Object.assign({}, p, { _pcfgAuto: true }), { show: { pay: 'off' } }).portalShow.plans === 'off');
  const data = { customers: [CUST, OTHER] };
  ok('U2 one customer key for both of Pat\'s jobs (customerId, and the client\'s name)', PC.custKey(data, J1) === 'c:CUSTpat' && PC.custKey(data, J2) === 'c:CUSTpat', [PC.custKey(data, J1), PC.custKey(data, J2)]);
  ok('U2 another customer, another key; no record → the name', PC.custKey(data, J3) === 'c:CUSTlee' && PC.custKey({ customers: [] }, J2) === 'n:pat demo');
  const s1 = PC.overrideSet(J1, 'plans', 'off', 'Demo PM', '2026-12-03T10:00:00Z');
  ok('U3 a job-only pick: project.portalOverrides = { key: value, by, at } + a history row', s1.portalOverrides.plans === 'off' && s1.portalOverrides.by === 'Demo PM' && s1.portalOverrides.at && s1.portalOverrideLog.length === 1 && s1.portalOverrideLog[0].to === 'off', s1);
  const j1b = Object.assign({}, J1, s1, { portalShow: { heard: 'on' } });
  const r1 = PC.overrideReset(j1b, 'plans', 'Demo PM', '2026-12-03T11:00:00Z');
  ok('U3 ↺ reset: the pick is gone, the history keeps both rows (never purged)', !('plans' in r1.portalOverrides) && r1.portalOverrideLog.length === 2 && r1.portalOverrideLog[1].from === 'off' && /customer/.test(r1.portalOverrideLog[1].what), r1);
  const r2 = PC.overrideReset(j1b, 'heard', 'Demo PM', '2026-12-03T11:00:00Z');
  ok('U3 ↺ reset of an older per-job pick clears it from portalShow (kept in the history)', r2 && r2.portalShow && !('heard' in r2.portalShow) && r2.portalOverrideLog.slice(-1)[0].legacy === true, r2);
  ok('U3 nothing to reset → nothing written', PC.overrideReset(J2, 'plans', 'x', 'T') === null);
  const sp = PC.setPick(null, 'c:CUSTpat', 'Pat Demo', 'plans', 'off', 'Office Demo', 'T1');
  const sp2 = PC.setPick(sp.store, 'c:CUSTpat', 'Pat Demo', 'plans', 'auto', 'Office Demo', 'T2');
  ok('U4 the customer\'s pick + its history; Automatic takes it away (history kept)', sp.store.customers['c:CUSTpat'].show.plans === 'off' && !('plans' in sp2.store.customers['c:CUSTpat'].show) && sp2.store.log.length === 2, sp2.store);
  let bad = false; try { PC.setPick(null, 'c:x', 'x', 'nope', 'on', 'x', 'T'); } catch (e) { bad = true; } ok('U4 an unknown section is refused', bad);
}

/* ═════ S. the server ═════ */
{
  let r = await call(null, { action: 'get', projectId: 'PJA' });
  ok('S1 no CRM sign-in → refused (401)', r.status === 401, r);
  r = await call(OUTSIDER, { action: 'get', projectId: 'PJA' });
  ok('S1 someone not on the staff list → refused (403)', r.status === 403, r);
  r = await call(EST, { action: 'get', projectId: 'PJA' });
  ok('S1 an estimator (staff, not admin / office / PM) → refused (by role)', r.status === 403, r);
  r = await call(PMM, { action: 'get', projectId: 'PJC' });
  ok('S1 a PM on another PM\'s job → refused', r.status === 403, r);
  r = await call(PMM, { action: 'get', projectId: 'PJA' });
  ok('S1 the job\'s own PM reads it — this job only (canAll false)', r.status === 200 && r.body.ok && r.body.canAll === false, r);
  r = await call(PMM, { action: 'set', projectId: 'PJA', key: 'plans', value: 'off' });
  ok('S1 a PM cannot change all of the customer\'s jobs', r.status === 403 && HN.cget('gc_portal_cust') === undefined, r);
  r = await call(ADMIN, { action: 'set', projectId: 'PJA', key: 'nope', value: 'off' });
  ok('S1 an unknown section / value is refused', r.status === 400, r);
  r = await call(ADMIN, { action: 'get', projectId: 'PJA' });
  ok('S2 admin: the customer, 2 jobs, all Automatic, canAll', r.status === 200 && r.body.customer === 'Pat Demo' && r.body.jobs === 2 && r.body.canAll === true && Object.values(r.body.picks).every(x => x.src === 'company') && r.body.auto.plans === true, r.body);
  const sh0 = [await shows('PJA'), await shows('PJB'), await shows('PJC')];
  ok('S2 before: plans shown on all three residential jobs (company switch ON)', sh0.every(x => x.plans === true), sh0.map(x => x.plans));

  r = await call(OFFICE, { action: 'set', projectId: 'PJA', key: 'plans', value: 'off' });
  const kv = HN.cget('gc_portal_cust');
  ok('S3 the office changes it for all of Pat\'s jobs: gc_portal_cust holds the customer\'s pick + history', r.status === 200 && kv && kv.customers['c:CUSTpat'].show.plans === 'off' && kv.log.length === 1 && kv.log[0].by === 'Office Demo', { r, kv });
  ok('S3 the job records are untouched (no portalOverrides, no portalShow written)', HN.cget('projects').every(p => !p.portalOverrides && !p.portalShow));
  let sh = [await shows('PJA'), await shows('PJB'), await shows('PJC')];
  ok('S3 a customer-level change applies to BOTH of the customer\'s jobs (and not to another customer)', sh[0].plans === false && sh[1].plans === false && sh[2].plans === true, sh.map(x => x.plans));
  let v = [await plusView('PJA'), await plusView('PJB'), await plusView('PJC')];
  ok('S3 …in the portal itself: no GrayCo Care plans data sent for either of Pat\'s jobs, still offered to Lee', v[0].maint.offered === false && !('plans' in v[0].maint) && v[1].maint.offered === false && v[2].maint.offered === true, v.map(x => x.maint && x.maint.offered));

  setJob('PJA', p => Object.assign(p, PC.overrideSet(p, 'plans', 'on', 'Demo PM', new Date().toISOString())));
  sh = [await shows('PJA'), await shows('PJB')];
  v = [await plusView('PJA'), await plusView('PJB')];
  ok('S4 a job-only pick applies to that ONE job only (Kitchen shows plans, Garage keeps the customer\'s Hide)', sh[0].plans === true && sh[1].plans === false && v[0].maint.offered === true && v[1].maint.offered === false, { sh: sh.map(x => x.plans), v: v.map(x => x.maint.offered) });
  ok('S4 the customer\'s pick is untouched', HN.cget('gc_portal_cust').customers['c:CUSTpat'].show.plans === 'off');
  r = await call(ADMIN, { action: 'get', projectId: 'PJA' });
  ok('S4 get: plans = this job\'s own pick (src job), the customer\'s pick reported', r.body.picks.plans.src === 'job' && r.body.picks.plans.m === 'on' && r.body.cust.show.plans === 'off', r.body.picks.plans);
  const pv = await PORTAL.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer staff:' + ADMIN }, body: JSON.stringify({ action: 'portalsee', projectId: 'PJB' }) });
  ok('S4 the editor\'s "what Automatic means" stays Automatic alone (not the customer\'s pick)', pv.statusCode === 200 && JSON.parse(pv.body).auto.plans === true, pv.body);

  setJob('PJA', p => Object.assign(p, PC.overrideReset(p, 'plans', 'Demo PM', new Date().toISOString())));
  sh = [await shows('PJA'), await shows('PJB')];
  const pa = HN.cget('projects').find(p => p.id === 'PJA');
  ok('S5 ↺ reset: the Kitchen follows the customer again (both hidden); the history keeps the pick', sh[0].plans === false && sh[1].plans === false && !('plans' in pa.portalOverrides) && pa.portalOverrideLog.length === 2, { sh: sh.map(x => x.plans), pa: pa.portalOverrideLog });

  r = await call(ADMIN, { action: 'get', projectId: 'PJA' });
  const txt = JSON.stringify(r.body);
  ok('S6 no sub data (name, contact, phone, e-mail) and no customer contact in the answer', !/Zedd|zedd|901-555-0141|subs|subCustomerContact/.test(txt) && !txt.includes(CUST.email) && !txt.includes(CUST.phone), txt.slice(0, 400));
  ok('S6 the answer\'s history: who and when, per section', Array.isArray(r.body.log) && r.body.log.length === 1 && r.body.log[0].key === 'plans' && r.body.log[0].by === 'Office Demo', r.body.log);
  r = await call(ADMIN, { action: 'set', projectId: 'PJA', key: 'plans', value: 'auto' });
  sh = [await shows('PJA'), await shows('PJB')];
  ok('S7 Automatic for all jobs takes the customer\'s pick away (history grows, never purged)', r.status === 200 && sh[0].plans === true && sh[1].plans === true && HN.cget('gc_portal_cust').log.length === 2, HN.cget('gc_portal_cust'));
}

/* ═════ M. 🏠 My home / 🏢 My property: residential only (owner 12/3: "This shouldn't show if it's a commercial job … default is off") ═════ */
{
  seed();
  setJob('PJC', p => Object.assign(p, { type: 'Commercial Reno', jobType: 'Commercial' }));
  let sh = [await shows('PJA'), await shows('PJC')];
  ok('M1 a commercial job: My property is hidden by default (Automatic)', sh[1].myhome === false && sh[1].commercial === true, sh[1]);
  ok('M1 a residential job is unchanged: My home shown', sh[0].myhome === true && sh[0].commercial === false);
  setJob('PJC', p => Object.assign(p, PC.overrideSet(p, 'myhome', 'on', 'Office Demo', new Date().toISOString())));
  ok('M2 Show (this job only) puts it back on the commercial job', (await shows('PJC')).myhome === true);
  setJob('PJC', p => { delete p.portalOverrides; });
  let r = await call(ADMIN, { action: 'set', projectId: 'PJC', key: 'myhome', value: 'on' });
  ok('M2 Show for the customer (all of their jobs) works too', r.status === 200 && (await shows('PJC')).myhome === true, r);
  setJob('PJB', p => Object.assign(p, { type: 'Commercial TI', jobType: '' }));
  ok('M3 "Commercial TI" counts as commercial (the CRM\'s own commercial rule)', (await shows('PJB')).myhome === false);
  setJob('PJB', p => Object.assign(p, { type: 'Residential', jobType: 'Residential', sector: 'commercial' }));
  ok('M3 the job\'s own Residential pick keeps it residential', (await shows('PJB')).myhome === true);
  r = await call(ADMIN, { action: 'get', projectId: 'PJC' });
  ok('M4 the editor is told: commercial job, Automatic hides My property', r.body.kind.commercial === true && r.body.auto.myhome === false, r.body.kind);
}

/* ═════ C. features staff fill in: shown only once something is in them (owner 12/3: "Only show things I edit for them") ═════ */
{
  seed();
  let sh = await shows('PJA');
  ok('C1 nothing added: checklist and updates are hidden (Automatic)', sh.checklist === false && sh.updates === false, sh);
  ok('C1 needs / selections Automatic stay on (their cards hide themselves while empty)', sh.needs === true && sh.choices === true);
  ok('C1 the always-meaningful ones keep their rules (pay / photos / docs shown)', sh.pay === true && sh.photos === true && sh.docs === true);
  setJob('PJA', p => { p.portalTasks = [{ id: 't1', text: 'Pick your tile', done: false }]; p.portalPosts = [{ id: 'po1', text: 'Demo day went well', at: new Date().toISOString(), by: 'Demo PM' }]; });
  sh = await shows('PJA');
  ok('C2 a task and an update added: both shown', sh.checklist === true && sh.updates === true, sh);
  setJob('PJA', p => { p.portalTasks[0].archived = true; });
  ok('C2 an archived task does not count', (await shows('PJA')).checklist === false);
  setJob('PJB', p => Object.assign(p, PC.overrideSet(p, 'updates', 'on', 'Office Demo', new Date().toISOString())));
  ok('C3 Show forces Updates on an empty job', (await shows('PJB')).updates === true);
  setJob('PJA', p => Object.assign(p, PC.overrideSet(p, 'updates', 'off', 'Office Demo', new Date().toISOString())));
  const d0 = await core.crmData(true), pA = core.findProject(d0, 'PJA');
  const V = { job: { name: 'x' }, checklist: [{ id: 't' }], posts: [{ id: 'po1', text: 'Demo day went well' }] };
  PC._reset(); core.showApply(V, await core.portalShowFor(d0, pA));
  ok('C3 Hide forces it off: no updates sent; the page is told (show.updates false)', V.posts.length === 0 && V.show.updates === false && V.show.checklist === false && V.checklist.length === 0, V);
  setJob('PJA', p => Object.assign(p, PC.overrideSet(p, 'needs', 'off', 'Office Demo', new Date().toISOString())));
  PC._reset(); (core._reset || PORTAL._core._reset || (() => {}))();
  ok('C4 Hide on 📎 We need from you / 🎨 selections is what cust-care / selections ask (hiddenFor)', (await PC.hiddenFor('PJA', 'needs')) === true && (await PC.hiddenFor('PJB', 'needs')) === false && (await PC.hiddenFor('PJA', 'choices')) === false);
  const r = await call(ADMIN, { action: 'get', projectId: 'PJB' });
  ok('C5 the editor is told what Automatic means: checklist / updates hidden (nothing added)', r.body.auto.checklist === false && r.body.has && r.body.has.checklist === false, r.body.auto);
}

/* ═════ B. the CRM ═════ */
seed();
HN.onFn('portal-cfg', async ({ body, A }) => { const r = await CFG.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer staff:' + A.name }, body: JSON.stringify(body) }); return { status: r.statusCode, body: r.body }; });
HN.onFn('portal-access', async ({ body }) => (body && body.action === 's-login' ? { ok: true, loginWorks: true, email: 'pat (made-up)', changed: false } : { ok: true }));
async function crm(email){
  const A = await HN.computer(email, { build: BUILD, viewport: { width: 1440, height: 900 } });
  await A.ctx.route('https://portal.test/**', rt => rt.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>portal</title>' }));
  ok('B0 signed in (' + HN.ACCOUNTS[email].role + ')', await HN.signIn(A, email, 25000));
  await sleep(4000);
  return A;
}
const cloudJob = async (pid, f) => { for (let i = 0; i < 120; i++) { const p = (HN.cget('projects') || []).find(x => x.id === pid); if (p && f(p)) return p; await sleep(250); } return null; };
const panelText = (A, sel) => A.ev(s => { const e = document.querySelector(s); return e ? e.innerText : null; }, sel);
const clickIn = (A, sel, k, v) => A.ev(a => { const b = document.querySelector(a.sel + ' [data-pj="' + a.v[0] + '"][data-k="' + a.k + '"]' + (a.v[1] ? '[data-v="' + a.v[1] + '"]' : '')); if (!b) return false; b.click(); return true; }, { sel, k, v });

const A = await crm(ADMIN);
await A.ev(() => window._gcPortalEd.openSee('PJA'));
const ED = '#gcpe [data-pj-panel="PJA"]';
let t = await HN.waitFor(A, s => { const e = document.querySelector(s); return e && e.querySelector('[data-pj-key="plans"]') ? e.innerText : null; }, ED, 15000);
ok('B1 ✏️ Edit portal → 👤 What the customer sees: the panel, "Only this job" OFF (all of Pat Demo\'s jobs, 2)', !!t && /Only this job/.test(t) && /all of Pat Demo’s jobs/.test(t) && /2 jobs/.test(t) && !(await A.ev(s => document.querySelector(s + ' [data-pj="only"]').checked, ED)), t && t.slice(0, 300));
ok('B1 no sub data in the panel', !!t && !/Zedd|901-555-0141/.test(t));
ok('B1 no navy in the panel\'s colors', await A.ev(() => !/#0F1D2F|#1A3A5F|navy/i.test((document.getElementById('gcpj-css') || {}).textContent || '')));
t = await panelText(A, ED);
ok('B1 the panel says why: "Now: hidden — nothing added yet" on the checklist', /Your project checklist[\s\S]*Now: hidden — nothing added yet/.test(t || ''), t && t.slice(-900));
const fl = await A.ev(() => [...document.querySelectorAll('#gcpe [data-pj-empty]')].map(e => e.getAttribute('data-pe-sec') + '|' + e.querySelector('summary').textContent + '|' + e.querySelector('details').open));
ok('B1 ✏️ Edit portal: the empty Checklist / Updates are one compact row each, closed', fl.some(x => /^tasks\|✅ Checklist — not shown \(nothing added\) · ➕ Add a task\|false$/.test(x)) && fl.some(x => /^posts\|📣 Updates & photos — not shown/.test(x)), fl);
await A.ev(() => { const d = document.querySelector('#gcpe [data-pe-sec="tasks"] details'); d.open = true; });
ok('B1 …the row opens to its editor (＋ Add task)', await A.ev(() => { const b = document.querySelector('#gcpe [data-pe-sec="tasks"] [data-pe="task-add"]'); return !!b && !!b.offsetParent; }));
ok('B2 tap Hide (all jobs) on "How did you hear"', await clickIn(A, ED, 'heard', ['set', 'off']));
const kv1 = await (async () => { for (let i = 0; i < 40; i++) { const k = HN.cget('gc_portal_cust'); if (k && k.customers && k.customers['c:CUSTpat'] && k.customers['c:CUSTpat'].show.heard === 'off') return k; await sleep(250); } return null; })();
ok('B2 → the customer\'s pick is saved (all of Pat\'s jobs), by the signed-in person', !!kv1 && kv1.log[0].by === 'Wesley Johnson', kv1);
t = await HN.waitFor(A, s => { const r = document.querySelector(s + ' [data-pj-key="heard"]'); return r && r.querySelector('[data-pj-chip="cust"]') ? r.innerText : null; }, ED, 8000);
ok('B2 the row says "All of Pat Demo’s jobs"', !!t && /All of Pat Demo’s jobs/.test(t), t);
let sh = [await shows('PJA'), await shows('PJB')];
ok('B2 both of Pat\'s jobs: "How did you hear" hidden in the portal; no job record written', sh[0].heard === false && sh[1].heard === false && HN.cget('projects').every(p => !p.portalOverrides), sh.map(x => x.heard));

await A.ev(s => { const c = document.querySelector(s + ' [data-pj="only"]'); c.click(); }, ED);
t = await HN.waitFor(A, s => { const e = document.querySelector(s + ' [data-pj-scope="job"]'); return e ? e.innerText : null; }, ED, 5000);
ok('B3 "Only this job" ON → "Changes are for this job only"', !!t && /this job only/.test(t), t);
ok('B3 tap Show (this job only)', await clickIn(A, ED, 'heard', ['set', 'on']));
const local3 = await HN.waitFor(A, () => { const p = window._crm.projects.find(x => x.id === 'PJA'); return p && p.portalOverrides && p.portalOverrides.heard === 'on' ? p.portalOverrides : null; }, null, 8000);
ok('B3 → the CRM\'s copy of the Kitchen has the job-only pick', !!local3, local3);
let pj = await cloudJob('PJA', p => p.portalOverrides && p.portalOverrides.heard === 'on');
ok('B3 → project.portalOverrides = { heard: on, by, at } on the Kitchen only (synced)', !!pj && pj.portalOverrides.by === 'Wesley Johnson' && !!pj.portalOverrides.at && !((HN.cget('projects').find(p => p.id === 'PJB') || {}).portalOverrides), pj && pj.portalOverrides);
ok('B3 the customer\'s pick is untouched', HN.cget('gc_portal_cust').customers['c:CUSTpat'].show.heard === 'off');
t = await HN.waitFor(A, s => { const r = document.querySelector(s + ' [data-pj-key="heard"]'); return r && r.querySelector('[data-pj-chip="job"]') && r.querySelector('[data-pj="reset"]') ? r.innerText : null; }, ED, 8000);
ok('B3 a "Job only" chip and "↺ Use the customer’s setting" on that row', !!t && /Job only/.test(t) && /Use the customer’s setting/.test(t), t);
sh = [await shows('PJA'), await shows('PJB')];
ok('B3 the portal: the Kitchen shows "How did you hear", the Garage still hides it', sh[0].heard === true && sh[1].heard === false, sh.map(x => x.heard));
ok('B4 tap ↺ Use the customer’s setting', await clickIn(A, ED, 'heard', ['reset']));
pj = await cloudJob('PJA', p => p.portalOverrides && !('heard' in p.portalOverrides) && (p.portalOverrideLog || []).length === 2);
ok('B4 → the override is removed, archived in the history (2 rows: set + reset)', !!pj && pj.portalOverrideLog[1].from === 'on', pj && pj.portalOverrideLog);
sh = [await shows('PJA'), await shows('PJB')];
ok('B4 the Kitchen follows the customer again (hidden on both)', sh[0].heard === false && sh[1].heard === false, sh.map(x => x.heard));
t = await HN.waitFor(A, s => { const h = document.querySelector(s + ' [data-pj-hist]'); return h ? h.innerText : null; }, ED, 5000);
ok('B4 the panel keeps a History list', !!t && /History \(3\)/.test(t), t);
await A.ev(() => window._gcPortalEd.close());

/* the job's 🏠 Customer portal sheet: Only this job by default */
await A.ev(pid => { window._setView('projects'); window._navToJob(pid); }, 'PJB');
const cb = await HN.waitFor(A, () => !!document.getElementById('gcCustPortalBtn'), null, 15000);
ok('B5 the job page has 🏠 Customer portal', !!cb);
await A.ev(() => document.getElementById('gcCustPortalBtn').click());
const SH = '#gcsj-cust [data-pj-panel="PJB"]';
await HN.waitFor(A, () => { const d = document.querySelector('#gcsj-cust [data-pj-fold]'); if (d && !d.open) d.open = true; return d && d.open; }, null, 10000);
t = await HN.waitFor(A, s => { const e = document.querySelector(s); return e && e.querySelector('[data-pj-key="photos"]') ? e.innerText : null; }, SH, 15000);
ok('B5 the sheet has 👤 What the customer sees, "Only this job" ON by default', !!t && (await A.ev(s => document.querySelector(s + ' [data-pj="only"]').checked, SH)) && /this job only/.test(t), t && t.slice(0, 200));
ok('B5 the customer\'s Hide shows there too (All of Pat Demo’s jobs chip on "How did you hear")', /All of Pat Demo’s jobs/.test(t || ''));
ok('B5 tap Hide on 📷 Photos (this job only)', await clickIn(A, SH, 'photos', ['set', 'off']));
pj = await cloudJob('PJB', p => p.portalOverrides && p.portalOverrides.photos === 'off');
ok('B5 → the Garage alone: portalOverrides.photos off; the customer\'s pick has no photos', !!pj && !('photos' in HN.cget('gc_portal_cust').customers['c:CUSTpat'].show) && !((HN.cget('projects').find(p => p.id === 'PJA') || {}).portalOverrides || {}).photos);
sh = [await shows('PJA'), await shows('PJB')];
ok('B5 the portal: Photos on the Kitchen, hidden on the Garage', sh[0].photos === true && sh[1].photos === false, sh.map(x => x.photos));
t = await panelText(A, '#gcsj-cust');
ok('B5 no sub data in the customer sheet', !!t && !/Zedd|901-555-0141/.test(t), t && t.slice(0, 300));
ok('B9 no page errors in the CRM (admin)', A.errs.length === 0, A.errs.slice(0, 5));
ok('B9 no blocking dialogs (alert / confirm / prompt)', A.dialogs.length === 0, A.dialogs);
await A.close();

/* a PM: the job's own; this job only */
const M = await crm(PMM);
await M.ev(pid => { window._setView('projects'); window._navToJob(pid); }, 'PJA');
await HN.waitFor(M, () => !!document.getElementById('gcCustPortalBtn'), null, 15000);
await M.ev(() => document.getElementById('gcCustPortalBtn') && document.getElementById('gcCustPortalBtn').click());
const SHM = '#gcsj-cust [data-pj-panel="PJA"]';
await HN.waitFor(M, () => { const d = document.querySelector('#gcsj-cust [data-pj-fold]'); if (d && !d.open) d.open = true; return d && d.open; }, null, 10000);
t = await HN.waitFor(M, s => { const e = document.querySelector(s); return e && e.querySelector('[data-pj-key="review"]') ? e.innerText : null; }, SHM, 15000);
const lock = await M.ev(s => { const c = document.querySelector(s + ' [data-pj="only"]'); return c ? [c.checked, c.disabled] : null; }, SHM);
ok('B6 a PM: the panel, "Only this job" ON and locked (only admins / the office change all jobs)', !!t && !!lock && lock[0] === true && lock[1] === true && /Only an admin or the office/.test(t), { lock, t: t && t.slice(0, 300) });
ok('B6 the PM taps Hide on ⭐ Review', await clickIn(M, SHM, 'review', ['set', 'off']));
pj = await cloudJob('PJA', p => p.portalOverrides && p.portalOverrides.review === 'off');
ok('B6 → a job-only pick on the Kitchen; nothing changed for the customer', !!pj && !('review' in HN.cget('gc_portal_cust').customers['c:CUSTpat'].show));
ok('B6 no page errors / dialogs (PM)', M.errs.length === 0 && M.dialogs.length === 0, M.errs.concat(M.dialogs).slice(0, 4));
await M.close();

/* an estimator: no panel */
const E = await crm(EST);
const ep = await E.ev(() => [typeof window._gcPortalJob, window._gcPortalJob ? window._gcPortalJob.panel('PJA', 'job') : 'x', window._gcPortalJob ? window._gcPortalJob.sheetHtml('PJA') : 'x']);
ok('B7 an estimator gets no panel (by role)', ep[0] === 'object' && ep[1] === '' && ep[2] === '', ep);
ok('B7 no page errors / dialogs (estimator)', E.errs.length === 0 && E.dialogs.length === 0, E.errs.concat(E.dialogs).slice(0, 4));
await E.close();

const n = R.filter(Boolean).length;
console.log('\nPORTALJOB ' + n + '/' + R.length + ' passed');
process.exit(n === R.length ? 0 : 1);
