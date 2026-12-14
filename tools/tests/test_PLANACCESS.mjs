// test_PLANACCESS.mjs <build-dir> [shot-dir] — patch PLANACCESS (owner 12/14: "Make sure all PMs and estimators that need to get into our plan
// rooms for plans or for sending bids in can get in and stay signed in to those plan rooms"). Offline: a made-up plan room served by a fake
// fetch, an in-memory database, made-up logins (no real account, nothing reaches the network).
//   S. server (bid-inbox ?planpick=1): by ROLE — Admin / PM / estimator use the logins, other staff and a sub get 403; the list never carries
//      a password; Copy login / Copy password (op room.reveal) returns one value on request and is logged (who / when) first; Team access is
//      Admin only; a link-only plan room keeps a shared login for people.
//   K. staying signed in: the plan room's session cookies kept server-side (encrypted), reused on the next run (no new sign-in), an expired
//      session → one automatic re-login with the stored login, a refused re-login → ONE "⚠ Sign-in failed for <site> — check the password"
//      alert per plan room per day + the Admin card; no password in any row, answer or console line.
//   U. the page (planaccess.js on a small offline page): PM / estimator see 📐 Plan rooms; the password is not in the page until the click,
//      and not after it either (clipboard only); the lead's "Open plans" row; any plan-room link → Copy bar + "Keep me signed in" tip; a sub
//      sees nothing; an Admin gets the failure card, Team access and the Invite steps (nothing sent); no popups; phone width fits.
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const USER = 'pa-shared@example.test', PASS = 'Pa-Fake-S3cret-k7', ROT = 'Pa-Rotated-x2', BCUSER = 'pa-bc@example.test', BCPASS = 'Pa-Bc-Fake-p4';
const SECRETS = [PASS, ROT, BCPASS, encodeURIComponent(PASS)];
const leaks = t => SECRETS.filter(x => String(t).includes(x));
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test_service_key_0123456789', ANTHROPIC_API_KEY: '', PLANS_FETCH: '0', BID_PORTAL_DRAFTS: '0', BID_ALERTS_OFF: '1', LEAD_HOLD: '0', URL: '', DEPLOY_PRIME_URL: '', CRM_URL: 'https://crm.grayco-cs.com', PLANPICK_READY_OFF: '1' });
delete process.env.PLANROOM_ENC_KEY;

/* ── a fake MR-like plan room with real sessions: each sign-in makes a new session id; "expire" ends them all ── */
function resp(status, body, type, extra){
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body || '')), hs = Object.assign({ 'content-type': type || 'text/html; charset=utf-8' }, (extra && extra.headers) || {}), cookies = (extra && extra.cookies) || [];
  return { ok: status >= 200 && status < 300, status, headers: { get: k => { k = String(k).toLowerCase(); if (k === 'set-cookie') return cookies.join(', '); if (k === 'content-length') return String(buf.length); return hs[k] || ''; }, getSetCookie: () => cookies.slice() },
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), text: async () => buf.toString('utf8'), json: async () => JSON.parse(buf.toString('utf8') || 'null') };
}
function pdf(tag){ const b = Buffer.alloc(1500, 0x20); b.write('%PDF-1.4\n% ' + tag + '\n'); return b; }
const LOGIN = '<html><body><form method="POST" action="/auth/login"><input type="hidden" name="_token" value="t1"><input type="email" name="email"><input type="password" name="password"><button>Login</button></form></body></html>';
const row = (id, name) => '<tr class="file file-' + id + '"><td>' + name + '</td><td>1 MB</td><td><a class="download" href="/projects/11447/files/' + id + '/download">Download</a></td></tr>';
const tab = rows => '<html><body><div class="project-name">P</div><table>' + rows + '</table><a href="/auth/logout">Log out</a></body></html>';
const SITE = { user: USER, pass: PASS, live: new Set(), n: 0, posts: 0 };
async function planFetch(u, o){
  o = o || {}; u = String(u); const url = new URL(u), m = (o.method || 'GET').toUpperCase(), ck = String((o.headers || {}).Cookie || '');
  if (!/(^|\.)mrplanroom\.com$/.test(url.hostname)) throw new Error('NETWORK ' + url.hostname);
  const p = url.pathname, sid = (/session=(s\d+)/.exec(ck) || [])[1];
  if (p === '/robots.txt') return resp(200, 'User-agent: *\nAllow: /\n', 'text/plain');
  if (p === '/auth/login' && m === 'GET') return resp(200, LOGIN, null, { cookies: ['anon=1; path=/'] });
  if (p === '/auth/login' && m === 'POST') { SITE.posts++; const b = new URLSearchParams(o.body || ''); if (b.get('email') === SITE.user && b.get('password') === SITE.pass) { const id = 's' + (++SITE.n); SITE.live.add(id); return resp(302, '', null, { headers: { location: '/dashboard' }, cookies: ['session=' + id + '; path=/'] }); } return resp(200, LOGIN); }
  if (!sid || !SITE.live.has(sid)) return resp(302, '', null, { headers: { location: '/auth/login' } });
  if (p === '/dashboard') return resp(200, '<html><body>Hi <a href="/auth/logout">Log out</a></body></html>');
  const t = /^\/projects\/11447\/(plans|specs|addenda|details)\//.exec(p);
  if (t) { if (t[1] === 'plans') return resp(200, tab(row(5001, 'A1.01 Floor Plan.pdf'))); if (t[1] === 'specs') return resp(200, tab(row(5101, 'Project Manual.pdf'))); return resp(200, '<html><body><div class="project-name">P</div><a href="/auth/logout">Log out</a></body></html>'); }
  if (/\/files\/\d+\/download$/.test(p)) return resp(200, pdf('f' + p), 'application/pdf');
  return resp(404, 'nf');
}

/* ── the in-memory database ── */
const T = { gc_lead_inbox_kv: {}, gc_kv: {}, gc_admin_kv: {} };
const put = (tb, k, v) => { T[tb][k] = { key: k, value: v, updated_at: new Date(Date.now() + Math.random() * 1000).toISOString() }; };
const jsr = (st, v) => resp(st, JSON.stringify(v), 'application/json');
globalThis.fetch = async (u, o) => {
  o = o || {}; const m = (o.method || 'GET').toUpperCase(); u = String(u);
  if (/api\.resend\.com|api\.twilio\.com|api\.anthropic\.com|fcm\.googleapis|push/.test(u)) return jsr(500, {});
  const mm = /^https:\/\/sb\.test\/rest\/v1\/([a-z_]+)(?:\?(.*))?$/.exec(u);
  if (mm) {
    const tb = mm[1], q = new URLSearchParams(mm[2] || '');
    if (!T[tb]) return jsr(200, []);
    if (m === 'GET') { const k = q.get('key') || ''; if (/^eq\./.test(k)) { const r = T[tb][k.slice(3)]; return jsr(200, r ? [r] : []); } if (/^in\./.test(k)) { const ks = k.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return jsr(200, ks.map(x => T[tb][x]).filter(Boolean)); } return jsr(200, Object.values(T[tb]).slice(0, 1)); }
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => { if (/ignore-duplicates/.test(String((o.headers || {}).Prefer)) && T[tb][x.key]) return; put(tb, x.key, x.value); }); return jsr(201, ''); }
    if (m === 'PATCH') { const k = (q.get('key') || '').slice(3), at = (q.get('updated_at') || '').slice(3); const r = T[tb][k]; if (!r || (at && r.updated_at !== at)) return jsr(200, []); const b = JSON.parse(o.body); put(tb, k, b.value); return jsr(200, [T[tb][k]]); }
  }
  if (/sb\.test/.test(u)) return jsr(200, []);
  return planFetch(u, o);
};
const logs = []; const cl = console.log, ce = console.error, cw = console.warn;
const cap = f => (...a) => { logs.push(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')); f(...a); };
console.error = cap(ce); console.warn = cap(cw);
const quiet = f => (...a) => { const t = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); logs.push(t); if (/^(PASS|FAIL)/.test(t)) f(...a); };
console.log = quiet(cl);

/* made-up people (roles only) */
const USERS = [
  { id: 'u1', name: 'Owner One', email: 'owner1@grayco-cs.com', role: 'Admin', payType: 'owner', title: 'Owner 1', active: true },
  { id: 'u3', name: 'Office A', email: 'office1@grayco-cs.com', role: 'Office', title: 'Office Manager', active: true },
  { id: 'u4', name: 'PM A', email: 'pm1@grayco-cs.com', role: 'Project Manager', title: 'Project Manager', active: true },
  { id: 'u5', name: 'Estimator A', email: 'est1@grayco-cs.com', role: 'Estimator', title: 'Estimator', active: true },
  { id: 'u7', name: 'Field A', email: 'field1@grayco-cs.com', role: 'Field', title: 'Crew Lead', active: true }];
put('gc_kv', 'users', JSON.stringify(USERS)); put('gc_kv', 'gc_job_messages', '[]'); put('gc_kv', 'gc_office_tasks', '[]');
const MR_URL = 'https://www.mrplanroom.com/projects/11447/details/student-center';
put('gc_lead_inbox_kv', 'gc_lead_inbox', [{ id: 'LI-a', title: 'Student Center Updates', status: 'new', rev: 1, bidDue: '2026-12-30', estimatorEmail: 'est1@grayco-cs.com', receivedAt: '2026-12-10T10:00:00Z', plansLinks: [{ url: MR_URL }] }]);

const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
const PA = require(path.join(BUILD, 'netlify/functions/_lib/ppalert.js'));
const JM = require(path.join(BUILD, 'netlify/functions/_lib/jobmsgnotify.js'));
const LG = require(path.join(BUILD, 'netlify/functions/_lib/pplogin.js'));
BI._fetch = planFetch; BI._sleep = async () => {}; BI._ppPauseMs = 0; BI._now = () => Date.parse('2026-12-14T15:00:00Z');
BI._storeFile = async buf => { const h = crypto.createHash('sha256').update(buf).digest('hex'); return { ref: 'sb:crm-files/' + h + '.pdf', hash: h, stored: true }; };
BI._test.resetKvTable(); BI._test.ppUsers = async () => USERS;
const POSTS = [], TODOS = []; const CLOCK = Date.parse('2026-12-14T16:00:00Z');
PA._D.now = () => CLOCK; PA._D.people = async () => USERS; PA._D.owners = async () => ['owner1@grayco-cs.com'];
PA._D.post = async m => { if (POSTS.some(x => x.id === m.id)) return { ok: true }; POSTS.push(m); return { ok: true }; };
PA._D.todo = async t => { if (TODOS.some(x => x.id === t.id)) return { ok: true }; TODOS.push(t); return { ok: true }; };
PA._D.ping = async () => ({ ok: true }); PA._D.estMail = async () => ({ ok: true });
const JST = {}; PA._D.stateCas = async f => { const v = f(JSON.parse(JSON.stringify(JST))); if (v !== undefined) { Object.keys(JST).forEach(k => delete JST[k]); Object.assign(JST, v); } return true; };
let WHO = null; BI._test.staffAuth = async () => WHO;
const AS = { admin: { ok: true, email: 'owner1@grayco-cs.com', name: 'Owner One', admin: true, role: 'admin' }, pm: { ok: true, email: 'pm1@grayco-cs.com', name: 'PM A', admin: false, office: false, role: 'pm' },
  est: { ok: true, email: 'est1@grayco-cs.com', name: 'Estimator A', admin: false, office: false, role: 'staff' }, field: { ok: true, email: 'field1@grayco-cs.com', name: 'Field A', admin: false, office: false, role: 'staff' },
  office: { ok: true, email: 'office1@grayco-cs.com', name: 'Office A', admin: false, office: true, role: 'staff' }, sub: { ok: false, code: 403, error: 'Not on the GrayCo staff list.' } };
const ANSWERS = [];
const call = async (who, method, q, body) => { WHO = AS[who]; const r = await BI.handler({ httpMethod: method, queryStringParameters: Object.assign({ planpick: '1' }, q || {}), headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer x' }, body: body ? JSON.stringify(body) : '' }); ANSWERS.push(r.body); return { code: r.statusCode, j: JSON.parse(r.body || '{}'), raw: r.body, h: r.headers || {} }; };
const kv = k => { const r = T.gc_lead_inbox_kv[k]; return r ? r.value : null; };

/* ── S. roles, the list, Copy login / Copy password ── */
let r = await call('admin', 'POST', {}, { op: 'login.save', key: 'MR', user: USER, pass: PASS });
ok('S0 an Admin saves the MR login (as before)', r.code === 200 && r.j.ok, r.j);
const lists = {};
for (const who of ['admin', 'pm', 'est', 'field', 'office', 'sub']) lists[who] = await call(who, 'GET', { rooms: '1', url: MR_URL });
ok('S1 Admin, PM and estimator get 📐 Plan rooms (the lead\'s MR link matched)', ['admin', 'pm', 'est'].every(w => lists[w].code === 200 && lists[w].j.match === 'MR' && lists[w].j.sites.find(x => x.key === 'MR').saved), ['admin', 'pm', 'est'].map(w => lists[w].code));
ok('S2 other staff (field, office) and a sub get 403 — never widened', lists.field.code === 403 && lists.office.code === 403 && (lists.sub.code === 403 || lists.sub.code === 401), [lists.field.code, lists.office.code, lists.sub.code]);
ok('S3 no list answer carries the password or the whole login (masked only)', Object.values(lists).every(x => !leaks(x.raw).length && !x.raw.includes(USER)) && /pa…@example\.test/.test(lists.pm.raw));
ok('S4 only an Admin gets the copy log and the staff checklist', Array.isArray(lists.admin.j.uses) && Array.isArray(lists.admin.j.staff) && lists.admin.j.staff.some(p => p.name === 'PM A') && lists.pm.j.uses === undefined && lists.pm.j.staff === undefined);
const rp = await call('pm', 'POST', {}, { op: 'room.reveal', key: 'MR', field: 'pass' }), ru = await call('est', 'POST', {}, { op: 'room.reveal', key: 'MR', field: 'user' });
ok('S5 a PM copies the password, an estimator the login — one value each, on request, no-store', rp.code === 200 && rp.j.value === PASS && ru.code === 200 && ru.j.value === USER && /no-store/.test(rp.h['Cache-Control'] || ''), [rp.code, ru.code]);
const rf = await call('field', 'POST', {}, { op: 'room.reveal', key: 'MR', field: 'pass' }), rs = await call('sub', 'POST', {}, { op: 'room.reveal', key: 'MR', field: 'pass' }), ro = await call('office', 'POST', {}, { op: 'room.reveal', key: 'MR', field: 'pass' });
ok('S6 field staff, the office and a sub cannot copy (403, no value)', [rf, rs, ro].every(x => (x.code === 403 || x.code === 401) && !leaks(x.raw).length), [rf.code, rs.code, ro.code]);
const rec = kv('srv_planroom_logins'), uses = (await call('admin', 'GET', { rooms: '1' })).j.uses;
ok('S7 every copy logged with who / when / plan room / what — never the value', uses.length === 2 && uses.some(u => u.by === 'PM A' && u.op === 'copied password' && u.key === 'MR' && u.at) && uses.some(u => u.by === 'Estimator A' && u.op === 'copied login') && !leaks(JSON.stringify(rec)).length && !JSON.stringify(rec.log).includes(USER), uses);
const tp = await call('pm', 'POST', {}, { op: 'room.team', key: 'BC', emails: ['pm1@grayco-cs.com'] }), ta = await call('admin', 'POST', {}, { op: 'room.team', key: 'BC', emails: ['pm1@grayco-cs.com', 'stranger@example.test'] });
const bcRow = (await call('pm', 'GET', { rooms: '1' })).j.sites.find(x => x.key === 'BC');
ok('S8 Team access: Admin only; only staff can be ticked; a PM sees who has their own BuildingConnected account (no e-mails)', tp.code === 403 && ta.code === 200 && ta.j.team.length === 1 && bcRow.teamSite && bcRow.team.length === 1 && bcRow.team[0].name === 'PM A' && bcRow.team[0].me && !bcRow.team[0].email, [tp.code, ta.j, bcRow && bcRow.team]);
const bs = await call('admin', 'POST', {}, { op: 'login.save', key: 'BC', user: BCUSER, pass: BCPASS }), bv = await call('pm', 'POST', {}, { op: 'room.reveal', key: 'BC', field: 'pass' });
ok('S9 a link-only plan room (BuildingConnected) keeps GrayCo\'s shared login for people; the CRM still never signs in there', bs.code === 200 && bv.code === 200 && bv.j.value === BCPASS && require(path.join(BUILD, 'netlify/functions/_lib/planpick.js')).credsOf({ key: 'BC', kind: 'linkonly' }, () => '') === null, [bs.code, bs.j.error, bv.code]);

/* ── K. staying signed in (the CRM's own automated pulls) ── */
delete T.gc_lead_inbox_kv.srv_planroom_sessions; SITE.live.clear(); SITE.posts = 0; await BI._test.planPickRun(['LI-a'], { by: 'test', budgetMs: 60000 });   /* S0's save already pulled LI-a (and kept a session): start clean */
const sess = kv('srv_planroom_sessions');
ok('K1 first run signs in once and keeps the session server-side, encrypted (the cookie value is not readable in the row)', SITE.posts === 1 && sess && sess.sites && sess.sites.MR && sess.sites.MR.enc.alg === 'AES-256-GCM' && !/"session":"s\d+"/.test(JSON.stringify(sess)) && !JSON.stringify(sess).includes('session=') && !leaks(JSON.stringify(sess)).length, [SITE.posts, sess && Object.keys(sess.sites || {})]);
SITE.posts = 0; let pr = await BI._test.planPickRun(['LI-a'], { by: 'test', budgetMs: 60000 });
ok('K2 next run reuses the kept session — no new sign-in', SITE.posts === 0 && pr.states['LI-a'] === 'ok', [SITE.posts, pr.states]);
SITE.live.clear(); SITE.posts = 0; pr = await BI._test.planPickRun(['LI-a'], { by: 'test', budgetMs: 60000 });
const failPosts = () => POSTS.filter(p => /^site\|MR\|/.test(p.pp && p.pp.key));
ok('K3 the session expired → signed in again automatically once with the stored login, pull OK, no failure alert', SITE.posts === 1 && pr.states['LI-a'] === 'ok' && failPosts().length === 0 && pr.sessions.kept.includes('MR'), [SITE.posts, pr.states, failPosts().length]);
SITE.live.clear(); SITE.pass = ROT; SITE.posts = 0; pr = await BI._test.planPickRun(['LI-a'], { by: 'test', budgetMs: 60000 });
ok('K4 the password changed on the site → the re-login is refused (one try), the kept session is dropped', SITE.posts === 1 && pr.states['LI-a'] === 'badlogin' && !(kv('srv_planroom_sessions').sites || {}).MR && pr.sessions.failed.includes('MR'), [SITE.posts, pr.states, pr.sessions]);
await BI._test.planPickRun(['LI-a'], { by: 'test', budgetMs: 60000 });
const fp = failPosts();
ok('K5 ONE "⚠ Sign-in failed for <site> — check the password" alert for the day (two failing runs), with one To-Do', fp.length === 1 && /⚠ Sign-in failed for MR Plan Room.* — check the password/.test(fp[0].text) && TODOS.filter(t => t.siteKey === 'MR').length === 1, fp.map(p => p.text));
const adm = await call('admin', 'GET', { rooms: '1' }), mrA = adm.j.sites.find(x => x.key === 'MR');
ok('K6 the Admin card: the plan room shows the automatic sign-in failure', mrA.fail && /Sign-in failed for MR/.test(mrA.fail.msg), mrA);
SITE.pass = PASS; await call('admin', 'POST', {}, { op: 'login.save', key: 'MR', user: USER, pass: PASS }); pr = await BI._test.planPickRun(['LI-a'], { by: 'test', budgetMs: 60000 });
const mrB = (await call('admin', 'GET', { rooms: '1' })).j.sites.find(x => x.key === 'MR');
ok('K7 back to working → the card clears and the session is kept again', !mrB.fail && pr.states['LI-a'] === 'ok' && (kv('srv_planroom_sessions').sites || {}).MR, [mrB.fail, pr.states]);
ok('K8 no password in any answer, database row, alert or console line', !leaks(ANSWERS.filter((a, i) => true).join('\n').replace(/"value":"[^"]*"/g, '')).length && !leaks(JSON.stringify(T)).length && !leaks(JSON.stringify(POSTS) + JSON.stringify(TODOS)).length && !leaks(logs.join('\n')).length);
const src = fs.readFileSync(path.join(BUILD, 'netlify/functions/_lib/ppsess.js'), 'utf8');
ok('K9 the sessions live only in the service-only table (never gc_kv / gc_admin_kv) and ride on existing server runs (no timers)', /gc_lead_inbox_kv/.test(src) && !/['"`]gc_kv['"`]|gc_admin_kv['"`]/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')) && !/setInterval|setTimeout/.test(src));

/* ── U. the page ── */
console.log = cl;
const { chromium } = require('playwright');
const PAGE = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>t</title><style>body{font-family:system-ui,sans-serif;margin:0;padding:12px;background:#f1f5f9}.gclu-btn{font:inherit;padding:6px 10px;border-radius:8px;border:1px solid #94a3b8;background:#fff}.card{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin:8px 0}</style></head><body>'
  + '<div id="gc-leads-hub"><div class="gclu-top" style="display:flex;gap:8px;flex-wrap:wrap"><b style="font-size:18px">Leads</b><button class="gclu-btn" data-gcl-new>＋ New lead</button></div>'
  + '<div class="card" id="lead"><b>Student Center Updates</b> · Bid due 12/30<div id="gcpp-lead" class="card"><b>📐 Plans</b> <span data-ppstatus>2 files</span></div></div>'
  + '<div class="card">Bid job — 📐 Plans for this bid: <a id="bclink" href="https://app.buildingconnected.com/projects/abc/bid-board">Open on BuildingConnected ↗</a></div>'
  + '<section id="gcppl-leads" class="card" style="display:none"><b>📐 Plan rooms (admin)</b><div data-gcppl-list="leads">MR · A2H · …</div></section></div>'
  + '<script>document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(a)e.preventDefault();});</script>'
  + '<script src="/planaccess.js"></script></body></html>';
const SITES = (adminView) => [
  { key: 'MR', name: 'MR Plan Room (Memphis Reprographics)', kind: 'repro', login: 'https://www.mrplanroom.com/auth/login', saved: true, userMask: 'pa…@example.test', teamSite: false, team: [], fail: adminView ? { at: '2026-12-14T11:15:00Z', msg: '⚠ Sign-in failed for MR Plan Room — check the password' } : null },
  { key: 'BC', name: 'BuildingConnected', kind: 'linkonly', login: 'https://app.buildingconnected.com/login', saved: true, userMask: 'pa…@example.test', teamSite: true, team: [{ email: adminView ? 'pm1@grayco-cs.com' : '', name: 'PM A', me: false }], fail: null },
  { key: 'PLANHUB', name: 'PlanHub', kind: 'linkonly', login: 'https://app.planhub.com/login', saved: false, userMask: '', teamSite: true, team: [], fail: null },
  { key: 'A2H', name: 'A2H Plan Room', kind: 'repro', login: 'https://www.a2hplanroom.com/auth/login', saved: false, userMask: '', teamSite: false, team: [], fail: null }];
const b = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
async function open(roleName, opt){
  opt = opt || {};
  const ctx = await b.newContext({ viewport: opt.mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: 2, isMobile: !!opt.mobile, hasTouch: !!opt.mobile });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://app.test' });
  const S = { reveals: 0, gets: 0, dialogs: [], errs: [] };
  await ctx.route('**/*', async rt => {
    const u = new URL(rt.request().url());
    if (u.host !== 'app.test') return rt.abort();
    if (u.pathname === '/') return rt.fulfill({ status: 200, contentType: 'text/html', body: PAGE });
    if (u.pathname === '/planaccess.js') return rt.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(BUILD, 'planaccess.js'), 'utf8') });
    if (u.pathname === '/.netlify/functions/bid-inbox') {
      const ok200 = o => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
      const no = () => rt.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: 'Plan room logins are for PMs, APMs, estimators and Admins.' }) });
      if (roleName === 'sub') return no();
      if (rt.request().method() === 'GET') { S.gets++; return ok200({ ok: true, sites: SITES(roleName === 'admin'), match: '', can: { use: true, admin: roleName === 'admin' }, uses: roleName === 'admin' ? [{ at: '2026-12-14T15:10:00Z', op: 'copied password', key: 'MR', by: 'PM A', title: 'Project Manager' }] : undefined, staff: roleName === 'admin' ? [{ email: 'pm1@grayco-cs.com', name: 'PM A', role: 'Project Manager' }, { email: 'est1@grayco-cs.com', name: 'Estimator A', role: 'Estimator' }] : undefined }); }
      const body = JSON.parse(rt.request().postData() || '{}');
      if (body.op === 'room.reveal') { S.reveals++; return ok200({ ok: true, key: body.key, field: body.field, site: 'MR Plan Room', value: body.field === 'pass' ? PASS : USER }); }
      if (body.op === 'room.team') return ok200({ ok: true, team: body.emails });
      return ok200({ ok: true });
    }
    return rt.fulfill({ status: 404, body: '' });
  });
  const role = { admin: 'Admin', pm: 'Project Manager', est: 'Estimator', sub: 'Subcontractor' }[roleName];
  await ctx.addInitScript(rl => { window.__GC_SEC2 = { access: () => ({ known: true, admin: rl === 'Admin' }) }; window._gcMeNow = { role: rl, name: 'Test' };
    window._crm = { leads: [{ id: 'L1', name: 'Student Center Updates', plansLinks: [{ url: 'https://www.mrplanroom.com/projects/11447/details/student-center' }] }] }; window._gcLeadsHub = { ui: () => ({ open: 'L1' }) }; }, role);
  const page = await ctx.newPage();
  page.on('dialog', d => { S.dialogs.push(d.type()); d.dismiss().catch(() => {}); }); page.on('pageerror', e => S.errs.push(String(e.message)));
  await page.goto('https://app.test/'); await page.waitForTimeout(1500);
  if (roleName === 'admin') await page.evaluate(() => { document.getElementById('gcppl-leads').style.display = ''; });
  return { ctx, page, S };
}
const inPage = (page, v) => page.evaluate(v => { let st = ''; try { for (let i = 0; i < localStorage.length; i++) st += localStorage.getItem(localStorage.key(i)); for (let i = 0; i < sessionStorage.length; i++) st += sessionStorage.getItem(sessionStorage.key(i)); } catch (e) {}
  let ui = ''; try { ui = JSON.stringify(window._gcPlanAccess._ui) + JSON.stringify(window._gcPlanAccess._list); } catch (e) {}
  return document.documentElement.outerHTML.includes(v) || [].slice.call(document.querySelectorAll('input,textarea')).some(i => String(i.value).includes(v)) || st.includes(v) || ui.includes(v); }, v);
try {
  /* PM */
  const P = await open('pm');
  const bar = await P.page.$('[data-gcpa-leads]');
  ok('U1 a PM sees "📐 Plan rooms" in the Leads bar', !!bar);
  await bar.click(); await P.page.waitForSelector('#gcpa-leads [data-gcpa-site="MR"]', { timeout: 5000 }).catch(() => {});
  const rows = await P.page.$$eval('#gcpa-leads [data-gcpa-site]', els => els.map(e => e.getAttribute('data-gcpa-site')));
  ok('U2 each plan room: Open sign-in page, and Copy login / Copy password where a shared login is saved', rows.includes('MR') && await P.page.$('#gcpa-leads [data-gcpa-site="MR"] a[data-gcpa="open"]') && await P.page.$('#gcpa-leads [data-gcpa-site="MR"] [data-field="pass"]') && !(await P.page.$('#gcpa-leads [data-gcpa-site="A2H"] [data-field="pass"]')), rows);
  ok('U3 before the click: the password is nowhere in the page / storage, and nothing was asked for', !(await inPage(P.page, PASS)) && P.S.reveals === 0);
  await P.page.click('#gcpa-leads [data-gcpa-site="MR"] [data-field="pass"]'); await P.page.waitForTimeout(600);
  const clipTxt = await P.page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  ok('U4 Copy password: fetched on the click, straight to the clipboard', P.S.reveals === 1 && clipTxt === PASS, [P.S.reveals, clipTxt === PASS]);
  ok('U5 after the click: still not in the page, the inputs, the list state or browser storage', !(await inPage(P.page, PASS)));
  await P.page.click('#gcpa-leads [data-gcpa-site="MR"] a[data-gcpa="open"]'); await P.page.waitForTimeout(300);
  ok('U6 Open sign-in page → the one-line tip "Tick \'Keep me signed in\' / \'Remember me\' on the site"', /Keep me signed in.*Remember me/.test(await P.page.$eval('#gcpa-leads [data-gcpa-site="MR"] .tip', e => e.textContent).catch(() => '')));
  const leadRow = await P.page.$eval('#gcpa-lead', e => e.textContent).catch(() => '');
  ok('U7 the lead from MR Plan Room: "📐 Plan room: MR … Open plans ↗ · Copy login · Copy password" under its 📐 Plans', /Plan room: MR Plan Room/.test(leadRow) && /Open plans/.test(leadRow) && /Copy password/.test(leadRow), leadRow);
  await P.page.click('#bclink'); await P.page.waitForTimeout(300);
  const pop = await P.page.$eval('#gcpa-pop', e => e.textContent).catch(() => '');
  ok('U8 a plan-room link on the bid job (BuildingConnected) → Copy login / Copy password bar + the stay-signed-in tip', /BuildingConnected/.test(pop) && /Copy login/.test(pop) && /Keep me signed in/.test(pop), pop);
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await P.page.screenshot({ path: path.join(SHOTS, 'planaccess_pm.png'), fullPage: true }); }
  ok('U9 no alert / confirm / prompt, no page errors (PM)', !P.S.dialogs.length && !P.S.errs.length, [P.S.dialogs, P.S.errs]);
  await P.ctx.close();
  /* estimator */
  const E = await open('est');
  ok('U10 an estimator sees "📐 Plan rooms" too', !!(await E.page.$('[data-gcpa-leads]')));
  await E.ctx.close();
  /* sub */
  const Sb = await open('sub');
  await Sb.page.click('#bclink'); await Sb.page.waitForTimeout(300);
  const subSees = await Sb.page.evaluate(() => !!document.querySelector('[data-gcpa-leads],#gcpa-leads,#gcpa-lead,#gcpa-pop,[data-gcpa-sub]'));
  await Sb.page.evaluate(() => window._gcPlanAccess.open()); await Sb.page.waitForTimeout(500);
  ok('U11 a sub sees nothing (no button, no lead row, no link bar); forcing it open → the server refuses, no logins', !subSees && Sb.S.reveals === 0 && !(await inPage(Sb.page, PASS)), subSees);
  await Sb.ctx.close();
  /* admin */
  const A = await open('admin');
  await A.page.waitForSelector('[data-gcpa-sub] [data-gcpa-site="BC"]', { timeout: 6000 }).catch(() => {});
  const fail = await A.page.$eval('[data-gcpa-sub] [data-gcpa-fail="MR"]', e => e.textContent).catch(() => '');
  ok('U12 an Admin: the rows sit under the existing 📐 Plan rooms panel, with the "⚠ Sign-in failed for <site> — check the password" card', /⚠ Sign-in failed for MR Plan Room .*— check the password/.test(fail) && !(await A.page.$('[data-gcpa-leads]')), fail);
  await A.page.click('[data-gcpa-sub] [data-gcpa-site="BC"] [data-gcpa="team"]'); await A.page.waitForTimeout(300);
  const boxes = await A.page.$$eval('[data-gcpa-teambox="BC"] input[type=checkbox]', els => els.map(e => [e.value, e.checked]));
  ok('U13 Team access checklist by person (PM A ticked, Estimator A not)', boxes.length === 2 && boxes.some(x => x[0] === 'pm1@grayco-cs.com' && x[1]) && boxes.some(x => x[0] === 'est1@grayco-cs.com' && !x[1]), boxes);
  await A.page.click('[data-gcpa-sub] [data-gcpa-site="BC"] [data-gcpa="invite"]'); await A.page.waitForTimeout(300);
  const inv = await A.page.$eval('#gcpa-modal pre', e => e.textContent).catch(() => '');
  ok('U14 "Invite Estimator A to BuildingConnected" drafts the steps (Team members, Keep me signed in) — nothing is sent', /Invite Estimator A to BuildingConnected/.test(inv) && /Team/.test(inv) && /Keep me signed in/.test(inv) && /does not send/.test(inv), inv.slice(0, 200));
  ok('U15 the Admin sees who copied a login (who / when)', /PM A .*copied password/.test(await A.page.$eval('[data-gcpa-uses]', e => e.textContent).catch(() => '')));
  if (SHOTS) await A.page.screenshot({ path: path.join(SHOTS, 'planaccess.png'), fullPage: true });
  await A.page.click('#gcpa-modal [data-gcpa="close"]');
  ok('U16 no popups / page errors (Admin)', !A.S.dialogs.length && !A.S.errs.length, [A.S.dialogs, A.S.errs]);
  await A.ctx.close();
  /* phone */
  const M = await open('pm', { mobile: true });
  await M.page.click('[data-gcpa-leads]'); await M.page.waitForTimeout(500);
  const wide = await M.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok('U17 phone (390 px): fits, no sideways scrolling', wide <= 1, wide);
  if (SHOTS) await M.page.screenshot({ path: path.join(SHOTS, 'planaccess_phone.png'), fullPage: true });
  await M.ctx.close();
} finally { await b.close(); }

const pass = R.filter(Boolean).length; console.log('\n' + pass + '/' + R.length + ' passed'); process.exit(pass === R.length ? 0 : 1);
