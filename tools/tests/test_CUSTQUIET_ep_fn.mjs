// test_CUSTQUIET_ep_fn.mjs [worktree] — netlify/functions/cust-quiet.js, the CRM's "Send now (emergency)" door (coverage audit:
// the endpoint itself had no test; _lib/custquiet.js is covered by test_CUSTQUIET.mjs). The REAL handler and the real staff
// sign-in check (bid-inbox.js staffAuth) against a fake Supabase (auth + gc_staff + gc_kv) and a fake Twilio — nothing leaves.
// Fake clock: 10 PM Central (quiet hours). Made-up people and numbers.
//   · signed out → 401; a PM, the office, a crew member → 403 and nothing sent; unknown staff → 403
//   · an admin's Send now sends that ONE held text only; again → 409, never twice; two at the same moment → once
//   · "release" is admin-only too and does nothing at night; GET lists what waits (no early send)
// Usage: node tools/tests/test_CUSTQUIET_ep_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM: '+19015550000',
  CRM_URL: 'https://crm.grayco-cs.com', SUPABASE_ANON_KEY: 'anon-test' });
['CUST_QUIET_OFF', 'OWNER_EMAILS', 'LEAD_ADMINS', 'STAFF_EMAILS', 'URL', 'DEPLOY_PRIME_URL'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } }

const realNow = Date.now; let NOW = Date.parse('2026-12-09T04:00:00Z');   /* Tue Dec 8, 10:00 PM Central */
Date.now = () => NOW;
const KV = new Map(), SMS = [], MAIL = [];
let tick = 0; const stamp = () => new Date(realNow() + (++tick)).toISOString();
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), clone(){ return this; } });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: stamp() });
const TOKENS = { 'tok-admin': 'ann.admin@grayco-cs.com', 'tok-pm': 'pat.pm@grayco-cs.com', 'tok-office': 'olive.office@grayco-cs.com', 'tok-crew': 'carl.crew@grayco-cs.com', 'tok-stranger': 'someone@example.test' };
const STAFF = { 'ann.admin@grayco-cs.com': { role: 'admin', name: 'Ann Admin' }, 'pat.pm@grayco-cs.com': { role: 'pm', name: 'Pat PM' },
  'olive.office@grayco-cs.com': { role: 'staff', profile: 'office', name: 'Olive Office' }, 'carl.crew@grayco-cs.com': { role: 'crew', name: 'Carl Crew' } };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  if (u.host === 'sb.test') {
    const hd = init.headers || {};
    if (u.pathname === '/auth/v1/user') { const t = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+/, ''); return TOKENS[t] ? J(200, { id: 'u', email: TOKENS[t] }) : J(401, {}); }
    if (u.pathname === '/rest/v1/gc_staff') { const e = decodeURIComponent((u.searchParams.get('email') || '').replace(/^eq\./, '')); const r = STAFF[e]; return J(200, r ? [Object.assign({ email: e, active: true }, r)] : []); }
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = decodeURIComponent(kq.replace(/^eq\./, '')); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = decodeURIComponent(kq.replace(/^eq\./, ''));
      if (m === 'PATCH') { const r = KV.get(key), uat = decodeURIComponent((u.searchParams.get('updated_at') || '').replace(/^eq\./, '')); if (!r || (uat && r.updated_at !== uat)) return J(200, []); KV.set(key, { value: body.value, updated_at: stamp() }); return J(200, [{ key }]); }
      if (m === 'POST') { const rows = Array.isArray(body) ? body : [body]; const prefer = String(hd.Prefer || ''); if (/ignore-duplicates/.test(prefer) && rows.every(b => KV.has(b.key))) return J(201, []); rows.forEach(b => KV.set(b.key, { value: b.value, updated_at: stamp() })); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(init.body))); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
const P = require(path.join(SRC, '_lib/pause.js')); P.install();
require(path.join(SRC, '_lib/newcust.js'))._t.set({ off: true });   /* the new-customers-only rule has its own test (test_NEWONLY_fn); this one is about the hours */
const CQ = require(path.join(SRC, '_lib/custquiet.js'));
const EP = require(path.join(SRC, 'cust-quiet.js'));
setKv('gc_automation_pause', { on: false }); setKv('users', []); setKv('projects', []); setKv('gc_job_messages', '[]'); P.reset();
const call = async (tok, method, body) => { const r = await EP.handler({ httpMethod: method, headers: Object.assign({ origin: 'https://crm.grayco-cs.com' }, tok ? { authorization: 'Bearer ' + tok } : {}), body: body ? JSON.stringify(body) : '' });
  let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const twilio = (to, body) => globalThis.fetch('https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json', { method: 'POST',
  headers: { Authorization: 'Basic x', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ To: '+1' + to, From: '+19015550000', Body: body }).toString() });
const held = async () => (await CQ.list()).filter(x => x.status === 'held');

(async () => {
  console.log('0. two texts to customers at 10 PM wait for 7 AM');
  await twilio('9015551001', 'first customer text'); await twilio('9015551002', 'second customer text'); await twilio('9015551003', 'third customer text');
  const h0 = await held();
  ok(SMS.length === 0 && h0.length === 3, 'nothing reached Twilio; three held', h0.length);

  console.log('1. who may press "Send now (emergency)"');
  let r = await call('', 'POST', { op: 'sendnow', id: h0[0].id });
  ok(r.code === 401 && SMS.length === 0, 'signed out → 401, nothing sent', r);
  r = await call('tok-stranger', 'POST', { op: 'sendnow', id: h0[0].id });
  ok(r.code === 403 && SMS.length === 0, 'a sign-in that is not on the staff list → 403', r);
  for (const [tok, who] of [['tok-pm', 'a PM'], ['tok-office', 'the office'], ['tok-crew', 'a crew member']]) {
    r = await call(tok, 'POST', { op: 'sendnow', id: h0[0].id });
    ok(r.code === 403 && r.j.adminOnly === true && SMS.length === 0, who + ' → 403 (admins only), nothing sent', r);
    r = await call(tok, 'POST', { op: 'release' });
    ok(r.code === 403 && SMS.length === 0, who + ': "release" → 403 too');
  }
  ok((await held()).length === 3, 'all three still waiting after the refusals');
  r = await call('tok-pm', 'GET');
  ok(r.code === 200 && r.j.quiet === true && r.j.admin === false && r.j.items.length === 3 && SMS.length === 0, 'a PM may LOOK (GET: 3 waiting, admin:false) — looking sends nothing', { q: r.j.quiet, a: r.j.admin, n: (r.j.items || []).length });

  console.log('2. an admin: that ONE text, once');
  r = await call('tok-admin', 'POST', { op: 'sendnow', id: h0[0].id });
  ok(r.code === 200 && r.j.ok && r.j.sent && SMS.length === 1 && SMS[0].Body === 'first customer text', 'the admin\'s Send now sends that text only', { r: r.j, sms: SMS.map(x => x.Body) });
  ok((await held()).length === 2, 'the other two still wait for 7 AM');
  r = await call('tok-admin', 'POST', { op: 'sendnow', id: h0[0].id });
  ok(r.code === 409 && SMS.length === 1, 'pressing it again → 409 "not waiting any more", not sent twice', r);
  const both = await Promise.all([call('tok-admin', 'POST', { op: 'sendnow', id: h0[1].id }), call('tok-admin', 'POST', { op: 'sendnow', id: h0[1].id })]);
  ok(SMS.filter(x => x.Body === 'second customer text').length === 1 && both.filter(x => x.code === 200).length === 1 && both.filter(x => x.code === 409).length === 1, 'two presses at the same moment → it goes exactly once', both.map(x => x.code));
  r = await call('tok-admin', 'POST', { op: 'sendnow', id: 'cq_not_there' });
  ok(r.code === 409 && SMS.length === 2, 'an id that is not waiting → 409, nothing sent');
  r = await call('tok-admin', 'POST', { op: 'release' });
  ok(r.code === 200 && SMS.length === 2 && (await held()).length === 1, 'an admin\'s "release" at night does nothing (the third still waits)', r.j);
  r = await call('tok-admin', 'POST', { op: 'nonsense' });
  ok(r.code === 400 && SMS.length === 2, 'an unknown op → 400');
  r = await call('tok-admin', 'POST', '');
  ok(r.code === 400 && SMS.length === 2, 'no body → 400');

  console.log('3. 9 AM: the release sends the last one, once');
  NOW = Date.parse('2026-12-09T13:00:00Z');   /* 7:00 AM Central */
  r = await call('tok-admin', 'POST', { op: 'release' });
  ok(SMS.length === 2 && (await held()).length === 1, 'CUST95: 7 AM: a customer text still waits (9 AM–5 PM)', SMS.length);
  NOW = Date.parse('2026-12-09T15:00:00Z');   /* 9:00 AM Central */
  r = await call('tok-admin', 'POST', { op: 'release' });
  ok(SMS.length === 3 && SMS[2].Body === 'third customer text' && (await held()).length === 0, '9 AM: the third goes; nothing sent twice', SMS.map(x => x.Body));
  ok(MAIL.length === 0, 'no e-mail was sent by any of this');

  console.log('\nCUSTQUIET_ep: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
