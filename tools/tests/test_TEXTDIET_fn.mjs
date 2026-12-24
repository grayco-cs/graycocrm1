// test_TEXTDIET_fn.mjs — patch TEXTDIET (owner 12/16): "I don't want notifications in texts unless it really is [urgent]." Every staff text kind
// that is not urgent defaults to the 🔔 bell; emergencies, urgent approvals, P10 bid-due mornings, system failures, customer / sub texts,
// missed calls, a customer answering an appointment and nudges still text. Made-up people; Supabase / Twilio / Resend mocked.
// Usage: node tools/tests/test_TEXTDIET_fn.mjs
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const SRC = path.join(HERE, '..', '..', 'netlify', 'functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-textdiet', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1', CLAIM_LEAD_ALERTS: '0' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'SPEED_TO_LEAD_OFF', 'BID_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'LEAD_AUTO48', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY', 'APPR_PING_OFF'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } }

const KV = new Map(), SMS = [], MAIL = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pat: 'pat@grayco-cs.com', off: 'olive@grayco-cs.com', est: 'eddie@grayco-cs.com' };
let STAFF = { [EM.o1]: ['admin', 'Ann Owner'], [EM.o2]: ['admin', 'Ben Owner'], [EM.off]: ['office', 'Olive Office'], [EM.pat]: ['Project Manager', 'Pat Miller'], [EM.est]: ['Estimator', 'Eddie Est'] };
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') return J(200, Object.keys(STAFF).map(x => ({ email: x, role: STAFF[x][0], active: true, name: STAFF[x][1] })));
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: body.updated_at }); return J(200, [{ key }]); }
      if (m === 'POST') { (Array.isArray(body) ? body : [body]).forEach(b => KV.set(b.key, { value: b.value, updated_at: b.updated_at || new Date().toISOString() })); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body)); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
const AUTO = require(path.join(SRC, '_lib/automations.js'));
const AUTO_ON = Object.assign(AUTO.defaults(), { staff_text_alerts: true });
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const ST = require(path.join(SRC, '_lib/stafftext.js'));
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const SQ = require(path.join(SRC, '_lib/staffquiet.js'));
let T = Date.parse('2026-12-17T16:00:00Z');   /* Thu 10:00 AM Central */
const clock = () => T;
SA._D.now = clock; ST._D.now = clock;
SQ.settings = async () => Object.assign({}, SQ.DEF);
const O1 = '9015552001', O2 = '9015552002', PAT = '9015552003', OFF = '9015552004', EST = '9015552005';
const USERS = [
  { id: 'u-ann', name: 'Ann Owner', email: EM.o1, role: 'Admin', title: 'Owner 1', cell: O1, active: true },
  { id: 'u-ben', name: 'Ben Owner', email: EM.o2, role: 'Admin', title: 'Owner 2', cell: O2, active: true },
  { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', cell: OFF, active: true },
  { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', cell: PAT, active: true },
  { id: 'u-est', name: 'Eddie Est', email: EM.est, role: 'Estimator', title: 'Senior Estimator', cell: EST, active: true } ];
const toPh = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const bellOf = e => (getKv(ST.BELL) || []).filter(x => x.to === e);
function fresh(){ KV.clear(); SMS.length = 0; MAIL.length = 0; ST._reset(); setKv('users', USERS); setKv('leads', []); setKv('gc_office_tasks', []); setKv('gc_lead_inbox', []); }

/* a routine event of each kind that moves to the bell (to Owner 1 — an admin, so no scope filter drops it) */
const ROUTINE = [
  ['n_job', { type: 'system', thread: 'notice:job', text: 'Materials to order for 12 Oak' }],
  ['n_inspection', { type: 'system', thread: 'notice:inspection', text: '📋 You meet the inspector: Rough framing — 12 Oak: tomorrow 9 AM' }],
  ['n_doc', { type: 'system', thread: 'notice:doc', text: 'W-9 due for 12 Oak' }],
  ['a_jobmsg', { type: 'jobmsg', text: 'Pat: dumpster is full at 12 Oak', sqOnly: true }],
  ['a_assigned', { type: 'assigned', text: 'Lead Q7K2 assigned to you', mine: [EM.o1] }],
  ['n_lead', { type: 'system', thread: 'notice:lead', text: 'You are the PM on the won bid Clinic' }],
  ['a_lead', { type: 'lead', text: 'Office (Olive) sent K7Q2 Sam Sample to PM Pat Miller' }],
  ['a_lead', { type: 'lead', kind: 'bids', text: 'New bid invitation: Clinic reroof (GC)', newLead: { assignees: [EM.o1] } }],
  ['n_approval', { type: 'system', thread: 'notice:approval', text: 'Your change order was sent back' }],
  ['n_problem', { type: 'system', thread: 'notice:problem', text: 'Your problem report was answered' }],
  ['n_info', { type: 'system', thread: 'notice:info', text: 'Calendar updated' }],
  ['a_owner', { type: 'stuck', text: '3 items stuck over 3 days', noAway: true }],
  ['a_other', { type: 'misc', stKind: 'a_other', text: 'Something routine happened' }]
];

(async () => {
  console.log('1. defaults: only urgent kinds text');
  {
    const keep = ['emergency', 'a_approvals', 'a_bidreq', 'a_gcinvite' /* owner 12/23: a GC's invite is a text to the Admins */, 'a_system', 'a_cust', 'a_subs', 'a_missed', 'a_direct'];
    keep.forEach(id => ok(ST.BY[id] && ST.BY[id].def === 'text', id + ' still defaults to text'));
    ok(!ST.BY.nudge || ST.BY.nudge.def === 'text', 'nudge (when present) defaults to text');
    ROUTINE.forEach(([id]) => ok(ST.BY[id] && ST.BY[id].def === 'bell', id + ' defaults to 🔔 bell', ST.BY[id] && ST.BY[id].def));
    ok(ST.KINDS.filter(k => k.def === 'text').every(k => keep.indexOf(k.id) >= 0 || k.id === 'nudge'), 'no other kind defaults to text', ST.KINDS.filter(k => k.def === 'text').map(k => k.id));
  }

  console.log('2. a routine event of each changed kind: no SMS, one 🔔');
  for (const [id, o] of ROUTINE) {
    fresh();
    const r = await SA.notify(Object.assign({ only: [EM.o1], link: 'https://crm.grayco-cs.com/#todo' }, o));
    ok(!toPh(O1).length, id + ': no text', { sms: SMS.map(x => x.Body), r });
    ok(bellOf(EM.o1).length === 1, id + ': in the 🔔 bell', { bell: bellOf(EM.o1), r });
  }

  console.log('3. urgent ones still text');
  {
    fresh();
    let r = await SA.notify({ type: 'system', emergency: true, only: [EM.pat], text: '🚨 Water in the basement at 4 Elm', thread: 'callout:x' });
    ok(toPh(PAT).length === 1, 'an emergency → a text', r);
    fresh();
    r = await SA.notify({ type: 'lead', emergency: true, kind: 'emerg', only: [EM.o1], text: '🚨 Emergency lead: fire at 9 Pine', newLead: { assignees: [] } });
    ok(toPh(O1).length === 1, 'an emergency lead → a text', r);
    fresh();
    r = await SA.notify({ type: 'lead', kind: 'resi', only: [EM.o1], text: 'New lead K7Q2 — roof leak at 4 Elm (901) 555-0102', newLead: { assignees: [EM.o1] } });
    ok(toPh(O1).length === 1, 'a new customer lead to the person it is assigned to → a text (a customer is waiting on a call)', r);
    fresh();
    r = await SA.notify({ type: 'assigned', only: [EM.pat], mine: [EM.pat], text: 'lead for you: Sam Sample (901) 555-0102 — roof leak, call them', thread: 'lead:x9:pm' });
    /* BEFORE: any "assigned" alert to a PM with the customer's number was a text. AFTER (PMTEXTONLY, owner 12/18: "He should only be getting
       texts if we assign them to him only … I do not want to bombard my team"): a PM's ONE lead text is the admin / office assignment text
       (smsalert teamAssignText, pmAsg — who assigned it is checked there; test_PMTEXTONLY); any other lead alert to him stays in the CRM. */
    ok(toPh(PAT).length === 0 && r && r.skipped && (r.skipped.pmTextOnly || []).indexOf(EM.pat) >= 0, 'any other "assigned" lead alert to a PM → no text (CRM only, PMTEXTONLY)', r);
    fresh();
    r = await SA.notify({ type: 'assigned', pmAsg: true, force: true, only: [EM.pat], mine: [EM.pat], text: 'GrayCo: Ann assigned you a lead: Sam Sample · (901) 555-0102 · CRM: https://crm.grayco-cs.com/#leads&lead=x9', thread: 'lead:x9:pm:' + EM.pat });
    ok(toPh(PAT).length === 1, 'the admin / office assignment text ("<first> assigned you a lead", with the customer\'s number to call) → a text', r);
    fresh();
    r = await SA.notify({ type: 'approvals', stKind: 'a_approvals', only: [EM.pat], mine: [EM.pat], text: 'URGENT approval: payment reminder due in 2 h', thread: 'appr:u1' });
    ok(toPh(PAT).length === 0, 'an urgent approval for a PM → a 🔔, no text', r);   /* BEFORE→AFTER (PMTEXTSTRICT, owner 12/22) */
    fresh();
    r = await SA.notify({ type: 'cust', only: [EM.o1], mine: [EM.o1], text: 'Sam Sample (901) 555-0101: is someone coming today?', thread: 'p:9015550101' });
    ok(toPh(O1).length === 1, 'a customer text-in → a text', r);
    fresh();
    r = await SA.notify({ type: 'system', thread: 'notice:inspection', only: [EM.o1], text: '📋 Inspection FAILED: Rough framing — 12 Oak: missing straps' });
    ok(toPh(O1).length === 1, 'a FAILED inspection → still a text', r);
    ok(ST.modeFor({}, 'n_inspection', { title: '📋 Inspection partly passed: Final — 12 Oak' }) === 'bell', 'a partly passed inspection → 🔔');
    fresh();
    r = await SA.staffDirect(PAT, "GrayCo: Sam Sample replied about the 10 AM Thu appointment: 'running late' — call them: (901) 555-0101", { email: EM.pat, text: 'Sam Sample replied about the appointment', stKind: 'a_direct' });
    ok(toPh(PAT).length === 0, 'a customer answering an appointment → a 🔔 to the PM coming, no text', r);   /* BEFORE→AFTER (PMTEXTSTRICT, owner 12/22) */
    fresh();
    r = await SA.staffDirect(PAT, 'GrayCo: you are the PM on the bid portal job Clinic reroof — open: bids.example/j1', { email: EM.pat, ctx: { type: 'job_assigned' } });
    ok(!toPh(PAT).length && bellOf(EM.pat).length === 1, 'a bid-portal job assignment → 🔔, no text', r);
    fresh();
    r = await SA.staffDirect(PAT, 'GrayCo: something routine for you', { email: EM.pat, text: 'something routine for you', ctx: { type: 'misc' } });
    ok(!toPh(PAT).length && bellOf(EM.pat).length === 1, 'any other one-cell notice → 🔔', r);
    fresh();
    r = await SA.notify({ type: 'nudge', only: [EM.pat], text: 'Ann: please call the Elm customer back', thread: 'nudge:1' });
    ok(toPh(PAT).length === 1, 'a nudge (a person texting a coworker) → a text', r);
  }

  console.log('4. stored settings: the old default re-defaulted, a choice made after this change kept');
  {
    fresh();
    const old = { modes: { n_inspection: 'text', a_jobmsg: 'text', a_lead: 'text', n_job: 'text', a_cust: 'bell', a_system: 'email' }, dv: 2, at: '2026-12-12T10:00:00Z' };
    let c = ST.clean(old);
    ok(c.modes.n_inspection === 'bell' && c.modes.a_jobmsg === 'bell' && c.modes.a_lead === 'bell', 'a saved old-default "text" → bell', c.modes);
    ok(c.modes.n_job === 'text', 'n_job "text" saved after its own 12/11 re-default (dv 2) was a choice → kept', c.modes.n_job);
    ok(c.modes.a_cust === 'bell' && c.modes.a_system === 'email', 'other saved choices kept', c.modes);
    setKv(ST.KEY, old); ST._reset();
    let r = await SA.notify({ type: 'jobmsg', only: [EM.o1], text: 'Pat: dumpster is full at 12 Oak', sqOnly: true });
    ok(!toPh(O1).length, 'with the old saved settings, a routine job message → no text', r);
    T += 60e3;
    const saved = await ST.save({ modes: { a_jobmsg: 'text' } }, EM.o1);
    ok(saved.modes.a_jobmsg === 'text' && saved.modes.n_inspection === 'bell', 'an admin picks text for job messages after the change', saved.modes);
    ST._reset(); c = ST.clean(getKv(ST.KEY));
    ok(c.modes.a_jobmsg === 'text', 'the admin\'s text choice is kept on reload', c.modes);
    SMS.length = 0;
    r = await SA.notify({ type: 'jobmsg', only: [EM.o1], text: 'Pat: the inspector is here at 12 Oak', sqOnly: true });
    ok(toPh(O1).length === 1, 'and job messages text again', r);
    await ST.save({ modes: { n_inspection: 'bell' } }, EM.o1); ST._reset(); SMS.length = 0;
    r = await SA.notify({ type: 'system', thread: 'notice:inspection', only: [EM.o1], text: '📋 Inspection FAILED: Final — 12 Oak' });
    ok(!toPh(O1).length, 'an admin who deliberately picks 🔔 for inspections gets no text, even for a failed one', r);
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
