// test_MULTIPM.mjs <build-dir> [shots-dir] — owner 12/16: "We are hiring pms so everything with checks and balances needs to be right
// working and no issues so it's crucial you are testing multiple pm accounts and usage and being able to handle more accounts".
// Offline harness (one in-memory gc_kv store: whole-list rows with updated_at, exactly what the CRM writes and reads; the CRM's own
// merge rules — the union push, the per-field job stamps — run in the pages). Made-up people and data only; roles, never names.
//   A. SCALE: 1× and 5× today's volume (5×: 500 leads + 40 open bids, 375 jobs, 2,500 schedule rows, 4,000 documents, 18 staff). An admin on a
//      desktop and a PM on a phone (390 px): time to usable, full load, tab switches (Leads / Projects / Schedule), one save (time,
//      bytes sent), and how often whole lists are re-sent while nobody touches anything.
//   B. THE TEAM AT ONCE: 2 admins, 1 office, 5 PMs, 2 APMs, 2 estimators — 12 signed-in browsers on the same store at the same time.
//      Boot times, and the uploads of 12 idle CRMs for a minute.
//   C. CHECKS AND BALANCES, per role (gate by role): what each one sees (own leads / jobs vs other people's), admin-only screens
//      (💰 Budgets, payroll, ⚙ Admin, pay rates), the data that reaches the browser, "This is my own lead" → an admin approves (a PM
//      cannot approve his own), 📌 Follow up only from admins, the office assigns any lead (a PM cannot), and what a PM is blocked from.
//   D. CONCURRENCY: at the same moment every PM edits HIS OWN lead + job (a lead note, an appointment = schedule row, job status, a job
//      note, a document, an estimate); then the same job by two people (PM + his APM, a job note each), the same lead by two people,
//      two people assigning the same lead, and an offline phone (an older copy) editing a job the admin changed meanwhile.
//      Then every browser reloads and NOTHING may be lost: checked in the store and in every reloaded browser.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_MULTIPM.mjs <repo> [shots]
//   E. ROLE CHANGE: an Estimator becomes the Superintendent — his open bids / estimates handed over? his screens?
//   F. THE ADMIN WHO IS ALSO THE MAIN ESTIMATOR: 40 open bids — his home and Leads stay fast and clear.
//        MPM_SKIP=A,B,… skips phases (C–F need B); MPM_X=5 the team-run size.
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const REPO = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || process.env.MPM_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/multipm';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(REPO, 'tools/tests/lib/wN/harness_N.mjs')).href);
const { sleep, cset, cget, waitFor } = H;
/* the harness keeps every write's whole value (and the one before): with whole lists from 12 browsers that is gigabytes — only sizes are kept */
setInterval(() => { for (const w of H.writes) { if (w.value !== undefined) { if (process.env.MPM_WHY && w.table === 'gc_kv') try { w.why = whyOf(w); } catch (e) { w.why = String(e); } delete w.value; delete w.prev; } } }, 2000).unref();
const SKIP = new Set(String(process.env.MPM_SKIP || '').split(',').filter(Boolean));

/* ── the report ── */
const ROWS = [];
function rec(kind, id, what, why){ ROWS.push({ kind, id, what, why }); console.log(kind.padEnd(4) + ' ' + id.padEnd(6) + ' ' + what + (why && kind !== 'PASS' ? '  — ' + String(why).slice(0, 700) : '')); }
const ok = (id, c, what, why) => rec(c ? 'PASS' : 'FAIL', id, what, why);
const note = (id, what, why) => rec('NOTE', id, what, why);
const num = (id, what, why) => rec('NUM', id, what, why);
const J = v => { try { return JSON.stringify(v); } catch (e) { return String(v); } };

/* ── made-up people: 15 staff, 12 of them signed in (roles from the Add Employee list) ── */
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const STAFF = [];
const person = (key, name, role, auth, email) => { email = email || ('demo.' + key + '@grayco-cs.com'); if (!H.ACCOUNTS[email]) H.ACCOUNTS[email] = { id: 'u-' + key.replace(/[^a-z0-9]/g, ''), name, role: auth }; const p = { key, name, role, email, auth }; STAFF.push(p); return p; };
const ADM1 = person('adm1', 'Demo Owner One', 'Admin', 'admin', byId('u-wesley'));
const ADM2 = person('adm2', 'Demo Owner Two', 'Admin', 'admin');
const OFF = person('office', 'Demo Office', 'Office Manager', 'office', byId('u-office'));
const PMS = ['One', 'Two', 'Three', 'Four', 'Five'].map((n, i) => person('pm' + (i + 1), 'Demo PM ' + n, 'Project Manager', 'staff'));
const APMS = ['One', 'Two'].map((n, i) => person('apm' + (i + 1), 'Demo APM ' + n, 'Assistant Project Manager', 'staff'));
const ESTS = ['One', 'Two'].map((n, i) => person('est' + (i + 1), 'Demo Estimator ' + n, 'Estimator', 'staff'));
const EXTRA = [['super1', 'Demo Super', 'Superintendent'], ['crew1', 'Demo Crew Lead', 'Crew Lead'], ['mkt1', 'Demo Marketing', 'Marketing Manager'], ['ins1', 'Demo Insurance', 'Insurance'], ['mit1', 'Demo Mitigation', 'Mitigation'], ['fs1', 'Demo Field Supervisor', 'Field Supervisor']].map(([k, n, r]) => ({ key: k, name: n, role: r, email: 'demo.' + k + '@grayco-cs.com' }));
const SIGNED = [ADM1, OFF, PMS[0], PMS[1], APMS[0], ESTS[1], PMS[2], PMS[3], PMS[4], ADM2, ESTS[0], APMS[1]].slice(0, +(process.env.MPM_TEAM || 12));   /* MPM_TEAM=6: a smaller team on a busy machine */   /* the people the later phases need come first */
const PAYRATE = 91234;

/* ── the world at 1× / 5× (made-up, deterministic) ── */
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const STREETS = ['Sample St', 'Demo Ave', 'Test Cove', 'Mock Rd', 'Example Ln', 'Placeholder Dr'];
/* 1× = today's typical volume (made-up); the team run uses 5× (owner 12/16: "this can run with 5x the info very soon") */
const BASE = { leads: 100, jobs: 75, sched: 500, docs: 800, ests: 60 };
const BIG = +(process.env.MPM_X || 5);
let N = {}, X = 1;
const BIDS = 40;   /* open bids the admin who is also the main estimator works */
const WORLD = {};
function world(x){
  X = x || BIG; N = {}; Object.keys(BASE).forEach(k => { N[k] = BASE[k] * X; });
  H.resetCloud();
  const users = STAFF.concat(EXTRA).map((p, i) => Object.assign({ id: 'su' + i, name: p.name, email: p.email, role: p.role, active: true }, p.role === 'Project Manager' ? { payType: 'salary_commission', payRate: PAYRATE } : {}, p.role === 'Admin' ? { payType: 'owner' } : {}));
  const owners = PMS.concat(ESTS);
  const jobs = [], leads = [], sched = [], docs = [], ests = [];
  for (let i = 0; i < N.jobs; i++) {
    const pm = PMS[i % 5], apm = i % 5 < 2 && i % 3 === 0 ? APMS[i % 5] : null, est = i % 7 === 0 ? ESTS[i % 2] : null;
    jobs.push({ id: 'MJ' + i, autoPO: 'M' + (5000 + i), name: 'Mpm Job ' + i + ' ' + pm.name.split(' ').pop(), client: 'Client ' + i, clientPhone: '901-555-' + String(1000 + i).slice(-4), address: (10 + i) + ' ' + STREETS[i % 6] + ', Memphis, TN 38103',
      pm: pm.name, apm: apm ? apm.name : '', estimator: est ? est.name : '', status: ['active', 'bidding', 'active', 'completed', 'on hold'][i % 5], contract: 10000 + i * 137, type: i % 4 ? 'Residential Reno' : 'Commercial',
      notes: 'seed note ' + i, createdAt: ago(200 - i % 200), updatedAt: ago(5 + i % 30), subs: i % 9 === 0 ? [{ subId: 'S' + (i % 20), name: 'Demo Sub ' + (i % 20), trade: 'Carpentry', status: 'Awarded', price: 3000 + i }] : [] });
  }
  for (let i = 0; i < N.leads; i++) {
    const o = i % 10 === 9 ? null : owners[i % owners.length];
    leads.push({ id: 'ML' + i, name: 'Mpm Lead ' + i + (o ? ' ' + o.name.split(' ').slice(1).join(' ') : ' Open'), client: 'Lead Client ' + i, phone: '901-555-' + String(3000 + i).slice(-4), address: (100 + i) + ' ' + STREETS[i % 6] + ', Memphis, TN 38104',
      stage: ['New Lead', 'Contacted', 'Site Visit', 'Estimating'][i % 4], type: 'Residential Reno', pm: o ? o.name : '', assignedTo: o ? o.name : '', source: 'Website (grayco-cs.com)', leadOrigin: 'grayco', websiteLead: true, createdAt: ago(60 - i % 60), updatedAt: ago(1 + i % 20) });
  }
  for (let i = 0; i < N.sched; i++) { const j = jobs[i % N.jobs]; sched.push({ id: 'MS' + i, pid: j.id, title: 'Seed task ' + i, date: ymd((i % 90) - 30), time: '08:00', assignee: j.pm, scope: 'job', customerVisible: i % 3 === 0, addedAt: ago(30) }); }
  for (let i = 0; i < N.docs; i++) { const j = jobs[i % N.jobs]; docs.push({ id: 'MD' + i, pid: j.id, name: 'Seed paper ' + i + '.pdf', cat: ['Plans', 'Contract', 'Photos', 'Other'][i % 4], size: 1000 + i, uploadedBy: j.pm, uploadedAt: ago(40), updatedAt: ago(40) }); }
  for (let i = 0; i < N.ests; i++) { const j = jobs[i % N.jobs]; ests.push({ id: 'ME' + i, name: j.name + ' estimate', pid: j.id, status: 'Sent', totalCharge: j.contract, totalCost: Math.round(j.contract * 0.7), author: j.estimator || j.pm, createdAt: ago(50), updatedAt: ago(50), lines: [{ id: 'l1', cat: 'General', desc: 'Seed line', qty: 1, cost: Math.round(j.contract * 0.7), charge: j.contract }] }); }
  /* the admin who is also the main estimator: 40 open commercial bids on him, an estimate on half of them; Estimator Two holds bids,
     estimates and jobs too (he becomes the Superintendent in E) */
  for (let i = 0; i < BIDS; i++) leads.push({ id: 'MB' + i, name: 'Mpm Bid ' + i + ' Warehouse', client: 'Demo GC ' + (i % 6), gc: 'Demo GC ' + (i % 6), type: 'Commercial', leadKind: 'Commercial', stage: 'Estimating', bidStatus: 'Estimating',
    bidDue: ymd(1 + i % 20) + 'T14:00', dueToCompany: 'Demo GC ' + (i % 6), pm: ADM1.name, estimator: ADM1.name, source: 'Bid platform', origin: 'email', address: (500 + i) + ' Industrial Pkwy, Memphis, TN 38118', createdAt: ago(20 - i % 20), updatedAt: ago(1) });
  for (let i = 0; i < BIDS / 2; i++) ests.push({ id: 'MBE' + i, name: 'Mpm Bid ' + i + ' Warehouse estimate', leadId: 'MB' + i, status: 'Draft', totalCharge: 250000 + i * 1000, totalCost: 200000 + i * 800, author: ADM1.name, createdAt: ago(3), updatedAt: ago(1), lines: [{ id: 'l1', cat: 'General', desc: 'Seed bid line', qty: 1, cost: 200000, charge: 250000 }] });
  for (let i = 0; i < 6; i++) leads.push({ id: 'ME2B' + i, name: 'Mpm Est2 Bid ' + i + ' Office', client: 'Demo GC ' + i, gc: 'Demo GC ' + i, type: 'Commercial', leadKind: 'Commercial', stage: 'Estimating', bidStatus: 'Estimating', bidDue: ymd(3 + i) + 'T14:00', dueToCompany: 'Demo GC ' + i,
    pm: ESTS[1].name, estimator: ESTS[1].name, source: 'Bid platform', origin: 'email', address: (700 + i) + ' Office Park, Memphis, TN 38120', createdAt: ago(5), updatedAt: ago(1) });
  for (let i = 0; i < 4; i++) ests.push({ id: 'ME2E' + i, name: 'Mpm Est2 Bid ' + i + ' Office estimate', leadId: 'ME2B' + i, status: 'Draft', totalCharge: 90000, totalCost: 70000, author: ESTS[1].name, createdAt: ago(2), updatedAt: ago(1), lines: [] });
  cset('users', users); cset('projects', jobs); cset('leads', leads); cset('schedule', sched); cset('projectDocs', docs); cset('estimates', ests);
  cset('subs', Array.from({ length: 20 }, (_, i) => ({ id: 'S' + i, name: 'Demo Sub ' + i, company: 'Demo Sub ' + i, trade: 'Carpentry', isSub: true, email: 'sub' + i + '@demo-sub.test', phone: '901-555-07' + String(10 + i) })));
  cset('customers', Array.from({ length: 300 }, (_, i) => ({ id: 'C' + i, name: 'Client ' + i, phone: '901-555-' + String(1000 + i).slice(-4) })));
  ['vendors', 'invs', 'timesheets', 'punch', 'expenses', 'dailyLogs', 'gc_office_tasks'].forEach(k => cset(k, []));
  cset('gc_automation_pause', { on: false });
  Object.assign(WORLD, { users, jobs, leads });
  const bytes = ['projects', 'leads', 'schedule', 'projectDocs', 'estimates'].map(k => k + ' ' + (JSON.stringify(cget(k)).length / 1024).toFixed(0) + ' KB');
  num('W' + X, 'the made-up ' + X + '× store (' + users.length + ' staff, ' + leads.length + ' leads, ' + jobs.length + ' jobs, ' + sched.length + ' schedule rows, ' + docs.length + ' documents, ' + ests.length + ' estimates): ' + bytes.join(', '));
}
const jobOf = pm => WORLD.jobs.find(j => j.pm === pm.name);
const leadOf = p => WORLD.leads.find(l => l.pm === p.name);

/* the store, as the CRM wrote it (a JSON string, .v, or chunks) */
function cloudArr(k){
  let v = cget(k);
  const man = cget(k + '__manifest'); if (man && man.chunked) { v = []; for (let i = 0; i < man.count; i++) { let c = cget(k + '__chunk' + i); if (typeof c === 'string') try { c = JSON.parse(c); } catch (e) {} v = v.concat(c || []); } }
  if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {}
  if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v;
  return Array.isArray(v) ? v : [];
}

/* ── server functions the screens reach (fakes) ── */
H.onFn('bid-hub', () => ({ ok: true, jobs: [], subs: [], bids: [], me: { email: '', admin: false } }));
H.onFn('texts', ({ query }) => query && query.status ? { ok: true, ready: true, paused: true, number: '(901) 555-0100' } : { ok: true });
H.onFn('lead-mail', () => ({ ok: true, address: 'lead+x@in.example.test', entries: [] }));
/* the lead assignment claim (bid-inbox ?leadqueue=1 op "assign"): the REAL rule (netlify/functions/_lib/leadqueue.js assign) on an in-memory
   compare-and-set row — who is asking comes from the signed-in browser (its role) */
const LQLIB = (await import(pathToFileURL(path.join(REPO, 'netlify/functions/_lib/leadqueue.js')).href)).default;
const LQKV = {};
H.onFn('bid-inbox', async x => {
  const b = x.body || {};
  if (x.query && x.query.leadqueue && x.method === 'POST' && b.op === 'assign' && typeof LQLIB.assign === 'function') {
    const p = (x.A && x.A.who) || {};
    const r = await LQLIB.assign({ kvCas: async (k, f) => { const n = f(LQKV[k] == null ? null : JSON.parse(JSON.stringify(LQKV[k]))); if (n !== undefined) LQKV[k] = n; return true; }, now: () => Date.now() }, b.id, { email: p.email, name: p.name, admin: p.role === 'Admin', office: p.role === 'Office Manager' }, b.to, b.from);
    return r.ok ? r : { status: r.code || 400, body: r };
  }
  return { ok: true, jobs: [], items: [] };
});

/* ── the browsers ── */
const NOLINK = `document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href^="tel:"],a[href^="sms:"],a[href^="mailto:"],a[href*="mail.google.com"]'); if (a) e.preventDefault(); }, true);`;
const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const SEEN = `try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {}`;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const PHONEUA = `(() => { try { Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ${JSON.stringify(UA)}, configurable: true }); Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5, configurable: true }); } catch (e) {} })()`;
const NOISE = /ResizeObserver|Failed to fetch|NetworkError|Load failed|AbortError|net::ERR|held: this copy/i;
const OPEN = [];
const readyFn = n => !!(window._setView && window._crm && (window._crm.users || []).length >= n && (window._crm.leads || []).length >= 1 && ((document.querySelector('nav, aside') || {}).innerText || document.body.innerText || '').length > 200);
const COND = { seen: 0, yes: 0, no: 0, norow: 0 };
const rowAt = k => { const c = H.cloud, pick = o => o && (typeof o.get === 'function' ? o.get(k) : o[k]); const T = [c, H.tables, typeof c === 'function' ? c() : null].filter(Boolean).flatMap(o => [o, typeof o.get === 'function' ? o.get('gc_kv') : o.gc_kv]); for (const o of T) { const r = pick(o); if (r && r.updated_at) return r.updated_at; if (Array.isArray(o)) { const x = o.find(q => q && q.key === k); if (x) return x.updated_at; } } return null; };
async function boot(p, o){
  o = o || {};
  const t0 = Date.now();
  const A = await H.computer(p.key, Object.assign({ build: REPO, init: [NOLINK, NOWRONG, SEEN].concat(o.phone ? [PHONEUA] : []) }, o.phone ? { mobile: true, viewport: { width: 390, height: 844 } } : { viewport: { width: 1440, height: 900 } }));
  OPEN.push(A); A.who = p;
  /* the database's own rule for a save that says "only while the row still has this time" (PATCH … updated_at=eq.…): no row matches → [] and nothing written */
  await A.ctx.route(u => /\/rest\/v1\/gc_kv\?.*updated_at=eq\./.test(u.href), async (r, q) => {
    if (q.method() !== 'PATCH') return r.fallback();
    const u = new URL(q.url()), k = (u.searchParams.get('key') || '').slice(3), at = (u.searchParams.get('updated_at') || '').slice(3), row = rowAt(k); COND.seen++;
    if (!row) { COND.norow++; return r.fallback(); }
    if (Date.parse(row) !== Date.parse(at)) { COND.no++; return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' }); }
    COND.yes++; return r.fallback(); });
  /* a busy machine (12 CRMs + other runs): no call into a page may hang the run — 90 s, then it counts as failed */
  const ev0 = A.ev.bind(A); A.ev = (fn, arg) => Promise.race([ev0(fn, arg), new Promise((_, no) => setTimeout(() => no(new Error('page call timed out (90 s)')), 90000))]);
  const okIn = await H.signIn(A, p.email, 120000).catch(() => false);
  const ready = await waitFor(A, readyFn, 10, 240000).catch(() => false);
  const ms = Date.now() - t0;
  await staleCheck(A); await kit(A);
  return { A, ms, okIn: !!okIn, ready: !!ready };
}
/* STALEGATE (see test_PMDAYONE 0.S): a build whose BUILD_ID is older than version.txt holds every job-list upload; recorded once, then
   the copy is told it is current so the rest can be tested */
let STALE = null;
/* the build under test: index.html's BUILD_ID and version.txt, read from the repo (r266 hotfix keeps them equal). Recorded once:
   PASS when they match, FAIL when they do not. The page is never forced "current" — a held job list is a real failure the rest shows. */
const REPO_BUILD = (() => { try { return (/var BUILD_ID = "([^"]{1,60})"/.exec(fs.readFileSync(path.join(REPO, 'index.html'), 'utf8')) || [])[1] || ''; } catch (e) { return ''; } })();
const REPO_VER = (() => { try { return fs.readFileSync(path.join(REPO, 'version.txt'), 'utf8').trim(); } catch (e) { return ''; } })();
async function staleCheck(A){
  if (STALE) return; STALE = true;
  const sg = await A.ev(async () => { const G = window._gcStaleGate; if (!G) return null; try { await G.check(); } catch (e) {} const i = G.info(); return { st: G.state(), mine: i.mine, live: i.live }; }).catch(() => null);
  rec(REPO_BUILD && REPO_BUILD === REPO_VER ? 'PASS' : 'FAIL', '0.S', 'the build is not "out of date" by its own check (index.html BUILD_ID = version.txt)', 'index.html ' + REPO_BUILD + ', version.txt ' + REPO_VER + ' · the page says ' + JSON.stringify(sg));
}
const SETV = `window.__vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';`;
const kit = A => A.ev(SETV).catch(() => {});
async function close(A){ try { await A.close(); } catch (e) {} const i = OPEN.indexOf(A); if (i >= 0) OPEN.splice(i, 1); }
const shot = async (A, n) => { try { await A.page().screenshot({ path: path.join(SHOTS, n) }); } catch (e) {} return n; };
const errsOf = A => A.errs.filter(e => !NOISE.test(e));
const listIn = (A, k) => A.ev(k => { const set = { leads: '_setLeads', projects: '_setProjects', schedule: '_setSchedule', projectDocs: '_setProjectDocs' }[k]; let L = null; try { if (set && window[set]) window[set](p => { L = p; return p; }); } catch (e) {} return JSON.parse(JSON.stringify(L || (window._crm || {})[k] || [])); }, k);
const view = (A, v) => A.ev(v => window._setView(v), v);
async function timeView(A, v, test, arg){ const t0 = Date.now(); await view(A, v); const r = await waitFor(A, test, arg, 60000); return { ms: Date.now() - t0, ok: !!r }; }
const writesSince = (t, k) => H.writes.filter(w => w.at >= t && w.table === 'gc_kv' && (!k || w.key === k || w.key.startsWith(k + '__')));
const sumKB = ws => (ws.reduce((a, w) => a + (w.len || 0), 0) / 1024).toFixed(0) + ' KB';
/* what an idle upload changed (made-up data): rows changed + per field how often, with two samples; computed before the values are let go */
const listOf = v => { try { if (typeof v === 'string') v = JSON.parse(v); } catch (e) { return null; } if (v && !Array.isArray(v) && Array.isArray(v.items)) v = v.items; return Array.isArray(v) ? v : null; };
function whyOf(w){ if (w.same) return { same: 1 }; const a = listOf(w.prev), b = listOf(w.value); if (!a || !b) return { kind: typeof w.value };
  const o = { rows: 0, plus: 0, minus: 0, f: {}, eg: {} }, m = new Map(a.filter(Boolean).map(r => [String(r.id), r]));
  b.forEach(r => { if (!r) return; const p = m.get(String(r.id)); m.delete(String(r.id)); if (!p) { o.plus++; return; } if (J(p) === J(r)) return; o.rows++; new Set([...Object.keys(p), ...Object.keys(r)]).forEach(x => { if (J(p[x]) !== J(r[x])) { const n = x + (p[x] === undefined ? '+' : r[x] === undefined ? '-' : ''); o.f[n] = (o.f[n] || 0) + 1; if (!o.eg[n]) o.eg[n] = [r.id, String(J(p[x])).slice(0, 260), String(J(r[x])).slice(0, 260)]; } }); }); o.minus = m.size; return o; }
function whyDump(ws, tag){ ws.forEach(w => { if (!w.why && w.value !== undefined) w.why = whyOf(w); }); if (process.env.MPM_WHY_FILE) fs.appendFileSync(process.env.MPM_WHY_FILE, ws.filter(w => (w.len || 0) > 8000).map(w => J({ tag, at: w.at, key: w.key, len: w.len, why: w.why })).join('\n') + '\n'); }
/* why an upload leaves out a field the cloud has: counted inside each page, around the job combine */
const SPY = () => { const G = window._gcJob3; if (!G || G.__spy) return; G.__spy = { calls: 0, noseen: 0, nobase: 0, basehad: 0, stale: 0, eg: [] }; const S = G.__spy, w = G.wire;
  G.wire = function(rows, cloud, K){ const pre = JSON.parse(JSON.stringify(rows)), M = w.apply(this, arguments); try { S.calls++; const C = {}; (cloud || []).forEach(r => { C[r.id] = r; }); const R = Array.isArray(rows) ? rows : [rows];
    R.forEach(row => { let v = row.value; if (typeof v === 'string') v = JSON.parse(v); (Array.isArray(v) ? v : []).forEach(r => { const c = C[r.id]; if (!c) return; const lost = Object.keys(c).filter(k => r[k] === undefined && c[k] !== undefined && !/^(updatedAt|savedAt)$/.test(k)); if (!lost.length) return;
      const b = G.base ? G.base(r.id) : null; if (!b) S.nobase++; else S.basehad++; if (b && Date.parse(r.updatedAt) < Date.parse(b.updatedAt)) S.stale++; if (S.eg.length < 6) S.eg.push([r.id, lost.join(), 'mine ' + r.updatedAt, 'cloud ' + c.updatedAt, 'base ' + (b && b.updatedAt), 'baseHas ' + (b && lost.filter(k => b[k] !== undefined).length)]); }); }); } catch (e) { S.err = String(e); } return M; }; };
async function spyDump(tag){ num(tag + 'c', 'saves on condition: ' + J(COND)); for (const k of Object.keys(CTX)) { const r = await CTX[k].ev(() => ({ ifsame: window.__gcIfSame && { sent: window.__gcIfSame.sent, raced: window.__gcIfSame.raced, plain: window.__gcIfSame.plain }, spy: window._gcJob3 && window._gcJob3.__spy, j3: (x => x && { merged: x.merged, theirs: x.theirs, base: x.base, seen: x.seen })(window._gcJob3 && window._gcJob3.state()) })).catch(e => String(e)); fs.appendFileSync(process.env.MPM_WHY_FILE + '.spy', tag + ' ' + k + ' ' + J(r) + '\n'); } }
async function idleWrites(ms){ const t = Date.now(); await sleep(ms); const ws = writesSince(t); if (process.env.MPM_WHY) whyDump(ws, ms); const by = {}; ws.forEach(w => { const k = w.key.replace(/__(chunk\d+|manifest)$/, ''); by[k] = by[k] || { n: 0, kb: 0, same: 0 }; by[k].n++; by[k].kb += (w.len || 0) / 1024; if (w.same) by[k].same++; }); return { n: ws.length, kb: sumKB(ws), by: Object.keys(by).sort((a, b) => by[b].kb - by[a].kb).slice(0, 8).map(k => k + ' ×' + by[k].n + ' (' + by[k].kb.toFixed(0) + ' KB' + (by[k].same ? ', ' + by[k].same + ' unchanged' : '') + ')') }; }

async function scalePhase(x){
  world(x); const P = 'A' + x + '.';
  console.log('\nA · scale (' + x + '× today)');
    const a = await boot(ADM1);
    ok(P + '1', a.okIn && a.ready, 'admin desktop opens the ' + X + '× CRM', J({ ms: a.ms }));
    num(P + '1t', 'admin desktop, time to usable: ' + (a.ms / 1000).toFixed(1) + ' s');
    const tf = Date.now(); await waitFor(a.A, () => (typeof window._gcPullsDone === 'function' ? window._gcPullsDone() : 1) >= 1, null, 180000);
    let quiet = Date.now(); for (let i = 0; i < 120; i++) { const last = Math.max(0, ...H.reads.map(r => r.at), ...H.writes.map(w => w.at)); if (Date.now() - last > 4000) break; await sleep(1000); }
    num(P + '1f', 'admin desktop, full load (first pull done and the store quiet 4 s): ' + ((Date.now() - tf + a.ms - 4000) / 1000).toFixed(1) + ' s');
    const tv = {};
    tv.leads = await timeView(a.A, 'leads', () => document.querySelectorAll('#gc-leads-hub tr.gcl-lr[data-gcl-id], #gc-leads-hub .gcl-card[data-gcl-id]').length >= 20);
    tv.projects = await timeView(a.A, 'projects', () => /Mpm Job \d+/.test((document.querySelector('#root main') || document.body).innerText));
    tv.schedule = await timeView(a.A, 'schedule', () => /Seed task \d+|Mpm Job \d+|Active Company \([1-9]\d*\)/.test((document.querySelector('#root main') || document.body).innerText));   /* CRMWATCH: an admin's Schedule opens on "👤 My Schedule" (View As: Myself, empty here); drawn = the company's rows counted */
    tv.leads2 = await timeView(a.A, 'leads', () => document.querySelectorAll('#gc-leads-hub tr.gcl-lr[data-gcl-id], #gc-leads-hub .gcl-card[data-gcl-id]').length >= 20);
    num(P + '2', 'desktop tab switch: Leads ' + tv.leads.ms + ' ms, Projects ' + tv.projects.ms + ' ms, Schedule ' + tv.schedule.ms + ' ms, Leads again ' + tv.leads2.ms + ' ms', J(tv));
    ok(P + '2ok', tv.leads.ok && tv.projects.ok && tv.schedule.ok && Math.max(tv.leads.ms, tv.projects.ms, tv.schedule.ms) < 10000, 'every tab draws within 10 s with ' + X + '× data', J(tv));
    await shot(a.A, 'a_admin_leads.png');
    /* one save: a lead note (the lead window's note path) — time to the store, bytes sent */
    const ts = Date.now();
    await a.A.ev(() => window._gcSendPm.note('ML0', 'MPM scale save note'));
    const got = await (async () => { for (let i = 0; i < 120; i++) { if (cloudArr('leads').some(l => l.id === 'ML0' && /MPM scale save note/.test(J(l)))) return true; await sleep(500); } return false; })();
    const sw = writesSince(ts);
    num(P + '3', 'one lead note: in the store after ' + ((Date.now() - ts) / 1000).toFixed(1) + ' s; uploads in that time: ' + sw.length + ' (' + sumKB(sw) + '): ' + [...new Set(sw.map(w => w.key + ' ' + ((w.len || 0) / 1024).toFixed(0) + 'KB'))].slice(0, 6).join(', '));
    ok(P + '3ok', got, 'the note reached the store', '');
    const tj = Date.now();
    await a.A.ev(() => window._gcxPatchJob('MJ0', { notes: 'seed note 0\nMPM scale job note' }, 'scale test'));
    const gj = await (async () => { for (let i = 0; i < 120; i++) { if (cloudArr('projects').some(p => p.id === 'MJ0' && /MPM scale job note/.test(p.notes || ''))) return true; await sleep(500); } return false; })();
    const swj = writesSince(tj, 'projects');
    num(P + '3j', 'one job note (stamped job writer): in the store after ' + ((Date.now() - tj) / 1000).toFixed(1) + ' s; job-list uploads: ' + swj.length + ' (' + sumKB(swj) + ' — the whole list of ' + N.jobs + ' jobs for one field)');
    ok(P + '3jok', gj, 'the job note reached the store', '');
    const idle = await idleWrites(x === 1 ? 20000 : 60000);
    num(P + '4', 'one idle admin for ' + (x === 1 ? 20 : 60) + ' s: ' + idle.n + ' uploads, ' + idle.kb, idle.by.join(' · '));
    ok(P + '5', errsOf(a.A).length === 0, 'admin (' + X + '×): no page errors', J(errsOf(a.A).slice(0, 3)));
    await close(a.A);
    const ph = await boot(PMS[0], { phone: true });
    num(P + '6t', 'PM phone (390 px), time to usable: ' + (ph.ms / 1000).toFixed(1) + ' s');
    ok(P + '6', ph.okIn && ph.ready, 'PM phone opens the ' + X + '× CRM', J({ ms: ph.ms }));
    const pv = {};
    pv.leads = await timeView(ph.A, 'leads', () => /Mpm Lead \d+/.test(document.body.innerText));
    pv.projects = await timeView(ph.A, 'projects', () => /Mpm Job \d+/.test(document.body.innerText));
    pv.schedule = await timeView(ph.A, 'schedule', () => /Seed task \d+|Schedule/.test(document.body.innerText));
    num(P + '7', 'phone tab switch: Leads ' + pv.leads.ms + ' ms, Projects ' + pv.projects.ms + ' ms, Schedule ' + pv.schedule.ms + ' ms', J(pv));
    const sw2 = await ph.A.ev(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth }));
    ok(P + '8', sw2.sw <= sw2.vw + 1 && errsOf(ph.A).length === 0, 'phone: no sideways scroll, no page errors', J([sw2, errsOf(ph.A).slice(0, 3)]));
    await shot(ph.A, 'a_pm_phone.png');
    await close(ph.A);
}

const T = {}, CTX = {}, ROLEDATA = {}, EXPECT = [], PATH = {};
try {
  for (const x of (SKIP.has('A') ? [] : [1, BIG])) { try { await scalePhase(x); } catch (e) { rec('FAIL', 'A' + x + '.X', 'the scale run stopped: ' + String(e && e.stack || e).split('\n').slice(0, 2).join(' | '), ''); for (const c of OPEN.slice()) await close(c); } }
  world(BIG);

  /* ═══════════════ B. the team at once ═══════════════ */

  if (!SKIP.has('B')) {
    console.log('\nB · 12 people signed in at once');
    const t0 = Date.now(), times = [];
    for (let i = 0; i < SIGNED.length; i += 3) {
      const batch = await Promise.all(SIGNED.slice(i, i + 3).map(p => boot(p).catch(e => ({ err: String(e).slice(0, 200), p }))));
      batch.forEach((b, j) => { const p = SIGNED[i + j]; if (b.A) CTX[p.key] = b.A; times.push(p.key + ' ' + (b.ms ? (b.ms / 1000).toFixed(0) + 's' : 'FAILED: ' + b.err) + (b.ready === false ? ' (not ready)' : '')); });
    }
    for (const p of SIGNED.filter(p => !CTX[p.key])) {   /* one more try, one at a time */
      const b = await boot(p).catch(e => ({ err: String(e).slice(0, 200) }));
      if (b.A) CTX[p.key] = b.A; times.push(p.key + ' retry ' + (b.ms ? (b.ms / 1000).toFixed(0) + 's' : 'FAILED: ' + b.err));
    }
    const up = SIGNED.filter(p => CTX[p.key]);
    num('B1', SIGNED.length + ' browsers signed in (3 at a time) in ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s: ' + times.join(', '));
    ok('B1ok', up.length === SIGNED.length, 'all ' + SIGNED.length + ' people are signed in at the same time', J(times));
    if (process.env.MPM_WHY) for (const k of Object.keys(CTX)) await CTX[k].ev(SPY).catch(() => {});
    const idle = await idleWrites(60000);
    if (process.env.MPM_WHY) await spyDump('B2');
    num('B2', '12 idle CRMs for 60 s: ' + idle.n + ' uploads, ' + idle.kb, idle.by.join(' · '));
    ok('B2ok', idle.n <= 12 * 6, 'idle CRMs do not keep re-sending whole lists (≤ 6 uploads per person per minute)', J(idle));
    /* the same people a minute later, once the sign-in work has settled: an idle CRM should send (almost) nothing */
    const idle2 = await idleWrites(60000);
    num('B3', 'the same idle CRMs, the next 60 s (settled): ' + idle2.n + ' uploads, ' + idle2.kb, idle2.by.join(' · '));
    if (process.env.MPM_WHY) await spyDump('B3');
    if (process.env.MPM_WHY) for (const q of (process.env.MPM_WHY === '2' ? [] : ['B4', 'B5'])) { const i3 = await idleWrites(60000); await spyDump(q); num(q, 'one minute more: ' + i3.n + ' uploads, ' + i3.kb, i3.by.join(' · ')); }
  }

  } catch (e) { rec('FAIL', 'X', 'a phase stopped: ' + String(e && e.stack || e).split('\n').slice(0, 2).join(' | '), ''); }
  try {
  /* ═══════════════ C. checks and balances, by role ═══════════════ */

  if (!SKIP.has('C') && Object.keys(CTX).length) {
    console.log('\nC · checks and balances');
    const mine = p => ({ leads: WORLD.leads.filter(l => l.pm === p.name).map(l => l.id), jobs: WORLD.jobs.filter(j => j.pm === p.name || j.apm === p.name || j.estimator === p.name).map(j => j.id) });
    for (const p of SIGNED) {
      const A = CTX[p.key]; if (!A) continue;
      try {
      const r = await A.ev(async rate => {
        const crm = window._crm || {}, out = {};
        out.kind = window.GCLeadOriginUI ? window.GCLeadOriginUI.actor().kind : '?';
        out.isAdmin = !!(window.__GC_AUTH__ && window.__GC_AUTH__.isAdmin && window.__GC_AUTH__.isAdmin());
        out.leads = (crm.leads || []).map(l => l.id); out.jobs = (crm.projects || []).map(p => p.id); out.ests = (crm.estimates || []).length;
        try { const v = await window.idbGet('projects'); out.idbJobs = Array.isArray(v) ? v.length : -1; const w = await window.idbGet('leads'); out.idbLeads = Array.isArray(w) ? w.length : -1; const u = await window.idbGet('users'); out.idbPay = JSON.stringify(u || '').indexOf(String(rate)) >= 0; } catch (e) { out.idbErr = String(e); }
        out.payInMem = JSON.stringify(crm.users || '').indexOf(String(rate)) >= 0;
        out.nav = [...document.querySelectorAll('nav button, aside button, nav a, aside a')].filter(b => b.getClientRects().length).map(b => (b.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
        out.budgets = !!(window._gcBudgets && window._gcBudgets.canSee && window._gcBudgets.canSee());
        out.nudge = !!(window._gcNudge && window._gcNudge.canNudge && window._gcNudge.canNudge());
        out.give = !!(window._gcNudge && window._gcNudge.canGive && window._gcNudge.canGive());
        out.assignAny = !!(window._gcLeadsHub && window._gcLeadsHub.canAssign && window._gcLeadsHub.canAssign());
        return out; }, PAYRATE).catch(e => ({ err: String(e).slice(0, 200) }));
      const m = mine(p);
      r.ownLeadsSeen = m.leads.filter(id => (r.leads || []).includes(id)).length; r.ownLeads = m.leads.length;
      r.ownJobsSeen = m.jobs.filter(id => (r.jobs || []).includes(id)).length; r.ownJobs = m.jobs.length;
      r.otherLeadsSeen = (r.leads || []).filter(id => !m.leads.includes(id)).length; r.otherJobsSeen = (r.jobs || []).filter(id => !m.jobs.includes(id)).length;
      for (const v of ['payroll', 'admin']) { await view(A, v); await sleep(1500); r['v_' + v] = await A.ev(rate => { const t = (document.querySelector('#root main') || document.body).innerText; return { pay: t.indexOf(rate.toLocaleString()) >= 0 || t.indexOf(String(rate)) >= 0, addEmp: /\+ Add Employee/.test(t), len: t.length }; }, PAYRATE).catch(() => ({})); }
      await view(A, 'dashboard');
      ROLEDATA[p.key] = r;
      num('C.' + p.key, p.role + ' (' + p.name + '): kind=' + r.kind + (r.isAdmin ? ' admin' : '') + '; leads in memory ' + (r.leads || []).length + ' (own ' + r.ownLeadsSeen + '/' + r.ownLeads + ', others ' + r.otherLeadsSeen + '), jobs ' + (r.jobs || []).length + ' (own ' + r.ownJobsSeen + '/' + r.ownJobs + ', others ' + r.otherJobsSeen + '); on disk: ' + r.idbJobs + ' jobs / ' + r.idbLeads + ' leads; Budgets ' + r.budgets + ', Follow up ' + r.nudge + ', give To-Do ' + r.give + ', assign any ' + r.assignAny, 'nav: ' + (r.nav || []).join(' | '));
      } catch (e) { note('C.' + p.key + 'x', p.key + ': the role look-around did not finish', String(e).slice(0, 200)); }
    }
    const staffRoles = [...PMS, ...APMS, ...ESTS];
    for (const p of PMS) { const r = ROLEDATA[p.key]; if (!r) continue;
      ok('C1.' + p.key, r.ownLeadsSeen === r.ownLeads && r.ownJobsSeen === r.ownJobs, p.name + ' sees all his own leads and jobs', J({ leads: r.ownLeadsSeen + '/' + r.ownLeads, jobs: r.ownJobsSeen + '/' + r.ownJobs }));
      ok('C2.' + p.key, r.otherLeadsSeen === 0 && r.otherJobsSeen === 0, p.name + ' does not see other people\'s leads / jobs', J({ otherLeads: r.otherLeadsSeen, otherJobs: r.otherJobsSeen }));
    }
    for (const p of APMS.concat(ESTS)) { const r = ROLEDATA[p.key]; if (!r) continue;
      ok('C1.' + p.key, r.ownJobsSeen === r.ownJobs, p.name + ' (' + p.role + ') sees every job he is on', J({ jobs: r.ownJobsSeen + '/' + r.ownJobs, otherJobs: r.otherJobsSeen }));
      ok('C2.' + p.key, r.otherJobsSeen === 0, p.name + ' (' + p.role + ') does not see jobs he is not on', J({ otherJobs: r.otherJobsSeen, otherLeads: r.otherLeadsSeen }));
    }
    const leaky = staffRoles.filter(p => ROLEDATA[p.key] && ROLEDATA[p.key].idbJobs >= N.jobs);
    ok('C3', leaky.length === 0, 'other people\'s jobs (contract amounts, customers) never reach a PM / APM / estimator\'s browser (IndexedDB)', 'full job list on disk for: ' + leaky.map(p => p.key + ' (' + ROLEDATA[p.key].idbJobs + ' jobs, ' + ROLEDATA[p.key].idbLeads + ' leads)').join(', ') + ' — MYSCOPE hides on screen only (index.html:314801)');
    const payLeak = staffRoles.filter(p => ROLEDATA[p.key] && (ROLEDATA[p.key].payInMem || ROLEDATA[p.key].idbPay));
    ok('C4', payLeak.length === 0, 'pay rates never reach a non-admin\'s browser', payLeak.map(p => p.key + (ROLEDATA[p.key].payInMem ? ' memory' : '') + (ROLEDATA[p.key].idbPay ? ' disk' : '')).join(', '));
    const scr = staffRoles.filter(p => { const r = ROLEDATA[p.key]; return r && (r.budgets || (r.v_payroll || {}).pay || (r.v_admin || {}).addEmp || (r.nav || []).some(n => /Payroll|Accounting|⚙ Admin|Integrations/.test(n))); });
    ok('C5', scr.length === 0, 'no 💰 Budgets, payroll rates, ⚙ Admin employees or accounting tabs for PMs / APMs / estimators', scr.map(p => p.key + ' ' + J({ b: ROLEDATA[p.key].budgets, pay: ROLEDATA[p.key].v_payroll, adm: ROLEDATA[p.key].v_admin })).join(' · '));
    const nud = SIGNED.filter(p => ROLEDATA[p.key] && ROLEDATA[p.key].nudge !== (p.role === 'Admin'));
    ok('C6', nud.length === 0, '📌 Follow up: admins can, nobody else (office, PMs, APMs, estimators cannot)', nud.map(p => p.key + '=' + ROLEDATA[p.key].nudge).join(', '));
    const asg = SIGNED.filter(p => ROLEDATA[p.key] && ROLEDATA[p.key].assignAny !== (p.role === 'Admin' || p.role === 'Office Manager'));
    ok('C7', asg.length === 0, 'assign any lead: admins and the office yes, PMs / APMs / estimators no (the screen\'s own check)', asg.map(p => p.key + '=' + ROLEDATA[p.key].assignAny).join(', '));

    /* the rules behind the buttons: called directly by a PM (what a curious PM's console — or a stale screen — can do) */
    const P1 = CTX.pm1, O = CTX.office, A1 = CTX.adm1, P2n = PMS[1].name, P3n = PMS[2].name;
    if (P1 && O && A1) {
      const otherLead = leadOf(PMS[1]).id;
      const pmAssign = await P1.ev(([id, to]) => window.GCLeadOriginUI.assign(id, to), [otherLead, PMS[0].name]).catch(e => 'err ' + e);
      await sleep(2500);
      const afterPmAssign = (await listIn(A1, 'leads')).find(l => l.id === otherLead) || {};
      ok('C8', pmAssign === false && afterPmAssign.pm === P2n, 'a PM cannot take another PM\'s lead with the assign rule (refused)', J({ pmAssign, pm: afterPmAssign.pm }));
      const hubPatch = await P1.ev(([id, to]) => { try { const r = window._gcLeadsHub.patchLead(id, { pm: to, assignedTo: to }); return r && r.then ? r.then(x => 'patched ' + J(x)) : 'patched'; } catch (e) { return 'threw ' + e; } }, [otherLead, PMS[0].name]).catch(e => 'err ' + e);
      await sleep(6000);
      const afterHub = cloudArr('leads').find(l => l.id === otherLead) || {};
      ok('C9', afterHub.pm === P2n, 'the Leads hub\'s own lead writer refuses a PM moving another PM\'s lead to himself', J({ hubPatch, cloudPm: afterHub.pm }));
      const offAssign = await O.ev(([id, to]) => window.GCLeadOriginUI.assign(id, to), [leadOf(PMS[3]).id, P3n]).catch(e => 'err ' + e);
      const offOk = (await (async () => { for (let i = 0; i < 40; i++) { const l = cloudArr('leads').find(l => l.id === leadOf(PMS[3]).id); if (l && l.pm === P3n) return true; await sleep(500); } return false; })());
      ok('C10', offAssign === true && offOk, 'the office reassigns any lead (another PM\'s) — saved', J({ offAssign, offOk }));
      /* "This is my own lead": the PM ticks it → pending; the PM cannot approve it; an admin does */
      const own = await P1.ev(async () => { const f = document.createElement('div'); f.id = 'zz-form'; f.innerHTML = '<div><input id="zz-phone"></div>'; document.body.appendChild(f); window.GCLeadOriginUI.mountForm(f);
        const b = document.getElementById('gc-lo-form'); if (b) { const s = b.querySelector('select[data-lo="ch"]'); if (s) { s.value = 'ref_other'; s.dispatchEvent(new Event('change', { bubbles: true })); } const c = b.querySelector('input[data-lo="own"]'); if (c) { c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); } const w = b.querySelector('input[data-lo="why"]'); if (w) { w.value = 'my neighbor (made-up)'; w.dispatchEvent(new Event('input', { bubbles: true })); } }
        const rec = { id: 'MOWN1', name: 'Mpm Own Neighbor Deck', phone: '901-555-0909', address: '9 Neighbor Ct, Memphis TN', stage: 'New Lead', createdAt: new Date().toISOString() };
        const o = window._gcSelfStamp(rec, 'lead', 'desk'); window._setLeads(p => p.concat([o])); f.remove();
        await new Promise(z => setTimeout(z, 600)); let L = null; window._setLeads(p => { L = p; return p; }); for (let i = 0; i < 40 && !L; i++) await new Promise(z => setTimeout(z, 100)); try { window._supaUpsertNow && window._supaUpsertNow('leads', L); } catch (e) {}
        const l = L.find(x => x.id === 'MOWN1'); return l && { pmOwn: l.pmOwn, pm: l.pm, origin: l.leadOrigin }; }).catch(e => ({ err: String(e).slice(0, 200) }));
      const selfOk = await P1.ev(() => window.GCLeadOriginUI.decide('MOWN1', 'approve')).catch(e => 'err ' + e);
      await sleep(2000);
      const ownNow = (await listIn(P1, 'leads')).find(l => l.id === 'MOWN1') || {};
      ok('C11', own && !own.err && own.pm === PMS[0].name, 'a lead a PM types in is saved and his (nothing to tick: the CRM decides whose lead it is, owner 12/23)', J(own));
      ok('C12', selfOk === false && (ownNow.pmOwn || {}).state !== 'approved', 'the PM cannot approve his own lead', J({ selfOk, state: (ownNow.pmOwn || {}).state }));
      ok('C13', !ownNow.pm || ownNow.pm === PMS[0].name, 'a lead a PM types in is his to work (assigned to him, so it is in his own list)', J({ pm: ownNow.pm, inHisList: (await P1.ev(() => (window._crm.leads || []).some(l => l.id === 'MOWN1'))) }));
      await (async () => { for (let i = 0; i < 40; i++) { if (cloudArr('leads').some(l => l.id === 'MOWN1')) return; await sleep(500); } })();
      await A1.ev(() => { try { window._gcPullNow && window._gcPullNow(true); } catch (e) {} }); await waitFor(A1, () => (window._crm.leads || []).some(l => l.id === 'MOWN1'), null, 30000);
      const adm = await A1.ev(() => window.GCLeadOriginUI.decide('MOWN1', 'approve')).catch(e => 'err ' + e);
      const appr = await (async () => { for (let i = 0; i < 40; i++) { const l = cloudArr('leads').find(l => l.id === 'MOWN1'); if (l && l.pmOwn && l.pmOwn.state === 'approved') return l.pmOwn; await sleep(500); } return null; })();
      ok('C14', adm === true && !!appr, 'an admin approves the PM\'s own lead → approved, in the store', J({ adm, appr }));
      const pmNudge = await P1.ev(id => { try { return Promise.resolve(window._gcNudge.send('lead', id, { reason: 'Call the customer' })).then(r => J(r)); } catch (e) { return 'threw ' + e; } }, leadOf(PMS[1]).id).catch(e => 'err ' + e);
      await sleep(3000);
      const tasks = cloudArr('gc_office_tasks').filter(t => t && t.kind === 'nudge' && t.nudgeId === leadOf(PMS[1]).id);
      ok('C15', tasks.length === 0, 'a PM cannot send a 📌 Follow up (the rule refuses it, nothing saved)', J({ pmNudge, tasks: tasks.length }));
    }
  }

  } catch (e) { rec('FAIL', 'X', 'a phase stopped: ' + String(e && e.stack || e).split('\n').slice(0, 2).join(' | '), ''); }
  try {
  /* ═══════════════ D. concurrency ═══════════════ */
  // EXPECT:   /* { id, what, key, find(store list) → bool, path } */
  Object.assign(PATH, {
    leadNote: 'SENDPM note → save() → whole "leads" list (index.html:284099 noteL; push = union fetch wrapper 128520 → sbWrite 58981)',
    appt: 'SENDPM appt → _setSchedule + _supaUpsert("schedule") (index.html:284096) + lead save',
    jobPatch: '_gcxPatchJob → idbSet + _gcLivePush("projects") (index.html:138495, stamped per field _fe; push sbWrite 58981 via union 128520)',
    doc: '_setProjectDocs → the app\'s projectDocs push (whole list; union 128520 → sbWrite 58981)',
    est: 'Estimate Builder 💾 Save → estimates list (doSave; _gcAutoSaveToCRM index.html:56483)',
    assign: 'GCLeadOriginUI.assign → _gcLeadsHub.assign + save() (index.html:337100)'
  });
  if (!SKIP.has('D') && Object.keys(CTX).length >= 3) {
    console.log('\nD · concurrency');
    const stamp = 'T' + Date.now().toString(36);
    /* 1. every PM, his own lead + job, all at the same moment */
    const work = PMS.filter(p => CTX[p.key]).map(async (p, i) => {
      const A = CTX[p.key], L = leadOf(p), Jb = jobOf(p), tag = stamp + '-' + p.key;
      const r = {};
      r.note = await A.ev(([id, t]) => window._gcSendPm.note(id, t), [L.id, 'MPM lead note ' + tag]).catch(e => 'err ' + e);
      r.appt = await A.ev(([id, d, t]) => window._gcSendPm.appt(id, { date: d, time: '09:00', kind: 'estimate', notes: t }), [L.id, ymd(2 + i), 'MPM appt ' + tag]).catch(e => 'err ' + e);
      r.status = await A.ev(([pid]) => window._gcxPatchJob(pid, { status: 'active', pct: 42 }, 'multipm status'), [Jb.id]).catch(e => 'err ' + e);
      r.jnote = await A.ev(([pid, t]) => { const p = (window._crm.projects || []).find(x => x.id === pid) || {}; return window._gcxPatchJob(pid, { notes: (p.notes || '') + '\n' + t }, 'multipm note'); }, [Jb.id, 'MPM job note ' + tag]).catch(e => 'err ' + e);
      r.doc = await A.ev(([pid, nm, who]) => { const d = { id: 'MDOC_' + nm.replace(/\W/g, ''), pid, name: nm + '.pdf', cat: 'Other', size: 1234, uploadedBy: who, uploadedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }; window._setProjectDocs(p => (p || []).concat([d])); return d.id; }, [Jb.id, 'MPM doc ' + tag, p.name]).catch(e => 'err ' + e);
      EXPECT.push({ id: 'D1.' + p.key + '.leadNote', what: p.name + ': note on his lead ' + L.id, key: 'leads', f: x => x.id === L.id && J(x).indexOf('MPM lead note ' + tag) >= 0, path: PATH.leadNote });
      EXPECT.push({ id: 'D1.' + p.key + '.appt', what: p.name + ': appointment row (schedule)', key: 'schedule', f: x => x.leadId === L.id && /MPM appt/.test(x.notes || '') && (x.notes || '').indexOf(tag) >= 0, path: PATH.appt });
      EXPECT.push({ id: 'D1.' + p.key + '.status', what: p.name + ': job ' + Jb.id + ' status / % complete', key: 'projects', f: x => x.id === Jb.id && Number(x.pct) === 42, path: PATH.jobPatch });
      EXPECT.push({ id: 'D1.' + p.key + '.jnote', what: p.name + ': job note on ' + Jb.id, key: 'projects', f: x => x.id === Jb.id && (x.notes || '').indexOf('MPM job note ' + tag) >= 0, path: PATH.jobPatch });
      EXPECT.push({ id: 'D1.' + p.key + '.doc', what: p.name + ': document on ' + Jb.id, key: 'projectDocs', f: x => x.id === r.doc, path: PATH.doc });
      return [p.key, r];
    });
    /* the same moment: the estimators each save an estimate (the builder) on their own lead */
    const estWork = ESTS.filter(p => CTX[p.key]).map(async p => {
      const A = CTX[p.key], L = leadOf(p), nm = 'MPM est ' + stamp + ' ' + p.key;
      await A.ev(id => { window._gcLeadsHub.open(id); }, L.id).catch(() => {});
      await waitFor(A, () => !!document.querySelector('#gcl-drawer [data-d="startest"]'), null, 15000);
      await A.ev(() => document.querySelector('#gcl-drawer [data-d="startest"]').click()).catch(() => {});
      /* the simple estimate form (12/22): typed and saved the way a person does; the full builder below when that is what opens */
      const which = await waitFor(A, () => document.querySelector('#gc-qe .in') ? 'qe' : ((document.getElementById('est-summary') || {}).offsetParent ? 'full' : null), null, 30000);
      if (which === 'qe') {
        const P = A.page(); let r = '';
        try {
          await P.click('#gc-qe [data-qe-st="q-blank"]'); await sleep(300); await P.fill('#gc-qe [data-qe-tr="0"]', 'Carpentry');
          if (!(await P.$('#gc-qe [data-qe-lt="0:0"]'))) await P.click('#gc-qe [data-qe="edit"][data-k="0:0"]');
          await P.fill('#gc-qe [data-qe-lt="0:0"]', nm); await P.click('#gc-qe [data-qe=save]');
          r = await waitFor(A, () => { const m = (document.querySelector('#gc-qe [data-qe-msg]') || {}).textContent || ''; return /Saved ✓/.test(m) ? m : null; }, null, 15000) || 'no "Saved ✓"';
        } catch (e) { r = 'err ' + String(e).slice(0, 200); }
        EXPECT.push({ id: 'D1.' + p.key + '.est', what: p.name + ': estimate saved on his lead', key: 'estimates', f: x => J(x).indexOf(nm) >= 0 && !x._isDraft, path: 'Quick estimate 💾 Save → estimates list (tools/quickest_tail.js)' });
        return [p.key, r];
      }
      const open = await waitFor(A, () => { const sm = document.getElementById('est-summary'); return sm && sm.offsetParent && typeof lines !== 'undefined' ? true : null; }, null, 30000);
      const r = !open ? 'builder did not open' : await A.ev(async nm => { lines.push({ id: 'mpm1', cat: 'Carpentry', desc: 'Sample boards', qty: 1, unit: 'lump sum', cost: 900, type: 'sub' }); try { renderLines(); } catch (e) {} const n = document.getElementById('ej-name'); if (n) n.value = nm;
        askSave(); await new Promise(z => setTimeout(z, 700)); const m = document.getElementById('save-modal'); const b = m && [...m.querySelectorAll('button')].find(b => /💾 Save$|^Save$|Update existing/.test(b.innerText.trim())); if (b) b.click(); return b ? b.innerText.trim() : 'no save button'; }, nm).catch(e => 'err ' + e);
      EXPECT.push({ id: 'D1.' + p.key + '.est', what: p.name + ': estimate saved on his lead', key: 'estimates', f: x => (x.name || '').indexOf(nm) >= 0 || (J(x).indexOf(nm) >= 0 && !x._isDraft), path: PATH.est });
      return [p.key, r];
    });
    /* 2. the same job by two people (PM One + APM One, a note each); 3. the same lead by two people (PM Two + an admin) */
    const J1 = WORLD.jobs.find(j => j.pm === PMS[0].name && j.apm === APMS[0].name) || jobOf(PMS[0]);
    if (!J1.apm) note('D2n', 'no seeded job had both PM One and APM One; the APM writes to PM One\'s job anyway', J1.id);
    const L2 = leadOf(PMS[1]);
    const same = [
      CTX.pm1 && CTX.pm1.ev(([pid, t]) => { const p = (window._crm.projects || []).find(x => x.id === pid) || {}; return window._gcxPatchJob(pid, { notes: (p.notes || '') + '\n' + t }, 'multipm same job'); }, [J1.id, 'MPM same-job PM note ' + stamp]).catch(e => 'err ' + e),
      CTX.apm1 && CTX.apm1.ev(([pid, t]) => { const p = (window._crm.projects || []).find(x => x.id === pid) || {}; if (!p.id) return 'job not in the APM\'s CRM'; return window._gcxPatchJob(pid, { notes: (p.notes || '') + '\n' + t }, 'multipm same job'); }, [J1.id, 'MPM same-job APM note ' + stamp]).catch(e => 'err ' + e),
      CTX.pm2 && CTX.pm2.ev(([id, t]) => window._gcSendPm.note(id, t), [L2.id, 'MPM same-lead PM note ' + stamp]).catch(e => 'err ' + e),
      (CTX.adm2 || CTX.adm1) && (CTX.adm2 || CTX.adm1).ev(([id, t]) => window._gcSendPm.note(id, t), [L2.id, 'MPM same-lead admin note ' + stamp]).catch(e => 'err ' + e)
    ];
    if (CTX.pm1 && CTX.apm1) {
    EXPECT.push({ id: 'D2.pm', what: 'same job ' + J1.id + ': PM One\'s note', key: 'projects', f: x => x.id === J1.id && (x.notes || '').indexOf('MPM same-job PM note ' + stamp) >= 0, path: PATH.jobPatch });
    EXPECT.push({ id: 'D2.apm', what: 'same job ' + J1.id + ': APM One\'s note', key: 'projects', f: x => x.id === J1.id && (x.notes || '').indexOf('MPM same-job APM note ' + stamp) >= 0, path: PATH.jobPatch });
    }
    if (CTX.pm2 && (CTX.adm2 || CTX.adm1)) {
    EXPECT.push({ id: 'D3.pm', what: 'same lead ' + L2.id + ': PM Two\'s note', key: 'leads', f: x => x.id === L2.id && J(x).indexOf('MPM same-lead PM note ' + stamp) >= 0, path: PATH.leadNote });
    EXPECT.push({ id: 'D3.adm', what: 'same lead ' + L2.id + ': the admin\'s note', key: 'leads', f: x => x.id === L2.id && J(x).indexOf('MPM same-lead admin note ' + stamp) >= 0, path: PATH.leadNote });
    }
    /* 4. two people assign the same open lead at once (admin → PM Four, office → PM Five) */
    const LX = WORLD.leads.find(l => !l.pm);
    const race = [CTX.adm1 && CTX.adm1.ev(([id, to]) => window.GCLeadOriginUI.assign(id, to), [LX.id, PMS[3].name]).catch(e => 'err ' + e), CTX.office && CTX.office.ev(([id, to]) => window.GCLeadOriginUI.assign(id, to), [LX.id, PMS[4].name]).catch(e => 'err ' + e)];
    const t0 = Date.now();
    const res = await Promise.all([Promise.all(work), Promise.all(estWork), Promise.all(same), Promise.all(race)]);
    num('D0e', 'the estimators: ' + J(res[1]), '');
    num('D0', 'the simultaneous edits were made in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s', J(res).slice(0, 600));
    /* 5. an older copy: PM Three's phone goes offline, edits his job's note; meanwhile the admin changes the same job's status */
    const J3 = jobOf(PMS[2]);
    if (CTX.pm3 && CTX.adm1) {
      await CTX.pm3.ctx.setOffline(true);
      await CTX.pm3.ev(([pid, t]) => { const p = (window._crm.projects || []).find(x => x.id === pid) || {}; return window._gcxPatchJob(pid, { notes: (p.notes || '') + '\n' + t }, 'multipm offline'); }, [J3.id, 'MPM offline note ' + stamp]).catch(() => {});
      await sleep(1500);
      await CTX.adm1.ev(([pid]) => window._gcxPatchJob(pid, { status: 'on hold', contract: 77777 }, 'multipm admin while pm offline'), [J3.id]).catch(() => {});
      await (async () => { for (let i = 0; i < 60; i++) { if (cloudArr('projects').some(p => p.id === J3.id && Number(p.contract) === 77777)) return; await sleep(500); } })();
      await CTX.pm3.ctx.setOffline(false);
      await CTX.pm3.ev(() => { try { window.dispatchEvent(new Event('online')); } catch (e) {} });
      EXPECT.push({ id: 'D5.off', what: 'offline phone: PM Three\'s job note on ' + J3.id, key: 'projects', f: x => x.id === J3.id && (x.notes || '').indexOf('MPM offline note ' + stamp) >= 0, path: PATH.jobPatch });
      EXPECT.push({ id: 'D5.adm', what: 'the admin\'s status / contract change on ' + J3.id + ' while that phone was offline', key: 'projects', f: x => x.id === J3.id && Number(x.contract) === 77777 && x.status === 'on hold', path: PATH.jobPatch });
    }
    /* wait for the store to settle (polling), then reload every browser */
    const tW = Date.now(); let miss = EXPECT;
    while (Date.now() - tW < 120000) { miss = EXPECT.filter(e => !cloudArr(e.key).some(x => x && e.f(x))); if (!miss.length) break; await sleep(2000); }
    num('D6', 'the store had ' + (EXPECT.length - miss.length) + '/' + EXPECT.length + ' of the edits after ' + ((Date.now() - tW) / 1000).toFixed(0) + ' s', miss.map(e => e.id).join(', '));
    const tR = Date.now();
    await Promise.all(Object.values(CTX).map(async A => { try { await A.page().reload(); await waitFor(A, readyFn, 10, 240000); await staleCheck(A); } catch (e) {} }));
    num('D7', 'every browser reloaded in ' + ((Date.now() - tR) / 1000).toFixed(0) + ' s');
    await sleep(30000);   /* the reloaded CRMs pull, merge and push once more */
    for (const e of EXPECT) {
      const inStore = cloudArr(e.key).some(x => x && e.f(x));
      ok(e.id, inStore, 'not lost after everyone reloaded: ' + e.what, inStore ? '' : 'LOST — save path: ' + e.path);
    }
    /* every reloaded browser that should see the record has the edit too */
    const views = {};
    for (const p of SIGNED) { const A = CTX[p.key]; if (!A) continue; views[p.key] = { leads: await listIn(A, 'leads').catch(() => []), projects: await listIn(A, 'projects').catch(() => []) }; }
    const stale = [];
    for (const e of EXPECT.filter(e => e.key === 'leads' || e.key === 'projects')) {
      const id = (cloudArr(e.key).find(x => x && e.f(x)) || {}).id; if (!id) continue;
      for (const k of Object.keys(views)) { const rec0 = views[k][e.key].find(x => x && x.id === id); if (rec0 && !e.f(rec0)) stale.push(k + ' has an older ' + id + ' (' + e.id + ')'); }
    }
    ok('D8', stale.length === 0, 'after the reload no browser shows an older copy of an edited lead / job', stale.slice(0, 12).join('; '));
    /* the assignment race: one answer everywhere, and the trail says who */
    const lx = cloudArr('leads').find(l => l.id === LX.id) || {};
    const lxViews = Object.keys(views).map(k => (x => x.pm || x.estimator)(views[k].leads.find(l => l.id === LX.id) || {})).filter(Boolean);   /* on a bid the pick is the estimator */
    ok('D4', [PMS[3].name, PMS[4].name].includes(lx.pm || lx.estimator) && new Set(lxViews).size <= 1, 'two people assign the same lead at once: one PM in the store and on every screen', J({ store: lx.pm || lx.estimator, screens: [...new Set(lxViews)], trail: (lx.trail || []).filter(t => /assign/i.test(t.k || t.text || '')).map(t => t.text).slice(-3) }));
    const both = (lx.trail || []).filter(t => /Assigned to/.test(t.text || '')).length;
    if (both < 2) note('D4n', 'the losing assignment leaves no trace on the lead (the trail has ' + both + ' "Assigned to" line(s)) — whoever saved last wins silently', '');
    for (const p of SIGNED) { const A = CTX[p.key]; if (A && errsOf(A).length) note('D9.' + p.key, p.key + ': page errors during the team run', J(errsOf(A).slice(0, 3))); }
    const tot = await idleWrites(30000);
    num('D10', '12 CRMs, 30 s after the reload: ' + tot.n + ' uploads, ' + tot.kb, tot.by.join(' · '));
  }

  } catch (e) { rec('FAIL', 'X', 'a phase stopped: ' + String(e && e.stack || e).split('\n').slice(0, 2).join(' | '), ''); }
  try {
  /* ═══════════════ E. an Estimator becomes the Superintendent ═══════════════ */
  if (!SKIP.has('E') && CTX.adm1 && CTX.est2) {
    console.log('\nE · Estimator Two becomes the Superintendent');
    const E2 = ESTS[1], A1 = CTX.adm1, EA = CTX.est2;
    const before = await EA.ev(() => ({ nav: [...document.querySelectorAll('nav button, aside button, nav a, aside a')].filter(b => b.getClientRects().length).map(b => (b.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean), role: window._gcRoleOf ? window._gcRoleOf(window._gcMeNow) : '' }));
    await view(EA, 'dashboard'); await sleep(3000);
    const dashB = await EA.ev(() => (document.querySelector('#root main') || document.body).innerText.replace(/\s+/g, ' '));
    const held = () => ({ leads: cloudArr('leads').filter(l => l.pm === E2.name || l.estimator === E2.name).map(l => l.id), ests: cloudArr('estimates').filter(e => e.author === E2.name).map(e => e.id), jobs: cloudArr('projects').filter(j => j.estimator === E2.name).map(j => j.id) });
    const h0 = held();
    /* the admin changes the role the way ⚙ Admin → 👤 Employees → EDIT saves it (the people list) */
    const chg = await A1.ev(nm => { try { window._setUsers(p => (p || []).map(u => u && u.name === nm ? Object.assign({}, u, { role: 'Superintendent', title: 'Superintendent', updatedAt: new Date().toISOString() }) : u)); return true; } catch (e) { return 'err ' + e; } }, E2.name);
    const saved = await (async () => { for (let i = 0; i < 60; i++) { const u = cloudArr('users').find(u => u.name === E2.name); if (u && u.role === 'Superintendent') return true; await sleep(1000); } return false; })();
    ok('E1', chg === true && saved, 'the admin changes Estimator Two to Superintendent — saved', J({ chg, saved }));
    await sleep(20000);   /* any hand-over the CRM does by itself gets its turn (the admin's CRM is open) */
    const h1 = held();
    const toAdmin = { leads: cloudArr('leads').filter(l => h0.leads.includes(l.id) && (l.pm === ADM1.name || l.estimator === ADM1.name)).length, ests: cloudArr('estimates').filter(e => h0.ests.includes(e.id) && e.author === ADM1.name).length };
    num('E2', 'what Estimator Two held: ' + h0.leads.length + ' bids/leads, ' + h0.ests.length + ' estimates, ' + h0.jobs.length + ' jobs (as estimator); 20 s after the change still on him: ' + h1.leads.length + ' / ' + h1.ests.length + ' / ' + h1.jobs.length + '; moved to the admin-estimator: ' + toAdmin.leads + ' bids, ' + toAdmin.ests + ' estimates');
    ok('E3', h1.leads.length === 0 && h1.ests.length === 0, 'his open bids and estimates are handed to the remaining estimator (nothing left on a Superintendent)', J({ still: h1, toAdmin }));
    const tasks = cloudArr('gc_office_tasks').filter(t => J(t).indexOf(E2.name) >= 0);
    if (!tasks.length) note('E3n', 'no To-Do / notice tells anyone that ' + h0.leads.length + ' bids and ' + h0.ests.length + ' estimates still sit on a person who is no longer an estimator', '');
    await EA.page().reload(); await waitFor(EA, readyFn, 10, 240000); await staleCheck(EA); await kit(EA);
    await (async () => { for (let i = 0; i < 30; i++) { const r = await EA.ev(() => window._gcRoleOf ? window._gcRoleOf(window._gcMeNow) : '').catch(() => ''); if (/Superintendent/.test(r)) return; await sleep(1000); } })();
    const after = await EA.ev(() => ({ nav: [...document.querySelectorAll('nav button, aside button, nav a, aside a')].filter(b => b.getClientRects().length).map(b => (b.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean), role: window._gcRoleOf ? window._gcRoleOf(window._gcMeNow) : '', leads: (window._crm.leads || []).filter(l => /Mpm Est2 Bid/.test(l.name || '')).length }));
    await view(EA, 'dashboard'); await sleep(3000);
    const dashA = await EA.ev(() => (document.querySelector('#root main') || document.body).innerText.replace(/\s+/g, ' '));
    const gone = before.nav.filter(n => !after.nav.includes(n)), added = after.nav.filter(n => !before.nav.includes(n));
    num('E4', 'his menu after the change: role ' + after.role + '; tabs gone: ' + (gone.join(' | ') || 'none') + '; tabs added: ' + (added.join(' | ') || 'none'), 'before: ' + before.nav.join(' | '));
    ok('E5', /Superintendent/.test(after.role), 'the CRM treats him as the Superintendent after his next load', J(after.role));
    ok('E6', !/What I.m estimating/.test(dashA) && after.leads === 0, 'the estimator-only things are gone for him (📐 What I\'m estimating, his bids list)', J({ estDashBefore: /What I.m estimating/.test(dashB), estDashAfter: /What I.m estimating/.test(dashA), bidsStillInHisLeads: after.leads }));
    ok('E7', /Daily|Field|Crew|Super/i.test(after.nav.join(' ') + ' ' + dashA.slice(0, 2000)), 'he gets the Superintendent screens (daily log / field / crew)', 'nav: ' + after.nav.join(' | ') + ' · home: ' + dashA.slice(0, 200));
    await shot(EA, 'e_new_super_home.png');
  }

  } catch (e) { rec('FAIL', 'X', 'a phase stopped: ' + String(e && e.stack || e).split('\n').slice(0, 2).join(' | '), ''); }
  try {
  /* ═══════════════ F. the admin who is also the main estimator (40 open bids) ═══════════════ */
  if (!SKIP.has('F') && CTX.adm1) {
    console.log('\nF · the admin-estimator with ' + BIDS + ' open bids');
    const A1 = CTX.adm1;
    const t0 = Date.now(); await view(A1, 'dashboard');
    const dash = await waitFor(A1, () => { const t = (document.querySelector('#root main') || document.body).innerText; return /What I.m estimating/.test(t) ? t.replace(/\s+/g, ' ') : null; }, null, 30000);
    const tD = Date.now() - t0;
    const shownBids = dash ? (dash.match(/Mpm Bid \d+/g) || []).length : 0;
    num('F1', 'his home with ' + BIDS + ' open bids: "📐 What I\'m estimating" ' + (dash ? 'drawn in ' + tD + ' ms, ' + shownBids + ' bids named on it' : 'NOT shown within 30 s'));
    ok('F2', !!dash && tD < 10000, 'the admin-estimator\'s home shows "📐 What I\'m estimating" within 10 s', J({ tD, found: !!dash }));
    ok('F3', shownBids >= Math.min(BIDS, 10), 'his open bids are listed there (soonest due first)', J({ shownBids, head: dash ? (dash.match(/What I.m estimating.{0,400}/) || [''])[0] : '' }));
    const tl = await timeView(A1, 'leads', () => document.querySelectorAll('#gc-leads-hub tr.gcl-lr[data-gcl-id^="MB"], #gc-leads-hub .gcl-card[data-gcl-id^="MB"]').length >= 5);
    const td = Date.now(); await A1.ev(() => window._gcLeadsHub.open('MB0')); const dr = await waitFor(A1, () => !!document.querySelector('#gcl-drawer [data-d="startest"], #gcl-drawer [data-d="openest"]'), null, 20000); const tDr = Date.now() - td;
    num('F4', 'Leads with his bids: ' + tl.ms + ' ms; one bid\'s window: ' + tDr + ' ms');
    ok('F5', tl.ok && tl.ms < 10000 && dr && tDr < 5000, 'Leads (his bids) and a bid\'s window open fast (< 10 s, < 5 s)', J({ tl, tDr, dr: !!dr }));
    await shot(A1, 'f_admin_estimator.png');
    await A1.ev(() => window._gcLeadsHub.close && window._gcLeadsHub.close()).catch(() => {});
  }
} catch (e) { rec('FAIL', 'X', 'the run stopped: ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' | '), ''); }
finally { for (const c of OPEN.slice()) { try { await c.close(); } catch (e) {} } }

const n = k => ROWS.filter(r => r.kind === k).length;
console.log('\nMULTIPM ' + n('PASS') + ' pass, ' + n('FAIL') + ' fail, ' + n('NOTE') + ' notes, ' + n('NUM') + ' numbers · shots: ' + SHOTS);
process.exit(n('FAIL') ? 1 : 0);
