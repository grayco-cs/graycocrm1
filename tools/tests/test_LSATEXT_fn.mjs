// test_LSATEXT_fn.mjs — LSATEXT2 (owner 12/16, a real miss): "I thought admin get texts for LSA leads." A Google LSA call came in at
// 1:41 PM Central on a weekday; Google e-mailed the owner, but no admin got a text. Since LEADSADM (12/9) a new LSA lead stays unassigned,
// and the TEXTRULES 1 rule (12/11) dropped an Owner from a new-lead text unless the lead was assigned to them — so nobody was texted.
// Owner decision 12/16: a new Google LSA lead always texts everyone with the admin role (assigned or not), plus a 🔔; quiet hours (Owners
// until 9 PM) hold it to 7 AM; a website lead keeps the TEXTRULES rule; a failing lsa_sync shows one admin 🔔 a day (never a text).
// Owner decision 12/23 (GOOGLEADM): "Google leads are supposed to text the admin we have to qualify them" — the admins are texted at arrival again
// (also a website form that came from a Google ad); whoever it is then given to still gets the assignment text.
// Node only; everything is mocked (in-memory gc_kv, Twilio recorded, never sent). Made-up people, numbers and links.
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-lsaflow2', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'LEAD_INTAKE_ALERTS', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'WEBSITE_AUTO_REPLY', 'LSA_DEFAULT_PM_EMAIL', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1400) : '')); } }

const KV = new Map(), SMS = [], CALLS = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pat: 'pat@grayco-cs.com', off: 'olive@grayco-cs.com', est: 'eddie@grayco-cs.com' };
const USERS_BY_TOKEN = { 'tok-o1': EM.o1, 'tok-o2': EM.o2, 'tok-pat': EM.pat, 'tok-off': EM.off, 'tok-est': EM.est };
const STAFF = { [EM.o1]: ['admin', 'Ann Owner'], [EM.o2]: ['admin', 'Ben Owner'], [EM.off]: ['office', 'Olive Office'], [EM.pat]: ['Project Manager', 'Pat Miller'], [EM.est]: ['Estimator', 'Eddie Est'] };
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  if (/^https:\/\/c\.gle\//.test(String(url))) return new Response('', { status: 302, headers: { location: String(url).replace('https://c.gle/', 'https://ads.google.com/lsa/') } });   /* LSAACCT: Google's short link → the lead's page */
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/auth/v1/user') { const t = String((init.headers || {}).Authorization || '').replace(/^Bearer\s+/, ''); const e = USERS_BY_TOKEN[t]; return e ? J(200, { email: e }) : J(401, {}); }
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') { const e = (u.searchParams.get('email') || '').replace(/^eq\./, ''); const row = x => ({ email: x, role: STAFF[x][0], active: true, name: STAFF[x][1] }); return J(200, e ? (STAFF[e] ? [row(e)] : []) : Object.keys(STAFF).map(row)); }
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
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); if (/Calls/.test(u.pathname)) CALLS.push(p); else SMS.push(p); return J(201, { sid: 'SM' + (SMS.length + CALLS.length) }); }
  if (u.host === 'api.resend.com') return J(200, { id: 'm1' });
  return J(404, {});
};
const AUTO = require(path.join(SRC, '_lib/automations.js'));
const AUTO_ON = Object.assign(AUTO.defaults(), { staff_text_alerts: true });
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const REC = require(path.join(SRC, '_lib/lsarec.js'));
let T = Date.now(); const clock = () => T;
SA._D.now = clock; REC._D.now = clock;

const O1 = '9015552001', O2 = '9015552002', PAT = '9015552003', OFF = '9015552004', ADA = '9015552006', CUSTPH = '9015557001';
EM.ada = 'ada.admin@grayco-cs.com'; STAFF[EM.ada] = ['admin', 'Ada Admin'];
const ADMINS = [O1, O2, ADA];
function world(){
  KV.clear(); SMS.length = 0; CALLS.length = 0;
  setKv('users', [
    { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', cell: PAT, active: true },
    { id: 'u-ben', name: 'Ben Owner', email: EM.o2, role: 'Admin', title: 'Owner 2', cell: O2, active: true },
    { id: 'u-ann', name: 'Ann Owner', email: EM.o1, role: 'Admin', title: 'Owner 1', cell: O1, active: true },
    { id: 'u-ada', name: 'Ada Admin', email: EM.ada, role: 'Admin', cell: ADA, active: true },
    { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', cell: OFF, active: true }]);
  setKv('projects', []); setKv('customers', []); setKv('leads', []); setKv('gc_office_tasks', []);
}
const iso = ms => new Date(ms).toISOString();
const D141 = Date.parse('2026-12-16T19:41:00Z');    /* Wed 12/16, 1:41 PM Central — what happened */
const D930 = Date.parse('2026-12-17T03:30:00Z');    /* Wed 12/16, 9:30 PM Central */
const D700 = Date.parse('2026-12-17T13:00:00Z');    /* Thu 12/17, 7:00 AM Central */
const lsaLead = (id, at) => ({ id, title: 'Google LSA call', source: 'Google LSA', status: 'new', receivedAt: iso(at), contact: { name: 'Cus Tomer', phone: '(901) 555-7001' },
  leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaCall: true, lsaCallAt: iso(at), receivedAt: iso(at), lsaJob: 'Roofing — roof repair', lsaCallOutcome: 'missed', lsaLink: 'https://c.gle/DEMOLSA' } });
const webLead = (id, at) => ({ id, title: 'Roof leak', source: 'Website', origin: 'website', websiteLead: true, type: 'Residential', status: 'new', receivedAt: iso(at), contact: { name: 'Sam Sample', phone: '9015550101' } });
const inbox = () => (getKv('gc_lead_inbox') || []).filter(x => x && !x.stub);
const toPh = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const staffSms = () => SMS.filter(x => [O1, O2, PAT, OFF, ADA].some(p => String(x.To).replace(/\D/g, '').endsWith(p)));
const bells = (key) => (getKv('gc_staff_bell') || []).filter(b => !key || key.test(String(b.key)));
async function arrive(L){ setKv('gc_lead_inbox', inbox().concat([L])); return SA.leads([L], { [L.id]: L }, () => false); }

(async () => {
  console.log('1. the real case: a Google LSA call at 1:41 PM on a weekday, nobody assigned');
  world(); T = D141;
  const r1 = await arrive(lsaLead('LI-lt1', D141));
  const code = SA._lsaCode('LI-lt1');
  ok(ADMINS.every(p => toPh(p).length === 1), 'exactly one text to each admin-role person (Owner 1, Owner 2 and the other admin)', { sms: SMS.map(x => [x.To, x.Body]), r1 });
  ok(toPh(PAT).length === 0 && toPh(OFF).length === 0, 'the PM and the office get no text');
  const b1 = (toPh(O1)[0] || {}).Body || '';
  ok(/Roofing — roof repair/.test(b1) && /1:41 PM/.test(b1), 'the text has the job type and the call time', b1);
  ok(/\(901\) 555-7001/.test(b1) && /missed/i.test(b1) && /#leads&lead=LI-lt1/.test(b1) && b1.includes('GOOD ' + code), 'who called, missed, the lead link and the GOOD / BAD reply', b1);
  ok([EM.o1, EM.o2, EM.ada].every(e => bells(/LI-lt1/).some(b => b.to === e)), 'a 🔔 for each admin too', bells());
  const g = await SA.staffInbound(O1, 'BAD ' + code + ' spam', 'SMT1');
  ok(g && g.handled !== false && !/no alert|not found/i.test(JSON.stringify(g)), 'the Owner can answer BAD <code> to it', g);

  console.log('2. 9:30 PM on a weekday → held, sent at 7 AM');
  world(); T = D930;
  await arrive(lsaLead('LI-lt2', D930));
  ok(staffSms().length === 0, 'nothing at 9:30 PM (Owner quiet hours from 9 PM)', SMS.map(x => [x.To, x.Body]));
  T = Date.parse('2026-12-17T12:55:00Z'); await SA.flushHeld();
  ok(staffSms().length === 0, '6:55 AM: still nothing', SMS.map(x => [x.To, x.Body]));
  T = D700; await SA.flushHeld();
  ok(ADMINS.every(p => toPh(p).length === 1) && /Roofing — roof repair/.test((toPh(O2)[0] || {}).Body || ''), '7:00 AM: one text to each admin', SMS.map(x => [x.To, x.Body]));
  SMS.length = 0; await SA.flushHeld();
  ok(staffSms().length === 0, 'a second run sends nothing');

  console.log('3. an emergency LSA call at 9:30 PM still goes at once');
  world(); T = D930;
  const L3 = lsaLead('LI-lt3', D930); setKv('gc_lead_inbox', [L3]); await SA.leads([L3], { [L3.id]: L3 }, () => true);
  ok([O1, O2].every(p => toPh(p).length === 1), 'the Owners get the emergency now', SMS.map(x => [x.To, x.Body]));

  console.log('4. a website lead, not assigned → TEXTRULES still holds (no Owner text)');
  world(); T = D141;
  await arrive(webLead('LI-web1', D141));
  ok(toPh(O1).length === 0 && toPh(O2).length === 0, 'no Owner text for an unassigned website lead', SMS.map(x => [x.To, x.Body]));
  ok([EM.o1, EM.o2].every(e => bells().some(b => b.to === e && /LI-web1/.test(String(b.link) + String(b.key)))), 'the Owners see it in the 🔔 instead (what TEXTRULES 1 promised)', bells());

  console.log('4b. GOOGLEADM (owner 12/23): the website form filled in after clicking a Google ad → a Google lead: the admins are texted');
  world(); T = D141; process.env.WEBSITE_ZAPIER_KEY = 'zap-test-key';
  const WI = require(path.join(SRC, 'website-intake.js'));
  const form = (b, ip) => WI.handler({ httpMethod: 'POST', path: '/.netlify/functions/website-intake', headers: { 'x-api-key': 'zap-test-key', 'content-type': 'application/json', 'x-nf-client-connection-ip': ip }, queryStringParameters: {}, body: JSON.stringify(b) });
  const f1 = await form({ type: 'estimate', name: 'Gail Google', phone: '901-555-0133', email: 'gail@example.com', address: '12 Oak St', city: 'Bartlett', message: 'I want a price to replace the back fence.', gclid: 'Cj0KCQiA_demo_click' }, '198.51.100.7');
  await new Promise(r => setTimeout(r, 300));
  const gb = (toPh(O1)[0] || {}).Body || '';
  ok(f1.statusCode === 200 && ADMINS.every(p => toPh(p).length === 1), 'every admin gets one text', { f1, sms: SMS.map(x => [x.To, x.Body]) });
  ok(/Google Ads website lead/.test(gb) && /\(901\) 555-0133/.test(gb) && /replace the back fence/.test(gb) && /Reply GOOD [A-Z0-9]{4} \/ BAD/.test(gb) && /#leads&lead=/.test(gb), 'who, the number, what they said, the lead link and GOOD / BAD', gb);
  ok(!toPh(PAT).length && !toPh(OFF).length, 'not a PM, not the office', SMS.map(x => x.To));
  world(); T = D141; await form({ type: 'estimate', name: 'Walt Web', phone: '901-555-0134', email: 'walt@example.com', address: '14 Oak St', city: 'Bartlett', message: 'Fence is down.' }, '198.51.100.8'); await new Promise(r => setTimeout(r, 300));
  ok(!ADMINS.some(p => toPh(p).length), 'the same form without an ad click → not a Google lead: the 🔔 only (TEXTRULES 12/11)', SMS.map(x => [x.To, x.Body]));
  world(); T = Date.parse('2026-12-17T01:30:00Z'); await arrive(lsaLead('LI-lt8', T));
  ok(ADMINS.every(p => toPh(p).length === 1), '7:30 PM, a Google call → the admins are texted now (their quiet hours start at 9 PM)', SMS.map(x => x.To));
  world(); T = D141; for (let i = 0; i < 9; i++) { T += 60e3; await arrive(Object.assign(lsaLead('LI-m' + i, T), { contact: { name: 'Cus No' + i, phone: '90155501' + (40 + i) } })); }
  ok(toPh(O1).length === 9, 'nine Google leads in a day → nine texts to an admin (none dropped by the day cap)', toPh(O1).length);

  console.log('5. lsa_sync failing → one admin 🔔 a day, with the reason; no text');
  world(); T = D141;
  Object.assign(REC._D, { isOn: async k => k === 'lsa_sync', gads: () => null, gmail: () => ({ configured: () => false }) });
  const s1 = await REC.run({});
  T = D141 + 20 * 60e3; await REC.run({});
  const fb = bells(/lsasync/);
  ok([EM.o1, EM.o2, EM.ada].every(e => fb.filter(b => b.to === e).length === 1) && fb.length === 3, 'one 🔔 per admin after two failing runs the same day', { fb, s1 });
  ok(fb.every(b => /not (set up|connected)|configured|gmail/i.test(b.title + ' ' + b.body)), 'the 🔔 says why', fb);
  ok(staffSms().length === 0, 'no text for it');
  T = D141 + 864e5; await REC.run({});
  ok(bells(/lsasync/).length === 6, 'the next day: one more each', bells(/lsasync/));
  world(); T = D141;
  Object.assign(REC._D, { gads: () => ({ configured: () => true, tokens: async () => ({ google: { refresh: 'r', customers: [{ id: '1234567890' }] } }), access: async () => 'at', query: async () => [] }),
    gmail: () => ({ configured: () => true, listIds: async () => ({ ids: [] }), full: async () => ({}) }) });
  await REC.run({});
  ok(bells(/lsasync/).length === 0, 'a healthy sync → no 🔔', bells(/lsasync/));

  console.log((fail ? 'FAILED ' : '') + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack); process.exit(1); });
