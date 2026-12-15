// test_SUBSIGNUP_fn.mjs — patch SUBSIGNUP (offline; made-up contacts, mocked Supabase / Resend — nothing leaves the machine).
// Owner 12/15: "invite to bid site didnt work" + "need to auto email no approval for that" + "tell them to sign up for the
// portal.grayco-cs.com not bids" + the invite comes from portal@grayco-cs.com (never a staff mailbox).
//   · a NEW sub / supplier inquiry with an e-mail → ONE portal sign-up e-mail at once (no approval card), From portal@
//   · the same address again → none (once per address ever); a blocked sender → none; a sales pitch → none
//   · CRM ?act=invite → sent once, then "already"; an address with a bid-site / portal account → not sent
// Usage: node tools/tests/test_SUBSIGNUP_fn.mjs [repoDir | functionsDir]
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
let SRC = path.resolve(process.argv[2] || path.join(HERE, '../..'));
if (fs.existsSync(path.join(SRC, 'netlify/functions'))) SRC = path.join(SRC, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', OWNER_EMAILS: 'owner@grayco-cs.com', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'fake-twilio-token-ss', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', WEBSITE_ZAPIER_KEY: 'zap-test' });
['ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'LEAD_INTAKE_ALERTS', 'TWILIO_FROM_ALERTS', 'PORTAL_AUTO_EMAIL', 'WEBSITE_AUTO_REPLY', 'PORTAL_MAIL_OFF',
  'SUBSIGNUP_AUTO_OFF', 'PORTAL_BASE_URL', 'BIDS_URL', 'SPAM2_AI_OFF'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } }

const KV = new Map(), SMS = [], MAIL = [];
let SP_USERS = [];
const USERS_BY_TOKEN = { 'tok-owner': 'owner@grayco-cs.com', 'tok-office': 'office1@grayco-cs.com', 'tok-pm': 'pm@grayco-cs.com' };
const STAFF = { 'owner@grayco-cs.com': 'admin', 'office1@grayco-cs.com': 'admin', 'pm@grayco-cs.com': 'Project Manager' };
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => (KV.get(k) || {}).value;
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/auth/v1/user') { const t = String((init.headers || {}).Authorization || '').replace(/^Bearer\s+/, ''); const e = USERS_BY_TOKEN[t]; return e ? J(200, { email: e }) : J(401, {}); }
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') { const e = (u.searchParams.get('email') || '').replace(/^eq\./, ''); return J(200, e ? (STAFF[e] ? [{ email: e, role: STAFF[e], active: true }] : []) : Object.keys(STAFF).map(x => ({ email: x, role: STAFF[x], active: true }))); }
    if (u.pathname === '/rest/v1/sp_rows') {
      if (u.searchParams.get('collection') === 'eq.users') return J(200, SP_USERS.map(d => ({ key: 'users/' + d.id, collection: 'users', id: d.id, user_id: d.id, email: d.email, data: d })));
      return J(200, []);
    }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: body.updated_at }); return J(200, [{ key }]); }
      if (m === 'POST') { KV.set(body.key, { value: body.value, updated_at: body.updated_at || new Date().toISOString() }); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(init.body))); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return J(200, { id: 'm' + MAIL.length }); }
  if (u.host === 'api.anthropic.com') return J(500, { error: { message: 'down' } });
  return J(404, {});
};
const SG = require(path.join(SRC, '_lib/salesguard.js'));
const SS = require(path.join(SRC, '_lib/subsignup.js'));
const WEB = require(path.join(SRC, 'website-intake.js'));
const BI = require(path.join(SRC, 'bid-inbox.js'));
const SB = require(path.join(SRC, 'salesblock.js'));
const DAY = Date.parse('2026-12-15T17:05:00Z'); const clock = () => DAY;
SG._now = clock; BI._now = clock;

const SUB1 = 'Hello, we are a licensed drywall and framing subcontractor based in Southaven. Please add us to your bid list.';
const SUB2 = "If you have any concrete projects coming up we would be happy to bid them. Our crews do flatwork, footings and slabs.";
const PITCH = 'We help contractors like you get more leads with Google ads and SEO. Can I send you a free audit?';
const store = () => SG.cleanStore(getKv(SG.SKEY));
const ledger = () => getKv(SS.LEDGER) || {};
const invites = to => MAIL.filter(x => (Array.isArray(x.to) ? x.to : [x.to]).indexOf(to) >= 0 && /sign up/i.test(x.subject));
let ipN = 0;
const web = b => WEB.handler({ httpMethod: 'POST', headers: { 'x-api-key': 'zap-test', 'x-nf-client-connection-ip': '10.3.0.' + (++ipN) }, queryStringParameters: {}, body: JSON.stringify(b) });
const api = (tok, method, qs, b) => SB.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + tok, origin: 'https://crm.grayco-cs.com' }, queryStringParameters: qs, body: b ? JSON.stringify(b) : '' }).then(r => Object.assign(JSON.parse(r.body), { _code: r.statusCode }));
function world(){
  KV.clear(); SMS.length = 0; MAIL.length = 0; SP_USERS = [];
  setKv('users', [{ id: 'u1', name: 'Pat Admin', email: 'padmin@grayco-cs.com', role: 'Admin', phone: '(901) 555-1001', active: true }]);
  setKv('projects', []); setKv('customers', []); setKv('leads', []);
  try { WEB._test.reset(); } catch (e) {}
  SG._reset();
}

(async () => {
  console.log('— 1. a new sub inquiry → one portal sign-up e-mail, at once, from portal@');
  world();
  let r = await web({ type: 'estimate', name: 'Dana Drywall', phone: '(662) 555-0141', email: 'dana@example-drywall.test', message: SUB1, page: 'https://grayco-cs.com/subcontractors' });
  ok(r.statusCode === 200, 'the visitor sees "received"');
  let st = store(), it = st.list[0];
  ok(st.list.length === 1 && it.kind === 'sub' && it.status === 'sub', 'kept as a sub / supplier', it);
  let mine = invites('dana@example-drywall.test');
  ok(mine.length === 1 && MAIL.length === 1, 'exactly one e-mail, to the sub', MAIL.map(x => [x.to, x.subject]));
  const m0 = mine[0] || {};
  ok(/portal@grayco-cs\.com>?$/.test(String(m0.from)) && !/@grayco-cs\.com/.test(String(m0.from).replace('portal@grayco-cs.com', '')), 'From is portal@grayco-cs.com (never a staff mailbox)', m0.from);
  ok(/^GrayCo portal — sign up to get bid invitations/.test(String(m0.subject)), 'subject "GrayCo portal — sign up to get bid invitations"', m0.subject);
  ok(/https:\/\/portal\.grayco-cs\.com\/\?signup=sub/.test(String(m0.html)) && /Sign up on the GrayCo portal/.test(String(m0.html)) && !/bids\.grayco-cs\.com/.test(String(m0.html)), 'the button: Sign up on the GrayCo portal → portal.grayco-cs.com/?signup=sub (not bids)');
  ok(/thanks for reaching out/i.test(String(m0.html)) && /trades in your area/i.test(String(m0.html)), 'the body: thanks + invitations for their trades in their area');
  ok(!SMS.length && !(getKv('gc_approval_queue') || []).length, 'no approval card, no text');
  ok(ledger()['dana@example-drywall.test'] && ledger()['dana@example-drywall.test'].by === 'auto' && ledger()['dana@example-drywall.test'].itemId === it.id, 'ledger: the address, by auto, the item', ledger());
  it = store().list[0];
  ok(it.invitedAt && it.invitedBy === 'auto', 'the held item is marked invitedAt / invitedBy', it);
  let a = await api('tok-owner', 'GET', { list: '1' });
  ok(a.ok && a.subs.length === 1 && a.subs[0].invitedAt, 'the CRM list passes invitedAt', a.subs);

  console.log('— 2. the same address again → none');
  r = await web({ type: 'estimate', name: 'Dana Drywall', phone: '(662) 555-0141', email: 'dana@example-drywall.test', message: SUB1, page: 'https://grayco-cs.com/subcontractors' });
  ok(MAIL.length === 1, 'the same message again (an existing item) → no second e-mail', MAIL.length);
  r = await web({ type: 'estimate', name: 'Dana Drywall', phone: '(662) 555-0141', email: 'Dana@Example-Drywall.test', message: SUB2, page: 'https://grayco-cs.com/subcontractors' });
  ok(store().list.length === 2 && MAIL.length === 1, 'a NEW message from the same address → still no second e-mail (once per address ever)', { n: store().list.length, mail: MAIL.length });

  console.log('— 3. blocked sender / sales pitch → none');
  world();
  setKv(SG.BKEY, { phones: [], emails: ['blocked@example-sub.test'], domains: [] });
  r = await web({ type: 'estimate', name: 'Bo Blocked', phone: '(662) 555-0142', email: 'blocked@example-sub.test', message: SUB1, page: 'https://grayco-cs.com/subcontractors' });
  ok(!MAIL.length, 'a blocked sender → no e-mail', MAIL.map(x => x.to));
  const blockedItem = { id: 'SG-x1', kind: 'sub', email: 'blocked@example-sub.test', text: SUB1 };
  let s1 = await SS.send(blockedItem, 'auto');
  ok(!s1.sent && s1.blocked && !MAIL.length, 'send() itself refuses a blocked sender', s1);
  world();
  r = await web({ type: 'estimate', name: 'Sam Seller', phone: '(478) 555-0143', email: 'sam@example-ads.test', message: PITCH, page: 'https://grayco-cs.com/contact' });
  ok(store().list.some(x => x.kind === 'sales') && !MAIL.length, 'a sales pitch (kind sales) → no e-mail', { s: store().list.map(x => x.kind), m: MAIL.length });
  s1 = await SS.send({ id: 'SG-x2', kind: 'sales', email: 'sam@example-ads.test', text: PITCH }, 'auto');
  ok(!s1.sent && s1.skipped && !MAIL.length, 'send() refuses anything not kind sub', s1);

  console.log('— 4. manual: CRM ?act=invite → sent once, then "already"');
  world();
  process.env.SUBSIGNUP_AUTO_OFF = '1';   /* only here: hold the auto send so the manual one is the first */
  r = await web({ type: 'estimate', name: 'Cory Concrete', phone: '(901) 555-0144', email: 'cory@example-concrete.test', message: SUB2, page: 'https://grayco-cs.com/subcontractors' });
  delete process.env.SUBSIGNUP_AUTO_OFF;
  it = store().list[0];
  ok(it && it.kind === 'sub' && !MAIL.length, 'the sub is held, nothing sent yet', { it, m: MAIL.length });
  a = await api('tok-pm', 'POST', { act: 'invite' }, { id: it.id });
  ok(a._code === 403 && !MAIL.length, 'a PM (not admin / office) cannot send it', a);
  a = await api('tok-office', 'POST', { act: 'invite' }, { id: it.id });
  ok(a.ok && a.sent && a.email === 'cory@example-concrete.test' && invites('cory@example-concrete.test').length === 1, 'the office → sent', a);
  ok(/portal@grayco-cs\.com/.test(String((invites('cory@example-concrete.test')[0] || {}).from)), 'manual send: From portal@grayco-cs.com');
  ok(ledger()['cory@example-concrete.test'].by === 'office1@grayco-cs.com' && store().list[0].invitedBy === 'office1@grayco-cs.com', 'ledger + item: by the office', ledger());
  a = await api('tok-owner', 'POST', { act: 'invite' }, { id: it.id });
  ok(a.ok && !a.sent && a.already && a.at && MAIL.length === 1, 'a second press → "already" (no e-mail)', a);
  a = await api('tok-owner', 'POST', { act: 'invite' }, { id: 'SG-nope' });
  ok(a._code === 404 && !a.ok, 'an unknown id → 404', a);

  console.log('— 5. an existing bid-site / portal account → not sent');
  world();
  SP_USERS = [{ id: 'sp_u9', email: 'erin@example-roof.test', role: 'sub', company: 'Example Roofing', approved: true }];
  r = await web({ type: 'estimate', name: 'Erin Roofer', phone: '(901) 555-0145', email: 'erin@example-roof.test', message: SUB1, page: 'https://grayco-cs.com/subcontractors' });
  ok(store().list.length === 1 && !MAIL.length && !ledger()['erin@example-roof.test'], 'auto: has an account → no e-mail, no ledger row', { m: MAIL.map(x => x.to), l: ledger() });
  a = await api('tok-owner', 'POST', { act: 'invite' }, { id: store().list[0].id });
  ok(a.ok && a.hasAccount && !a.sent && !MAIL.length, 'manual: "They already have an account"', a);

  console.log('— 6. a Spanish inquiry → the Spanish e-mail; a send failure releases the ledger');
  world();
  const ES = 'Hola, somos una empresa subcontratista de pintura en Memphis. Tenemos experiencia en proyectos comerciales y estamos buscando trabajos para cotizar.';
  s1 = await SS.send({ id: 'SG-es', kind: 'sub', name: 'Luis Pintor', email: 'luis@example-pint.test', text: ES }, 'auto');
  ok(s1.sent && /^Portal GrayCo/.test(String((MAIL[0] || {}).subject)) && /portal\.grayco-cs\.com\/\?signup=sub/.test(String((MAIL[0] || {}).html)), 'Spanish subject + the portal link', MAIL[0] && MAIL[0].subject);
  world();
  process.env.PORTAL_MAIL_OFF = '1';
  s1 = await SS.send({ id: 'SG-off', kind: 'sub', email: 'nora@example-sub.test', text: SUB1 }, 'auto');
  delete process.env.PORTAL_MAIL_OFF;
  ok(!s1.ok && !s1.sent && !ledger()['nora@example-sub.test'], 'mail off → not sent, the address can be invited later', { s1, l: ledger() });
  s1 = await SS.send({ id: 'SG-off', kind: 'sub', email: 'nora@example-sub.test', text: SUB1 }, 'auto');
  ok(s1.sent && MAIL.length === 1, 'then it goes', s1);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
