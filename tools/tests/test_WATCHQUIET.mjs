// test_WATCHQUIET.mjs <repo> — patch WATCHQUIET (owner 12/21: "I don't want these security alerts to my email or text. They should be made
// known and then fixed through this chat as soon as we get the alert and pushed live the fix").
// What happened: the 7 AM "GrayCo CRM" e-mail / push bundled "🛡 Security: N incidents overnight" (mailguard tick → D.deliver: Approvals
// card + push + e-mail), "🌐 Portal problem …" (portalwatch notify → push, or held for the 7 AM bundle) and "🩺 New app problem for a PM"
// (crm-errlog → push). Now, by default, NONE of them e-mails, texts or pushes (and the security digest is no longer an Approvals card,
// which the approvals ping would push); each stays in its list in the CRM, and the chat reads them through scrubbed, sign-in-free digests:
//   GET /.netlify/functions/portalwatch?digest=1 and GET /.netlify/functions/mailguard?digest=1 — no names, e-mails, phones, job titles.
// One switch per source turns the old notices back on: MAILGUARD_NOTIFY=1, PORTALWATCH_PUSH=1, CRM_ERRLOG_PUSH=1 (Netlify env).
// Made-up people / addresses only; every store is in memory. Run: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_WATCHQUIET.mjs <repo>
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
delete process.env.MAILGUARD_NOTIFY; delete process.env.PORTALWATCH_PUSH; delete process.env.CRM_ERRLOG_PUSH; delete process.env.PORTALWATCH_UNTIL; delete process.env.PORTALWATCH_OFF;
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+\.[a-z]{2,}/i;
const PII = /Jane|Roe|jane\.roe|acme-roofing|Acme Roofing|Clarendon|Smith kitchen|901-555|555-0199|1,250|203\.0\.113\.7|tok-sub1/;

/* ═════ 1 · the security guard (_lib/mailguard.js) — its REAL deliver, with the card / push / mail modules swapped ═════ */
console.log('1 · 🛡 Security digest, weekly summary, critical "now" alert, sub-ceiling notice');
const LIB = path.join(build, 'netlify/functions/_lib');
const SENT = { card: [], push: [], mail: [] };
const fake = (file, exp) => { const p = path.join(LIB, file); require.cache[p] = { id: p, filename: p, loaded: true, exports: exp }; };
fake('apprinbox.js', { addCard: async c => { SENT.card.push(c); return { ok: true }; } });
fake('staffpush.js', { send: async (to, p) => { SENT.push.push({ to, p }); return { to }; } });
fake('auto-common.js', { staffMail: async (to, subj) => { SENT.mail.push({ to, subj }); return { ok: true }; }, shell: (t, h) => h, esc: v => String(v) });
process.env.SUPABASE_SERVICE_KEY = '';
const MG = require(path.join(LIB, 'mailguard.js'));
let NOW = Date.parse('2026-12-21T13:05:00Z');   /* Monday 7:05 AM Central — the digest hour */
const KV = {}, HITS = {};
const clear = () => { for (const k of Object.keys(KV)) delete KV[k]; for (const k of Object.keys(HITS)) delete HITS[k]; SENT.card.length = 0; SENT.push.length = 0; SENT.mail.length = 0; MG._reset(); };
Object.assign(MG.D, {
  now: () => NOW, table: async () => 'gc_guard_kv',
  read: async k => ({ exists: k in KV, v: k in KV ? JSON.parse(JSON.stringify(KV[k])) : null, at: '' }),
  cas: async (k, fn) => { const n = fn(k in KV ? JSON.parse(JSON.stringify(KV[k])) : null); if (n === undefined) return { ok: true, unchanged: true }; KV[k] = n; return { ok: true, value: n }; },
  hit: async (k, win, n) => { const b = Math.floor(NOW / 1000 / win), mk = k + '|' + b; HITS[mk] = (HITS[mk] || 0) + (n == null ? 1 : n); return HITS[mk]; },
  people: async () => ({ users: [{ email: 'owner.one@grayco-cs.com', role: 'Admin', active: true }, { email: 'pm.sam@grayco-cs.com', role: 'PM', active: true }], staff: [] }),
  crmEmails: async () => new Set()
});
const seedSecurity = () => {
  const at = new Date(NOW - 3 * 3600e3).toISOString();
  KV[MG.KEYS.inc] = [
    { id: 'mail-flood:a:2026-12-21', kind: 'mail-flood', label: 'Mail flood from jane.roe@acme-roofing.test to leads@ (call 901-555-0199)', sev: 'high', count: 7, first: at, last: at, day: '2026-12-21' },
    { id: 'block-ip:b:2026-12-21', kind: 'block-ip', label: 'Blocked IP address 203.0.113.7 — 40 failed sign-ins', sev: 'high', count: 1, first: at, last: at, day: '2026-12-21' },
    { id: 'out-cap:c:2026-12-21', kind: 'out-cap', label: 'Too many messages to one address today — further sends to it skipped', sev: 'medium', count: 3, first: at, last: at, day: '2026-12-21' }];
  KV[MG.KEYS.blocks] = { 'sender:x1': { kind: 'sender', label: 'jane.roe@acme-roofing.test', why: 'flood', at, last: at, hits: 2 }, 'ip:x2': { kind: 'ip', label: '203.0.113.7', why: 'login', at, last: at, hits: 1 },
    _lifted_k1: { kind: 'sender', label: 'old@acme-roofing.test', lifted: true } };
  KV[MG.KEYS.q] = [{ id: 'q1', status: 'held', box: 'invoices', from: 'jane.roe@acme-roofing.test', subject: 'Invoice for Smith kitchen $1,250', at }, { id: 'q2', status: 'approved', box: 'leads', from: 'x@acme-roofing.test', subject: 'hi', at }];
};
clear(); seedSecurity();
{
  const out = await MG.tick({ now: NOW });
  ok(out.digest && out.digest.incidents === 3, 'the 7 AM digest still runs and counts the overnight incidents', out.digest);
  ok(!SENT.mail.length, 'the 7 AM security digest is NOT e-mailed', SENT.mail);
  ok(!SENT.push.length, 'the 7 AM security digest is NOT pushed to a phone', SENT.push);
  ok(!SENT.card.length, 'the 7 AM security digest is not an Approvals card either (the approvals ping would push / text it)', SENT.card.map(c => c.title));
  ok(KV[MG.KEYS.inc].length === 3, 'the incidents stay recorded (⚙ Admin → 🛡 Security list)');
  clear(); seedSecurity(); NOW = Date.parse('2026-12-20T14:10:00Z');   /* Sunday 8:10 AM Central */
  const w = await MG.tick({ now: NOW });
  ok(w.weekly && !SENT.mail.length && !SENT.push.length && !SENT.card.length, 'the Sunday weekly security summary sends nothing', { w: w.weekly, SENT });
  clear(); await MG.saveSettings(Object.assign({}, MG.DEF, { alerts: { digestHour: 7, weekly: true, breakQuiet: true } }), 't');
  await MG.incident('mail-flood-box', 'invoices', 'Mail flood to invoices@', 'critical');
  ok(!SENT.mail.length && !SENT.push.length, 'a critical incident with "break quiet hours" on still e-mails / pushes nothing', SENT);
  const src = fs.readFileSync(path.join(LIB, 'mailguard.js'), 'utf8');
  const secCalls = src.match(/D\.deliver\([^;]*key: 'sec:[^;]*;/g) || [];
  ok(secCalls.length >= 4 && secCalls.every(c => /watch: true/.test(c)), 'every 🛡 security notice (digest, weekly, now, sub-ceiling) goes through the watch switch', secCalls.length);
  /* the one switch brings them back (the owner could turn it on again) */
  process.env.MAILGUARD_NOTIFY = '1'; clear(); NOW = Date.parse('2026-12-21T13:05:00Z'); seedSecurity();
  await MG.tick({ now: NOW });
  ok(SENT.mail.length === 1 && SENT.push.length === 1 && SENT.card.length === 1, 'MAILGUARD_NOTIFY=1 turns the old digest (card + push + e-mail) back on', SENT);
  delete process.env.MAILGUARD_NOTIFY;
  /* staffBell (bid-site bells like "sub has no phone") is not a security watch notice: untouched */
  clear(); await MG.staffBell('t1', '🔔 Sub has no phone on file', 'Add their cell');
  ok(SENT.push.length === 1, 'other admin bells through the same path are unchanged');
}

console.log('2 · 🛡 GET mailguard?digest=1 — no sign-in, scrubbed, read-only');
{
  clear(); seedSecurity(); NOW = Date.parse('2026-12-21T15:00:00Z');
  const FN = require(path.join(build, 'netlify/functions/mailguard.js'));
  FN._t.D.auth = async () => ({ ok: false, code: 401, error: 'Sign in' });
  const get = async (q, ip) => { const r = await FN._t.handler({ httpMethod: 'GET', headers: { 'x-nf-client-connection-ip': ip || '198.51.100.1' }, queryStringParameters: q }); let j = null; try { j = JSON.parse(r.body); } catch (e) {} return { status: r.statusCode, j, body: r.body, headers: r.headers }; };
  let r = await get({ digest: '1' });
  ok(r.status === 200 && r.j && r.j.ok, 'no sign-in → 200', r.status);
  const inc = (r.j && r.j.incidents) || [];
  ok(inc.length === 3 && inc.every(x => 'label' in x && 'sev' in x && 'count' in x && 'first' in x && 'last' in x && 'kind' in x), 'incidents: kind, label, severity, count, first / last', inc);
  ok(r.j && r.j.blocks && r.j.blocks.active === 2 && r.j.blocks.byKind && r.j.blocks.byKind.sender === 1 && r.j.quarantined === 1, 'counts of active blocks (by kind) and quarantined mail', r.j && { b: r.j.blocks, q: r.j.quarantined });
  ok(!EMAIL.test(r.body) && !PII.test(r.body), 'no e-mail address, phone, IP, subject, amount or name in it', r.body.slice(0, 500));
  ok(/leads@/.test(r.body), 'a mailbox alias ("leads@") is kept so the chat knows which box');
  ok(!/"from"|"subject"|"key"|"id"/.test(r.body), 'no quarantine sender / subject, no block keys or ids (nothing to unblock or read mail with)');
  r = await get({ digest: '1' });
  ok(r.status === 200 && /max-age=300/.test(String(r.headers['Cache-Control'])), 'cached for 5 minutes');
  let last = 200; for (let i = 0; i < 31; i++) last = (await get({ digest: '1' }, '198.51.100.9')).status;
  ok(last === 429, 'more than 30 an hour from one connection → 429', last);
  r = await FN._t.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: {} });
  ok(r.statusCode === 401, 'without ?digest=1 the full view still needs an Admin sign-in', r.statusCode);
}

/* ═════ 3 · portal watch ═════ */
console.log('3 · 🌐 portal problem notice + GET portalwatch?digest=1');
process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-key-test'; process.env.SUPABASE_ANON_KEY = 'anon-test';
const PKV = new Map(); let SEQ = 0;
const TOKENS = { 'tok-sub1': 'jane.roe@acme-roofing.test' };
const SP = { 'users|jane.roe@acme-roofing.test': { company: 'Acme Roofing LLC' }, 'jobs/JOB123': { title: 'Clarendon Library — Smith kitchen' } };
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });
const pwFetch = async (url, init) => {
  init = init || {}; const u = new URL(url); const h = init.headers || {}; const m = init.method || 'GET';
  if (u.pathname === '/auth/v1/user') { const t = String(h.Authorization || '').replace(/^Bearer /, ''); return TOKENS[t] ? res(200, { id: 'x', email: TOKENS[t] }) : res(401, {}); }
  if (u.pathname === '/rest/v1/sp_rows') { const key = (u.searchParams.get('key') || '').replace(/^eq\./, ''), em = (u.searchParams.get('email') || '').replace(/^eq\./, ''); const d = key ? SP[key] : SP['users|' + em]; return res(200, d ? [{ data: d }] : []); }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'GET') { const k = u.searchParams.get('key') || '';
      if (/^like\./.test(k)) { const pre = k.slice(5).replace(/\*$/, ''); return res(200, [...PKV.entries()].filter(([kk]) => kk.startsWith(pre)).map(([kk, v]) => ({ key: kk, value: JSON.parse(JSON.stringify(v.value)), updated_at: v.updated_at }))); }
      const r = PKV.get(k.replace(/^eq\./, '')); return res(200, r ? [{ value: JSON.parse(JSON.stringify(r.value)), updated_at: r.updated_at }] : []); }
    if (m === 'POST') { const r = JSON.parse(init.body); if (PKV.has(r.key)) return res(409, {}); PKV.set(r.key, { value: r.value, updated_at: r.updated_at + '#' + (++SEQ) }); return res(201, [r]); }
    if (m === 'PATCH') { const k = (u.searchParams.get('key') || '').replace(/^eq\./, ''), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); const cur = PKV.get(k);
      if (!cur || cur.updated_at !== at) return res(200, []); const b = JSON.parse(init.body); PKV.set(k, { value: b.value, updated_at: b.updated_at + '#' + (++SEQ) }); return res(200, [{ key: k }]); }
  }
  return res(404, {});
};
{
  const PW = require(path.join(build, 'netlify/functions/portalwatch.js')); const D = PW._test.D;
  let PNOW = Date.parse('2026-12-21T16:00:00Z');   /* Monday 10 AM Central — work hours */
  const POSTS = [], PUSHES = [], HELD = [];
  Object.assign(D, { fetch: pwFetch, now: () => PNOW, recipients: async () => [{ e: 'owner1@grayco-cs.com', id: 'u1', n: 'Owner One' }],
    post: async msg => { POSTS.push(msg); return true; }, push: async (to, p) => { PUSHES.push({ to, p }); return { sent: to.length, none: [] }; },
    quiet: () => ({ settings: async () => ({}), owners: async () => ({}), tierOf: () => 'emp', quiet: () => PNOW > Date.parse('2026-12-22T00:00:00Z'), hold: async (l, rec) => { HELD.push({ l, rec }); return {}; } }),
    staffAuth: async () => ({ ok: false, code: 401, error: 'Sign in' }) });
  const call = async (body, o) => { o = o || {}; const r = await PW.handler({ httpMethod: o.method || 'POST', headers: Object.assign({ origin: 'https://bids.grayco-cs.com', 'user-agent': 'Mozilla/5.0 (iPhone) Safari/604.1', 'x-nf-client-connection-ip': o.ip || '198.51.100.2' }, o.headers || {}),
    body: o.method === 'GET' ? '' : JSON.stringify(body), queryStringParameters: o.q || {}, isBase64Encoded: false }); let j = null; try { j = JSON.parse(r.body); } catch (e) {} return { status: r.statusCode, j, body: r.body, headers: r.headers }; };
  const rep = o => Object.assign({ v: 1, app: 'bids', dev: 'pwdevA1234', kind: 'call', where: 'subportal:load', status: 503, msg: 'Server busy for jane.roe@acme-roofing.test 901-555-0199 $1,250', build: 'index-T1', path: '/', job: 'JOB123', on: true }, o || {});
  let r = await call(rep(), { headers: { authorization: 'Bearer tok-sub1' } });
  ok(r.status === 200 && POSTS.length === 0, 'QUIETCRM (owner 12/22): a 503 on the bid site is recorded, with no message inside the CRM', { r: r.j, posts: POSTS.length });
  ok(!PUSHES.length && !HELD.length, 'the "🌐 Portal problem" notice is NOT pushed (work hours) and nothing is held for the 7 AM bundle', { PUSHES, HELD });
  PNOW = Date.parse('2026-12-22T03:00:00Z');   /* 9 PM — quiet hours: the old code held it for the 7 AM bundle */
  await call(rep({ dev: 'pwdevB1234', kind: 'boot', where: 'page:blank', status: 0, msg: 'blank' })); PNOW += 3000;
  await call(rep({ dev: 'pwdevC1234', kind: 'boot', where: 'page:blank', status: 0, msg: 'blank' }));
  ok(!PUSHES.length && !HELD.length, '"🚨 Portal down?" at night: no push, nothing held for the 7 AM bundle', { PUSHES: PUSHES.length, HELD: HELD.length });
  process.env.PORTALWATCH_PUSH = '1'; PNOW = Date.parse('2026-12-21T17:00:00Z');
  await call(rep({ dev: 'pwdevD1234', kind: 'drive', where: 'drive:file', status: 302, msg: 'Google Drive asks for access' }));
  ok(PUSHES.length === 1, 'PORTALWATCH_PUSH=1 turns the push back on', PUSHES.length);
  delete process.env.PORTALWATCH_PUSH;

  r = await call(null, { method: 'GET', q: { digest: '1' } });
  ok(r.status === 200 && r.j && r.j.ok && Array.isArray(r.j.groups), 'GET ?digest=1 with no sign-in → 200 JSON', r.status);
  const g = (r.j && r.j.groups) || [];
  const g0 = g.find(x => x.kind === 'call') || {};
  ok(g.length === 3 && g0.app === 'bids' && g0.where === 'subportal:load' && Array.isArray(g0.status) && g0.status[0] === 503 && g0.count === 1 && 'devices24' in g0 && g0.first && g0.last && g0.resolved === false && g0.job === 'JOB123' && typeof g0.msg === 'string',
    'groups: app, kind, where, status list, devices in 24 h, count, first / last, resolved flag, scrubbed message, job id', g0);
  ok(!EMAIL.test(r.body) && !PII.test(r.body), 'no sub / company name, e-mail, phone, amount or job title in the digest', r.body.slice(0, 600));
  ok(!/"subs"|"summary"|"ua"|"title"/.test(r.body), 'no subs list, summary line or job title fields');
  r = await call(null, { method: 'GET', q: { digest: '1' } });
  ok(r.status === 200 && /max-age=300/.test(String(r.headers['Cache-Control'])), 'cached for 5 minutes');
  let last = 200; for (let i = 0; i < 31; i++) last = (await call(null, { method: 'GET', q: { digest: '1' }, ip: '198.51.100.8' })).status;
  ok(last === 429, 'more than 30 an hour from one connection → 429', last);
  r = await call(null, { method: 'GET', q: { op: 'list' } });
  ok(r.status === 401, 'the full 🌐 Portal health list still needs an admin sign-in', r.status);
}

/* ═════ 4 · 🩺 "New app problem for a PM" (crm-errlog.js) ═════ */
console.log('4 · 🩺 new app problem notice');
{
  Object.assign(process.env, { SUPABASE_URL: 'https://sb.crmw', SUPABASE_SERVICE_KEY: 'svc-test-crmw', SITE_ORIGIN: 'http://app.local' });
  const KV2 = new Map();
  const f2 = async (url, init) => {
    init = init || {}; const u = new URL(String(url)), m = init.method || 'GET', h = init.headers || {};
    if (u.pathname === '/auth/v1/user') return String(h.Authorization || '') === 'Bearer tk-pm' ? res(200, { id: 'auth-u-pm', email: 'pm.demo@grayco-cs.com' }) : res(401, {});
    if (u.pathname === '/rest/v1/gc_staff') return res(200, [{ email: 'pm.demo@grayco-cs.com', role: 'staff', active: true }]);
    if (u.pathname === '/rest/v1/gc_kv') { const k = decodeURIComponent((u.searchParams.get('key') || '').replace(/^eq\./, ''));
      if (m === 'GET') { if (k === 'users') return res(200, [{ value: [{ id: 'p1', email: 'pm.demo@grayco-cs.com', role: 'Project Manager', active: true }], updated_at: 'x' }]); const r = KV2.get(k); return res(200, r ? [{ value: r, updated_at: 'x' }] : []); }
      if (m === 'POST') { const b = JSON.parse(init.body); KV2.set(b.key, b.value); return res(201, null); } }
    return res(404, {});
  };
  const FN = require(path.join(build, 'netlify/functions/crm-errlog.js'));
  const PUSHES = []; let CNOW = Date.parse('2026-12-21T15:00:00Z');
  Object.assign(FN._test.D, { fetch: f2, now: () => CNOW, owner1: async () => ['owner1.demo@grayco-cs.com'], push: async (to, p) => { PUSHES.push({ to, p }); return { sent: 1 }; } });
  const post = async (items, tk) => { const r = await FN.handler({ httpMethod: 'POST', headers: { origin: 'http://app.local', 'content-type': 'text/plain' }, body: JSON.stringify({ v: 1, tk, items }), queryStringParameters: {}, isBase64Encoded: false }); let j = null; try { j = JSON.parse(r.body); } catch (e) {} return { status: r.statusCode, j }; };
  let r = await post([{ kind: 'error', view: 'desk estimates', msg: 'Cannot read properties of undefined (reading "total")' }], 'tk-pm');
  ok(r.status === 200 && KV2.get('gc_crm_errdigest') && KV2.get('gc_crm_errdigest').groups.length === 1, 'a PM\'s new app problem is recorded (⚙ Admin → 🩺 App problems)', r);
  ok(!PUSHES.length && r.j && r.j.told === 0, 'the "🩺 New app problem for a PM" notice is NOT pushed', PUSHES);
  process.env.CRM_ERRLOG_PUSH = '1'; FN._test.MEM.clear(); CNOW += 10000;
  r = await post([{ kind: 'error', view: 'desk jobs', msg: 'TypeError: other thing' }], 'tk-pm');
  ok(PUSHES.length === 1, 'CRM_ERRLOG_PUSH=1 turns it back on', PUSHES.length);
  delete process.env.CRM_ERRLOG_PUSH;
}

console.log('\nWATCHQUIET: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
