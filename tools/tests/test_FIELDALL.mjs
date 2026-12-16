// test_FIELDALL.mjs <build-dir> [role,role|all] — patch FIELDALL (owner 12/3: "Make sure all buttons on field view app work for everyone").
// Every button, chip, tile and link in GrayCo Field, for every staff role that can open it, on an installed iPhone (390x844, isMobile,
// hasTouch, navigator.standalone). Built on the FIELDTAPS crawler: for a role it visits the Field Home, each bottom-bar screen, a job
// page and every sheet / screen those open (one level down), lists the visible controls and taps each one with a finger. FAIL when:
//   • DEAD     — nothing happens in 5 s (no navigation, screen, sheet, toast, state / content change, file / camera / link request);
//   • THROWS   — a page error (uncaught) or a console error right after the tap;
//   • REFUSED  — the tap sent a request the server refuses for this role (403 / 401 / 42501 — the gate below copies the server's rules);
//   • DIALOG   — a blocking alert() / confirm() / prompt() (forbidden in the staff UI);
//   • COVERED  — a finger at its centre lands on something else (the bottom bar, an invisible layer), or it cannot be brought on screen;
//   • DEADLINK — a link to a page of the app that is not there, or window.open() of nothing (a black screen in the installed app).
// Roles (gc_staff row + Admin → Employees role, gated by role, never by name): owner (admin) · office · pm · super · est · crew (Crew
// Lead) · mkt (the Marketing Manager profile: gc_staff active=false, profile marketing) · acct (Bookkeeper) · dayrate (Laborer paid
// by the day, patch DAYRATE). The server's role rules, emulated offline:
//   gc_kv (docs/security-data.sql, timeclock-access.sql): admin-only keys (users_private, gc_tax_ids, backups …) and payroll keys
//   (timesheets, payrollRuns …) are refused to anyone not admin / payroll; another person's gc_timeclock_<email> too. The Marketing
//   Manager writes nothing in gc_kv (docs/marketing-role.sql). Functions: office-or-admin doors (_lib/staff-role.js isOfficeOrAdmin)
//   and admin-only doors answer 403 to other roles; the Marketing Manager gets 403 from every staff function.
// Out: a role × screen table on stdout, JSON in FA_OUT. Exit 1 on any FAIL.
// Usage: node test_FIELDALL.mjs <build> [owner,office,pm,super,est,crew,mkt,acct,dayrate|all]   (GC_HARNESS = harness_N.mjs)
//   FA_BUDGET seconds per role · FA_DEPTH 0|1 · FA_SHEETMAX controls per sheet · FA_THROTTLE CPU slow-down (default 1) · FA_ONLY screens regex
// Made-up data only; nothing leaves the machine (the offline harness); destructive controls (sign out, delete …) are not tapped.
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const build = process.argv[2];
if (!build) { console.error('usage: node test_FIELDALL.mjs <build> [role,role|all]'); process.exit(2); }
const ALLROLES = ['owner', 'office', 'pm', 'super', 'est', 'crew', 'mkt', 'acct', 'dayrate'];
const ROLES = (process.argv[3] || 'all') === 'all' ? ALLROLES : process.argv[3].split(',');
const MODES = ['fresh'];
const OUT = process.env.FA_OUT || '/dev/shm/fa_out';
fs.mkdirSync(OUT, { recursive: true });
const SKIPFAIL = null;
const DEPTH = +(process.env.FA_DEPTH || 1);
const SHEETMAX = +(process.env.FA_SHEETMAX || 40);
const BUDGET = +(process.env.FA_BUDGET || 1500);
const THROTTLE = +(process.env.FA_THROTTLE || 1);
const FINGER_MS = 120;
const ONLY = process.env.FA_ONLY ? new RegExp(process.env.FA_ONLY) : null;
const sleep = H.sleep;
/* the people: one per role; gc = the gc_staff row the sign-in reads, u = the Admin → Employees record */
const WHO = {
  owner: { jobs: 1, gc: { role: 'admin' }, u: { name: 'Demo Owner', role: 'Admin', payType: 'owner' } },
  office: { jobs: 1, gc: { role: 'office', payroll: true /* as office@ on the live gc_staff (docs/security-data.sql) */ }, u: { name: 'Office Demo', role: 'Office Manager' } },
  pm: { jobs: 1, gc: { role: 'staff' }, u: { name: 'Demo PM', role: 'Project Manager' } },
  super: { jobs: 1, gc: { role: 'staff' }, u: { name: 'Demo Super', role: 'Superintendent', payType: 'hourly' } },
  est: { jobs: 1, gc: { role: 'staff' }, u: { name: 'Demo Estimator', role: 'Estimator' } },
  crew: { jobs: 1, gc: { role: 'staff' }, u: { name: 'Demo Crew', role: 'Crew Lead', payType: 'hourly' } },
  mkt: { gc: { role: 'staff', active: false, profile: 'marketing', mkt_active: true }, u: null, mmName: 'Demo Marketer' },
  acct: { gc: { role: 'staff' }, u: { name: 'Demo Books', role: 'Bookkeeper' } },
  dayrate: { jobs: 1, gc: { role: 'staff' }, u: { name: 'Demo Dayrate', role: 'Laborer', payType: 'day_rate' } }
};
for (const k of ALLROLES) { const e = 'fa-' + k + '@grayco-cs.com';   /* made-up sign-ins on the company domain (the e-mail composer only sends as a company address) */ WHO[k].email = e; H.ACCOUNTS[e] = { id: 'u-fa' + k, name: (WHO[k].u || {}).name || WHO[k].mmName, role: WHO[k].gc.role }; }
const iso = d => new Date(Date.now() - d * 864e5).toISOString(), day = d => iso(d).slice(0, 10), T = new Date().toLocaleDateString('en-CA');
function seed(){
  H.resetCloud();
  H.cset('users', ALLROLES.filter(k => WHO[k].u).map((k, i) => Object.assign({ id: 'u' + i, active: true, email: WHO[k].email, phone: '901555010' + i }, WHO[k].u)));
  const P = (id, name, x) => Object.assign({ id, name, po: 'PO-' + id, client: 'Demo Client ' + id, address: id + ' Demo St, Memphis TN', pm: 'Demo PM', estimator: 'Demo Estimator', superintendent: 'Demo Super', super: 'Demo Super', crew: ['Demo Crew', 'Demo Dayrate'], status: 'active', type: 'Residential Reno', contract: 20000, contractSigned: true, createdAt: iso(9), updatedAt: iso(1) }, x || {});
  H.cset('projects', [P('P1', 'Demo Kitchen Job'), P('P2', 'Demo Roof Job', { pm: 'Demo Owner', status: 'on_hold' }), P('P3', 'Demo Deck Job', { status: 'approved', contractSigned: false })]);
  H.cset('leads', [{ id: 'L1', name: 'Demo bath lead', client: 'Demo Lead One', type: 'Residential Reno', stage: 'New Lead', phone: '9015550111', estimator: 'Demo Estimator', createdAt: iso(1), updatedAt: iso(1) },
    { id: 'L2', name: 'Demo siding lead', client: 'Demo Lead Two', type: 'Roofing', stage: 'Estimate Scheduled', phone: '9015550112', followUp: day(-3), estimator: 'Demo Estimator', createdAt: iso(5), updatedAt: iso(4) }]);
  H.cset('customers', [{ id: 'CU1', name: 'Demo Client P1', phone: '9015550113', email: 'client.p1@example.test' }]);
  H.cset('estimates', [{ id: 'E1', name: 'Demo Kitchen Job — estimate', status: 'Draft', pid: 'P1', lines: [], totalCost: 100, totalCharge: 150, createdAt: iso(3), updatedAt: iso(3) }]);
  H.cset('invs', [{ id: 'I1', type: 'client', pid: 'P1', client: 'Demo Client P1', invNum: '7001', amt: 5000, date: day(5), dueDate: day(-10), status: 'sent' }]);
  const crew = 'Demo Crew, Demo Dayrate, Demo Super';   /* a schedule item's crew is a line of names */
  H.cset('schedule', [{ id: 'S1', pid: 'P1', projectId: 'P1', date: T, start: T, end: T, title: 'Demo framing', crew, assignee: 'Demo Super', type: 'work', scope: 'company' },
    { id: 'S2', pid: 'P3', projectId: 'P3', date: T, start: T, end: T, title: 'Demo deck footings', crew, assignee: 'Demo PM', type: 'work', scope: 'company' }]);
  H.cset('gc_office_tasks', [{ id: 'T1', text: 'Demo call the inspector', done: false, createdAt: iso(1), assignee: 'Demo PM', pid: 'P1' }]);
  H.cset('timesheets', [{ id: 'TS1', employee: 'Demo Crew', date: T, hours: 8, pid: 'P1' }]);
  H.cset('subs', [{ id: 'SB1', name: 'Demo Sub Co', trade: 'Electrical', phone: '9015550120', email: 'sub@example.test', jobs: ['P1'] }]);
  const ap = (id, kind, pid, nm) => ({ id, kind, title: kind + ' — ' + nm, jobId: pid, jobName: nm, pm: 'Demo PM', channel: 'email', to: 'demo@example.test', subject: 'Demo', html: '<p>Hi</p>', text: 'Hi', attachments: [], steps: ['pm'], step: 'pm', approvals: [], status: 'waiting', createdAt: iso(1), updatedAt: iso(1), meta: {} });
  H.cset('gc_approval_queue', JSON.stringify([ap('AP1', 'thank_you', 'P1', 'Demo Kitchen Job')]));
  H.cset('gc_job_messages', JSON.stringify([{ id: 'M1', pid: 'P1', at: iso(0.1), text: 'Demo message', authorName: 'Demo PM', authorId: 'u2' }]));
}

/* ── the server's role rules (offline copies) ── */
const ADMIN_KEYS = ['users_private', 'user', 'candidates', 'gc_commission_structures', 'gc_margin_goals', 'gc_cash_anchor', 'gc_accounts_cfg', 'gc_accounts_ledger', 'gc_tax_ids'];
const PAY_KEYS = ['payrollRuns', 'payrollProfiles', 'payrollW4', 'payrollTaxPayments', 'payrollSettings', 'timesheets', 'gc_payroll_approvals', 'gc_employee_payments', 'gc_commission_paid', 'commissionSchedules'];
const ADMINW_KEYS = ['gc_ach_details', 'gc_overhead_manual', 'gc_checkrun_settings'];
function kvClass(k){ k = String(k || ''); if (/^users__/.test(k) || /^gc_dailybackup_/.test(k)) return 'admin'; const b = k.replace(/__(chunk\d+|manifest)$/, ''); if (ADMIN_KEYS.includes(b)) return 'admin'; if (PAY_KEYS.includes(b)) return 'payroll'; if (ADMINW_KEYS.includes(b)) return 'adminwrite'; return 'staff'; }
const isAdminR = k => k === 'owner';
const isOfficeR = k => k === 'owner' || k === 'office';
const isPayR = k => isAdminR(k) || !!(WHO[k] && WHO[k].gc && WHO[k].gc.payroll);   /* gc_can_payroll(): admin or gc_staff.payroll */
const tcKey = e => 'gc_timeclock_' + String(e).toLowerCase().replace(/[^a-z0-9]/g, '_');
function kvCanRead(rk, key){ if (rk === 'mkt') return ['gc_company_address', 'gc_epoch', 'gc_mkt_admin', 'gc_automation_pause', 'customers'].includes(key); const c = kvClass(key); if (c === 'admin') return isAdminR(rk); if (c === 'payroll') return isPayR(rk); if (/^gc_timeclock_/.test(key)) return isAdminR(rk) || key === tcKey(WHO[rk].email); return true; }
function kvCanWrite(rk, key){ if (rk === 'mkt') return false; const c = kvClass(key); if (c === 'payroll') return isPayR(rk); if (c !== 'staff' && c !== 'users') return isAdminR(rk); if (/^gc_timeclock_/.test(key)) return isAdminR(rk) || key === tcKey(WHO[rk].email); return true; }
/* the Netlify functions' role doors (read from netlify/functions/*.js at start: an office-or-admin / admin-only check before any work) */
const FN_DIR = path.join(path.resolve(build), 'netlify/functions');
const FN_DOOR = {};
try { for (const f of fs.readdirSync(FN_DIR)) { if (!/\.js$/.test(f)) continue; const src = fs.readFileSync(path.join(FN_DIR, f), 'utf8'); const n = f.replace(/\.js$/, '');
  FN_DOOR[n] = { office: /isOfficeOrAdmin\(|officeOrAdmin\(/.test(src), admin: /isAdmin\(/.test(src) }; } } catch (e) {}
const FN_GATE = {};
/* REAL server doors: each function the Field calls is run here (node, in this process) with the person's token against an
   in-memory copy of the database; only its answer's STATUS is used — a 401 / 403 is a refusal (the phone then gets that answer),
   anything else gets the harness's usual made-up answer, so the screens behave as in the other Field tests. Its writes are thrown
   away; every other host answers 404 (fetch is replaced; http / https requests throw) — nothing leaves the machine. FA_REALFN=0: off. */
const REALFN = process.env.FA_REALFN !== '0';
const FN_ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_SERVICE_ROLE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', URL: 'http://app.local', CRM_URL: 'http://app.local', SITE_ORIGIN: 'https://app.local' };   /* STAYSIGNEDIN (12/15): staykeep answers its own site only — the offline page's origin */
if (REALFN) {
  for (const k of Object.keys(process.env)) if (/KEY|TOKEN|SECRET|PASSWORD|_SID|BASE_URL|WEBHOOK/i.test(k) && !/^(NODE_PATH|TMPDIR)$/.test(k)) delete process.env[k];
  Object.assign(process.env, FN_ENV);
  for (const m of ['http', 'https', 'net', 'tls']) { try { const mod = await import('node:' + m); const block = () => { throw new Error('FIELDALL: no network from functions'); }; if (mod.default.request) { mod.default.request = block; mod.default.get = block; } if (mod.default.connect) mod.default.connect = block; } catch (e) {} }
  const res = (status, body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'content-range': '0-0/*' } });
  const dv = v => decodeURIComponent(String(v || ''));
  global.fetch = async (url, init) => {
    init = init || {}; let u; try { u = new URL(String(url && url.url || url)); } catch (e) { return res(404, {}); }
    const q = u.searchParams, m = String(init.method || 'GET').toUpperCase(); const hd = {}; try { new Headers(init.headers || {}).forEach((v, k) => { hd[k] = v; }); } catch (e) {}
    if (u.host !== 'sb.test') return res(404, { error: 'offline test' });
    if (u.pathname === '/auth/v1/user') { const t = String(hd.authorization || '').replace(/^Bearer\s+/i, ''); const mm = /^utok-(u-[a-z0-9]+)-\d+$/.exec(t); const e = mm && Object.keys(H.ACCOUNTS).find(x => H.ACCOUNTS[x].id === mm[1]); return e ? res(200, { id: 'auth-' + mm[1], email: e }) : res(401, {}); }
    if (u.pathname === '/rest/v1/gc_staff') { if (m !== 'GET') return res(201, []); const e = dv((q.get('email') || '').replace(/^eq\./, '')).toLowerCase();
      const rows = ALLROLES.map(k => Object.assign({ email: WHO[k].email, name: H.ACCOUNTS[WHO[k].email].name, active: true, profile: '', payroll: k === 'owner', mkt_active: false }, WHO[k].gc)).filter(x => !e || x.email === e); return res(200, rows); }
    if (u.pathname === '/rest/v1/gc_kv' || u.pathname === '/rest/v1/app_data') {
      if (m !== 'GET' && m !== 'HEAD') return res(m === 'POST' ? 201 : 200, []);   /* thrown away */
      const k = q.get('key') || ''; let rows = [...H.cloud.values()];
      if (k.startsWith('eq.')) rows = rows.filter(r => r.key === dv(k.slice(3)));
      else if (k.startsWith('in.')) { const l = dv(k.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')); rows = rows.filter(r => l.includes(r.key)); }
      else if (k.startsWith('like.')) { const rx = new RegExp('^' + dv(k.slice(5)).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[*%]/g, '.*') + '$'); rows = rows.filter(r => rx.test(r.key)); }
      const single = /vnd\.pgrst\.object/.test(hd.accept || ''); return res(200, single ? rows[0] || null : rows);
    }
    if (u.pathname.startsWith('/rest/v1/')) return m === 'GET' ? res(200, []) : res(m === 'POST' ? 201 : 200, []);
    if (u.pathname.startsWith('/storage/v1/')) return m === 'GET' ? res(404, { error: 'not found' }) : res(200, { Key: 'x' });
    return res(404, {});
  };
}
const FNMOD = {};
async function realDoor(name, rq){
  if (!REALFN || !/^[a-z0-9-]+$/.test(name)) return null;
  const f = path.join(FN_DIR, name + '.js'); if (!fs.existsSync(f)) return null;
  try {
    if (!FNMOD[name]) { const { createRequire } = await import('module'); FNMOD[name] = createRequire(import.meta.url)(f); }
    const h = FNMOD[name].handler; if (typeof h !== 'function') return null;
    const u = new URL(rq.url()), hd = rq.headers();
    const ev = { httpMethod: rq.method(), headers: hd, multiValueHeaders: {}, body: rq.postData() || null, isBase64Encoded: false, path: u.pathname, rawUrl: rq.url(), rawQuery: u.search.slice(1), queryStringParameters: Object.fromEntries(u.searchParams.entries()) };
    const out = await Promise.race([Promise.resolve().then(() => h(ev, { clientContext: {} })), new Promise(r => setTimeout(() => r({ statusCode: 0, body: 'timeout' }), 8000))]);
    return out && typeof out === 'object' ? { status: +out.statusCode || 200, body: String(out.body || '').slice(0, 300) } : null;
  } catch (e) { return { status: 0, body: 'threw: ' + String(e && e.message || e).slice(0, 120) }; }
}

/* ── the installed iPhone app, instrumented ── */
const INIT = `(() => {
  const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} };
  d(Navigator.prototype, 'userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1');
  d(Navigator.prototype, 'maxTouchPoints', 5); d(Navigator.prototype, 'standalone', true);
  const mm = window.matchMedia;
  window.matchMedia = function(q){ if (/display-mode:\\s*standalone/.test(q)) return { matches: true, media: q, onchange: null, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){}, dispatchEvent(){ return false; } }; if (/display-mode/.test(q)) return { matches: false, media: q, onchange: null, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){}, dispatchEvent(){ return false; } }; return mm.call(window, q); };
  const R = window.__ft = { rec: [], vis: 'visible', online: true, iosRule: true, lt: [] };
  /* patch NICKFREEZE: the main thread's long tasks (wall-clock time), collected by the test every 2 s */
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) R.lt.push({ at: Math.round(performance.timeOrigin + e.startTime), ms: Math.round(e.duration) }); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  const rec = (k, v) => R.rec.push({ k, v: String(v == null ? '' : v).slice(0, 120), at: Date.now() });
  Object.defineProperty(Document.prototype, 'visibilityState', { get: () => R.vis, configurable: true });
  Object.defineProperty(Document.prototype, 'hidden', { get: () => R.vis === 'hidden', configurable: true });
  Object.defineProperty(Navigator.prototype, 'onLine', { get: () => R.online, configurable: true });
  const wo = window.open; window.open = function(u){ rec(!u || /^about:blank/i.test(String(u)) ? 'open-blank' : 'open', u); try { return wo.apply(this, arguments); } catch (e) { return null; } };
  const ic = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function(){ if (this.type === 'file') { rec('file', this.accept || 'file'); return; } return ic.apply(this, arguments); };
  if (HTMLInputElement.prototype.showPicker) { const sp = HTMLInputElement.prototype.showPicker; HTMLInputElement.prototype.showPicker = function(){ rec('picker', this.type); try { return sp.apply(this, arguments); } catch (e) {} }; }
  try { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = c => { rec('media', JSON.stringify(c)); return Promise.reject(new DOMException('test', 'NotAllowedError')); }; } catch (e) {}
  try { navigator.share = x => { rec('share', JSON.stringify(x || {})); return Promise.resolve(); }; navigator.canShare = () => true; } catch (e) {}
  try { const g = navigator.geolocation; if (g) { g.getCurrentPosition = (ok, bad) => { rec('geo', ''); bad && bad({ code: 1, message: 'test' }); }; g.watchPosition = (ok, bad) => { rec('geo', ''); return 1; }; } } catch (e) {}
  const SR = function(){ this.start = () => rec('speech', ''); this.stop = () => {}; this.abort = () => {}; this.addEventListener = () => {}; }; window.webkitSpeechRecognition = window.SpeechRecognition = SR;
  try { const cw = navigator.clipboard && navigator.clipboard.writeText; if (cw) navigator.clipboard.writeText = t => { rec('clip', t); return Promise.resolve(); }; } catch (e) {}
  const ac = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function(){ if (this.download || /^blob:|^data:/.test(this.href)) { rec('download', this.download || this.href.slice(0, 30)); return; } return ac.apply(this, arguments); };
  /* a link that leaves the app (tel:, sms:, mailto:, another site, a new tab): note it, stay */
  document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href]'); if (!a) return; const h = a.getAttribute('href') || ''; if (/^#/.test(h) || /^javascript:/i.test(h)) return;
    if (/^(tel|sms|mailto|maps|geo):/i.test(h) || a.target === '_blank' || a.download || (/^https?:/i.test(a.href) && new URL(a.href).host !== location.host)) { rec('link', a.href); e.preventDefault(); } }, true);
  const la = Location.prototype.assign; try { Location.prototype.assign = function(u){ if (/^(tel|sms|mailto):/i.test(u)) { rec('link', u); return; } return la.call(this, u); }; } catch (e) {}
  window.addEventListener('error', e => rec('error', e.message));
  /* iPhone Safari: a tap only becomes a click on something that looks tappable — a real control, cursor:pointer, or an element
     (not the document / body) with a mouse / touch listener of its own. A listener on the document alone does not count. */
  const ael = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function(t, f, o){ try { if (this && this.nodeType === 1 && this !== document.body && this !== document.documentElement && /^(click|mousedown|mouseup|touchstart|touchend|pointerdown|pointerup)$/.test(t)) this.__ftTap = 1; } catch (e) {} return ael.call(this, t, f, o); };
  R.drops = [];
  window.addEventListener('click', e => { if (!R.iosRule || !e.isTrusted) return; let q = e.target;
    while (q && q.nodeType === 1 && q !== document.body && q !== document.documentElement) { if (/^(A|BUTTON|INPUT|SELECT|TEXTAREA|LABEL|OPTION|SUMMARY|VIDEO|AUDIO|IFRAME)$/.test(q.tagName) || q.isContentEditable || q.__ftTap || typeof q.onclick === 'function' || q.hasAttribute('onclick') || getComputedStyle(q).cursor === 'pointer') return; q = q.parentElement; }
    R.drops.push({ at: Date.now(), t: (e.target && e.target.tagName) + '.' + (e.target && e.target.className) }); e.stopImmediatePropagation(); e.preventDefault(); }, true);
})()`;

/* ── in-page helpers (string so they can be installed again after a reload) ── */
const PAGE = `(() => {
  const F = window.__ftp = {};
  const vis = e => { if (!e || !e.getBoundingClientRect) return false; const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && +cs.opacity > 0.05 && cs.display !== 'none'; };
  F.vis = vis;
  const NOISE = /toast|Toast|gc-fh-sync|gc-sync-status|gc-save-note|gc-unsent-note|gcautai-pill|_gcAlertBanner|gc-ft-noise|^_v$/;
  /* the body child (layer) an element lives in */
  F.layerOf = el => { let e = el; while (e && e.parentElement && e.parentElement !== document.body) e = e.parentElement; return e && e.parentElement === document.body ? e : null; };
  F.lname = e => !e ? '' : (e.id ? '#' + e.id : (e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '')));
  /* the layers over the page: visible fixed / absolute body children (toasts and the sync pill are noise) */
  F.layers = () => [...document.body.children].filter(e => vis(e) && /fixed|absolute|sticky/.test(getComputedStyle(e).position) && !NOISE.test(e.id + ' ' + e.className)).map(F.lname);
  /* the screen on top: what is under the middle of the phone */
  F.top = () => { for (const y of [300, 450, 200, 600]) { const h = document.elementFromPoint(195, y); const L = F.layerOf(h); if (L && !/gc-fh-tabs|toast/.test(L.id + L.className)) return L; } return null; };
  const norm = t => String(t || '').replace(/\\s+/g, ' ').trim();
  const hash = t => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return h; };
  F.text = L => { if (!L) return ''; let t = L.innerText || ''; document.querySelectorAll('#gc-fh-sync,[id*=toast],#gc-save-note,#gc-unsent-note,.gc-ft-noise').forEach(n => { const x = n.innerText; if (x && L.contains(n)) t = t.split(x).join(''); }); return norm(t).replace(/\\d+/g, '#').replace(/\\b(am|pm)\\b/gi, ''); };
  F.toast = () => [...document.querySelectorAll('[id*=toast],[class*=toast],[class*=Toast]')].filter(vis).map(e => norm(e.innerText).slice(0, 80)).filter(Boolean).join(' / ');
  F.fp = key => { const L = F.top(); const c = key ? F.find(key) : null; const ae = document.activeElement;
    return { href: location.href, hl: history.length, layers: F.layers().join(','), top: F.lname(L), th: hash(F.text(L)), tlen: F.text(L).length,
      ae: ae && ae !== document.body ? F.lname(ae) + ':' + (ae.tagName) + (/^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName) ? ' ' + F.key(ae).slice(0, 60) : '') : '',   /* two inputs of one form tell apart */ rec: window.__ft.rec.length, toast: F.toast(),
      cst: c ? [...c.attributes].filter(a => !/^style$/.test(a.name)).map(a => a.name + '=' + a.value).join('&') + '|' + (c.checked ? 1 : 0) + '|' + hash(norm(c.innerText)) : '',
      sy: L ? L.scrollTop : 0 }; };
  const SEL = 'button,a[href],[role=button],[onclick],input:not([type=hidden]),select,textarea,label[for],[data-fa],[data-pmf-a],[data-ra-a],[data-t],[tabindex]:not([tabindex="-1"]),[data-a],[data-act],[data-action],[data-go],[data-open],[data-fp],[data-jd],[data-fn]';
  const isCtl = e => e.matches(SEL) || (getComputedStyle(e).cursor === 'pointer' && !(e.parentElement && getComputedStyle(e.parentElement).cursor === 'pointer') && e.children.length < 40);
  const label = e => norm(e.getAttribute('aria-label') || e.innerText || e.value || e.placeholder || e.title || e.getAttribute('alt') || e.name || e.id || '').slice(0, 44);
  const dattr = e => [...e.attributes].filter(a => /^data-(?!pid$|id$|job$|k$|key$|i$|idx$|gc-keep|gcnav)/.test(a.name) || a.name === 'id').map(a => a.name + '=' + a.value.replace(/[0-9a-f]{8,}|\\d{3,}/gi, '#')).join(',');
  F.key = e => (e.tagName + '|' + dattr(e) + '|' + label(e).replace(/\\d+/g, '#'));
  /* the controls of a layer (and the bottom bar when asked) */
  /* iPhone: a tap on a plain <div>/<span> whose click is handled by a listener on the document never fires a click
     (iOS only sends clicks to elements that look tappable: cursor:pointer, an onclick of their own, or a real control) */
  F.iosDead = () => {
    const L = F.top(); if (!L) return [];
    const A = '[data-fa],[data-pmf-a],[data-ra-a],[data-a],[data-act],[data-action],[data-go],[data-open],[data-fp],[data-d],[data-x],[data-t],[data-tab],[data-nav],[data-view],[data-pick],[data-jd],[data-fn]';
    const out = [];
    [L, document.getElementById('gc-fh-tabs')].filter(Boolean).forEach(R => R.querySelectorAll(A).forEach(e => {
      if (/^(BUTTON|A|INPUT|SELECT|TEXTAREA|LABEL|OPTION|FORM|SECTION|svg)$/i.test(e.tagName) || !vis(e) || e.closest('button,a,label')) return;
      if (getComputedStyle(e).cursor === 'pointer') return;
      let q = e, own = false; while (q && q !== document.body) { if (typeof q.onclick === 'function' || q.hasAttribute('onclick')) { own = true; break; } q = q.parentElement; }
      if (own) return;
      if (!e.innerText || !norm(e.innerText)) return;
      out.push(F.key(e) + ' "' + label(e) + '"');
    }));
    return out.slice(0, 20);
  };
  F.list = (tabs) => {
    const L = F.top(); const roots = [L].concat(tabs ? [document.getElementById('gc-fh-tabs')] : []).filter(Boolean);
    const out = [], seen = {};
    roots.forEach(R => R.querySelectorAll('*').forEach(e => {
      if (!isCtl(e) || !vis(e) || e.disabled || e.closest('[aria-hidden=true]')) return;
      if (e.matches('label') && e.querySelector('input,select,textarea')) return;
      const k = F.key(e); seen[k] = (seen[k] || 0) + 1; if (seen[k] > 1) return;   /* the same control twice (list rows): the first one */
      out.push({ key: k, label: label(e), tag: e.tagName.toLowerCase(), type: e.type || '' });
    }));
    return out;
  };
  F.find = key => { const L = F.top(); const roots = [L, document.getElementById('gc-fh-tabs')].filter(Boolean); for (const R of roots) for (const e of R.querySelectorAll('*')) if (vis(e) && !e.disabled && isCtl(e) && F.key(e) === key) return e; return null; };
  /* bring it to the middle; then: who gets a tap at its centre? */
  F.aim = key => { const e = F.find(key); if (!e) return null; try { if (!e.closest('#gc-fh-tabs')) e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); } catch (x) {} const r = e.getBoundingClientRect();
    const x = Math.max(1, Math.min(innerWidth - 2, r.left + r.width / 2)), y = Math.max(1, Math.min(innerHeight - 2, r.top + r.height / 2)); const h = document.elementFromPoint(x, y);
    const ok = !!h && (h === e || e.contains(h) || h.contains(e) && h.tagName === 'LABEL');
    /* covered by a visible prompt (a dialog with words in it, in the same screen) vs an invisible layer */
    let prompt = false; if (!ok && h) { let q = h; while (q && q !== document.body) { const cs = getComputedStyle(q); if (/fixed|absolute/.test(cs.position) && norm(q.innerText).length > 12 && !q.contains(e)) { prompt = !/toast|snack|pill|note/i.test(q.id + ' ' + q.className); break; } q = q.parentElement; } }
    const sel = /(^|\\s)(on|active|sel|selected|cur|current|is-on)(\\s|$)/.test(typeof e.className === 'string' ? e.className : '') || e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-selected') === 'true' || e.getAttribute('aria-current') === 'page' || e === document.activeElement;
    return { x, y, ok, hit: h ? F.lname(F.layerOf(h)) + ' > ' + h.tagName.toLowerCase() + (h.id ? '#' + h.id : '') + (typeof h.className === 'string' && h.className ? '.' + h.className.trim().split(/\\s+/)[0] : '') + ' "' + norm(h.innerText).slice(0, 30) + '"' : 'nothing', w: r.width, h: r.height, onscreen: r.bottom > 0 && r.top < innerHeight, prompt, sel }; };
})()`;

const DESTRUCT = /sign ?out|log ?out|delete|remove|🗑|reset|wipe|erase|archive|deactivat|clear all|forget/i;
const LEAVES = /^🖥|desk view|\bDesk\b|full crm|☰ ?full|view as/i;    /* go to the desk: tested, then the Field is reopened */

async function runOne(roleK, mode){
  const T00 = Date.now();
  seed();
  const who = WHO[roleK];
  const A = await H.computer('FA-' + roleK, { build, mobile: true, init: [INIT, PAGE] });   /* the helpers come back after any reload */
  A.acceptConfirm = false;           /* a blocking confirm() is a FAIL here; it is answered No */
  const pg = A.page();
  const SRV = [], FNS = [], CERR = [];   /* server refusals · function calls · console errors (each with the time) */
  let net = { drop: false, stall: false, held: 0 };
  const J = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
  const refuse = (r, what, code) => { SRV.push({ at: Date.now(), what }); return r.fulfill({ status: code || 403, headers: J, body: JSON.stringify({ code: '42501', message: 'new row violates row-level security policy (test: ' + what + ')', error: 'Not allowed for this role' }) }); };
  const dec = v => decodeURIComponent(String(v || ''));
  const likeRx = p => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[*%]/g, '.*') + '$');
  /* the network as FIELDTAPS has it (first registered = asked last) */
  await A.ctx.route(u => { try { const x = new URL(u); return x.host === H.SBH || /\.netlify\/functions/.test(x.pathname); } catch (e) { return false; } }, async r => {
    if (net.drop) return r.abort('internetdisconnected');
    if (net.stall) { net.held++; await new Promise(res => setTimeout(res, 40000)); return r.abort('timedout').catch(() => {}); }
    return r.fallback();
  });
  /* the server's role rules (asked first) */
  await A.ctx.route(u => { try { const x = new URL(u); return (x.host === H.SBH && /^\/rest\/v1\/(gc_staff|gc_kv)$/.test(x.pathname)) || /^\/\.netlify\/functions\//.test(x.pathname); } catch (e) { return false; } }, async r => {
    const rq = r.request(), u = new URL(rq.url()), m = rq.method();
    if (m === 'OPTIONS') return r.fallback();
    if (/^\/\.netlify\/functions\//.test(u.pathname)) {
      const name = u.pathname.split('/')[3] || ''; let act = ''; try { const b = JSON.parse(rq.postData() || '{}'); act = b.action || b.op || b.mode || ''; } catch (e) {} act = act || u.searchParams.get('action') || u.searchParams.get('op') || '';
      const door = FN_DOOR[name] || {}; const f = { at: Date.now(), name, act: String(act).slice(0, 30), method: m };
      FNS.push(f);
      const rd = await realDoor(name, rq);
      if (rd) { f.real = rd.status; if (rd.status === 401 || rd.status === 403) { f.refused = 1; let er = ''; try { const b = JSON.parse(rd.body); er = b.error || b.message || ''; } catch (e) { er = rd.body; }
        SRV.push({ at: Date.now(), what: name + (act ? ' ' + act : '') + ' → ' + rd.status + ' "' + String(er).slice(0, 90) + '"' }); return r.fulfill({ status: rd.status, headers: J, body: rd.body || '{}' }); } }
      /* answers the generic { ok: true } stub would get wrong: the real shape (nothing live is read) */
      try { const b = JSON.parse(rq.postData() || '{}');
        if (name === 'portal' && b.action === 'news' && b.op === 'status') { const st = {}; (Array.isArray(b.emails) ? b.emails : []).forEach(e => { st[String(e).toLowerCase()] = { subscribed: true }; }); return r.fulfill({ status: 200, headers: J, body: JSON.stringify({ ok: true, status: st }) }); }
      } catch (e) {}
      return r.fallback();
    }
    const table = u.pathname.slice(9), q = u.searchParams;
    if (table === 'gc_staff') {
      if (m !== 'GET') return r.fallback();
      const all = ALLROLES.map(k => Object.assign({ email: WHO[k].email, name: H.ACCOUNTS[WHO[k].email].name, active: true, profile: '', payroll: k === 'owner', mkt_active: false }, WHO[k].gc));
      const e = dec((q.get('email') || '').replace(/^eq\./, '')).toLowerCase();
      let rows = roleK === 'mkt' ? all.filter(x => x.email === WHO.mkt.email) : all;   /* docs/marketing-role.sql: his own row only */
      if (e) rows = rows.filter(x => x.email === e);
      const single = /vnd\.pgrst\.object/.test(rq.headers().accept || '');
      return r.fulfill({ status: 200, headers: J, body: JSON.stringify(single ? rows[0] || null : rows) });
    }
    /* gc_kv */
    if (m === 'POST' || m === 'PATCH' || m === 'PUT') {
      let b = null; try { b = JSON.parse(rq.postData() || 'null'); } catch (e) {}
      const keys = (Array.isArray(b) ? b : [b]).map(x => (x && x.key) || dec((q.get('key') || '').slice(3))).filter(Boolean);
      const bad = keys.filter(k => !kvCanWrite(roleK, k));
      if (bad.length) return refuse(r, 'gc_kv write ' + bad.slice(0, 3).join(',') + ' refused for ' + roleK);
      return r.fallback();
    }
    if (m === 'DELETE') { const k = dec((q.get('key') || '').replace(/^eq\./, '')); if (k && (roleK === 'mkt' || (kvClass(k) !== 'staff' && !isAdminR(roleK)))) return refuse(r, 'gc_kv delete ' + k); return r.fallback(); }
    if (m === 'GET' || m === 'HEAD') {
      if (roleK === 'owner') return r.fallback();
      /* row-level security: the rows this role may not read are not there */
      let rows = [...H.cloud.values()].filter(x => kvCanRead(roleK, x.key));
      for (const [k, v0] of q.entries()) { if (['select', 'order', 'limit', 'on_conflict', 'offset', 'columns'].includes(k)) continue; const v = String(v0);
        if (v.startsWith('eq.')) rows = rows.filter(x => String(x[k] == null ? '' : x[k]) === dec(v.slice(3)));
        else if (v.startsWith('neq.')) rows = rows.filter(x => String(x[k] == null ? '' : x[k]) !== dec(v.slice(4)));
        else if (v.startsWith('in.')) { const l = dec(v.slice(3)).replace(/^\(|\)$/g, '').split(',').map(z => z.replace(/^"|"$/g, '')); rows = rows.filter(x => l.includes(String(x[k]))); }
        else if (v.startsWith('like.')) { const rx = likeRx(dec(v.slice(5))); rows = rows.filter(x => rx.test(String(x[k] || ''))); }
        else if (v.startsWith('ilike.')) { const rx = new RegExp(likeRx(dec(v.slice(6))).source, 'i'); rows = rows.filter(x => rx.test(String(x[k] || ''))); }
        else if (v.startsWith('gt.')) rows = rows.filter(x => String(x[k] || '') > dec(v.slice(3)));
        else if (v.startsWith('gte.')) rows = rows.filter(x => String(x[k] || '') >= dec(v.slice(4)));
        else if (v.startsWith('lt.')) rows = rows.filter(x => String(x[k] || '') < dec(v.slice(3))); }
      const sel = q.get('select'); if (sel && sel !== '*') { const cols = sel.split(',').map(z => z.trim()); rows = rows.map(x => { const o = {}; cols.forEach(c => { o[c] = x[c]; }); return o; }); }
      const single = /vnd\.pgrst\.object/.test(rq.headers().accept || '');
      const bd = single ? rows[0] || null : rows;
      return r.fulfill({ status: 200, headers: Object.assign({ 'content-range': '0-' + Math.max(0, rows.length - 1) + '/*' }, J), body: JSON.stringify(bd) });
    }
    return r.fallback();
  });
  pg.on('console', msg => { try { if (msg.type() !== 'error') return; const t = msg.text(); if (/Failed to load resource|net::ERR_|favicon/i.test(t)) return; if (/^Blocked script execution in 'about:srcdoc'/.test(t)) return;   /* the test's own init script knocking on a sandboxed e-mail preview (sandbox="" is meant) */ CERR.push({ at: Date.now(), text: t.slice(0, 200) }); } catch (e) {} });
  const cdp = await A.ctx.newCDPSession(pg);
  const throttle = async () => { if (THROTTLE > 1) try { await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE }); } catch (e) {} };
  /* patch NICKFREEZE: long tasks while the crawl runs (each one is put on the step that was being tested) */
  const LTS = []; let ltBusy = false;
  const ltTake = async () => { if (ltBusy) return; ltBusy = true; try { const l = await pg.evaluate(() => { const R = window.__ft; if (!R || !R.lt) return []; const x = R.lt; R.lt = []; return x; }); LTS.push(...l); } catch (e) {} ltBusy = false; };
  const ltIv = setInterval(ltTake, 2000);
  /* a finger: down, ~120 ms, up (a real tap is not instant — a screen redrawn in between loses the tap, as on a phone) */
  const finger = async (x, y) => {
    try { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, radiusX: 6, radiusY: 6, force: 1, id: 1 }] }); await sleep(FINGER_MS);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } catch (e) { await pg.touchscreen.tap(x, y); }
  };
  const popups = []; A.ctx.on('page', p => { if (p !== pg) popups.push(p); });
  let chooser = 0; pg.on('filechooser', () => { chooser++; });
  const ev = (f, a) => pg.evaluate(f, a);
  const helpers = () => pg.evaluate(PAGE);
  const rows = [], screensSeen = new Set();
  const red = t => String(t == null ? '' : t).replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '<e-mail>').replace(/\(?\b\d{3}\)?[-. ]?\d{3}[-. ]?\d{4}\b/g, '<phone>');   /* never print e-mails or phone numbers */
  const log = (screen, control, result, why, fns) => { screen = red(screen); control = red(control); why = red(why); rows.push({ role: roleK, mode, screen, control, result, why, fns: fns || [], at: Date.now() }); console.log(`  ${((Date.now() - T00) / 1000).toFixed(0)}s ${result === 'OK' ? '✓' : result === 'SKIP' ? '·' : result === 'NOTE' ? '!' : '✗'} [${roleK}/${mode}] ${screen} · ${control} · ${result} · ${why}`); };
  const boot = { ok: false };
  try {
    await throttle();
    const signed = await H.signIn(A, who.email, 60000);
    console.log('  signed in ' + ((Date.now() - T00) / 1000).toFixed(0) + 's');
    await throttle();
    if (mode === 'net') {
      /* the network drops while the app loads, and comes back 6 s later */
      net.stall = true;
      await pg.reload({ waitUntil: 'domcontentloaded', timeout: 120000 }).catch(() => {});
      await throttle();
      await ev(() => { window.__ft.online = false; window.dispatchEvent(new Event('offline')); }).catch(() => {});
      await sleep(6000);
      net.stall = false;
      await ev(() => { window.__ft.online = true; window.dispatchEvent(new Event('online')); }).catch(() => {});
    }
    boot.ok = !!(await H.waitFor(A, () => !!document.querySelector('#_gcJobPick.gc-fh') && !!document.querySelector('#gc-fh-tabs [data-t]'), null, 90000));
    if (!boot.ok) { log('(start)', 'GrayCo Field opens', 'FAIL', 'no Field Home after sign-in (signed=' + signed + ')'); throw new Error('no field'); }
    await helpers();
    /* the data: how long after the start (net: after the network came back) until the jobs are on the phone */
    if (!who.jobs) log('(start)', 'the jobs on Home', 'OK', 'none expected: this role is on no job (' + (roleK === 'mkt' ? 'the Marketing Manager reads no jobs' : 'not the PM, super, estimator or crew of any') + ')');
    else { const t0 = Date.now(); const got = await H.waitFor(A, () => ((window._crm || {}).projects || []).length > 0 && !!document.querySelector('#_gcJobPick [data-fa="open"],#_gcJobPick [data-pmf-a="item"],#_gcJobPick .fh-job'), null, 90000); const sec = (Date.now() - t0) / 1000;
      log('(start)', mode === 'net' ? 'the jobs on Home after the network came back' : 'the jobs on Home', got && sec <= 10 ? 'OK' : 'FAIL', got ? 'there after ' + sec.toFixed(1) + ' s' + (sec > 10 ? ' — until then Home is empty and Update job / Clock in say "No open job"' : '') : 'still empty after 90 s'); }
    await sleep(4000);
    /* the start-up toasts go away first */
    await ev(() => document.querySelectorAll('[id*=toast]').forEach(t => { t.style.display = 'none'; }));
    const homeLayers = await ev(() => window.__ftp.layers());
    /* what went wrong while the Field opened, before any tap */
    if (SRV.length) log('(start)', 'opening the Field', 'FAIL', 'REFUSED by the server: ' + [...new Set(SRV.map(x => x.what))].slice(0, 4).join(' / '));
    if (CERR.length) log('(start)', 'opening the Field', 'FAIL', 'console error: ' + CERR[0].text.slice(0, 160));
    if (A.errs.length) log('(start)', 'opening the Field', 'FAIL', 'page error: ' + A.errs[0].slice(0, 160));
    if (A.dialogs.length) log('(start)', 'opening the Field', 'FAIL', 'DIALOG: a blocking ' + A.dialogs[0].type + '()');
    const resume = async () => {
      net.stall = true; setTimeout(() => { net.stall = false; }, 7500);
      await ev(async () => { const R = window.__ft; R.vis = 'hidden'; document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); window.dispatchEvent(new Event('blur'));
        await new Promise(r => setTimeout(r, 1500)); R.vis = 'visible'; document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); window.dispatchEvent(new Event('focus')); });
      await sleep(1200);
    };
    /* back to the Field Home the way a person would: the Home tab; anything left over is noted, then cleared */
    const goHome = async (why) => {
      await pg.keyboard.press('Escape').catch(() => {});
      /* the Home tab when a finger can reach it; else the screen's own ✕ / ‹ Back / Close / Done (up to 3 deep) */
      let st = 'err';
      for (let i = 0; i < 4; i++) {
        st = await ev(() => { const F = window.__ftp; if (!F) return 'nohelpers'; const t = document.querySelector('#gc-fh-tabs [data-t="home"]');
          let cov = t ? (F.vis(t) ? '' : 'the bottom bar is hidden') : 'no Home tab';
          if (t && F.vis(t)) { const r = t.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (h && t.contains(h)) return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; cov = 'the Home tab is under ' + F.lname(F.layerOf(h)) + ' > ' + (h ? h.tagName.toLowerCase() + (h.id ? '#' + h.id : '') + (typeof h.className === 'string' && h.className ? '.' + h.className.trim().split(/\s+/)[0] : '') : '?'); }
          window.__ftCov = cov;
          const L = F.top(); if (!L || L.id === '_gcJobPick') return 'home';
          const B = [...L.querySelectorAll('button,a,[role=button]')].filter(F.vis), lab = b => (b.getAttribute('aria-label') || b.innerText || '').trim();
          const c = B.find(b => /^(✕|×|✖)$/.test((b.innerText || '').trim()) || /^close$/i.test(b.getAttribute('aria-label') || '') || b.matches('[data-d="x"],[data-x="close"],[data-x=""],[data-close]'))
            || B.find(b => /^(✕|×|✖|‹|←)/.test(lab(b)) || /^(back|close|done|cancel)$/i.test(lab(b)))
            || B.find(b => /^(back|close)\b/i.test(lab(b)) && lab(b).length < 16);
          const hb = document.getElementById('_gcAppBack');   /* a desk page in the Field: its header's ‹ */
          const cc = c || (hb && F.vis(hb) ? hb : null);
          if (cc) { cc.click(); return 'closed'; } return 'stuck'; }).catch(() => 'err');
        if (st && st.x) { await finger(st.x, st.y); st = 'tab'; break; }   /* a finger on the Home tab */
        if (st !== 'closed') break; await sleep(400);
      }
      if (st === 'nohelpers') { await helpers(); st = 'ok'; }
      await sleep(500);
      let s = await ev(() => ({ top: window.__ftp.lname(window.__ftp.top()), layers: window.__ftp.layers(), field: document.documentElement.classList.contains('_fieldmode'), pick: !!document.querySelector('#_gcJobPick.gc-fh') })).catch(() => null);
      const extra = s ? s.layers.filter(l => !homeLayers.includes(l) && l !== '#gcn-card') : [];   /* #gcn-card: the 📋 New To-Do / 👉 nudge notice (✓ Got it) is meant to stay over the Home */
      if (s && s.top === '#_gcJobPick' && !extra.length) { await settle(true); return { ok: true }; }
      /* is any of what was left over actually on top of part of the Home (a finger would hit it)? */
      const over = s && extra.length ? await ev(ex => { const F = window.__ftp, hits = new Set(); for (let y = 30; y < innerHeight - 90; y += 60) for (let x = 20; x < innerWidth; x += 70) { const h = document.elementFromPoint(x, y); const L = F.lname(F.layerOf(h)); if (ex.includes(L)) hits.add(L); } return [...hits]; }, extra).catch(() => []) : [];
      const cov = await ev(() => window.__ftCov || '').catch(() => '');
      const left = s ? { top: s.top, extra, how: st, over, cov } : null;
      /* clear: close what is open, reopen the Field Home */
      await ev((home) => { const T = window.__ftp.top(); document.querySelectorAll('body > *').forEach(e => { const n = window.__ftp.lname(e); if (window.__ftp.vis(e) && (e === T || /fixed|absolute/.test(getComputedStyle(e).position)) && !home.includes(n) && !/toast|gc-fh-sync|_gcJobPick|gc-fh-tabs|^#root$/.test(n)) e.remove(); });
        try { if (!document.documentElement.classList.contains('_fieldmode') && window._gcSetFieldMode) window._gcSetFieldMode(true); } catch (e) {} try { window._gcField && window._gcField.open(); } catch (e) {} }, homeLayers).catch(() => {});
      await sleep(800);
      s = await ev(() => ({ top: window.__ftp.lname(window.__ftp.top()) })).catch(() => null);
      if (s && s.top === '#_gcJobPick') await settle(true);
      if (!s || s.top !== '#_gcJobPick') {
        await pg.reload({ waitUntil: 'domcontentloaded' }).catch(() => {}); await throttle();
        await H.waitFor(A, () => !!document.querySelector('#_gcJobPick.gc-fh'), null, 60000); await helpers(); await sleep(1500);
        await ev(() => document.querySelectorAll('[id*=toast]').forEach(t => { t.style.display = 'none'; })).catch(() => {});
        return { ok: false, left, reloaded: true };
      }
      return { ok: false, left };
    };
    const tapKey = async (key) => {
      const aim = await ev(k => window.__ftp.aim(k), key).catch(() => null);
      if (!aim) return null;
      await sleep(150);
      const aim2 = await ev(k => window.__ftp.aim(k), key).catch(() => null) || aim;   /* after the scroll settled */
      await finger(aim2.x, aim2.y);
      return aim2;
    };
    /* tap one control on a screen and see what happens */
    const tryControl = async (screen, c) => {
      const errs0 = A.errs.length, dlg0 = A.dialogs.length, ch0 = chooser, pop0 = popups.length, srv0 = SRV.length, fn0 = FNS.length, ce0 = CERR.length;
      const before = await ev(k => window.__ftp.fp(k), c.key);
      const rec0 = before.rec;
      if (process.env.FA_DEBUG) await ev(() => { window.__mlog = []; if (window.__mob) window.__mob.disconnect(); window.__mob = new MutationObserver(ms => ms.forEach(m => { m.addedNodes.forEach(n => n.id && window.__mlog.push('+' + n.id)); m.removedNodes.forEach(n => n.id && window.__mlog.push('-' + n.id)); })); window.__mob.observe(document.body, { childList: true }); }).catch(() => {});
      const aim = await tapKey(c.key);
      if (!aim) return { result: 'SKIP', why: 'gone before the tap' };
      const t0 = Date.now(); let what = null, after = null;
      const look = async () => {
        after = await ev(k => window.__ftp ? window.__ftp.fp(k) : null, c.key).catch(() => null);
        const recs = await ev(n => window.__ft.rec.slice(n), rec0).catch(() => []);
        if (recs.some(r => r.k === 'open-blank')) return 'BAD window.open(' + (recs.find(r => r.k === 'open-blank').v || '') + ') — a black screen in the installed app';
        const r1 = recs.filter(r => r.k !== 'error');
        if (r1.length) return r1.map(r => r.k + (r.v ? ' ' + r.v.slice(0, 50) : '')).join('; ');
        if (A.dialogs.length > dlg0) return 'dialog: ' + A.dialogs[A.dialogs.length - 1].message.slice(0, 60);
        if (chooser > ch0) return 'file picker';
        if (popups.length > pop0) return 'new window ' + popups[popups.length - 1].url().slice(0, 50);
        if (!after) return 'page reloaded / navigated';
        if (after.href !== before.href || after.hl !== before.hl) return 'navigated ' + after.href.replace(/^https?:\/\/[^/]+/, '');
        if (after.top !== before.top) return 'opened ' + after.top;
        if (after.layers !== before.layers) return 'layers ' + after.layers.split(',').filter(x => !before.layers.split(',').includes(x)).join(',');
        if (after.th !== before.th) return 'content changed';
        if (after.toast && after.toast !== before.toast) return 'toast: ' + after.toast.slice(0, 70);
        if (after.ae !== before.ae && /INPUT|TEXTAREA|SELECT/.test(after.ae)) return 'focused ' + after.ae.split(' ')[0];
        if (after.cst !== before.cst) return 'state changed';
        return null;
      };
      while (Date.now() - t0 < 1500 && !(what = await look())) await sleep(100);
      const ms = Date.now() - t0;
      let result = 'OK', why = what || '';
      if (!what) {
        /* nothing in 1.5 s: is it slow (waiting on something) or dead? */
        const t1 = Date.now(); while (Date.now() - t1 < 3500 && !(what = await look())) await sleep(250);
        result = what ? 'NOTE' : 'FAIL'; why = what ? 'SLOW ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s → ' + what : 'DEAD: nothing happened in 5 s';
        if (!what && aim.sel) { result = 'OK'; why = 'already the chosen / focused one (nothing to change)'; }
        else if (!what) { const dr = await ev(t => window.__ft.drops.filter(d => d.at >= t).length, t0 - 300).catch(() => 0); if (dr) why += ' — iPhone sends no click here (a plain element with no cursor:pointer and no tap handler of its own)'; }
      } else if (/^BAD/.test(what)) result = 'FAIL';
      if (!aim.ok && aim.prompt) { result = 'NOTE'; why = 'behind an open prompt: ' + aim.hit + (what ? ' (the tap did: ' + what + ')' : ''); }
      else if (!aim.ok) { result = 'FAIL'; why = 'COVERED: a tap at its centre lands on ' + aim.hit + (what ? ' (the tap did: ' + what + ')' : ''); }
      if (process.env.FA_DEBUG && /DEAD/.test(why)) console.log('DEBUG', JSON.stringify({ aim, before, after, drops: await ev(() => window.__ft.drops.slice(-3)).catch(() => null), mlog: await ev(() => window.__mlog).catch(() => null), cc2: await ev(() => { const o = document.getElementById('gc-cc2-new'); if (!o) return 'none'; const r = o.getBoundingClientRect(); const cs = getComputedStyle(o); return { parent: o.parentElement && (o.parentElement.tagName + '#' + o.parentElement.id), r: [r.left, r.top, r.width, r.height], disp: cs.display, vis: cs.visibility, op: cs.opacity, z: cs.zIndex, conn: o.isConnected, at: (document.elementFromPoint(195, 300) || {}).tagName }; }).catch(e => String(e)) }).slice(0, 1500));
      await sleep(900);   /* what the tap started (a save, a server call) has time to answer */
      const errs = A.errs.slice(errs0); if (errs.length) { result = 'FAIL'; why += ' · THROWS page error: ' + errs[0].slice(0, 120); }
      const ce = CERR.slice(ce0); if (ce.length) { result = 'FAIL'; why += ' · THROWS console error: ' + ce[0].text.slice(0, 120); }
      const dl = A.dialogs.slice(dlg0); if (dl.length) { result = 'FAIL'; why += ' · DIALOG: a blocking ' + dl[0].type + '() "' + String(dl[0].message).slice(0, 70) + '"'; }
      const sv = SRV.slice(srv0); if (sv.length) { result = 'FAIL'; why += ' · REFUSED by the server: ' + sv[0].what.slice(0, 120); }
      const recs2 = await ev(n => window.__ft.rec.slice(n), rec0).catch(() => []);
      for (const x of recs2) if (x.k === 'open' || x.k === 'link') { try { const L = new URL(x.v, 'http://app.local/'); if (L.host === 'app.local' && !/^\/\.netlify\//.test(L.pathname)) { let p0 = decodeURIComponent(L.pathname); if (p0.endsWith('/')) p0 += 'index.html'; if (!fs.existsSync(path.join(path.resolve(build), p0))) { result = 'FAIL'; why += ' · DEADLINK ' + L.pathname; } } } catch (e) {} }
      const fns = FNS.slice(fn0).map(f => f.name + (f.act ? ':' + f.act : '') + (f.refused ? '(403)' : ''));
      return { result, why, ms, after, before, fns };
    };
    /* wait until the screen stops changing (a slow phone paints in steps) */
    const settle = async (tabs) => { let last = -1, same = 0; const t0 = Date.now();
      while (Date.now() - t0 < 8000) { const n = await ev(() => { try { const L = window.__ftp.top(); return (L ? L.querySelectorAll('button,a,input,select,[data-fa]').length : 0) + ':' + window.__ftp.lname(L); } catch (e) { return 'x'; } }).catch(() => 'x'); if (n === last) { if (++same >= 2) return; } else { same = 0; last = n; } await sleep(400); } };
    if (process.env.FT_PROBE) { const m = await import(pathToFileURL(process.env.FT_PROBE).href); await m.default({ A, pg, ev, sleep, H, tapKey, goHome, resume, settle, log, net }); throw new Error('no field: probe done'); }
    /* a screen = how to get to it from the Home */
    const screens = [];
    const addScreen = (name, path, depth) => { if (screensSeen.has(name)) return; screensSeen.add(name); screens.push({ name, path, depth }); };
    const openPath = async (path) => {
      const h = await goHome();
      for (const step of path) {
        if (mode === 'resume' && step === path[0]) await resume();
        await H.waitFor(A, k => !!(window.__ftp && window.__ftp.find(k)), step.key, 6000);
        const aim = await tapKey(step.key);
        if (!aim) return { ok: false, why: 'could not find "' + step.label + '" to get here' };
        await sleep(step.wait || 900); await settle(false);
      }
      return { ok: true, home: h };
    };
    await settle(true);
    addScreen('Home', [], 0);
    /* the bottom bar and the job page are screens of their own */
    const tabs = await ev(() => [...document.querySelectorAll('#gc-fh-tabs [data-t]')].filter(b => window.__ftp.vis(b)).map(b => ({ key: window.__ftp.key(b), label: b.innerText.replace(/\s+/g, ' ').trim() })));
    for (const t of tabs) if (!/home/i.test(t.label)) addScreen('Tab: ' + t.label, [t], 0);
    const job = await ev(() => { const b = document.querySelector('#_gcJobPick [data-fa="open"][data-pid]'); return b ? { key: window.__ftp.key(b), label: 'job: ' + b.innerText.trim() } : null; });
    if (job) addScreen('Job page', [job], 0);
    for (let si = 0; si < screens.length; si++) {
      const S = screens[si];
      if (ONLY && !ONLY.test(S.name)) continue;
      if ((Date.now() - T00) / 1000 > BUDGET) { log(S.name, '(screen)', 'SKIP', 'time budget used up (FT_BUDGET ' + BUDGET + ' s)'); continue; }
      let o = await openPath(S.path);
      if (!o.ok) o = await openPath(S.path);   /* once more: a screen that keeps its own state (GrayCo Photos) may show its way in on the 2nd go */
      if (!o.ok) { log(S.name, '(open)', 'NOTE', 'not reached this time (the button itself was tapped and checked one level up): ' + o.why); continue; }
      if (mode === 'resume' && !S.path.length) await resume();
      await settle(S.name === 'Home');
      const top = await ev(() => window.__ftp.lname(window.__ftp.top()));
      if (S.path.length && top === '#_gcJobPick' && !/^Tab/.test(S.name)) { log(S.name, '(open)', 'SKIP', 'it did not open a screen of its own'); continue; }
      let list = await ev(t => window.__ftp.list(t), S.name === 'Home');
      if (S.depth >= 2) list = list.slice(0, SHEETMAX);
      console.log(`— ${roleK}/${mode} · ${S.name} (${top}) · ${list.length} controls`);
      let onScreen = true;
      for (const c of list) {
        if (DESTRUCT.test(c.label)) { log(S.name, c.label, 'SKIP', 'destructive / ends the session — not tapped'); continue; }
        if (!onScreen) { const o2 = await openPath(S.path); if (!o2.ok) { log(S.name, c.label, 'NOTE', 'not tapped: could not get back to the screen: ' + o2.why); continue; } if (mode === 'resume') await resume(); }
        let here = await ev(k => !!window.__ftp.find(k), c.key);
        if (!here) { const o3 = await openPath(S.path); here = o3.ok && await ev(k => !!window.__ftp.find(k), c.key); }
        if (!here) { const dg = await ev(() => window.__ftp.lname(window.__ftp.top()) + ' · ' + window.__ftp.list(false).length + ' controls · ' + window.__ftp.layers().join(',')).catch(() => '?'); log(S.name, c.label, 'SKIP', 'not on the screen when it was reopened (' + dg + ')'); onScreen = false; continue; }
        const r = await tryControl(S.name, c);
        /* a new sheet / screen → explore it (one level down) */
        const opened = r.after && r.before && r.after.top !== r.before.top && r.after.top && r.after.top !== '#_gcJobPick';
        if (opened && r.after.top !== '#root' && S.depth + 1 <= DEPTH && !LEAVES.test(c.label) && !(S.name === 'Home' && /^BUTTON\|data-t=/.test(c.key))) addScreen(S.name + ' › ' + c.label, S.path.concat([{ key: c.key, label: c.label }]), S.depth + 1);
        log(S.name, c.label, r.result, r.why, r.fns);
        /* back where we were? (an unchanged screen needs no reset) */
        const same = r.result !== 'OK' && r.after && r.before && r.after.top === r.before.top && r.after.layers === r.before.layers;
        onScreen = !!same;
        if (!onScreen) {
          const h = await goHome();
          if (h.left && !LEAVES.test(c.label) && (h.left.extra.length || h.left.top !== '#_gcJobPick')) {
            const what = (h.left.extra.length ? 'left behind ' + h.left.extra.join(', ') + ' · ' : '') + 'on top: ' + h.left.top;
            if (h.left.how === 'tab' && h.left.top === '#_gcJobPick' && !h.left.over.length) log(S.name, c.label + ' → then 🏠 Home tab', 'NOTE', 'still in the page but under the Home (no tap reaches it): ' + what);
            else if (h.left.how === 'tab' && await (async () => {   /* the same steps once more: a FAIL only when it happens again */
              const o4 = await openPath(S.path); if (!o4.ok || !await tapKey(c.key)) return false; await sleep(1500); const h2 = await goHome();
              return !(h2.left && (h2.left.extra.length || h2.left.top !== '#_gcJobPick') && h2.left.how === 'tab' && !(h2.left.top === '#_gcJobPick' && !h2.left.over.length));
            })()) log(S.name, c.label + ' → then 🏠 Home tab', 'NOTE', 'once only (not again when the same steps were repeated): ' + what);
            else if (h.left.how === 'tab') log(S.name, c.label + ' → then 🏠 Home tab', 'FAIL', 'a finger on the Home tab did not get back to Home: ' + what + (h.left.over.length ? ' · over the Home: ' + h.left.over.join(', ') : ''));
            else if (h.left.how === 'stuck') log(S.name, c.label + ' → then back', 'FAIL', 'TRAPPED: ' + (h.left.cov || 'the Home tab is covered') + ', and the screen has no ✕ / Back: ' + what);
            else log(S.name, c.label + ' → then ✕ / Back', 'NOTE', 'its own ✕ / Back did not get back to Home (the test cleared it): ' + what);
          }
          if (h.reloaded) log(S.name, c.label, 'NOTE', 'the Field had to be reloaded to get back');
        }
        while (popups.length) { const p = popups.pop(); await p.close().catch(() => {}); }
      }
    }
  } catch (e) { if (!/no field/.test(String(e))) log('(run)', '(test)', 'FAIL', 'threw: ' + String(e && e.stack || e).slice(0, 300)); }
  clearInterval(ltIv); await ltTake();
  /* patch NICKFREEZE: each long task on the step logged next after it */
  for (const lt of LTS) { const r = rows.find(x => x.at >= lt.at) || rows[rows.length - 1]; if (!r) continue; r.lt = Math.max(r.lt || 0, lt.ms); r.ltN1s = (r.ltN1s || 0) + (lt.ms > 1000 ? 1 : 0); r.ltN500 = (r.ltN500 || 0) + (lt.ms > 500 ? 1 : 0); }
  rows.ltAll = LTS; rows.fns = FNS; rows.srv = SRV; rows.cerr = CERR;
  await A.close().catch(() => {});
  return rows;
}

const ALL = [];
for (const r of ROLES) {
  const t0 = Date.now();
  const rows = await runOne(r, 'fresh');
  ALL.push(...rows);
  fs.writeFileSync(OUT + '/fa_' + r + '.json', JSON.stringify({ rows, fns: rows.fns, srv: rows.srv, cerr: rows.cerr }, null, 1));
  const n = rows.filter(x => x.result === 'OK' || x.result === 'FAIL').length, f = rows.filter(x => x.result === 'FAIL').length;
  console.log(`== ${r}: ${n} controls tapped, ${f} FAIL (${((Date.now() - t0) / 1000).toFixed(0)} s) · functions called: ${[...new Set((rows.fns || []).map(x => x.name + (x.refused ? '(403)' : '')))].join(' ') || 'none'}`);
}
const fails = ALL.filter(x => x.result === 'FAIL');
/* role × screen */
const scr = x => x.screen.replace(/ › .*/, '') + (/ › /.test(x.screen) ? ' › (sheets)' : '');
console.log('\n| role | screen | controls tapped | FAIL | NOTE |\n|---|---|---|---|---|');
const grid = {};
for (const x of ALL) { if (x.result === 'SKIP') continue; const k = x.role + '\t' + scr(x); const g = grid[k] || (grid[k] = { n: 0, f: 0, nt: 0 }); if (x.result === 'OK' || x.result === 'FAIL') g.n++; if (x.result === 'FAIL') g.f++; if (x.result === 'NOTE') g.nt++; }
for (const k of Object.keys(grid)) { const [r, sname] = k.split('\t'); console.log(`| ${r} | ${sname} | ${grid[k].n} | ${grid[k].f} | ${grid[k].nt} |`); }
console.log('\n| role | screen | control | result | why |\n|---|---|---|---|---|');
for (const x of ALL.filter(x => x.result !== 'OK' && x.result !== 'SKIP')) console.log(`| ${x.role} | ${x.screen} | ${x.control} | ${x.result} | ${x.why.replace(/\|/g, '/')} |`);
console.log(`FIELDALL ${ALL.filter(x => x.result === 'OK').length} OK · ${fails.length} FAIL · ${ALL.filter(x => x.result === 'NOTE').length} NOTE · ${ALL.filter(x => x.result === 'SKIP').length} skipped`);
console.log('RESULT ' + (fails.length ? 'FAIL' : 'PASS') + ' ' + ALL.filter(x => x.result === 'OK').length + '/' + (ALL.filter(x => x.result === 'OK').length + fails.length));
process.exit(fails.length ? 1 : 0);
