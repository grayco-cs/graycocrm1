// test_LSANUM_fn.mjs [worktree] — patch LSANUM (owner 12/23): "These lsa links our old can't get into them. We cannot do anything with lsa
// leads if we don't get phone numbers from them. When I send him a lead it has to have a phone number."
// Node only; everything mocked (the same made-up world as test_PMTEXTONLY.mjs). Made-up people, numbers and links.
//   1. (the owner's newer words of 12/28, LSASENDNOPH: "should be able to send these still without phone") a Google LSA lead with NO number →
//      sent / assigned to a PM on every path (📤 Send to PM, 📞 Google calls, the Leads page, a text "GOOD <code> Sam", "SEND <code> Sam"):
//      it goes, one text that says "no number yet", nobody is asked anything.
//   2. the number typed with it → saved on the lead, the PM's one text has the number and no Google link.
//   3. a lead he already has with no number: the number arrives later (typed, or found by the CRM) → an app notice, once; no second text.
//   4. leads with a number, and leads that are not Google's: as before.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-pmtextonly', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'LEAD_INTAKE_ALERTS', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'WEBSITE_AUTO_REPLY', 'LSA_DEFAULT_PM_EMAIL',
  'OPENAI_API_KEY', 'DEEPGRAM_API_KEY', 'LEAD_ADMINS', 'SPEED_TO_LEAD_OFF', 'BID_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'ESTMAIL_OFF'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1600) : '')); } }

const KV = new Map(), SMS = [], MAIL = [], CALLS = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pm: 'sam.pmtest@grayco-cs.com', off: 'olive@grayco-cs.com', mm: 'mkt.person@example.test' };
const USERS_BY_TOKEN = { 'tok-o1': EM.o1, 'tok-o2': EM.o2, 'tok-pm': EM.pm, 'tok-off': EM.off, 'tok-mm': EM.mm };
let XSTAFF = {};   /* section g: the role holders */
const STAFF = () => Object.assign({ [EM.o1]: { role: 'admin', name: 'Ann Owner', active: true }, [EM.o2]: { role: 'admin', name: 'Ben Owner', active: true }, [EM.off]: { role: 'office', name: 'Olive Office', active: true },
  [EM.pm]: { role: 'Project Manager', name: 'Sam Pmtest', active: true }, [EM.mm]: { role: 'staff', name: 'Mark Eting', active: false, profile: 'marketing', mkt_active: true } }, XSTAFF);
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
let KVT = 0; const kvAt = () => new Date(Date.UTC(2026, 0, 1) + (++KVT) * 1000).toISOString();
const setKv = (k, v) => KV.set(k, { value: v, updated_at: kvAt() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/auth/v1/user') { const h = init.headers || {}; const t = String(h.Authorization || h.authorization || '').replace(/^Bearer\s+/, ''); const e = USERS_BY_TOKEN[t]; return e ? J(200, { email: e }) : J(401, {}); }
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') { const S = STAFF(), e = (u.searchParams.get('email') || '').replace(/^eq\./, ''); const row = x => Object.assign({ email: x }, S[x]); return J(200, e ? (S[e] ? [row(e)] : []) : Object.keys(S).map(row)); }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: kvAt() }); return J(200, [{ key }]); }
      if (m === 'POST') { (Array.isArray(body) ? body : [body]).forEach(b => KV.set(b.key, { value: b.value, updated_at: kvAt() })); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com' && /\/Calls\.json$/.test(u.pathname)) { const p = Object.fromEntries(new URLSearchParams(init.body)); CALLS.push(p); return J(201, { sid: 'CA' + CALLS.length }); }   /* the voice calls (section h, nights) */
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body || '{}')); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
const AUTO = require(path.join(SRC, '_lib/automations.js'));
const AUTO_ON = Object.assign(AUTO.defaults(), { staff_text_alerts: true });
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const LR = require(path.join(SRC, '_lib/lsarate.js'));
const TX = require(path.join(SRC, 'texts.js'));
const BI = require(path.join(SRC, 'bid-inbox.js'));
let T = Date.now(); const clock = () => T;
SA._D.now = clock; BI._now = clock;
try { require(path.join(SRC, 'missed-call.js'))._now = clock; } catch (e) {}
LR._D.mail = async (to, subject, html) => { MAIL.push({ to, subject, html }); return { ok: true }; };
let PT = null; try { PT = require(path.join(SRC, '_lib/pmtextonly.js')); } catch (e) { PT = null; }

const O1 = '9015552001', O2 = '9015552002', PMC = '9015552003', OFF = '9015552004', MMC = '9015552009';
const USERS = [
  { id: 'u-pm', name: 'Sam Pmtest', email: EM.pm, role: 'Project Manager', cell: PMC, active: true, createdAt: '2022-01-01T12:00:00Z' },
  { id: 'u-ben', name: 'Ben Owner', email: EM.o2, role: 'Admin', title: 'Owner 2', cell: O2, active: true, createdAt: '2020-06-01T12:00:00Z' },
  { id: 'u-ann', name: 'Ann Owner', email: EM.o1, role: 'Admin', title: 'Owner 1', cell: O1, active: true, createdAt: '2019-01-01T12:00:00Z' },
  { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', cell: OFF, active: true },
  { id: 'u-mm', name: 'Mark Eting', email: EM.mm, role: 'marketing', profile: 'marketing', cell: MMC, active: true }];
function world(){
  KV.clear(); SMS.length = 0; MAIL.length = 0; CALLS.length = 0;
  setKv('users', USERS);
  setKv('projects', []); setKv('customers', []); setKv('leads', []); setKv('gc_job_messages', []); setKv('gc_office_tasks', []); setKv('gc_lead_inbox', []);
}
const iso = ms => new Date(ms).toISOString();
const H = 3600e3;
const CALL = Date.parse('2026-12-16T19:47:00Z');   /* Wed 12/16 1:47 PM Central → Google's due 12/18 1:47 PM */
const LSAURL = id => 'https://ads.google.com/localservices/leads/DEMO' + id;
const lsaLead = (id, o) => Object.assign({ id, title: 'Google LSA call', source: 'Google LSA', status: 'imported',
  contact: { name: 'Google LSA caller (1:47 PM)', phone: '' },
  leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaCall: true, lsaCallAt: iso(CALL), receivedAt: iso(CALL), lsaJob: 'Roofing — roof repair', lsaLink: LSAURL(id.slice(-2)) }, receivedAt: iso(CALL) }, o || {});
const autoPm = at => ({ pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: 'Auto · 5 PM default PM (nobody assigned it)', assignedAt: iso(at), autoAssignedAt: iso(at),
  hold: { state: 'auto', name: 'Sam Pmtest', email: EM.pm, field: 'pm', label: 'Default PM', k: 'default', until: iso(at), at: iso(at), doneAt: iso(at), doneBy: 'auto' }, lwSent: { at: iso(at), to: 'Sam Pmtest', how: '5pm' } });
/* what the CRM page writes when a person assigns on the Leads list (PMLSA stamp: name + role) */
const stampBy = (byName, byEmail, role, at) => ({ pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: byName, assignedAt: iso(at), pmAssign: { email: EM.pm, name: 'Sam Pmtest', by: byName, byEmail, role, at: iso(at) } });
const bidLead = (id, asg) => Object.assign({ id, name: 'Demo Armory Building Reroof ' + id, title: 'Demo Armory Building Reroof ' + id, stage: 'New Lead', bidRole: 'prime', gc: 'Demo General Contractors', bidDue: '2026-12-17T10:00', priority: 10,
  receivedAt: iso(CALL - 24 * H), createdAt: iso(CALL - 24 * H) }, asg);
const webLead = (id, asg) => Object.assign({ id, name: 'Quinn Zed', title: 'Quinn Zed', stage: 'New Lead', source: 'Website', leadKind: 'Residential', websiteForm: 'Roof repair', contact: { name: 'Quinn Zed', phone: '9015557010' },
  receivedAt: iso(CALL), createdAt: iso(CALL) }, asg);
const inbox = () => (getKv('gc_lead_inbox') || []).filter(x => x && !x.stub);
const item = id => inbox().find(x => x.id === id) || {};
const toPh = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const mailTo = e => MAIL.filter(x => [].concat(x.to || []).map(v => String(v).toLowerCase()).indexOf(e) >= 0);
const tasks = () => { const v = getKv('gc_office_tasks'); return Array.isArray(v) ? v : []; };
const bells = e => (getKv('gc_staff_bell') || []).filter(x => x && String(x.to).toLowerCase() === e);
const api = (tok, method, qs, body) => TX.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + tok, origin: 'https://crm.grayco-cs.com' }, queryStringParameters: qs, body: body ? JSON.stringify(body) : '' }).then(r => Object.assign(JSON.parse(r.body), { __code: r.statusCode }));
let A = null;
async function alerts(){ A = BI._lib.alertsApi(); await A.loadPeople(getKv('users')); return A; }
async function tick(){ return A.remind({ leads: getKv('leads') || [], items: inbox(), tombs: {}, users: getKv('users') }); }
async function ticks(from, to){ for (T = from; T <= to; T += 600e3) await tick(); }
const PRIV = /Zelda|Quixote|Quinn|555-70/;
const pmTexts = () => toPh(PMC).map(x => x.Body);
const FMT = /^GrayCo: (\S+) assigned you a lead: (.+?) · (\(\d{3}\) \d{3}-\d{4}|no phone number yet) · CRM: (https:\/\/crm\.grayco-cs\.com\/#leads&lead=\S+)( · (LSA|Source): https:\/\/\S+)?$/;

const NUM = '(901) 555-7044', N10 = '9015557044';
const SP = require(path.join(SRC, '_lib/sendpm.js')), PL = require(path.join(SRC, '_lib/pmlsa.js'));
const ownText = body => SA.staffInbound(O1, body, 'SMx' + Math.random().toString(36).slice(2));
const asked = x => /phone number/i.test(x || '');
const one = (t, id) => t.length === 1 && t[0].indexOf(NUM) > 0 && t[0].indexOf('LEADIN-' + id) > 0 && !/LSA:|ads\.google|c\.gle|localservices/i.test(t[0]);
/* the owner's phone was texted this lead (so GOOD / SEND <code> answer it) */
async function texted(id, o){ const x = item(id); await SA._D.kvCas(SA.SKEY, v => { const st = v && typeof v === 'object' ? v : {}; st.lsa = st.lsa || {}; st.lsa[O1] = [Object.assign({ leadId: id, code: SA._lsaCode(id), name: 'Google caller', phone: '', isLsa: true, at: iso(T), menu: [] }, o || {})]; return st; }); return SA._lsaCode(id); }
(async () => {
  let r;
  const start = async (id, o) => { world(); T = CALL; setKv('gc_lead_inbox', [lsaLead(id, o)]); setKv('leads', [Object.assign({}, lsaLead(id, o), { id: 'LEADIN-' + id.slice(3), inboxId: id })]); await alerts(); };
  const send = b => api('tok-o1', 'POST', { sendpm: '1' }, b);

  console.log('1. no number → it goes, one text, no question');
  const goes = (t, id) => t.length === 1 && /no number yet, tap to hear the call: https:/.test(t[0]) && t[0].indexOf('LEADIN-' + id) > 0;
  await start('LI-n1'); r = await send({ leadId: 'LEADIN-n1', to: EM.pm });
  ok(r.ok && !r.needPhone && goes(pmTexts(), 'n1') && item('LI-n1').pm === 'Sam Pmtest', '📤 Send to PM', { r: r.error, t: pmTexts() });
  await start('LI-nb'); r = await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-nb', pmEmail: EM.pm });
  ok(r.ok && goes(pmTexts(), 'nb') && item('LI-nb').pm === 'Sam Pmtest', '📞 Google calls → Send to PM: the same', { r, t: pmTexts() });
  await start('LI-nc'); let code = await texted('LI-nc'); SMS.length = 0; await ownText('GOOD ' + code + ' Sam');
  ok(goes(pmTexts(), 'nc') && item('LI-nc').pm === 'Sam Pmtest' && !toPh(O1).some(x => asked(x.Body)), 'a text "GOOD <code> Sam": it goes, the owner is asked nothing', SMS.map(x => [x.To.slice(-4), x.Body]));
  await start('LI-nd'); code = await texted('LI-nd'); SMS.length = 0; await ownText('SEND ' + code + ' Sam');
  ok(!toPh(O1).some(x => asked(x.Body)), 'a text "SEND <code> Sam": the same', SMS.map(x => [x.To.slice(-4), x.Body]));
  await start('LI-ne'); code = await texted('LI-ne', { menu: [{ n: 1, name: 'Sam Pmtest', email: EM.pm, field: 'pm', t: 'PM S' }] }); SMS.length = 0; await ownText(code + ' 1');
  ok(goes(pmTexts(), 'ne') && item('LI-ne').pm === 'Sam Pmtest' && !toPh(O1).some(x => asked(x.Body)), 'a text "<code> 1": the same', SMS.map(x => [x.To.slice(-4), x.Body]));
  await start('LI-n2', stampBy('Ann Owner', EM.o1, 'admin', CALL)); await A.notifyAssigned(Object.assign({}, item('LI-n2'), { id: 'LEADIN-n2' }), { by: EM.o1, byName: 'Ann Owner', manual: true });
  ok(goes(pmTexts(), 'n2'), 'the Leads list / an old page left open: the same', pmTexts());

  console.log('2. with the number → one text, with the number, no Google link');
  await start('LI-m1'); r = await send({ leadId: 'LEADIN-m1', to: EM.pm, phone: '901-555-7044' });
  ok(r.ok && one(pmTexts(), 'm1'), '📤 Send to PM + the number: the PM\'s text has it', { r: r.error, t: pmTexts() });
  ok(PL.phoneOf(item('LI-m1')) === N10, 'and the lead has it', item('LI-m1').contact);
  r = await send({ leadId: 'LEADIN-m1', to: EM.pm, phone: '555' }); ok(pmTexts().length === 1, 'sent again: no second text');
  await start('LI-m2'); r = await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-m2', pmEmail: EM.pm, phone: N10 });
  ok(r.ok && one(pmTexts(), 'm2'), '📞 Google calls + the number', { r, t: pmTexts() });
  await start('LI-m3'); code = await texted('LI-m3'); await ownText('GOOD ' + code + ' Sam 901 555 7044 roof leak');
  ok(one(pmTexts(), 'm3') && item('LI-m3').pm === 'Sam Pmtest', 'a text "GOOD <code> Sam 901 555 7044 roof leak"', { t: pmTexts(), o: toPh(O1).map(x => x.Body) });
  await start('LI-m4'); code = await texted('LI-m4'); await ownText('SEND ' + code + ' Sam 9015557044');
  ok(PL.phoneOf(item('LI-m4')) === N10 && !toPh(O1).some(x => asked(x.Body)), 'a text "SEND <code> Sam 9015557044": the number is saved, no question', { o: toPh(O1).map(x => x.Body), t: pmTexts() });
  r = await send({ leadId: 'LEADIN-m4', to: EM.pm, phone: '12' }); ok(r.ok !== undefined, 'a lead with its number is not asked again', r.error);

  console.log('3. the number comes later → an app notice, once; no second text');
  const told = () => bells(EM.pm).filter(x => /Phone number added for your Google lead/.test(x.title)).length, has = async id => { await start(id, stampBy('Ann Owner', EM.o1, 'admin', CALL)); await A.notifyAssigned(Object.assign({}, item(id), { id: 'LEADIN-' + id.slice(3) }), { by: EM.o1, byName: 'Ann Owner', manual: true }); };
  await has('LI-w1'); r = await api('tok-o1', 'POST', { lsaphone: '1' }, { leadId: 'LI-w1', phone: N10 });
  ok(r.ok && told() === 1 && pmTexts().length === 1, 'someone adds the number → the notice', { r, n: told(), t: pmTexts() });
  await PL.sweep(inbox(), {}); ok(told() === 1 && pmTexts().length === 1, 'and only once', told());
  await has('LI-w2'); await PL.sweep(inbox(), {}); { const l = getKv('gc_lead_inbox'); l[0].contact.phone = N10; setKv('gc_lead_inbox', l); } await PL.sweep(inbox(), {});
  ok(told() === 1 && pmTexts().length === 1, 'the CRM finds the number by itself (the call log / Google) → the same', told());
  await has('LI-w3'); { const l = getKv('leads'); l[0].contact = { name: 'Zelda Quixote', phone: NUM }; setKv('leads', l); }
  await PL.sweep(inbox(), {}); await PL.sweep(inbox(), {});
  ok(told() === 1 && pmTexts().length === 1 && PL.phoneOf(item('LI-w3')) === N10, 'typed on the lead page itself → found, the same', { n: told(), c: item('LI-w3').contact });
  await start('LI-w4', autoPm(CALL)); await api('tok-o1', 'POST', { lsaphone: '1' }, { leadId: 'LI-w4', phone: N10 });
  ok(!pmTexts().length, 'a PM the CRM put on it by itself: still no text (only an admin / the office gives leads)', pmTexts());

  console.log('4. everything else as before');
  await start('LI-k1', { contact: { name: 'Zelda Quixote', phone: NUM } }); r = await send({ leadId: 'LEADIN-k1', to: EM.pm });
  ok(r.ok && one(pmTexts(), 'k1') && /Zelda Quixote/.test(pmTexts()[0]), 'a Google lead with its number: one text, no Google link', { r: r.error, t: pmTexts() });
  world(); T = CALL; setKv('leads', [webLead('L-w9', { contact: { name: 'Quinn Zed', phone: '', email: 'q@example.test' } })]); await alerts(); r = await send({ leadId: 'L-w9', to: EM.pm });
  ok(r.ok && !r.needPhone, 'a website lead with only an e-mail can still be sent', r.error);
  await start('LI-k2'); code = await texted('LI-k2'); await ownText('GOOD ' + code);
  ok(!toPh(O1).some(x => /nothing saved|not sent/i.test(x.Body)), 'an owner who takes it himself (GOOD <code>) is not stopped', toPh(O1).map(x => x.Body));
  code = await texted('LI-k2'); SMS.length = 0; await ownText('BAD ' + code + ' spam'); ok(toPh(O1).some(x => /BAD/.test(x.Body)), 'BAD still works', toPh(O1).map(x => x.Body));
  console.log((fail ? 'FAILED ' : 'ALL PASSED ') + pass + ' ok, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
