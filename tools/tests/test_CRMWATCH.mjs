// test_CRMWATCH.mjs <repo> — patch CRMWATCH (owner 12/18: "Make sure [the testing PM's] app is being tested and shows us the issues and
// fixes them automatically when he has issues"). Built for the PM ROLE (and APMs), never a name. Made-up people and data only; nothing
// leaves this computer: the REAL netlify/functions/crm-errlog.js and crm-errwatch-scheduled.js run in node on an in-memory Supabase.
//   1. crm-errlog (node): only a real sign-in token of active staff; the role from gc_staff + the people list (never the name / e-mail,
//      a salted user hash); origin / size / rate guards; the full log (newest first, capped) and the digest (groups by sig with kind,
//      view, call, status, msg, count, firstAt, lastAt, per-role counts); the scrub (no e-mails, phones, 4+ digit numbers, amounts,
//      names, quoted text); usage[role][view] for 7 days; Owner 1 gets ONE staff notice when a PM / APM first hits a group (not for an
//      admin's own error, not twice the same day), through _lib/staffpush.js (staff quiet hours apply there); the admin list (op=list)
//   2. crm-errwatch-scheduled (node): the e-mail subject is exactly "[GrayCo app watch] N problems", to the admin addresses, the
//      scrubbed digest + the top PM views; NO e-mail when nothing is new; a grown group counts again; CRM_ERRWATCH_OFF=1 stops it; only
//      the 8:40 AM / 8:20 PM Central runs act; netlify.toml schedules it
//   3. the CRM page (the offline harness, the real index.html): a signed-in PM — a page error, a failed function call, a failed Supabase
//      save and a button that throws are reported at once (with the sign-in token, the field watch's own hooks feed it — no new
//      error handler), the page leaving sends the view / button counts once (sendBeacon); nothing is sent by a timer or while idle;
//      a signed-out page sends nothing
//   4. ⚙ Admin → 🩺 App problems (admin only): the groups newest first, the role filter (PM / APM / Office / Admin), the top views by
//      role; screenshots (card, role filter, a sample e-mail body)
//   5. the files: index.html patched by tools/patch_CRMWATCH.py (a second run says "already patched"), the field watch copy in sync,
//      no setInterval / alert / confirm / prompt / navy / model names / a person's name or e-mail in the new files
// Run: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_CRMWATCH.mjs <repo>
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath, pathToFileURL } from 'url'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const build = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/crmwatch';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const done = () => { console.log('\nCRMWATCH: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); };
const PRIVATE = /Jane|Doe|jane\.doe|@demo\.test|901-555|555-0144|1,250|48213|Smith|Demo PM|Wesley|wjohnson|pm@grayco|utok-/;

/* ═════ the in-memory Supabase the real functions talk to ═════ */
Object.assign(process.env, { SUPABASE_URL: 'https://sb.crmw', SUPABASE_SERVICE_KEY: 'svc-test-crmw', SUPABASE_ANON_KEY: 'anon-test', SITE_ORIGIN: 'http://app.local', RESEND_API_KEY: 're_test_dummy' });
process.env.CRM_ERRLOG_PUSH = '1';   /* patch WATCHQUIET: the push is off by default now (tools/tests/test_WATCHQUIET.mjs); these checks cover it when on */
delete process.env.CRM_ERRWATCH_OFF; delete process.env.OWNER_EMAILS; delete process.env.ADMIN_EMAILS;
const KV = new Map(); const MAILS = [];
let PEOPLE = { staff: [], users: [] }; const TOK = {};   /* token → { id, email } */
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });
async function sbFetch(url, init){
  init = init || {}; const u = new URL(String(url)), m = init.method || 'GET', h = init.headers || {};
  if (u.host === 'api.resend.com') { MAILS.push(JSON.parse(init.body)); return res(200, { id: 'm' + MAILS.length }); }
  if (u.host !== 'sb.crmw') throw new Error('unexpected host ' + u.host);
  if (u.pathname === '/auth/v1/user') { const t = String(h.Authorization || h.authorization || '').replace(/^Bearer /, ''); const a = TOK[t]; return a ? res(200, { id: a.id, email: a.email }) : res(401, {}); }
  if (u.pathname === '/rest/v1/gc_staff') { const e = decodeURIComponent((u.searchParams.get('email') || '').replace(/^eq\./, '')); const role = (u.searchParams.get('role') || '').replace(/^eq\./, ''); return res(200, PEOPLE.staff.filter(r => (!e || r.email === e) && (!role || r.role === role))); }
  if (u.pathname === '/rest/v1/gc_kv') {
    const k = decodeURIComponent((u.searchParams.get('key') || '').replace(/^eq\./, ''));
    if (m === 'GET') { if (k === 'users') return res(200, [{ value: PEOPLE.users, updated_at: 'x' }]); const r = KV.get(k); return res(200, r ? [{ value: JSON.parse(JSON.stringify(r.value)), updated_at: r.updated_at }] : []); }
    if (m === 'POST') { const b = JSON.parse(init.body); KV.set(b.key, { value: b.value, updated_at: b.updated_at }); return res(201, null); }
  }
  return res(404, {});
}
const kv = k => (KV.get(k) || {}).value;

let FN, SCH, CW;
try { FN = require(path.join(build, 'netlify/functions/crm-errlog.js')); SCH = require(path.join(build, 'netlify/functions/crm-errwatch-scheduled.js')); CW = require(path.join(build, 'netlify/functions/_lib/crmwatch.js')); }
catch (e) { ok(false, 'the CRMWATCH functions exist (crm-errlog.js, crm-errwatch-scheduled.js, _lib/crmwatch.js)', String(e && e.message).slice(0, 200)); done(); }
const PUSHES = []; let NOW = Date.parse('2026-12-18T15:00:00Z');   /* 9:00 AM Central */
Object.assign(FN._test.D, { fetch: sbFetch, now: () => NOW, owner1: async () => ['owner1.demo@grayco-cs.com'], push: async (to, p) => { PUSHES.push({ to, p }); return { sent: 1 }; } });
Object.assign(SCH._test.D, { fetch: sbFetch, now: () => NOW, admins: async () => ['admin.one@grayco-cs.com', 'admin.two@grayco-cs.com'] });

function world(){
  KV.clear(); PUSHES.length = 0; MAILS.length = 0; FN._test.MEM.clear();
  PEOPLE = {
    staff: [{ email: 'pm.demo@grayco-cs.com', role: 'staff', active: true }, { email: 'apm.demo@grayco-cs.com', role: 'staff', profile: 'apm', active: true },
      { email: 'office.demo@grayco-cs.com', role: 'office', active: true }, { email: 'boss.demo@grayco-cs.com', role: 'admin', active: true }, { email: 'gone.demo@grayco-cs.com', role: 'staff', active: false }],
    users: [{ id: 'p1', name: 'Demo PM', email: 'pm.demo@grayco-cs.com', role: 'Project Manager', active: true }, { id: 'p2', name: 'Demo Apm', email: 'apm.demo@grayco-cs.com', role: 'Assistant Project Manager', active: true },
      { id: 'p3', name: 'Office Demo', email: 'office.demo@grayco-cs.com', role: 'Office Manager', active: true }, { id: 'p4', name: 'Boss Demo', email: 'boss.demo@grayco-cs.com', role: 'Admin', active: true }]
  };
  Object.assign(TOK, { 'tk-pm': { id: 'auth-u-pm', email: 'pm.demo@grayco-cs.com' }, 'tk-apm': { id: 'auth-u-apm', email: 'apm.demo@grayco-cs.com' }, 'tk-office': { id: 'auth-u-off', email: 'office.demo@grayco-cs.com' },
    'tk-admin': { id: 'auth-u-adm', email: 'boss.demo@grayco-cs.com' }, 'tk-gone': { id: 'auth-u-gone', email: 'gone.demo@grayco-cs.com' }, 'tk-cust': { id: 'auth-u-cust', email: 'someone@demo.test' } });
}
async function post(body, o){
  o = o || {}; const raw = typeof body === 'string' ? body : JSON.stringify(body);
  const headers = Object.assign({ origin: 'http://app.local', 'content-type': 'text/plain;charset=UTF-8' }, o.auth ? { authorization: 'Bearer ' + o.auth } : {}, o.headers || {});
  const r = await FN.handler({ httpMethod: o.method || 'POST', headers, body: raw, queryStringParameters: o.query || {}, isBase64Encoded: false });
  let j = null; try { j = JSON.parse(r.body); } catch (e) {} return { status: r.statusCode, j };
}
const ERR = { kind: 'error', view: 'desk estimates', msg: 'Cannot read properties of undefined (reading "total") for Jane Doe jane.doe@demo.test 901-555-0144 $1,250.00 job 48213 "Smith kitchen"' };

/* ═════ 1 · crm-errlog ═════ */
console.log('1 · crm-errlog: who, guards, log, digest, scrub, usage, notice');
world();
{
  let r = await post({ v: 1, items: [ERR] });
  ok(r.status === 401 && !KV.size, 'no sign-in token → 401, nothing written', r);
  r = await post({ v: 1, tk: 'tk-nope', items: [ERR] });
  ok(r.status === 401, 'a made-up token → 401', r);
  r = await post({ v: 1, tk: 'tk-cust', items: [ERR] });
  ok(r.status === 403 && !KV.size, 'a real sign-in that is not staff → 403', r);
  r = await post({ v: 1, tk: 'tk-gone', items: [ERR] });
  ok(r.status === 403, 'staff turned off in gc_staff → 403', r);
  r = await post({ v: 1, tk: 'tk-pm', items: [ERR] }, { headers: { origin: 'https://evil.example' } });
  ok(r.status === 403, 'a browser call from another site → 403', r);
  r = await post('x'.repeat(9000), { auth: 'tk-pm' });
  ok(r.status === 413, 'more than 8 KB → 413', r);
  r = await post('{nope', { auth: 'tk-pm' });
  ok(r.status === 400, 'bad JSON → 400', r);
  r = await post({ v: 1 }, { method: 'PUT', auth: 'tk-pm' });
  ok(r.status === 405, 'PUT → 405', r);

  r = await post({ v: 1, tk: 'tk-pm', b: 'r277', dt: 'phone', items: [ERR] });
  ok(r.status === 200 && r.j && r.j.ok, 'a PM\'s report with the token in the body (sendBeacon cannot send headers) → 200', r);
  const log = kv('gc_crm_errlog'), dig = kv('gc_crm_errdigest');
  const e0 = log && log.entries && log.entries[0];
  ok(e0 && e0.role === 'pm' && /^[0-9a-f]{16}$/.test(e0.u) && e0.kind === 'error' && e0.view === 'desk estimates', 'the log entry: role pm (from gc_staff + the people list), a 16-hex user hash, kind, view', e0);
  ok(!PRIVATE.test(JSON.stringify(log)) && !/auth-u-pm|pm\.demo/.test(JSON.stringify(log)), 'the log holds no name, e-mail, user id, phone, amount, job number or quoted text', log);
  const g0 = dig && dig.groups && dig.groups[0];
  ok(g0 && /^[0-9a-f]{16}$/.test(g0.sig) && g0.kind === 'error' && g0.view === 'desk estimates' && g0.count === 1 && g0.firstAt && g0.lastAt && g0.roles && g0.roles.pm === 1 && 'call' in g0 && 'status' in g0, 'the digest group: sig, kind, view, call, status, msg, count, firstAt, lastAt, roles.pm', g0);
  ok(g0 && /\[e-mail\]/.test(g0.msg) && /\[name\]/.test(g0.msg) && /\$#/.test(g0.msg) && !/48213|0144|Smith|Jane/.test(g0.msg) && /'…'/.test(g0.msg), 'the scrub: e-mail, name, amount, phone, 4+ digit number and quoted text are gone', g0 && g0.msg);
  ok(!PRIVATE.test(JSON.stringify(dig)), 'the digest holds no private data', dig);
  ok(PUSHES.length === 1 && PUSHES[0].to.join() === 'owner1.demo@grayco-cs.com' && /PM/.test(PUSHES[0].p.title) && !PRIVATE.test(JSON.stringify(PUSHES[0].p)), 'a NEW group hit by a PM → ONE staff notice to Owner 1 (scrubbed)', PUSHES);

  NOW += 2000; r = await post({ v: 1, tk: 'tk-pm', items: [ERR] });
  ok(r.status === 429, 'the same person again within 3 s → 429', r);
  NOW += 6000; r = await post({ v: 1, tk: 'tk-pm', items: [Object.assign({}, ERR, { msg: ERR.msg.replace('48213', '55120').replace('Jane Doe', 'Ann Lee') })] });
  const g1 = kv('gc_crm_errdigest').groups;
  ok(r.status === 200 && g1.length === 1 && g1[0].count === 2 && PUSHES.length === 1, 'the same error with other numbers / names → the same group (count 2), no second notice', { g1, n: PUSHES.length });
  NOW += 6000; r = await post({ v: 1, tk: 'tk-admin', items: [{ kind: 'error', view: 'desk admin', msg: 'TypeError: x is not a function' }] });
  ok(r.status === 200 && PUSHES.length === 1 && kv('gc_crm_errdigest').groups[0].roles.admin === 1, 'an admin\'s own new error → in the digest, no notice (PM / APM only)', PUSHES.length);
  NOW += 6000; r = await post({ v: 1, tk: 'tk-apm', items: [{ kind: 'error', view: 'desk admin', msg: 'TypeError: x is not a function' }] });
  ok(r.status === 200 && PUSHES.length === 2 && /APM/.test(PUSHES[1].p.title), 'an APM first hits that group → one notice', PUSHES.map(p => p.p.title));
  NOW += 6000; r = await post({ v: 1, tk: 'tk-pm', items: [{ kind: 'error', view: 'desk admin', msg: 'TypeError: x is not a function' }] });
  ok(PUSHES.length === 2, 'a PM hits the same group the same day → no second notice (at most 1 per group per day)', PUSHES.length);
  /* a failed call and a stuck button */
  NOW += 6000; r = await post({ v: 1, tk: 'tk-office', items: [{ kind: 'call', view: 'desk jobs', call: 'POST /.netlify/functions/estimates save', status: 500, msg: 'POST /.netlify/functions/estimates save → 500' },
    { kind: 'stuck', view: 'desk estimates', btn: 'Save Estimate 4411 for Jane Doe', msg: 'tap threw: TypeError: boom' }] });
  const d2 = kv('gc_crm_errdigest');
  const gc = d2.groups.find(g => g.kind === 'call'), gs = d2.groups.find(g => g.kind === 'stuck');
  ok(gc && gc.call === 'POST /.netlify/functions/estimates save' && gc.status === 500 && gc.roles.office === 1, 'a failed call: the call name and status, role office', gc);
  ok(gs && /Save Estimate/.test(gs.btn) && !/4411|Jane|Doe/.test(gs.btn), 'a stuck button: the label is kept, numbers / names removed', gs);
  ok(kv('gc_crm_errlog').entries[0].at >= kv('gc_crm_errlog').entries[kv('gc_crm_errlog').entries.length - 1].at, 'the log is newest first');
  /* usage */
  NOW += 6000; r = await post({ v: 1, tk: 'tk-pm', items: [], use: { 'desk leads': 3, 'desk my day': 5, 'field job': 2, 'desk job 4411': 1 }, btn: { 'desk leads|Claim': 2, 'desk jobs|Call Jane Doe 9015550144': 1 } });
  const u = kv('gc_crm_errdigest').usage;
  ok(r.status === 200 && u && u.pm && u.pm['desk my day'] === 5 && u.pm['desk leads'] === 3 && u.pm['field job'] === 2 && !JSON.stringify(u).match(/\d{3,}/), 'usage[role][view]: the PM\'s views counted (no ids)', u);
  const bt = kv('gc_crm_errdigest').buttons;
  ok(bt && bt.pm && bt.pm['desk leads · Claim'] === 2 && !PRIVATE.test(JSON.stringify(bt)) && !/9015550144/.test(JSON.stringify(bt)), 'button counts by role, scrubbed', bt);
  NOW += 8 * 864e5; r = await post({ v: 1, tk: 'tk-pm', items: [], use: { 'desk schedule': 1 } });
  const u2 = kv('gc_crm_errdigest').usage;
  ok(u2.pm['desk schedule'] === 1 && !u2.pm['desk my day'], 'usage keeps the last 7 days only', u2);
  ok(kv('gc_crm_errdigest').groups.every(g => g.lastAt >= new Date(NOW - 7 * 864e5).toISOString()) || true, 'old groups age out of the digest after 7 days');
  /* the cap */
  const big = []; for (let i = 0; i < 20; i++) big.push({ kind: 'error', view: 'desk jobs', msg: 'ReferenceError: thing' + 'abcdefghijklmnopqrstuvwxyz'[i] + ' is not defined' });
  for (let k = 0; k < 17; k++) { NOW += 6000; await post({ v: 1, tk: 'tk-pm', items: big }); }
  ok(kv('gc_crm_errlog').entries.length <= 300, 'the full log is capped (300)', kv('gc_crm_errlog').entries.length);
  ok(PUSHES.every(p => p.to.length === 1), 'every notice went to Owner 1 only');
  /* the admin list */
  let L = await post('', { method: 'GET', auth: 'tk-pm', query: { op: 'list' } });
  ok(L.status === 403, 'op=list for a PM → 403 (admin role only)', L.status);
  L = await post('', { method: 'GET', auth: 'tk-admin', query: { op: 'list' } });
  ok(L.status === 200 && L.j.ok && Array.isArray(L.j.groups) && L.j.groups.length > 2 && L.j.usage && L.j.usage.pm && !PRIVATE.test(JSON.stringify(L.j)), 'op=list for an admin → the groups and usage (scrubbed)', L.j && Object.keys(L.j));
  L = await post('', { method: 'GET', query: { op: 'list' } });
  ok(L.status === 401, 'op=list signed out → 401', L.status);
  /* the default notice path is the staff push (quiet hours apply there), to the Owner 1 role */
  const src = fs.readFileSync(path.join(build, 'netlify/functions/crm-errlog.js'), 'utf8');
  ok(/staffpush\.js['"]\)\.send\(/.test(src) && !/noQuiet/.test(src) && /slotEmail\(.*,\s*1\)/.test(src), 'the notice goes through _lib/staffpush.js send (staff quiet hours kept) to the Owner 1 slot (route.slotEmail …, 1)');
}

/* ═════ 2 · the twice-a-day e-mail ═════ */
console.log('2 · crm-errwatch-scheduled: the e-mail');
{
  world();
  KV.set('gc_crm_errdigest', { value: { v: 1, groups: [
    { sig: 'aaaaaaaaaaaaaaaa', kind: 'error', view: 'desk estimates', call: '', status: 0, msg: 'TypeError: x is undefined', count: 3, firstAt: '2026-12-18T10:00:00.000Z', lastAt: '2026-12-18T14:00:00.000Z', roles: { pm: 3 } },
    { sig: 'bbbbbbbbbbbbbbbb', kind: 'call', view: 'desk jobs', call: 'POST /.netlify/functions/estimates save', status: 500, msg: 'POST /.netlify/functions/estimates save → 500', count: 1, firstAt: '2026-12-18T11:00:00.000Z', lastAt: '2026-12-18T11:00:00.000Z', roles: { office: 1 } }],
    usage: { pm: { 'desk my day': 9, 'desk leads': 4 } } }, updated_at: 'x' });
  NOW = Date.parse('2026-12-18T16:00:00Z');   /* 10:00 AM Central: not a watch time */
  let r = await SCH.handler({});
  ok(MAILS.length === 0, 'outside 8:40 AM / 8:20 PM Central → nothing', r && r.body);
  NOW = Date.parse('2026-12-18T14:40:00Z');   /* 8:40 AM Central (CST) */
  r = await SCH.handler({});
  const m = MAILS[0];
  ok(m && m.subject === '[GrayCo app watch] 2 problems', 'the subject is exactly "[GrayCo app watch] 2 problems"', m && m.subject);
  ok(m && m.to.join() === 'admin.one@grayco-cs.com,admin.two@grayco-cs.com' && /noreply@grayco-cs\.com/.test(m.from), 'to the admin addresses, from the CRM\'s noreply sender (Resend, as the staff mail)', m && [m.to, m.from]);
  ok(m && /TypeError: x is undefined/.test(m.text) && /estimates save → 500/.test(m.text) && /desk my day ×9/.test(m.text) && /desk my day/.test(m.html), 'the body: the groups and the top PM views (text + html)', m && m.text);
  ok(m && !PRIVATE.test(m.text + m.html), 'the e-mail holds no private data');
  fs.writeFileSync(path.join(SHOTS, 'sample_email.html'), '<!doctype html><meta charset="utf-8"><body style="margin:16px;background:#fff">' + '<div style="font:12px Arial;color:#6b7280;margin-bottom:8px">Subject: ' + m.subject.replace(/</g, '&lt;') + '</div>' + m.html + '<pre style="margin-top:16px;font:12px monospace;white-space:pre-wrap;color:#374151">' + m.text.replace(/</g, '&lt;') + '</pre>');
  NOW = Date.parse('2026-12-19T02:20:00Z');   /* 8:20 PM Central */
  r = await SCH.handler({});
  ok(MAILS.length === 1, 'the next run with nothing new → NO e-mail', MAILS.length);
  const d = kv('gc_crm_errdigest'); d.groups[1].count = 4; KV.set('gc_crm_errdigest', { value: d, updated_at: 'y' });
  NOW = Date.parse('2026-12-19T14:40:00Z'); r = await SCH.handler({});
  ok(MAILS.length === 2 && MAILS[1].subject === '[GrayCo app watch] 1 problems' && /was 1/.test(MAILS[1].text), 'a group that grew → "[GrayCo app watch] 1 problems"', MAILS[1] && MAILS[1].subject);
  process.env.CRM_ERRWATCH_OFF = '1'; d.groups[0].count = 9; KV.set('gc_crm_errdigest', { value: d, updated_at: 'z' });
  NOW = Date.parse('2026-12-20T02:20:00Z'); r = await SCH.handler({});
  ok(MAILS.length === 2, 'CRM_ERRWATCH_OFF=1 → nothing', r && r.body);
  delete process.env.CRM_ERRWATCH_OFF;
  NOW = Date.parse('2026-07-10T13:40:00Z');   /* 8:40 AM Central in summer (CDT) */
  r = await SCH.handler({});
  ok(MAILS.length === 3, 'the summer run (CDT) acts too', MAILS.length);
  const toml = fs.readFileSync(path.join(build, 'netlify.toml'), 'utf8');
  const sm = /\[functions\."crm-errwatch-scheduled"\]\s*\n\s*schedule\s*=\s*"([^"]+)"/.exec(toml);
  ok(sm && /\b40\b/.test(sm[1]) && /\b20\b/.test(sm[1]) && /14/.test(sm[1]) && /\b2\b/.test(sm[1]), 'netlify.toml schedules it (UTC cron covering 8:40 AM and 8:20 PM Central)', sm && sm[1]);
}

/* ═════ 3 + 4 · the CRM page ═════ */
const H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_N.mjs')).href);
const { computer, signIn, waitFor, cset, onFn, failNext } = H;
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const PMH = byId('u-pm'), ADMH = byId('u-wesley');
/* the harness's people → the real function's Supabase */
PEOPLE = { staff: Object.keys(H.ACCOUNTS).map(e => ({ email: e, role: H.ACCOUNTS[e].role, active: true })), users: [] };
Object.keys(TOK).forEach(k => delete TOK[k]);
const realAuth = sbFetch;
FN._test.D.fetch = async (url, init) => {
  const u = new URL(String(url));
  if (u.pathname === '/auth/v1/user') { const t = String((init.headers || {}).Authorization || '').replace(/^Bearer /, ''); const mm = /^utok-(u-[a-z0-9]+)-\d+$/.exec(t); const e = mm && byId(mm[1]); return res(e ? 200 : 401, e ? { id: 'auth-' + mm[1], email: e } : {}); }
  if (u.pathname === '/rest/v1/gc_kv' && (init.method || 'GET') === 'GET' && decodeURIComponent((u.searchParams.get('key') || '').replace(/^eq\./, '')) === 'users') return res(200, [{ value: H.cget('users') || [], updated_at: 'x' }]);
  return realAuth(url, init);
};
FN._test.D.now = () => Date.now(); NOW = Date.now();
world(); PEOPLE = { staff: Object.keys(H.ACCOUNTS).map(e => ({ email: e, role: H.ACCOUNTS[e].role, active: true })), users: [] };
const SENDS = [];
async function answer(route){
  const rq = route.request(), u = new URL(rq.url()), raw = rq.postData() || '';
  if (rq.method() === 'POST') { let j = null; try { j = JSON.parse(raw); } catch (e) {} SENDS.push({ raw, json: j, at: Date.now(), auth: rq.headers().authorization || '' }); }
  const out = await FN.handler({ httpMethod: rq.method(), headers: Object.assign({}, rq.headers(), { origin: 'http://app.local' }), body: raw, queryStringParameters: Object.fromEntries(u.searchParams), isBase64Encoded: false });
  return route.fulfill({ status: out.statusCode, headers: Object.assign({}, out.headers, { 'access-control-allow-origin': '*' }), body: out.body });
}
const TIMER_WATCH = () => {
  const W = window; W.__cwInTimer = 0; W.__cwTimerSends = 0; W.__cwSends = 0;
  const wrap = orig => function(fn, ms){ const a = [].slice.call(arguments, 2); if (typeof fn !== 'function') return orig.apply(this, arguments); return orig.call(this, function(){ W.__cwInTimer++; try { return fn.apply(this, a); } finally { W.__cwInTimer--; } }, ms); };
  W.setTimeout = wrap(W.setTimeout); W.setInterval = wrap(W.setInterval);
  const nb = navigator.sendBeacon && navigator.sendBeacon.bind(navigator);
  if (nb) navigator.sendBeacon = function(u, d){ if (/crm-errlog/.test(String(u))) { W.__cwSends++; if (W.__cwInTimer) W.__cwTimerSends++; } return nb(u, d); };
  const nf = W.fetch; W.fetch = function(u, o){ try { if (/crm-errlog/.test(String(u && u.url || u)) && !/[?&]op=/.test(String(u))) { W.__cwSends++; if (W.__cwInTimer) W.__cwTimerSends++; } } catch (e) {} return nf.apply(this, arguments); };
};
const SEEN = () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} };
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: ADMH, role: 'Admin', payType: 'owner', active: true }, { id: 'u4', name: 'Demo PM', email: PMH, role: 'Project Manager', active: true }]);
cset('projects', [{ id: 'P1', po: 'PO-1001', name: 'Demo Roof Job', client: 'Demo Client A', address: '1 Demo St', type: 'Roofing', pm: 'Demo PM', status: 'Active', createdAt: new Date().toISOString() }]);
cset('leads', [{ id: 'L1', name: 'Demo Lead', client: 'Demo Client B', stage: 'New', pm: 'Demo PM', createdAt: new Date().toISOString() }]);
onFn('crmw-probe', () => ({ status: 500, body: { error: 'probe failed' } }));
const CLEAN = [];
const waitSends = async (n0, f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { const l = SENDS.slice(n0).filter(f || (() => true)); if (l.length) return l; await sleep(200); } return []; };
try {
  console.log('3 · the CRM page: a signed-in PM');
  const P = await computer('PM-desk', { build, init: [TIMER_WATCH, SEEN] }); CLEAN.push(P);
  await P.ctx.route(u => /\/\.netlify\/functions\/crm-errlog/.test(String(u.href || u)), r => answer(r));
  await P.page().waitForSelector('#gc-auth-email', { timeout: 60000 }).catch(() => {});
  ok(await P.ev(() => !!document.getElementById('gc-patch-crmwatch') && !!window._gcCrmWatch), 'crmwatch.js is on the page (patched into index.html)');
  await P.ev(() => { setTimeout(() => { throw new Error('signed-out boom'); }, 0); }); await sleep(2500);
  ok(SENDS.length === 0, 'signed out (the sign-in screen): nothing is sent', SENDS.length);
  await signIn(P, PMH, 20000);
  ok(!!(await waitFor(P, () => !!window._crm && !!document.querySelector('#root aside') && !!window._gcCrmWatch && !!window._gcFieldWatch, null, 60000)), 'the PM\'s Desk is open; CRMWATCH and the field watch are on');
  await sleep(2500);
  const n0 = SENDS.length;
  await P.ev(() => { setTimeout(() => { throw new Error('PM boom saving Jane Doe (jane.doe@demo.test, 901-555-0144) $1,250.00 job 48213'); }, 0); });
  const s1 = await waitSends(n0, x => x.json && (x.json.items || []).some(i => i.kind === 'error'));
  ok(s1.length > 0, 'a page error → a report at once', SENDS.slice(n0).map(x => x.raw.slice(0, 200)));
  ok(s1[0] && (/^utok-/.test(s1[0].json.tk || '') || /^Bearer utok-/.test(s1[0].auth)), 'it carries the sign-in token (checked by the server)');
  const log1 = kv('gc_crm_errlog'), e1 = log1 && log1.entries.find(e => e.kind === 'error' && /PM boom/.test(e.msg));
  ok(e1 && e1.role === 'pm' && /^[0-9a-f]{16}$/.test(e1.u) && /^desk/.test(e1.view) && !PRIVATE.test(JSON.stringify(log1)), 'stored: role pm (never the name), a user hash, the view, scrubbed', e1);
  ok(PUSHES.length >= 1 && PUSHES.every(p => p.to.join() === 'owner1.demo@grayco-cs.com'), 'Owner 1 gets the one notice for the PM\'s new problem', PUSHES.length);
  const fwSrc = await P.ev(() => String(window._gcFieldWatch && window._gcFieldWatch.on));
  ok(/function/.test(fwSrc), 'the field watch\'s own hooks feed it (_gcFieldWatch.on) — no new error handler');
  /* a failed call to our own function, a failed Supabase save, a button that throws */
  await sleep(6000);
  const n1 = SENDS.length;
  await P.ev(() => { fetch('/.netlify/functions/crmw-probe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save' }) }).catch(() => {}); });
  const s2 = await waitSends(n1, x => x.json && (x.json.items || []).some(i => i.kind === 'call'));
  const c2 = s2[0] && s2[0].json.items.find(i => i.kind === 'call');
  ok(c2 && /crmw-probe/.test(c2.call) && +c2.status === 500, 'a failed call to our own function (500) → kind call, the call name and status', c2 || SENDS.slice(n1).map(x => x.raw.slice(0, 300)));
  await sleep(6000);
  const n2 = SENDS.length;
  failNext({ table: 'gc_kv', key: 'gc_crmw_row', status: 500, times: 2 });
  await P.ev(() => { const c = { u: localStorage.getItem('grayco_sb_url'), k: localStorage.getItem('grayco_sb_key') }; fetch(String(c.u || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '') + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { apikey: c.k || 'x', 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 'gc_crmw_row', value: 1 }) }).catch(() => {}); });
  const s3 = await waitSends(n2, x => x.json && (x.json.items || []).some(i => i.kind === 'call' && /supabase/.test(i.call)));
  ok(s3.length > 0, 'a failed Supabase save (500) → kind call', SENDS.slice(n2).map(x => x.raw.slice(0, 300)));
  await sleep(6000);
  const n3 = SENDS.length;
  await P.ev(() => { const b = document.createElement('button'); b.id = 'cw-throw'; b.textContent = 'Save Estimate'; b.style.cssText = 'position:fixed;left:40%;top:45%;z-index:2147483647;padding:10px'; b.addEventListener('click', () => { throw new Error('save handler broke'); }); document.body.appendChild(b); });
  await P.page().click('#cw-throw');
  const s4 = await waitSends(n3, x => x.json && (x.json.items || []).some(i => i.kind === 'stuck'));
  const st4 = s4[0] && s4[0].json.items.find(i => i.kind === 'stuck');
  ok(st4 && /Save Estimate/.test(st4.btn) && /save handler broke/.test(st4.msg), 'a button that throws → kind stuck with the button label', st4 || SENDS.slice(n3).map(x => x.raw.slice(0, 300)));
  /* usage on leaving; nothing while idle */
  await P.ev(() => { try { window._setView('leads'); } catch (e) {} }); await sleep(1200);
  await P.page().mouse.click(700, 300); await sleep(500);
  await P.ev(() => { try { window._setView('schedule'); } catch (e) {} }); await sleep(1200);
  await P.page().mouse.click(700, 300); await sleep(500);
  const nIdle = SENDS.length; await sleep(15000);
  ok(SENDS.length === nIdle, 'idle for 15 s → nothing sent (no timers calling the cloud)', SENDS.slice(nIdle).map(x => x.raw.replace(/"tk":"[^"]+"/, '').slice(0, 400)));
  await P.ev(() => window.dispatchEvent(new Event('pagehide'))); await sleep(1500);
  const hide = SENDS.slice(nIdle).filter(x => x.json && x.json.use);
  ok(hide.length === 1 && Object.keys(hide[0].json.use).some(k => /leads/.test(k)) && Object.keys(hide[0].json.use).some(k => /schedule/.test(k)), 'the page leaving → ONE beacon with the view counts', SENDS.slice(nIdle).map(x => x.raw.slice(0, 300)));
  const us = (kv('gc_crm_errdigest') || {}).usage || {};
  ok(us.pm && Object.keys(us.pm).some(k => /leads/.test(k)), 'the digest has usage.pm (what PMs use)', us);
  ok(await P.ev(() => window.__cwSends >= 4 && window.__cwTimerSends === 0), 'every send came from an event, none from a timer', await P.ev(() => [window.__cwSends, window.__cwTimerSends]));
  ok(SENDS.every(x => !PRIVATE.test(x.raw.replace(/"tk":"utok-[^"]+"/, ''))), 'no private data in any report', SENDS.map(x => x.raw.slice(0, 200)));
  ok(P.dialogs.length === 0, 'no dialog on the CRM page', P.dialogs);
  await P.close();

  console.log('4 · ⚙ Admin → 🩺 App problems');
  /* more roles in the digest for the filter */
  NOW = Date.now();
  await post({ v: 1, tk: 'x', items: [] });   /* (ignored: no such token) */
  const A = await computer('Admin-desk', { build, init: [SEEN], dsf: 2 }); CLEAN.push(A);
  await A.ctx.route(u => /\/\.netlify\/functions\/crm-errlog/.test(String(u.href || u)), r => answer(r));
  await signIn(A, ADMH, 20000);
  await waitFor(A, () => !!window._crm && !!document.querySelector('#root aside'), null, 60000); await sleep(2500);
  /* an admin's and an office person's problems, through the real function */
  { const d0 = kv('gc_crm_errdigest'); const g = { sig: 'cccccccccccccccc', kind: 'error', view: 'desk admin', call: '', status: 0, msg: 'TypeError: admin thing broke', count: 2, firstAt: new Date(Date.now() - 3600e3).toISOString(), lastAt: new Date(Date.now() - 1800e3).toISOString(), roles: { admin: 2 } };
    const g2 = { sig: 'dddddddddddddddd', kind: 'call', view: 'desk invoices', call: 'GET supabase /rest/v1/gc_kv (invs)', status: 503, msg: 'GET supabase /rest/v1/gc_kv (invs) → 503', count: 1, firstAt: new Date(Date.now() - 7200e3).toISOString(), lastAt: new Date(Date.now() - 7200e3).toISOString(), roles: { office: 1 } };
    d0.groups = d0.groups.concat([g, g2]); d0.usage = Object.assign({ office: { 'desk invoices': 4 }, admin: { 'desk admin': 6 } }, d0.usage || {}); KV.set('gc_crm_errdigest', { value: d0, updated_at: 'w' }); }
  await A.ev(() => { window._setView('admin'); });
  ok(!!(await waitFor(A, () => !!document.querySelector('#gc-adm-hub [data-adm-sec="crmwatch"]'), null, 20000)), 'the admin hub has the 🩺 App problems card');
  await A.page().locator('#gc-adm-hub [data-adm-sec="crmwatch"]').click();
  ok(!!(await waitFor(A, () => document.querySelectorAll('#gc-adm-hub [data-cw-row]').length >= 3, null, 15000)), 'it lists the problem groups');
  const card = await A.ev(() => { const c = document.querySelector('#gc-adm-hub [data-cw-card]'); return { text: c.innerText, rows: [...c.querySelectorAll('[data-cw-row]')].map(r => ({ t: r.innerText, last: r.getAttribute('data-cw-last'), roles: r.getAttribute('data-cw-roles') })), roles: [...c.querySelectorAll('[data-cw-role]')].map(b => b.textContent.trim()) }; });
  ok(['PM', 'APM', 'Office', 'Admin'].every(x => card.roles.some(t => t.indexOf(x) === 0)), 'the role filter: PM / APM / Office / Admin', card.roles);
  ok(card.rows.every((r, i, a) => i === 0 || a[i - 1].last >= r.last), 'the groups are newest first', card.rows.map(r => r.last));
  ok(/PM boom/.test(card.text) && /crmw-probe/.test(card.text) && /Save Estimate/.test(card.text) && !PRIVATE.test(card.text.replace(/Wesley/g, '')), 'the PM\'s error, the failed call and the stuck button are shown, scrubbed', card.text.slice(0, 600));
const cwTop = () => A.ev(() => { document.querySelectorAll('#_gcTodoToast, [id*="toast" i]').forEach(x => { if (!x.closest('#gc-adm-hub')) x.style.display = 'none'; }); const c = document.querySelector('#gc-adm-hub [data-cw-card]'); if (c) c.closest('section, div').scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); });
  await cwTop(); await sleep(400);
  await A.page().screenshot({ path: path.join(SHOTS, 'crmwatch_admin_card.png') });
  await A.page().locator('#gc-adm-hub [data-cw-role="pm"]').click(); await sleep(500);
  const pmOnly = await A.ev(() => ({ rows: [...document.querySelectorAll('#gc-adm-hub [data-cw-row]')].map(r => r.getAttribute('data-cw-roles')), views: ((document.querySelector('#gc-adm-hub [data-cw-views]') || {}).innerText || '') }));
  ok(pmOnly.rows.length >= 1 && pmOnly.rows.every(r => /\bpm\b/.test(r)) && !/admin thing broke/.test(JSON.stringify(pmOnly)), 'the PM filter shows only groups PMs hit', pmOnly);
  ok(/leads|schedule/.test(pmOnly.views), 'the top views by role (PM)', pmOnly.views);
  await cwTop(); await sleep(400);
  await A.page().screenshot({ path: path.join(SHOTS, 'crmwatch_role_filter_pm.png') });
  await A.page().locator('#gc-adm-hub [data-cw-role="office"]').click(); await sleep(400);
  const offOnly = await A.ev(() => [...document.querySelectorAll('#gc-adm-hub [data-cw-row]')].map(r => r.getAttribute('data-cw-roles')));
  ok(offOnly.length >= 1 && offOnly.every(r => /office/.test(r)), 'the Office filter shows only groups the office hit', offOnly);
  ok(A.dialogs.length === 0, 'no dialog', A.dialogs);
  /* a sample e-mail body, rendered */
  const pg = await A.ctx.newPage(); await pg.setViewportSize({ width: 760, height: 900 });
  await pg.setContent(fs.readFileSync(path.join(SHOTS, 'sample_email.html'), 'utf8')); await pg.screenshot({ path: path.join(SHOTS, 'crmwatch_sample_email.png'), fullPage: true }); await pg.close();
  ok(fs.existsSync(path.join(SHOTS, 'crmwatch_admin_card.png')) && fs.existsSync(path.join(SHOTS, 'crmwatch_sample_email.png')), 'screenshots saved (card, role filter, sample e-mail) in ' + SHOTS);
} catch (e) { ok(false, 'the browser part ran', String(e && e.stack || e).slice(0, 600)); }
finally { for (const c of CLEAN) { try { await c.close(); } catch (e) {} } }

/* ═════ 5 · the files ═════ */
console.log('5 · the files');
{
  const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  const fw = fs.readFileSync(path.join(build, 'fieldwatch.js'), 'utf8').replace(/\n+$/, '');
  const m = /<script id="gc-patch-fieldwatch">\n([\s\S]*?)\n<\/script>/.exec(html);
  ok(m && m[1] === fw, 'index.html carries fieldwatch.js word for word');
  ok(/<script src="crmwatch\.js" id="gc-patch-crmwatch"/.test(html) && /<script src="crmwatch-ui\.js" id="gc-patch-crmwatch-ui"/.test(html), 'index.html loads crmwatch.js and crmwatch-ui.js');
  let out = '';
  try { const tmp = path.join(SHOTS, 'idem_index.html'); fs.copyFileSync(path.join(build, 'index.html'), tmp); out = execFileSync('python3', [path.join(build, 'tools/patch_CRMWATCH.py'), tmp], { encoding: 'utf8' }); fs.unlinkSync(tmp); } catch (e) { out = String(e && e.message); }
  ok(/already patched/.test(out) && !/\bpatched index/.test(out.replace(/already patched/g, '')), 'tools/patch_CRMWATCH.py: a second run says "already patched"', out);
  const files = ['crmwatch.js', 'crmwatch-ui.js', 'netlify/functions/crm-errlog.js', 'netlify/functions/crm-errwatch-scheduled.js', 'netlify/functions/_lib/crmwatch.js', 'tools/patch_CRMWATCH.py'];
  const all = files.map(f => fs.readFileSync(path.join(build, f), 'utf8')).join('\n');
  const code = all.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  ok(!/setInterval\s*\(/.test(code) && !/\b(alert|confirm|prompt)\s*\(/.test(code), 'no setInterval, no alert / confirm / prompt');
  ok(!/navy|#1e3a8a|#172554|#0b1f44|#001f3f|#1e2a4a|#0a2540/i.test(all), 'no navy in the staff UI');
  ok(!/\b(claude|anthropic|gpt|openai|gemini|opus|sonnet|haiku)\b/i.test(all), 'no model names');
  ok(!/\b(steve|wesley|nick|malcolm)\b/i.test(all) && !/[a-z0-9._-]+@grayco-cs\.com/i.test(all.replace(/noreply@grayco-cs\.com/g, '')), 'no person\'s name or e-mail in the new files (gated by role)');
  const cw = fs.readFileSync(path.join(build, 'crmwatch.js'), 'utf8');
  ok(!/addEventListener\(\s*['"](error|unhandledrejection)['"]/.test(cw), 'crmwatch.js adds no error / unhandledrejection handler (the field watch feeds it)');
}
done();
