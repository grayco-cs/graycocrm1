// test_PPLOGIN_fn.mjs <build-dir> — patch PPLOGIN, node only (owner 12/8: "These should go in CRM same way everything else does, same alerts
// etc."; later: PMs / executives / the office add plan rooms from Leads too, estimators ask). Offline: a made-up plan room served by a fake
// fetch, an in-memory database, made-up logins. Nothing reaches the network; no real account.
//   A. the store (_lib/pplogin.js): AES-256-GCM, HKDF key from a server-only secret, bound to the plan room; only gc_lead_inbox_kv
//      (never gc_kv / gc_admin_kv); "Needs the SQL run" when that table is missing; a masked login; a changed secret → "enter it again"
//   B. planpick.js: the CRM login wins over Netlify; a plan room added in the CRM is recognised by its hosts; the fix hint names the CRM
//   C. bid-inbox ?planpick=1: save / Test sign-in / remove; roles (Owner, Executive, office, PM add + test; only Owners / executives
//      change or remove; an estimator asks → a To-Do; other staff 403); the password in NO answer, log line, kv row, console line
//   D. a new plan room from a lead → the pickup runs for that lead and the open leads on it → "📐 Plans in" to the bid's estimator
//   L. GrayCo's signed-in plan-room project lists → bid leads the BuildingConnected way (one lead, the same alert path, plans pulled;
//      seen again / from BC / dismissed / already on the bid portal → nothing new; quiet hours; once a day in the afternoon too)
//   P. 📢 Ready to post: one bid portal draft per lead (prefilled, bid forms never), told once; 📢 Post through bid-hub postjob; a posted job
//      gets the new addenda only (bid-hub addendum), never a second job; ✕ Not for portal stays dismissed
//   E. the alerts (_lib/ppalert.js): to the right roles, once per event, a plan room's trouble once per day to the Owners, the question
//      to office + estimators; the estimator only for his own bid; quiet hours / weekends held by the job-message rules (no texts)
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const USER = 'pplogin-user@example.test', PASS = 'Pp-L0gin-S3cret-zq', ENVUSER = 'pp-env-user@example.test', ENVPASS = 'pp-ENV-pass-41', NEWPASS = 'Pp-N3w-pass-77', BAD = 'not-the-pass-9';
const SECRETS = [PASS, ENVPASS, NEWPASS, BAD, encodeURIComponent(PASS)];
const leaks = txt => SECRETS.filter(x => String(txt).includes(x));

Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test_service_key_0123456789', ANTHROPIC_API_KEY: '', PLANS_FETCH: '0', BID_PORTAL_DRAFTS: '0', BID_ALERTS_OFF: '1', LEAD_HOLD: '0', URL: '', DEPLOY_PRIME_URL: '', CRM_URL: 'https://crm.grayco-cs.com' });
delete process.env.PLANROOM_ENC_KEY;

/* ── a fake plan room (MR-like) and a made-up "Acme" one; each accepts only its own login ── */
function pdf(tag){ const b = Buffer.alloc(1500, 0x20); b.write('%PDF-1.4\n% ' + tag + '\n'); return b; }
function resp(status, body, type, extra){
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body || '')), hs = Object.assign({ 'content-type': type || 'text/html; charset=utf-8' }, (extra && extra.headers) || {}), cookies = (extra && extra.cookies) || [];
  return { ok: status >= 200 && status < 300, status, headers: { get: k => { k = String(k).toLowerCase(); if (k === 'set-cookie') return cookies.join(', '); if (k === 'content-length') return String(buf.length); return hs[k] || ''; }, getSetCookie: () => cookies.slice() },
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), text: async () => buf.toString('utf8'), json: async () => JSON.parse(buf.toString('utf8') || 'null') };
}
const LOGIN = cap => '<html><body><form method="POST" action="/auth/login"><input type="hidden" name="_token" value="t1"><input type="email" name="email"><input type="password" name="password">' + (cap ? '<div class="g-recaptcha" data-sitekey="x"></div>' : '') + '<button>Login</button></form></body></html>';
const row = (id, name) => '<tr class="file file-' + id + '"><td>' + name + '</td><td>1 MB</td><td><a class="download" href="/projects/11447/files/' + id + '/download">Download</a></td></tr>';
const tab = rows => '<html><body><div class="project-name">P</div><table>' + rows + '</table><a href="/auth/logout">Log out</a></body></html>';
const SITE = { pass: PASS, user: USER, captcha: false, addenda: [], tok: 'auth-ok' };   /* tok: the site's current sign-in — change it and every kept session is signed out */
const CALLS = [];
async function planFetch(u, o){
  o = o || {}; u = String(u); const url = new URL(u), m = (o.method || 'GET').toUpperCase(), ck = String((o.headers || {}).Cookie || ''); CALLS.push({ u, m, body: o.body || '' });
  if (!/(^|\.)(mrplanroom\.com|plans\.acme-repro\.test|bid\.acme-repro\.test)$/.test(url.hostname)) throw new Error('NETWORK ' + u);
  const p = url.pathname;
  if (p === '/robots.txt') return resp(200, 'User-agent: *\nAllow: /\n', 'text/plain');
  if (/\/(auth\/)?login$/.test(p) && m === 'GET') return resp(200, LOGIN(SITE.captcha), null, { cookies: ['session=anon; path=/'] });
  if (/\/(auth\/)?login$/.test(p) && m === 'POST') { const b = new URLSearchParams(o.body || ''); if (b.get('email') === SITE.user && b.get('password') === SITE.pass) return resp(302, '', null, { headers: { location: '/dashboard' }, cookies: ['session=' + SITE.tok + '; path=/'] }); return resp(200, LOGIN(false)); }
  if (!ck.includes('session=' + SITE.tok)) return resp(302, '', null, { headers: { location: '/auth/login' } });
  if (p === '/dashboard') return resp(200, '<html><body>Hi <a href="/auth/logout">Log out</a></body></html>');
  const t = /^\/projects\/11447\/(plans|specs|addenda|details)\//.exec(p);
  if (t) { if (t[1] === 'plans') return resp(200, tab(row(5001, 'A1.01 Floor Plan.pdf') + row(5002, 'A2.01 Elevations.pdf'))); if (t[1] === 'specs') return resp(200, tab(row(5101, 'Project Manual.pdf')));
    if (t[1] === 'addenda') return resp(200, tab(SITE.addenda.map(n => row(5200 + n, 'Addendum ' + n + ' - Revised A1.01.pdf')).join(''))); return resp(200, '<html><body><div class="project-name">P</div></body></html>'); }
  if (/^\/p\/77/.test(p)) return resp(200, '<html><body><h2>Plans</h2><a href="https://bid.acme-repro.test/dl/S-101.pdf">S-101 Foundation Plan.pdf</a><a href="/auth/logout">Log out</a></body></html>');
  const d = /\/(files\/(\d+)\/download|dl\/(.+))$/.exec(p); if (d) return resp(200, pdf('f' + p), 'application/pdf');
  return resp(404, 'nf');
}

/* ── A. the store ── */
const LG = require(path.join(BUILD, 'netlify/functions/_lib/pplogin.js'));
const PP = require(path.join(BUILD, 'netlify/functions/_lib/planpick.js'));
{
  const enc = LG._t.seal('MR', { user: USER, pass: PASS });
  ok('A1 sealed with AES-256-GCM (a 12-byte IV, a tag, a key id); neither the login nor the password readable in it', enc.alg === 'AES-256-GCM' && Buffer.from(enc.iv, 'base64').length === 12 && enc.tag && enc.kid && !JSON.stringify(enc).includes(PASS) && !JSON.stringify(enc).includes(USER), enc);
  const back = LG._t.unseal('MR', enc);
  ok('A2 opens again only on the server, only for the same plan room (the plan room is bound in: MR\'s box does not open as A2H)', back && back.pass === PASS && back.user === USER && LG._t.unseal('A2H', enc) === null);
  const e2 = LG._t.seal('MR', { user: USER, pass: PASS });
  ok('A3 a fresh IV every time (two saves of the same login differ)', e2.iv !== enc.iv && e2.ct !== enc.ct);
  const src = require('fs').readFileSync(path.join(BUILD, 'netlify/functions/_lib/pplogin.js'), 'utf8');
  ok('A4 the key: HKDF-SHA256 from a server-only secret (PLANROOM_ENC_KEY, else the Supabase service key) with a fixed info string', /hkdfSync\('sha256'/.test(src) && /grayco planroom logins v1/.test(src) && /PLANROOM_ENC_KEY/.test(src) && /SUPABASE_SERVICE_ROLE_KEY/.test(src));
  const keep = process.env.SUPABASE_SERVICE_ROLE_KEY; process.env.SUPABASE_SERVICE_ROLE_KEY = 'a-different-service-key-0000000000';
  ok('A5 a different server secret → the saved login cannot be opened (no guess)', LG._t.unseal('MR', enc) === null); process.env.SUPABASE_SERVICE_ROLE_KEY = keep;
  ok('A6 the login shown masked: the first 2 characters and the domain', LG.mask('jordan.smith@acme.test') === 'jo…@acme.test' && LG.mask('abcdef') === 'ab…');
  ok('A7 the store is the service-only table gc_lead_inbox_kv, key srv_planroom_logins — the code never names gc_kv or gc_admin_kv', LG.TABLE === 'gc_lead_inbox_kv' && !/['"`]gc_kv['"`]|gc_admin_kv['"`]|\/gc_kv\?/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')));
}

/* ── the in-memory database (gc_lead_inbox_kv / gc_kv / gc_admin_kv) ── */
const T = { gc_lead_inbox_kv: {}, gc_kv: {}, gc_admin_kv: {} }, SENT = [], DBCALLS = [];
let NOSQL = false;
const put = (tb, k, v) => { T[tb][k] = { key: k, value: v, updated_at: new Date(Date.now() + Math.random() * 1000).toISOString() }; };
const jsr = (st, v) => resp(st, JSON.stringify(v), 'application/json');
globalThis.fetch = async (u, o) => {
  o = o || {}; const m = (o.method || 'GET').toUpperCase(); u = String(u);
  if (/api\.resend\.com|api\.twilio\.com|api\.anthropic\.com|fcm\.googleapis|push/.test(u)) { SENT.push(u); return jsr(500, {}); }
  const mm = /^https:\/\/sb\.test\/rest\/v1\/([a-z_]+)(?:\?(.*))?$/.exec(u);
  if (mm) {
    const tb = mm[1], q = new URLSearchParams(mm[2] || ''); DBCALLS.push({ tb, m, body: o.body || '' });
    if (tb === 'gc_lead_inbox_kv' && NOSQL) return resp(404, '{"code":"PGRST205","message":"Could not find the table in the schema cache"}', 'application/json');
    if (!T[tb]) return jsr(200, []);
    if (m === 'GET') { const k = q.get('key') || ''; if (/^eq\./.test(k)) { const r = T[tb][k.slice(3)]; return jsr(200, r ? [r] : []); } if (/^in\./.test(k)) { const ks = k.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return jsr(200, ks.map(x => T[tb][x]).filter(Boolean)); } return jsr(200, []); }
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => { if (/ignore-duplicates/.test(String((o.headers || {}).Prefer)) && T[tb][x.key]) return; put(tb, x.key, x.value); }); return jsr(201, ''); }
    if (m === 'PATCH') { const k = (q.get('key') || '').slice(3), at = (q.get('updated_at') || '').slice(3); const r = T[tb][k]; if (!r || (at && r.updated_at !== at)) return jsr(200, []); const b = JSON.parse(o.body); put(tb, k, b.value); return jsr(200, [T[tb][k]]); }
  }
  if (/sb\.test/.test(u)) return jsr(200, []);
  return planFetch(u, o);
};
const logs = []; const cl = console.log, ce = console.error, cw = console.warn;
const cap = (f) => (...a) => { logs.push(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')); f(...a); };
console.log = cap(cl); console.error = cap(ce); console.warn = cap(cw);

/* the people list (gc_kv "users", the CRM's own) — roles only, no names of real people */
const USERS = [
  { id: 'u1', name: 'Owner One', email: 'owner1@grayco-cs.com', role: 'Admin', payType: 'owner', title: 'Owner 1', active: true },
  { id: 'u2', name: 'Exec One', email: 'exec1@grayco-cs.com', role: 'Admin', adminTier: 'executive', title: 'Executive', active: true },
  { id: 'u3', name: 'Office A', email: 'office1@grayco-cs.com', role: 'Office', title: 'Office Manager', active: true },
  { id: 'u4', name: 'PM A', email: 'pm1@grayco-cs.com', role: 'Project Manager', title: 'Project Manager', active: true },
  { id: 'u5', name: 'Estimator A', email: 'est1@grayco-cs.com', role: 'Estimator', title: 'Senior Estimator', active: true },
  { id: 'u6', name: 'Estimator B', email: 'est2@grayco-cs.com', role: 'Estimator', title: 'Estimator', active: true },
  { id: 'u7', name: 'Field A', email: 'field1@grayco-cs.com', role: 'Field', title: 'Crew Lead', active: true },
  { id: 'u8', name: 'PM B', email: 'pm2@grayco-cs.com', role: 'Project Manager', title: 'Project Manager', active: true }];
put('gc_kv', 'users', JSON.stringify(USERS));
put('gc_kv', 'gc_job_messages', '[]'); put('gc_kv', 'gc_office_tasks', '[]');

const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
const PA = require(path.join(BUILD, 'netlify/functions/_lib/ppalert.js'));
const JM = require(path.join(BUILD, 'netlify/functions/_lib/jobmsgnotify.js'));
BI._fetch = planFetch; BI._sleep = async () => {}; BI._now = () => Date.parse('2026-12-08T15:00:00Z');
const STORE = {}; BI._storeFile = async (buf, type, name) => { const h = crypto.createHash('sha256').update(buf).digest('hex'); STORE[h] = name; return { ref: 'sb:crm-files/' + h + '.pdf', hash: h, stored: true }; };
BI._test.resetKvTable();
BI._test.ppUsers = async () => USERS;
/* the alerts: the real ppalert + jobmsgnotify, with the post / To-Do / push / text recorded */
const POSTS = [], TODOS = [], PUSH = [], TEXT = [];
let CLOCK = Date.parse('2026-12-08T16:00:00Z');   /* Tue 10 AM Central */
PA._D.now = () => CLOCK; PA._D.people = async () => USERS; PA._D.owners = async () => ['owner1@grayco-cs.com'];
PA._D.post = async m => { if (POSTS.some(x => x.id === m.id)) return { ok: true, unchanged: true }; POSTS.push(m); return { ok: true }; };
PA._D.todo = async t => { if (TODOS.some(x => x.id === t.id)) return { ok: true, unchanged: true }; TODOS.push(t); return { ok: true }; };
const SQ = require(path.join(BUILD, 'netlify/functions/_lib/staffquiet.js'));
Object.assign(JM._D, { now: () => CLOCK, data: async () => ({ users: USERS, projects: [] }), away: async () => ({}), quiet: async ms => SQ.quiet(ms, SQ.DEF),
  push: async (emails, payload, opts) => { const q = SQ.quiet(CLOCK, SQ.DEF) && !(opts && opts.emergency); PUSH.push({ emails, payload, held: q }); return q ? { to: [], held: emails } : { to: emails }; },
  text: async o => { const q = SQ.quiet(CLOCK, SQ.DEF, 'emp') && !o.emergency; TEXT.push({ only: o.only, text: o.text, held: q, emergency: o.emergency }); return q ? { to: [], skipped: { held: o.only } } : { to: o.only }; } });
const JST = {}; JM._D.stateCas = async f => { const v = f(JSON.parse(JSON.stringify(JST))); if (v !== undefined) { Object.keys(JST).forEach(k => delete JST[k]); Object.assign(JST, v); } return true; };

let WHO = null; BI._test.staffAuth = async () => WHO;
const AS = { owner: { ok: true, email: 'owner1@grayco-cs.com', name: 'Owner One', admin: true, role: 'admin' }, exec: { ok: true, email: 'exec1@grayco-cs.com', name: 'Exec One', admin: true, exec: true, role: 'admin' },
  office: { ok: true, email: 'office1@grayco-cs.com', name: 'Office A', admin: false, office: true, role: 'staff' }, pm: { ok: true, email: 'pm1@grayco-cs.com', name: 'PM A', admin: false, office: false, role: 'pm' },
  est: { ok: true, email: 'est1@grayco-cs.com', name: 'Estimator A', admin: false, office: false, role: 'staff' }, est2: { ok: true, email: 'est2@grayco-cs.com', name: 'Estimator B', admin: false, office: false, role: 'staff' }, field: { ok: true, email: 'field1@grayco-cs.com', name: 'Field A', admin: false, office: false, role: 'staff' } };
put('gc_kv', 'gc_staff_placeholder', '1');
const ANSWERS = [];
const call = async (who, method, q, body) => { WHO = AS[who]; const r = await BI.handler({ httpMethod: method, queryStringParameters: Object.assign({ planpick: '1' }, q || {}), headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer x' }, body: body ? JSON.stringify(body) : '' }); ANSWERS.push(r.body); return { code: r.statusCode, j: JSON.parse(r.body || '{}'), raw: r.body }; };
const kv = k => { const r = T.gc_lead_inbox_kv[k]; return r ? r.value : null; };
/* estimators come from gc_staff (isEstimator) in bid-inbox: route that read through the people list */
const MR_URL = 'https://www.mrplanroom.com/projects/11447/details/student-center';
put('gc_lead_inbox_kv', 'gc_lead_inbox', [
  { id: 'LI-a', title: 'Student Center Updates', status: 'new', rev: 1, bidDue: '2026-12-20', estimator: 'Estimator A', estimatorEmail: 'est1@grayco-cs.com', pmEmail: 'pm1@grayco-cs.com', receivedAt: '2026-12-01T10:00:00Z', plansLinks: [{ url: MR_URL }] },
  { id: 'LI-acme1', title: 'Acme Clinic Reroof', status: 'new', rev: 1, bidDue: '2026-12-22', estimatorEmail: 'est2@grayco-cs.com', receivedAt: '2026-12-02T10:00:00Z', plansLinks: [{ url: 'https://bid.acme-repro.test/p/77' }] },
  { id: 'LI-acme2', title: 'Acme Library', status: 'new', rev: 1, bidDue: '2026-12-23', receivedAt: '2026-12-02T10:00:00Z', plansLinks: [{ url: 'https://bid.acme-repro.test/p/77' }] }]);

require(path.join(BUILD, 'netlify/functions/_lib/bidready.js'))._D.staff = async () => USERS.map(u => ({ email: u.email, role: u.role, active: true }));   /* patch BPREADY: who is an admin */
/* ── B. planpick: CRM login over Netlify, a CRM plan room ── */
{
  const E = k => ({ PLANROOM_MR_USER: ENVUSER, PLANROOM_MR_PASS: ENVPASS })[k] || '';
  E.rooms = { custom: [{ key: 'ACME', name: 'Acme plan room', login: 'https://plans.acme-repro.test/login', hosts: ['bid.acme-repro.test'] }], saved: { MR: true, ACME: true }, meta: {}, logins: { MR: { user: USER, pass: PASS }, ACME: { user: USER, pass: PASS } } };
  const mr = PP.sites(E).find(x => x.key === 'MR');
  ok('B1 a login saved in the CRM wins over the Netlify one', PP.credsOf(mr, E).pass === PASS && PP.credsOf(mr, E).src === 'crm' && PP.credsOf(mr, k => E(k)).pass === ENVPASS);
  ok('B2 a plan room added in the CRM is known by its sign-in host and by the lead link\'s host', PP.siteFor('https://bid.acme-repro.test/p/77', E).key === 'ACME' && PP.siteFor('https://plans.acme-repro.test/x', E).key === 'ACME');
  CALLS.length = 0; SITE.pass = PASS;
  const r = await PP.pickup({ id: 'x', plansLinks: [{ url: MR_URL }] }, { fetch: planFetch, env: E, storeFile: BI._storeFile, sleep: async () => {}, pauseMs: 0, now: BI._now });
  ok('B3 the pickup signs in with the CRM login (Netlify\'s is never sent)', r.state === 'ok' && r.files.length === 3 && !CALLS.some(c => c.body.includes(encodeURIComponent(ENVPASS))), [r.state, r.msg]);
  SITE.pass = 'other';
  const r2 = await PP.pickup({ id: 'x', plansLinks: [{ url: MR_URL }] }, { fetch: planFetch, env: E, storeFile: BI._storeFile, sleep: async () => {}, pauseMs: 0, now: BI._now });
  ok('B4 refused → "check the login saved in 📐 Plan rooms" (not the Netlify names); no value in the message', r2.state === 'badlogin' && /saved in 📐 Plan rooms/.test(r2.msg) && !leaks(JSON.stringify(r2)).length, r2.msg);
  SITE.pass = PASS;
  const st = PP.status(Object.assign(k => E(k), { rooms: { custom: E.rooms.custom, saved: E.rooms.saved, meta: { MR: { userMask: 'pp…@example.test', savedAt: '2026-12-08T15:00:00Z', savedBy: 'Office Manager' } } } }));
  ok('B5 status: where the login is from, masked, saved by a title — never a value', st.find(x => x.key === 'MR').src === 'crm' && st.find(x => x.key === 'MR').userMask === 'pp…@example.test' && !leaks(JSON.stringify(st)).length && !JSON.stringify(st).includes(USER));
}

/* ── C. the page's actions ── */
let g = await call('field', 'GET', { admin: '1' });
ok('C1 other staff (not Owner / executive / office / PM / estimator) do not see the plan-room logins (403)', g.code === 403, g);
let a = await call('owner', 'GET', { admin: '1' });
ok('C2 an Owner sees every plan room (MR, A2H, RKA, Barge) and may add, change, test', a.code === 200 && ['MR', 'A2H', 'RKA', 'BARGE'].every(k => a.j.sites.some(x => x.key === k)) && a.j.can.add && a.j.can.change && a.j.can.test && !a.j.can.request, a.j.can);
/* patch BIDFULL: only the Admin role adds, changes, removes or tests a plan-room login (the office / PMs / estimators ask) */
let s0 = await call('office', 'POST', {}, { op: 'login.save', key: 'MR', user: USER, pass: PASS });
ok('C3a the office may not add a login any more (403 — BIDFULL: Admin only), nothing stored', s0.code === 403 && /Admin/.test(s0.j.error) && !kv('srv_planroom_logins'), s0.j);
let s1 = await call('owner', 'POST', {}, { op: 'login.save', key: 'MR', user: USER, pass: PASS });
const BYT = s1.j.site && s1.j.site.savedBy;
ok('C3 an Owner adds the MR login (none before): saved, the answer carries the masked login and "by <title>" — no password', s1.code === 200 && s1.j.site && s1.j.site.src === 'crm' && s1.j.site.userMask === 'pp…@example.test' && !!BYT && !/@/.test(BYT) && !leaks(s1.raw).length && !s1.raw.includes(USER), s1.j);
const rec = kv('srv_planroom_logins');
ok('C4 stored in gc_lead_inbox_kv srv_planroom_logins, encrypted (AES-256-GCM) — the password / login not in the row', rec && rec.sites.MR.enc && rec.sites.MR.enc.alg === 'AES-256-GCM' && !leaks(JSON.stringify(rec)).length && !JSON.stringify(rec).includes(USER), rec && Object.keys(rec.sites));
ok('C5 nothing about it in gc_kv or gc_admin_kv (the tables a browser can read)', !leaks(JSON.stringify(T.gc_kv)).length && !JSON.stringify(T.gc_kv).includes('srv_planroom') && !Object.keys(T.gc_admin_kv).length && !DBCALLS.some(c => (c.tb === 'gc_kv' || c.tb === 'gc_admin_kv') && /planroom_logins|enc/.test(c.body)));
ok('C6 the log says who (title) added which plan room — no value', rec.log.length === 1 && rec.log[0].op === 'added' && rec.log[0].key === 'MR' && rec.log[0].by === BYT && !leaks(JSON.stringify(rec.log)).length);
let s2 = await call('office', 'POST', {}, { op: 'login.save', key: 'MR', user: USER, pass: NEWPASS });
ok('C7 the office may not CHANGE a saved login (403: Admin only)', s2.code === 403 && /Admin/.test(s2.j.error), s2);
let s3 = await call('pm', 'POST', {}, { op: 'login.save', key: 'MR', user: USER, pass: NEWPASS });
ok('C8 … nor a PM (403)', s3.code === 403);
let t0 = await call('pm', 'POST', {}, { op: 'login.test', key: 'MR' });
ok('C9a a PM may not Test sign-in any more (BIDFULL: Admin only)', t0.code === 403, t0.j);
let t1 = await call('owner', 'POST', {}, { op: 'login.test', key: 'MR' });
ok('C9 an Owner\'s Test sign-in: "✓ Signed in to MR Plan Room" — and the result is kept on the plan room', t1.code === 200 && t1.j.state === 'ok' && /✓ Signed in to MR Plan Room/.test(t1.j.msg) && kv('srv_planroom_logins').sites.MR.test.state === 'ok', t1.j);
let s4 = await call('exec', 'POST', {}, { op: 'login.save', key: 'MR', user: USER, pass: BAD });
ok('C10 an Executive may change it', s4.code === 200 && s4.j.was === 'changed', s4.j);
let t2 = await call('owner', 'POST', {}, { op: 'login.test', key: 'MR' });
ok('C11 Test sign-in with a wrong password: "did not accept"', t2.j.state === 'badlogin' && /did not accept/.test(t2.j.msg) && !leaks(t2.raw).length, t2.j);
SITE.captcha = true; let t3 = await call('owner', 'POST', {}, { op: 'login.test', key: 'MR' }); SITE.captcha = false;
ok('C12 Test sign-in at a captcha: "needs a person (captcha/code)"', t3.j.state === 'captcha' && /needs a person \(captcha\/code\)/.test(t3.j.msg), t3.j);
await call('owner', 'POST', {}, { op: 'login.save', key: 'MR', user: USER, pass: PASS });
let rm0 = await call('office', 'POST', {}, { op: 'login.remove', key: 'MR' });
ok('C13 the office may not remove a saved login (403)', rm0.code === 403);
let e1 = await call('est', 'POST', {}, { op: 'login.save', key: 'A2H', user: USER, pass: PASS });
ok('C14 an estimator may not save a login (403) — he asks instead', e1.code === 403 && /ask/i.test(e1.j.error), e1);
let f1 = await call('field', 'POST', {}, { op: 'login.save', key: 'A2H', user: USER, pass: PASS });
ok('C15 other staff may not save one (403)', f1.code === 403);
let ae = await call('est', 'GET', { admin: '1' });
ok('C16 the estimator does not open the plan-room list (BIDFULL: Admin only) — told to ask an admin', ae.code === 403 && ae.j.askAdmin === true && /ask an admin/.test(ae.j.error), { code: ae.code, j: JSON.stringify(ae.j).slice(0, 300) });
const nT = TODOS.length;
let rq = await call('est', 'POST', {}, { op: 'room.request', id: 'LI-acme1', siteName: 'Acme Repro', url: 'https://bid.acme-repro.test/p/77' });
const rqT = TODOS.slice(nT).find(x => x.ppKind === 'request');
ok('C17 the estimator asks → a To-Do "📐 Add plan room Acme Repro for Acme Clinic Reroof" for the office (NOTIFYROUTE: not the Owners)', rq.code === 200 && rqT && /Add plan room Acme Repro for Acme Clinic Reroof/.test(rqT.label) && rqT.assignees.includes('office1@grayco-cs.com') && !rqT.assignees.includes('owner1@grayco-cs.com') && !rqT.assignees.includes('est1@grayco-cs.com'), rqT);
let rq2 = await call('est', 'POST', {}, { op: 'room.request', id: 'LI-acme1', siteName: 'Acme Repro', url: 'https://bid.acme-repro.test/p/77' });
ok('C18 asking again is the same To-Do (no duplicate)', rq2.j.dup === true && TODOS.filter(x => x.ppKind === 'request').length === 1);
const lg0 = await call('owner', 'GET', { id: 'LI-acme1' });
ok('C19 the lead whose link is a plan room the CRM does not know: "＋ Add this plan room" filled in from the link (name, sign-in page)', lg0.j.addRoom && !lg0.j.addRoom.known && lg0.j.addRoom.host === 'bid.acme-repro.test' && /^https:\/\/bid\.acme-repro\.test\//.test(lg0.j.addRoom.login) && lg0.j.can.add, lg0.j.addRoom);
const lgE = await call('est', 'GET', { id: 'LI-acme1' });
ok('C20 … for an estimator the same lead says ask (request), not add (no ＋ Add form — BIDFULL)', !lgE.j.addRoom && lgE.j.can.request && !lgE.j.can.add, { addRoom: lgE.j.addRoom, can: lgE.j.can });
let bad = await call('owner', 'POST', {}, { op: 'login.save', url: 'http://10.0.0.5/login', name: 'x', user: USER, pass: PASS });
ok('C21 a sign-in page that is not https on a public host is refused', bad.code === 400, bad.j);

/* ── D. an Owner adds the new plan room from the lead (BIDFULL: Admin only; a PM asks) → the pickup runs, alerts go ── */
{
  const nP = POSTS.length, nC = CALLS.length;
  const d = await call('owner', 'POST', {}, { op: 'login.save', id: 'LI-acme1', name: 'Acme Repro plan room', url: 'https://plans.acme-repro.test/login', leadUrl: 'https://bid.acme-repro.test/p/77', user: USER, pass: PASS, title: 'Acme Clinic Reroof' });
  ok('D1 an Owner adds a NEW plan room from the lead: saved with a key, "added here", by the Owner\'s title', d.code === 200 && d.j.site && d.j.site.custom && d.j.site.src === 'crm' && d.j.site.savedBy === BYT && !leaks(d.raw).length, d.j);
  ok('D2 … the pickup ran right away for that lead AND the other open lead on the same plan room', d.j.pickup && d.j.pickup.leads === 2 && kv(BI._test.ppKey('LI-acme1')) && kv(BI._test.ppKey('LI-acme1')).files.some(f => /S-101/.test(f.name)), d.j.pickup);
  const pin = POSTS.slice(nP).filter(p => p.pp.kind === 'plans');
  const toEst2 = pin.find(p => p.tags.includes('est2@grayco-cs.com'));
  ok('D3 "📐 Plans in for Acme Clinic Reroof — 1 sheet, 0 specs" to its estimator only (not the other estimator)', toEst2 && /📐 Plans in for Acme Clinic Reroof — 1 sheet, 0 specs/.test(toEst2.text) && toEst2.tags.length === 1, pin.map(p => [p.text, p.tags]));
  const unas = pin.find(p => /Acme Library/.test(p.text));
  ok('D4 the unassigned lead (Acme Library) → the office (NOTIFYROUTE: not the Owners)', unas && !unas.tags.includes('owner1@grayco-cs.com') && unas.tags.includes('office1@grayco-cs.com') && !unas.tags.some(e => /^est/.test(e)), unas && unas.tags);
  ok('D5 the push + text went through the job-message rules (a weekday morning: sent, not held)', PUSH.some(p => p.emails.includes('est2@grayco-cs.com') && !p.held) && TEXT.some(t => t.only.includes('est2@grayco-cs.com') && !t.held && !t.emergency), [PUSH.slice(-2), TEXT.slice(-2)]);
  ok('D6 the sign-in carried the password to the plan room\'s own sign-in form only', CALLS.slice(nC).filter(c => c.body.includes(encodeURIComponent(PASS))).every(c => /\/login$/.test(c.u) && c.m === 'POST'));
}

/* ── E. alerts ── */
{
  /* the MR lead: first pickup → plans in (not an addendum alert); the nightly finds Addendum 1 → estimator + PM */
  SITE.addenda = [];
  /* the office saved the MR login in C3 → the open MR lead was picked up then */
  const p1 = POSTS.filter(p => p.pp.kind === 'plans' && /Student Center Updates/.test(p.text));
  ok('E1 saving the MR login pulled the MR lead\'s plans → "📐 Plans in for Student Center Updates — 2 sheets, 1 spec" to Estimator A only', p1.length === 1 && /2 sheets, 1 spec\b/.test(p1[0].text) && JSON.stringify(p1[0].tags) === '["est1@grayco-cs.com"]', p1.map(p => [p.text, p.tags]));
  const n0 = POSTS.length;
  await BI._test.planPickRun(['LI-a'], { by: 'test', budgetMs: 60000 });
  ok('E2 the same lead again (nothing new) → no alert', POSTS.length === n0);
  SITE.addenda = [1]; CLOCK = Date.parse('2026-12-09T11:15:00Z');   /* 5:15 AM Central — the nightly run */
  const n1 = POSTS.length, t1n = TEXT.length;
  await BI._test.planPickNightly({ budgetMs: 60000 });
  const add = POSTS.slice(n1).filter(p => p.pp.kind === 'addendum');
  ok('E3 nightly: a new addendum → "📐 Addendum 1 for Student Center Updates" to the estimator AND the PM', add.length === 1 && /📐 Addendum 1 for Student Center Updates/.test(add[0].text) && add[0].tags.includes('est1@grayco-cs.com') && add[0].tags.includes('pm1@grayco-cs.com') && add[0].tags.length === 2, add.map(p => [p.text, p.tags]));
  ok('E4 … at 5:15 AM it is held by the quiet hours (the text waits until 7 AM; the 🔔 post is there)', TEXT.slice(t1n).every(t => t.held) && TEXT.slice(t1n).length >= 1, TEXT.slice(t1n));
  await BI._test.planPickNightly({ budgetMs: 60000 });
  ok('E5 the next night: Addendum 1 again → no second alert', POSTS.slice(n1).filter(p => p.pp.kind === 'addendum').length === 1);
  /* a plan room refuses the login for two leads the same day → ONE Owners alert + To-Do */
  CLOCK = Date.parse('2026-12-09T16:00:00Z');
  const rec2 = kv('srv_planroom_logins'); const n2 = POSTS.length, td2 = TODOS.length;
  /* patch PLANACCESS (owner 12/14, "stay signed in"): the kept session still works after the password changed on the site → nothing to tell */
  SITE.pass = 'changed-on-the-site';
  await BI._test.planPickRun(['LI-acme1'], { by: 'test', budgetMs: 60000 });
  ok('E5b the password changed but the kept session still opens the plan room → no alert', !POSTS.slice(n2).some(p => p.pp.kind === 'site') && TODOS.length === td2, POSTS.slice(n2).map(p => p.text));
  SITE.tok = 'auth-ok-2';   /* the site signs that session out → the CRM signs in again with the stored (old) password → refused */
  await BI._test.planPickRun(['LI-acme1', 'LI-acme2'], { by: 'test', budgetMs: 60000 });
  await BI._test.planPickRun(['LI-acme2'], { by: 'test', budgetMs: 60000 });
  const sp = POSTS.slice(n2).filter(p => p.pp.kind === 'site');
  ok('E6 sign-in refused on two leads of one plan room → ONE alert to the office that day (NOTIFYROUTE), with a To-Do', sp.length === 1 && JSON.stringify(sp[0].tags) === '["office1@grayco-cs.com"]' && /did not accept/.test(sp[0].text) && TODOS.slice(td2).filter(t => t.ppKind === 'site').length === 1, sp.map(p => [p.text, p.tags]));
  ok('E7 … and the message names no value', !leaks(JSON.stringify(POSTS) + JSON.stringify(TODOS) + JSON.stringify(TEXT) + JSON.stringify(PUSH)).length);
  CLOCK = Date.parse('2026-12-10T16:00:00Z');
  await BI._test.planPickRun(['LI-acme2'], { by: 'test', budgetMs: 60000 });
  ok('E8 the next day it is told again (once)', POSTS.filter(p => p.pp.kind === 'site' && /Acme/.test(p.text)).length === 2, [kv('gc_planpick').leads['LI-acme2'], POSTS.filter(p => p.pp.kind === 'site').map(p => p.text)]);
  SITE.pass = PASS; SITE.tok = 'auth-ok';
  /* a weekend: in-app only (the text and the push wait for Monday) */
  CLOCK = Date.parse('2026-12-12T17:00:00Z');   /* Saturday 11 AM Central */
  const t3n = TEXT.length;
  const ev = await PA.notify({ kind: 'addendum', item: { id: 'LI-a', title: 'Student Center Updates', estimatorEmail: 'est1@grayco-cs.com', pmEmail: 'pm1@grayco-cs.com' }, n: 2, count: 1 });
  ok('E9 Saturday: the addendum alert is posted (🔔) but no text goes out (held for the week)', ev.sent && ev.post && TEXT.slice(t3n).length >= 1 && TEXT.slice(t3n).every(t => t.held && !t.emergency), TEXT.slice(t3n));
  /* the unsure e-mail → office + estimators, in the normal list */
  CLOCK = Date.parse('2026-12-08T16:30:00Z');
  const n4 = POSTS.length;
  await BI._test.planPickMail({ subject: 'Plans available: Acme Something', text: 'Plans are now available. Download documents.', html: '<a href="https://files.example-arch.test/Drawings.pdf">Download Drawings</a>', from: { email: 'x@example.test' } }, []);
  const q = POSTS.slice(n4).find(p => p.pp.kind === 'question');
  ok('E10 an unsure plan e-mail → "📐 Which lead are these plans for?" to the office and the estimators (not PMs / field)', q && ['office1@grayco-cs.com', 'est1@grayco-cs.com', 'est2@grayco-cs.com'].every(e => q.tags.includes(e)) && !q.tags.some(e => /^(pm|field|owner)/.test(e)), q && q.tags);
  /* recipients, pure */
  const P = { users: USERS, owners: ['owner1@grayco-cs.com'] };
  ok('E11 a held bid (Suggested — waiting) → the office (NOTIFYROUTE: not the Owners), not the suggested estimator', JSON.stringify(PA.recipients({ kind: 'plans', item: { id: 'x', estimatorEmail: 'est1@grayco-cs.com', hold: { state: 'held' } } }, P).sort()) === JSON.stringify(['office1@grayco-cs.com']));
  ok('E12 the estimator who checked for plans himself is not told of his own pull', (await PA.notify({ kind: 'plans', item: { id: 'LI-self', title: 'Self', estimatorEmail: 'est1@grayco-cs.com' }, files: [{ hash: 'zz' }], sheets: 1, specs: 0 }, { email: 'est1@grayco-cs.com' })).to.length === 0);
}

/* ── L. GrayCo's signed-in plan-room project lists → bid leads, the BuildingConnected way ── */
{
  const BA = require(path.join(BUILD, 'netlify/functions/_lib/bid-alerts.js')), BW = require(path.join(BUILD, 'netlify/functions/bid-watch.js'));
  const mk0 = BA.make, NEW = [];
  BA.make = d => Object.assign({}, mk0(d), { notifyNew: async (added) => { if ((added || []).length) NEW.push((added || []).map(x => ({ id: x.id, title: x.title, source: x.source, type: x.type, estimatorEmail: x.estimatorEmail || '', hold: !!x.hold }))); return { sent: (added || []).length }; } });
  const CARDS = {}, LISTED = [];
  const card = (id, name, due, loc, status) => '<a class="row" href="/projects/' + id + '/details/p-' + id + '"><div class="name">' + name + '</div><div class="bid-date">' + due + '</div><div class="location">' + loc + '</div><div class="company">Acme Owner Co</div>' + (status ? '<div class="status">' + status + '</div>' : '') + '</a>';
  const pf0 = planFetch;
  planFetch = async (u, o) => {
    const url = new URL(String(u)), ck = String(((o || {}).headers || {}).Cookie || '');
    if (url.hostname === 'nominatim.openstreetmap.org') return jsr(200, /denver/i.test(url.searchParams.get('city') || '') ? [{ lat: '39.74', lon: '-104.99' }] : [{ lat: '35.15', lon: '-90.05' }]);
    if (url.hostname === 'www.mrplanroom.com' && /session=auth-ok/.test(ck)) {
      if (url.pathname === '/projects') { LISTED.push(1); return resp(200, '<html><body><h1>Projects</h1>' + Object.values(CARDS).join('') + '<a href="/auth/logout">Log out</a></body></html>'); }
      const pm = /^\/projects\/(300\d\d)\/(plans|specs|addenda|details)\//.exec(url.pathname);
      if (pm) return resp(200, pm[2] === 'plans' ? tab(row(6000 + +pm[1].slice(-2), 'A1.01 Floor Plan ' + pm[1] + '.pdf')) : pm[2] === 'details' ? '<html><body><div class="project-name">P</div></body></html>' : tab(''));
    }
    return pf0(u, o);
  };
  BI._fetch = planFetch;
  const now0 = BI._now; CLOCK = Date.parse('2026-12-08T16:00:00Z'); BI._now = () => CLOCK;   /* Tue 10 AM Central */
  const items = () => arr(kv('gc_lead_inbox'));
  function arr(v){ return Array.isArray(v) ? v : []; }
  /* a BuildingConnected invitation first (the fixture the plan-room leads are compared with) */
  const bc = BW._test.bcRecord({ id: 'bcHarbor01', name: 'Harbor Fire Station', location: { city: 'Memphis', state: 'TN' }, dueAt: '2026-12-19T20:00:00Z' });
  { const results = []; let stored = []; await BI._lib.kvCas('gc_lead_inbox', v => { let l = arr(v); results.length = 0; const o = BI._lib.upsert(l, bc); l = o.items; results.push(o); stored = l; return l; }); await BI._lib.afterStore(results, stored); }
  const nBc = NEW.length, bcCall = NEW[nBc - 1];
  CARDS[30001] = card(30001, 'Riverside Clinic Reroof', '12/18/26 2:00pm', 'Memphis, TN');
  CARDS[30002] = card(30002, 'Old School Gym', '11/01/26', 'Memphis, TN', 'Bidding Closed');
  CARDS[30003] = card(30003, 'Far Away Depot', '12/20/26', 'Denver, CO');
  const n0 = POSTS.length;
  const r1 = await BI._test.planRoomLeads({ budgetMs: 60000 });
  const lead = items().filter(x => arr(x.watchKeys).includes('pr:MR:30001'));
  ok('L1 a new project on GrayCo\'s MR project list → ONE bid lead: "MR Plan Room", its bid date / time, the plan-room link, key pr:MR:30001 (closed and 900-mile-away ones skipped)', r1.added === 1 && lead.length === 1 && lead[0].source === 'MR Plan Room' && lead[0].bidDue === '2026-12-18T14:00' && lead[0].city === 'Memphis' && lead[0].plansLinks[0].url === 'https://www.mrplanroom.com/projects/30001/details/p-30001' && r1.closed === 1 && r1.tooFar === 1 && !items().some(x => /Far Away|Old School/.test(x.title)), [r1, lead]);
  const plCall = NEW[NEW.length - 1];
  ok('L2 … the same new-lead alert call as a BuildingConnected invitation (one lead, bid type, routed the same way)', NEW.length === nBc + 1 && plCall.length === 1 && bcCall.length === 1 && plCall[0].type === bcCall[0].type && plCall[0].estimatorEmail === bcCall[0].estimatorEmail && plCall[0].hold === bcCall[0].hold, [bcCall, plCall]);
  const st = kv(BI._test.ppKey(lead[0].id)) || {};
  const pin = POSTS.slice(n0).filter(p => p.pp.kind === 'plans' && /Riverside Clinic Reroof/.test(p.text));
  ok('L3 … then its plans are pulled (signed in) and "📐 Plans in for Riverside Clinic Reroof" goes out once', arr(st.files).some(f => /A1\.01 Floor Plan 30001/.test(f.name)) && pin.length === 1, [st, POSTS.slice(n0).map(p => p.text)]);
  const n1 = items().length, a1 = NEW.length, p1 = POSTS.length;
  const r2 = await BI._test.planRoomLeads({ budgetMs: 60000 });
  ok('L4 the list read again → nothing new (no lead, no alert)', r2.added === 0 && items().length === n1 && NEW.length === a1 && POSTS.length === p1, r2);
  /* the same project from BuildingConnected → one lead */
  CARDS[30004] = card(30004, 'Harbor Fire Station', '12/19/26 2:00pm', 'Memphis, TN');
  const r3 = await BI._test.planRoomLeads({ budgetMs: 60000 });
  const hb = items().filter(x => /Harbor Fire Station/.test(x.title) && x.status !== 'merged');
  ok('L5 the same project already in from BuildingConnected → still ONE lead (the plan-room link and key join it; no second new-lead alert)', r3.added === 0 && hb.length === 1 && arr(hb[0].watchKeys).includes('pr:MR:30004') && arr(hb[0].watchKeys).includes('bc:bcHarbor01') && NEW.length === a1, [r3, hb.map(x => ({ id: x.id, wk: x.watchKeys, st: x.status }))]);
  /* dismissed → never back, even when the "seen" list is forgotten */
  const L0 = items(); L0.find(x => arr(x.watchKeys).includes('pr:MR:30001')).status = 'dismissed'; put('gc_lead_inbox_kv', 'gc_lead_inbox', L0);
  delete T.gc_lead_inbox_kv[BI._test.KV_PPLIST];
  const r4 = await BI._test.planRoomLeads({ budgetMs: 60000 });
  ok('L6 a dismissed plan-room lead never comes back (even with the seen list forgotten): no lead, no alert', r4.added === 0 && items().filter(x => arr(x.watchKeys).includes('pr:MR:30001')).length === 1 && items().find(x => arr(x.watchKeys).includes('pr:MR:30001')).status === 'dismissed' && NEW.length === a1, r4);
  /* already on the bid portal → no lead */
  BI._test.ppJobs = async () => [{ id: 'j_lake', title: 'Lakeview Library Roof', status: 'open', plansLinks: [{ url: 'https://www.mrplanroom.com/projects/30006/details/p-30006' }] }];
  CARDS[30006] = card(30006, 'Lakeview Library Roof', '12/21/26', 'Memphis, TN');
  const r5 = await BI._test.planRoomLeads({ budgetMs: 60000 });
  ok('L7 a project already on the bid portal (the same plan-room project) → no second lead', r5.added === 0 && r5.onPortal === 1 && !items().some(x => /Lakeview/.test(x.title)), r5);
  delete BI._test.ppJobs;
  /* quiet hours: the ~5:15 AM run finds a new project → the lead is made, its texts wait until 7 AM */
  CLOCK = Date.parse('2026-12-09T11:15:00Z');
  CARDS[30007] = card(30007, 'Eastside Senior Center', '12/22/26 10:00am', 'Memphis, TN');
  const t7 = TEXT.length, p7 = POSTS.length;
  const r6 = await BI._test.planPickNightly({ budgetMs: 120000 });
  const tx7 = TEXT.slice(t7);
  ok('L8 at 5:15 AM (the plan-room run) a new project → its lead and the alerts, with every text held by the quiet hours', r6.list && r6.list.added === 1 && POSTS.slice(p7).some(p => /Eastside Senior Center/.test(p.text)) && tx7.length >= 1 && tx7.every(x => x.held), [r6.list, tx7]);
  /* the afternoon sweep: once a day, in the 1 PM Central hour */
  CLOCK = Date.parse('2026-12-09T16:05:00Z'); const d0 = await BI._test.planRoomLeadsDaily();
  CLOCK = Date.parse('2026-12-09T19:05:00Z'); const d1 = await BI._test.planRoomLeadsDaily(); const d2 = await BI._test.planRoomLeadsDaily();
  ok('L9 the daytime sweep (bid-alerts every 10 min) reads the lists once a day, in the 1 PM Central hour', /not 1 PM/.test(d0.skipped) && d1 && !d1.skipped && /done today/.test(d2.skipped), [d0, d1, d2]);
  const ba = require('fs').readFileSync(path.join(BUILD, 'netlify/functions/bid-alerts.js'), 'utf8');
  ok('L10 … hooked into the existing bid-alerts schedule (no new timer)', /planRoomLeadsDaily/.test(ba));
  /* the parser alone: a table-row layout and the next page */
  const P2 = PP.parseProjects('<table><tr><td><a href="/projects/41001/details/x">Hill Park Pavilion</a></td><td>Bid Date: 1/5/27 2:00 PM</td><td>Project #: 2026-118</td></tr></table><a rel="next" href="/projects?page=2">Next</a>', 'https://www.mrplanroom.com/projects');
  ok('L11 the list parser also reads a table-row layout (name, bid date / time, project #) and the next page link', P2.projects.length === 1 && P2.projects[0].title === 'Hill Park Pavilion' && P2.projects[0].due === '2027-01-05T14:00' && P2.projects[0].number === '2026-118' && P2.next === 'https://www.mrplanroom.com/projects?page=2', P2);
  ok('L12 the project list was read signed in, politely (robots.txt first)', LISTED.length >= 5 && CALLS.some(c => /mrplanroom\.com\/robots\.txt/.test(c.u)));
  BA.make = mk0; BI._now = now0; CLOCK = Date.parse('2026-12-08T16:00:00Z');
}

/* ── P. 📢 Ready to post: one bid portal draft per lead once its plans are in (the real bid-hub postjob / addendum, an in-memory bid site) ── */
{
  function arr(v){ return Array.isArray(v) ? v : []; }
  const SP = {}, SPW = [];
  const g0 = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    u = String(u); o = o || {}; const m = (o.method || 'GET').toUpperCase();
    const mm = /^https:\/\/sb\.test\/rest\/v1\/sp_rows(?:\?(.*))?$/.exec(u);
    if (mm) {
      const q = new URLSearchParams(mm[1] || '');
      if (m === 'POST') { arr(JSON.parse(o.body || '[]')).forEach(r => { SP[r.key || (r.collection + '/' + r.id)] = Object.assign({}, r, { key: r.key || (r.collection + '/' + r.id) }); SPW.push(r); }); return jsr(201, ''); }
      if (m === 'DELETE') return jsr(204, '');
      let rows = Object.values(SP);
      for (const [k, v] of q.entries()) { if (/^(select|order|limit|on_conflict)$/.test(k)) continue;
        if (/^eq\./.test(v)) rows = rows.filter(r => String(r[k] == null ? '' : r[k]) === v.slice(3));
        else if (/^in\./.test(v)) { const vs = v.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); rows = rows.filter(r => vs.includes(String(r[k]))); } }
      return jsr(200, rows);
    }
    return g0(u, o);
  };
  const PFILES = { 30020: { add: [] }, 30021: { add: [] }, 30022: { add: [] } };
  const pf1 = planFetch;
  planFetch = async (u, o) => {
    const url = new URL(String(u)), ck = String(((o || {}).headers || {}).Cookie || '');
    const pm = /^\/projects\/(3002\d)\/(plans|specs|addenda|details)\//.exec(url.pathname);
    if (url.hostname === 'www.mrplanroom.com' && /session=auth-ok/.test(ck) && pm) { const P = PFILES[pm[1]] || { add: [] }, b = +pm[1] * 10;
      if (pm[2] === 'plans') return resp(200, tab(row(b + 1, 'A1.01 Floor Plan.pdf') + row(b + 2, 'A2.01 Roof Plan.pdf')));
      if (pm[2] === 'specs') return resp(200, tab(row(b + 3, 'Project Manual.pdf') + row(b + 4, 'Bid Form.pdf')));
      if (pm[2] === 'addenda') return resp(200, tab(P.add.map(n => row(b + 10 + n, 'Addendum ' + n + ' - Revised Roof Plan.pdf')).join('')));
      return resp(200, '<html><body><div class="project-name">P</div></body></html>'); }
    return pf1(u, o);
  };
  BI._fetch = planFetch;
  CLOCK = Date.parse('2026-12-08T16:00:00Z'); const now0 = BI._now; BI._now = () => CLOCK;
  const L0 = arr(kv('gc_lead_inbox'));
  const mk = (id, n, title, addr) => ({ id, title, status: 'imported', leadId: 'L-' + id, rev: 1, bidDue: '2026-12-28T14:00', address: addr || '', city: 'Memphis', state: 'TN', estimator: 'Estimator A', estimatorEmail: 'est1@grayco-cs.com', type: 'commercial', receivedAt: '2026-12-05T10:00:00Z', plansLinks: [{ url: 'https://www.mrplanroom.com/projects/' + n + '/details/p-' + n, label: 'Open on MR Plan Room' }] });
  put('gc_lead_inbox_kv', 'gc_lead_inbox', L0.concat([mk('LI-rdy1', 30020, 'Northgate Clinic Reroof', '100 Main St'), mk('LI-rdy2', 30021, 'Southgate Depot', '5 Dock Rd'), mk('LI-rdy3', 30022, 'Westgate Library', '77 Oak Ave')]));
  const readyAs = async who => (await call(who, 'GET', { ready: '1' })).j;
  const n0 = POSTS.length;
  await BI._test.planPickRun(['LI-rdy1'], { by: 'test', budgetMs: 60000 });
  let est = await readyAs('est');
  const d1 = arr(est.drafts).find(d => d.id === 'LI-rdy1');
  const rdyPosts = () => POSTS.filter(p => p.pp.kind === 'ready' && /Northgate/.test(p.text));
  ok('P1 plans in → ONE draft on ✅ Approvals: "📢 Ready to post: Northgate Clinic Reroof — 2 plans, 1 spec" (the bid form is not in it), prefilled (our due, subs one business day before, plan-room link)', d1 && d1.title === '📢 Ready to post: Northgate Clinic Reroof — 2 plans, 1 spec' && !d1.files.some(f => /Bid Form/.test(f.name)) && d1.body.ourDue === '2026-12-28' && d1.body.due === '2026-12-25' && d1.body.links[0].url === 'https://www.mrplanroom.com/projects/30020/details/p-30020' && d1.canPost, d1);
  ok('P2 … told once the normal way: to the bid’s estimator (NOTIFYROUTE: the Owners see it in ✅ Approvals)', rdyPosts().length === 1 && JSON.stringify(rdyPosts()[0].tags.slice().sort()) === JSON.stringify(['est1@grayco-cs.com']), rdyPosts().map(p => [p.text, p.tags]));
  PFILES[30020].add = [1];
  await BI._test.planPickRun(['LI-rdy1'], { by: 'test', budgetMs: 60000 });
  est = await readyAs('est');
  ok('P3 a re-run (Addendum 1 came) updates the same draft — still one, no second alert', arr(est.drafts).filter(d => d.id === 'LI-rdy1').length === 1 && est.drafts.find(d => d.id === 'LI-rdy1').counts.addenda === 1 && rdyPosts().length === 1, est.drafts);
  const o2 = await readyAs('office'), e2 = await readyAs('est2');
  ok('P4 the office sees an assigned bid’s draft and may post it (owner 12/9); another estimator sees nothing', arr(o2.drafts).some(d => d.id === 'LI-rdy1' && d.canPost) && !arr(e2.drafts).some(d => d.id === 'LI-rdy1'), [o2.drafts, e2.drafts]);
  put('gc_kv', 'gc_lead_keep', JSON.stringify({ recs: [{ k: ['id:L-LI-rdy1'], f: { prio: { v: 10, at: '2026-12-06T10:00:00.000Z', by: 'Estimator A' } } }] }));   /* patch PRIO10: only a priority-10 lead goes on the bid portal */
  const pr0 = await call('est', 'POST', {}, { op: 'ready.post', id: 'LI-rdy1' }); ok('P4b the 10 was not set by an admin: the estimator alone does not put it on the portal (owner 12/28)', pr0.code !== 200 && !Object.values(SP).some(r => r.collection === 'jobs'), pr0);
  const pr = await call('owner', 'POST', {}, { op: 'ready.post', id: 'LI-rdy1' });
  const jobs1 = Object.values(SP).filter(r => r.collection === 'jobs');
  const job1 = jobs1[0] && jobs1[0].data, plans1 = arr((Object.values(SP).find(r => r.collection === 'plans') || {}).data && Object.values(SP).find(r => r.collection === 'plans').data.items);
  ok('P5 📢 Post → bid-hub postjob: ONE bid job, linked to the lead, the plans / spec / addendum copied — never the bid form', pr.code === 200 && pr.j.mode === 'post' && jobs1.length === 1 && job1.crmLeadId === 'L-LI-rdy1' && job1.title === 'Northgate Clinic Reroof' && plans1.length === 4 && !plans1.some(f => /Bid Form/.test(f.name)) && !JSON.stringify(SPW).includes('Bid Form'), [pr.j, jobs1.length, plans1.map(f => f.name)]);
  await BI._test.planPickRun(['LI-rdy1'], { by: 'test', budgetMs: 60000 });
  est = await readyAs('est');
  ok('P6 posted → off ✅ Approvals; a re-run with nothing new brings nothing back', !arr(est.drafts).some(d => d.id === 'LI-rdy1'), est.drafts);
  PFILES[30020].add = [1, 2]; const nr = rdyPosts().length;
  await BI._test.planPickRun(['LI-rdy1'], { by: 'test', budgetMs: 60000 });
  est = await readyAs('est'); const d6 = arr(est.drafts).find(d => d.id === 'LI-rdy1');
  ok('P7 the job is already posted → only the NEW addendum (1 file) as "📢 New for the bid portal", told once', d6 && d6.mode === 'addendum' && d6.files.length === 1 && /Addendum 2/.test(d6.files[0].name) && POSTS.filter(p => p.pp.kind === 'ready' && /New for the bid portal: Northgate/.test(p.text)).length === 1, d6);
  const pa = await call('owner', 'POST', {}, { op: 'ready.post', id: 'LI-rdy1' });
  const job1b = Object.values(SP).filter(r => r.collection === 'jobs');
  ok('P8 📢 Post → bid-hub addendum on that job (Addendum 2, its one file); never a second job', pa.code === 200 && pa.j.mode === 'addendum' && job1b.length === 1 && arr(job1b[0].data.addenda).length === 1 && job1b[0].data.addenda[0].num === 2 && job1b[0].data.addenda[0].files.length === 1, [pa.j, job1b.map(r => r.data.addenda)]);
  /* ✕ Not for portal stays dismissed */
  await BI._test.planPickRun(['LI-rdy2'], { by: 'test', budgetMs: 60000 });
  const own = await readyAs('owner');
  const dm = await call('owner', 'POST', {}, { op: 'ready.dismiss', id: 'LI-rdy2' });
  PFILES[30021].add = [1]; const nd = POSTS.filter(p => p.pp.kind === 'ready' && /Southgate/.test(p.text)).length;
  await BI._test.planPickRun(['LI-rdy2'], { by: 'test', budgetMs: 60000 });
  const own2 = await readyAs('owner'), rec = kv('gc_portal_ready').drafts['LI-rdy2'];
  ok('P9 ✕ Not for portal → dismissed and logged (by Owner 1); a later pull (Addendum 1) never brings it back, no alert', arr(own.drafts).some(d => d.id === 'LI-rdy2') && dm.code === 200 && !arr(own2.drafts).some(d => d.id === 'LI-rdy2') && rec.state === 'dismissed' && rec.dismissedBy === 'Owner 1' && POSTS.filter(p => p.pp.kind === 'ready' && /Southgate/.test(p.text)).length === nd, rec);
  /* a job made on the bid site first (same title + street address) → no second post: the new files only, as an addendum */
  SP['jobs/j_site1'] = { key: 'jobs/j_site1', collection: 'jobs', id: 'j_site1', job_id: 'j_site1', data: { id: 'j_site1', title: 'Westgate Library', address: '77 Oak Ave, Memphis, TN', status: 'open', crmFileRefs: [] } };
  await BI._test.planPickRun(['LI-rdy3'], { by: 'test', budgetMs: 60000 });
  const d9 = arr((await readyAs('est')).drafts).find(d => d.id === 'LI-rdy3');
  ok('P10 the same job already on the bid portal (bsfill: title + street address) → an addendum draft for that job, never a second post', d9 && d9.mode === 'addendum' && d9.jobId === 'j_site1', d9);
  /* ✏️ Review: posted through the 📢 Put on bid portal form (here: a job with only one of the pulled files) → done; the rest come back as an addendum draft */
  put('gc_lead_inbox_kv', 'gc_lead_inbox', arr(kv('gc_lead_inbox')).concat([mk('LI-rdy4', 30023, 'Eastgate Fire Hall', '9 Pine St')]));
  await BI._test.planPickRun(['LI-rdy4'], { by: 'test', budgetMs: 60000 });
  const f4 = arr(kv(BI._test.ppKey('LI-rdy4')).files).filter(f => /A1\.01/.test(f.name))[0];
  SP['jobs/j_form4'] = { key: 'jobs/j_form4', collection: 'jobs', id: 'j_form4', job_id: 'j_form4', data: { id: 'j_form4', title: 'Eastgate Fire Hall', status: 'open', crmLeadId: 'L-LI-rdy4', crmFileRefs: [f4.ref] } };
  const dn = await call('est', 'POST', {}, { op: 'ready.done', id: 'LI-rdy4', jobId: 'j_form4' });
  const d4 = arr((await readyAs('est')).drafts).find(d => d.id === 'LI-rdy4');
  ok('P12 ✏️ Review → posted through the form → done; the pulled plans the form did not carry come back once as an addendum for that job', dn.code === 200 && d4 && d4.mode === 'addendum' && d4.jobId === 'j_form4' && d4.files.length === 2 && !d4.files.some(f => /A1\.01/.test(f.name)), [dn.j, d4]);
  ok('P11 no password / login in any draft or bid job', !leaks(JSON.stringify(SP) + JSON.stringify(T.gc_lead_inbox_kv.gc_portal_ready || {})).length && !JSON.stringify(T.gc_lead_inbox_kv.gc_portal_ready || {}).includes(USER));
  globalThis.fetch = g0; BI._now = now0; CLOCK = Date.parse('2026-12-08T16:00:00Z');
}

/* ── C (end). remove; no SQL ── */
let rm = await call('owner', 'POST', {}, { op: 'login.remove', key: 'MR' });
const rec3 = kv('srv_planroom_logins');
ok('C22 an Owner removes the MR login: the encrypted login is wiped, the entry kept (removed, by Owner 1)', rm.code === 200 && !rec3.sites.MR.enc && rec3.sites.MR.removedBy === 'Owner 1' && rec3.log.some(l => l.op === 'removed' && l.key === 'MR'), rec3.sites.MR);
process.env.PLANROOM_MR_USER = ENVUSER; process.env.PLANROOM_MR_PASS = ENVPASS;
const aE = await call('owner', 'GET', { admin: '1' });
ok('C23 with no CRM login, the Netlify one is the fallback (shown as "on Netlify", no value)', aE.j.sites.find(x => x.key === 'MR').src === 'env' && !leaks(aE.raw).length);
delete process.env.PLANROOM_MR_USER; delete process.env.PLANROOM_MR_PASS;
NOSQL = true; BI._test.resetKvTable();
const ns = await call('owner', 'POST', {}, { op: 'login.save', key: 'A2H', user: USER, pass: PASS });
ok('C24 the service-only table missing → "Needs the SQL run: docs/lead-inbox.sql" and NOTHING saved anywhere', ns.code === 503 && /Needs the SQL run/.test(ns.j.error) && !leaks(JSON.stringify(T)).length, ns.j);
NOSQL = false; BI._test.resetKvTable();

/* ── secrets, everywhere ── */
ok('S1 no API answer ever carried a password (or the full login)', !ANSWERS.some(b => leaks(b).length || b.includes(USER)), ANSWERS.filter(b => leaks(b).length).map(b => b.slice(0, 200)));
ok('S2 no console line carried a password', !leaks(logs.join('\n')).length);
ok('S3 no kv row in any table carries a password', !leaks(JSON.stringify(T)).length);
ok('S4 no alert / To-Do / push / text carried one', !leaks(JSON.stringify([POSTS, TODOS, PUSH, TEXT])).length);
ok('S5 nothing went out by e-mail / text provider / AI', SENT.length === 0, SENT);
console.log = cl; console.error = ce; console.warn = cw;
const pass = R.filter(Boolean).length; console.log('\n' + pass + ' / ' + R.length + ' passed');
process.exit(pass === R.length ? 0 : 1);
