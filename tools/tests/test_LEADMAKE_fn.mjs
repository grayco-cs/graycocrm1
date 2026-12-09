// test_LEADMAKE_fn.mjs [worktree] — patch LEADMAKE (owner 11/30: "Well yes I want to send to pm but don't make it a lead unless he makes it
// one, yes good Google lsa until marked good or bad"). Node only; everything is mocked (Supabase REST: an in-memory gc_kv; Twilio / Resend:
// recorded, never sent). Made-up people, numbers and leads; Owner 1 / Owner 2 by role. A stubbed clock (Central time, November = UTC-6).
//   1. 5 PM (bid-inbox defaultAssign): a pending Google LSA call is NOT given to the default PM (nor a held one to its suggested PM); ONE
//      "Google LSA call <code> not marked yet — mark 👍 Good or 👎 Bad: <link>" to the owners, once per lead (later runs: nothing); a website
//      lead → the default PM with "GrayCo: new lead sent to you — open to review and make it a lead: <link>", waitState 'pm'
//   2. the old auto-made record (LSA pending, hold auto / auto) reads 'lsa' (waiting — not marked yet), computed at read time
//   3. ✅ Make it a lead → a lead (lwMade in _fe); ✕ Not a lead → archived with the reason, never deleted
//   4. 👍 GOOD (Send to PM (GOOD)) runs the existing flow: good + PM + the PM's Google LSA text; then it is a lead (GOODJOB makes the job)
//   5. weekend → Monday morning (Saturday / Sunday: nothing, not claimed; Monday 7:05 AM: the one reminder)
//   6. the hold expiry (releaseHolds): a held website lead → its PM, waiting; a held Google lead → nobody
//   7. a person's own assignment: the usual text, a lead
// Usage: node tools/tests/test_LEADMAKE_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-leadmake', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'SPEED_TO_LEAD_OFF', 'BID_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1400) : '')); } }

const KV = new Map(), SMS = [], MAIL = [], ALL = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pat: 'pat@grayco-cs.com', off: 'olive@grayco-cs.com', est: 'eddie@grayco-cs.com' };
const STAFF = { [EM.o1]: ['admin', 'Ann Owner'], [EM.o2]: ['admin', 'Ben Owner'], [EM.off]: ['office', 'Olive Office'], [EM.pat]: ['Project Manager', 'Pat Miller'], [EM.est]: ['Estimator', 'Eddie Est'] };
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') { const row = x => ({ email: x, role: STAFF[x][0], active: true, name: STAFF[x][1] }); return J(200, Object.keys(STAFF).map(row)); }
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
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); ALL.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body)); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
const AUTO = require(path.join(SRC, '_lib/automations.js'));
let AUTO_ON = Object.assign(AUTO.defaults(), { staff_text_alerts: true });   /* the real defaults (lead_auto_assign ON, NOCUSTTEXT: no customer texts) */
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const LW = require(path.join(SRC, '_lib/lead-watch.js'));
const LH = require(path.join(SRC, '_lib/lead-hold.js'));
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const BI = require(path.join(SRC, 'bid-inbox.js'));
let T = Date.now(); const clock = () => T;
SA._D.now = clock; BI._now = clock;
try { require(path.join(SRC, 'missed-call.js'))._now = clock; } catch (e) {}

const O1 = '9015552001', O2 = '9015552002', PAT = '9015552003', OFF = '9015552004', EST = '9015552005';
const CUST = ['9015557001', '9015557002', '9015557003', '9015557004', '9015557005', '9015557006'];
const USERS = [
  { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', cell: PAT, active: true, createdAt: '2022-01-01T12:00:00Z' },
  { id: 'u-ben', name: 'Ben Owner', email: EM.o2, role: 'Admin', title: 'Owner 2', cell: O2, active: true, createdAt: '2020-06-01T12:00:00Z' },
  { id: 'u-ann', name: 'Ann Owner', email: EM.o1, role: 'Admin', title: 'Owner 1', cell: O1, active: true, createdAt: '2019-01-01T12:00:00Z' },
  { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', cell: OFF, active: true },
  { id: 'u-est', name: 'Eddie Est', email: EM.est, role: 'Estimator', cell: EST, active: true }];
function world(){ KV.clear(); SMS.length = 0; MAIL.length = 0; setKv('users', USERS); setKv('leads', []); setKv('gc_office_tasks', []); setKv('gc_lead_inbox', []); }
const H = 3600e3, iso = ms => new Date(ms).toISOString();
const THU10 = Date.parse('2026-11-19T16:00:00Z');   /* Thu 10:00 AM Central */
const toPh = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const custSms = () => ALL.filter(x => CUST.some(c => String(x.To).replace(/\D/g, '').endsWith(c)));
const staffPh = [O1, O2, PAT, OFF, EST];
const CUST_OK = /this is GrayCo Construction Services\. We (got|received) your request|A project manager will reach out to you shortly\./;   /* CUSTTEXT2: the qualify ask and the GOOD text are the only customer texts */
const custOther = () => custSms().filter(x => !CUST_OK.test(x.Body));
const onlyStaff = () => ALL.every(x => staffPh.some(p => String(x.To).replace(/\D/g, '').endsWith(p)));

/* made-up leads in the CRM's shape */
const web = (id, n, o) => Object.assign({ id, name: 'Website lead — Cus Tomer' + n, source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, stage: 'New Lead', contactName: 'Cus Tomer' + n,
  phone: '(901) 555-' + CUST[n].slice(-4), createdAt: iso(T), leadKind: 'Residential', said: { message: 'Roof leak over the kitchen' } }, o || {});
const BARTLETT = { id: 'LI-a3dfebd4', title: 'Generator-Animal Shelter', source: 'City of Bartlett', origin: 'watch', type: 'Government', leadKind: 'Government', bidRole: 'prime', bidRoleWhy: 'came from City of Bartlett (a public owner)',
  owner: 'City of Bartlett', city: 'Bartlett', state: 'TN', bidDue: '2026-12-03T14:00', bidNumber: 'FY2027-11-009', scope: 'INVITATION FOR SEALED BIDS — install a 60KW diesel generator at the Animal Shelter', contact: {}, sources: [{ name: 'City of Bartlett' }] };


const MON = d => Date.parse(d);   /* Central = UTC-6 in November */
const LSA = (id, recvIso, o) => Object.assign({ id, title: 'Google LSA call', source: 'Google LSA', origin: '', type: 'Residential', status: 'new', receivedAt: recvIso,
  contact: { name: 'Lisa Caller', phone: '(901) 555-7001' }, leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaJob: 'Roofing', lsaCall: true, receivedAt: recvIso } }, o || {});
const WEB = (id, n, recvIso, o) => Object.assign({ id, title: 'Website lead — Cus Tomer' + n, source: 'Website (grayco-cs.com)', origin: 'website', type: 'Residential', status: 'new', receivedAt: recvIso,
  contact: { name: 'Cus Tomer' + n, phone: '(901) 555-' + CUST[n].slice(-4) }, leadExtra: { websiteLead: true, websiteForm: 'Free estimate', said: { message: 'Need a new roof' } } }, o || {});
const item = id => getKv('gc_lead_inbox').find(x => x.id === id);
/* the CRM's copy of an inbox item (patch LD2 fromItem + LEADHOLD fromItem): the PM and the hold copied onto the lead */
const crmCopy = it => Object.assign({ id: 'LEADIN-' + it.id.slice(3), inboxId: it.id, name: it.title, stage: 'New Lead', source: it.source, origin: it.origin, createdAt: it.receivedAt, leadExtra: it.leadExtra },
  it.leadExtra || {}, { pm: it.pm, pmEmail: it.pmEmail, assignedBy: it.assignedBy, assignedAt: it.assignedAt, autoAssignedAt: it.autoAssignedAt, hold: it.hold, lsaCheck: it.lsaCheck || (it.leadExtra || {}).lsaCheck });

(async () => {
  console.log('1. Monday 11/30: a Google LSA call (pending) and a website lead, nobody assigned them');
  world();
  const RCV = iso(MON('2026-11-30T20:00:00Z'));   /* Mon 2:00 PM Central */
  setKv('gc_lead_inbox', [LSA('LI-a62a91ac75182360', RCV), WEB('LI-w1', 1, RCV),
    LSA('LI-held1', RCV, { contact: { name: 'Hal Held', phone: '(901) 555-7002' }, hold: { state: 'held', name: 'Pat Miller', email: EM.pat, field: 'pm', label: 'Roofing PM', k: 'roofing', until: iso(MON('2026-11-30T23:00:00Z')), at: RCV } })]);
  T = MON('2026-11-30T22:59:00Z'); let d0 = await BI._lib.defaultAssign([]);
  ok(!d0.assigned && !SMS.length && !d0.remind, '4:59 PM → nothing yet', d0);
  T = MON('2026-11-30T23:01:00Z'); let d1 = await BI._lib.defaultAssign([]);
  const a62 = item('LI-a62a91ac75182360'), held = item('LI-held1'), w1 = item('LI-w1');
  ok(!a62.pm && !a62.pmEmail && !(a62.hold && a62.hold.state === 'auto') && a62.status === 'new', '5:01 PM → the pending Google LSA call is NOT given to the default PM (no PM, no hold release, still new)', a62);
  ok(!held.pm && held.hold.state === 'held', 'a held Google lead is not given to its suggested PM either', held);
  ok(!toPh(PAT).length, 'the suggested PM gets no text', toPh(PAT).map(x => x.Body));
  const code = SA._lsaCode('LI-a62a91ac75182360'), rem = SMS.filter(x => /not marked yet/.test(x.Body));
  /* OWNWEEK (owner 12/9: "LSA reminders → in-CRM only"): BEFORE a "not marked yet" text to the owners → AFTER the office's
     "⭐ Mark Google call <code> — 👍 Good or 👎 Bad" To-Do (LSAUNM_<lead>), no text */
  const umt = (getKv('gc_office_tasks') || []).find(x => x.id === 'LSAUNM_LI-a62a91ac75182360') || {};
  ok(!rem.length && /^⭐ Mark Google call [A-Z0-9]{4}/.test(umt.label || '') && /👍 Good or 👎 Bad/.test(umt.label || '') && /#leads&lead=LEADIN-/.test(umt.note || ''), 'the reminder: the office To-Do "⭐ Mark Google call <code> — 👍 Good or 👎 Bad" + the link; no text (OWNWEEK)', { rem: rem.map(x => x.Body), umt });
  ok(umt.label && umt.label.indexOf(code) > 0 && JSON.stringify(umt.assignees) === '["office"]' && !toPh(O1).some(x => /not marked yet/.test(x.Body)) && !toPh(O2).some(x => /not marked yet/.test(x.Body)), 'it is the office\'s (by role) — not texted to the owners (OWNWEEK)', SMS.map(x => [x.To, x.Body.slice(0, 70)]));
  ok(a62.lwRemind && a62.lwRemind.at && held.lwRemind && held.lwRemind.at, 'each reminder is claimed on its lead (once per lead)', [a62.lwRemind, held.lwRemind]);
  ok(w1.pm === 'Ben Owner' && w1.lwSent && w1.lwSent.how === '5pm' && w1.hold.state === 'auto', 'the website lead → sent to the default PM (Owner 2), stamped lwSent', w1);
  const wt = (toPh(O2).find(x => /Cus Tomer1/.test(x.Body)) || {}).Body || '';
  ok(/^GrayCo: new lead sent to you — open to review and make it a lead: crm\.grayco-cs\.com\/#leads&lead=LEADIN-w1/.test(wt) && !/ for you/.test(wt) && /Make it a lead/.test(wt), 'the PM\'s text: "GrayCo: new lead sent to you — open to review and make it a lead: <link>" (never "lead for you")', wt);
  ok(LW.waitState(Object.assign({}, w1.leadExtra, w1)) === 'pm' && LW.waitState(crmCopy(w1)) === 'pm', 'the website lead is "Sent to <PM> — waiting for them" (the inbox item and its CRM copy), not a lead', LW.waitState(crmCopy(w1)));
  const n1 = SMS.length; T += 10 * 60e3; let d2 = await BI._lib.defaultAssign([]); T += 10 * 60e3; await BI._lib.defaultAssign([]);
  ok(SMS.length === n1 && !item('LI-a62a91ac75182360').pm, 'the next runs (5:11, 5:21 PM): no second reminder, still nobody', { d2, more: SMS.slice(n1).map(x => x.Body) });

  console.log('2. the old auto-made record (LEADIN-a62a91ac75182360: LSA pending, hold "auto" done by "auto") reads as waiting — not marked yet');
  const OLD = { id: 'LEADIN-a62a91ac75182360', inboxId: 'LI-a62a91ac75182360', name: 'Google LSA call', stage: 'New Lead', source: 'Google LSA', lsaCheck: 'pending', leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending' },
    pm: 'Ben Owner', pmEmail: EM.o2, assignedBy: 'Auto · 5 PM default PM (nobody assigned it)', assignedAt: '2026-11-30T23:00:10Z', autoAssignedAt: '2026-11-30T23:00:10Z', createdAt: RCV,
    hold: { state: 'auto', name: 'Ben Owner', email: EM.o2, field: 'pm', label: 'Default PM', k: 'default', until: '2026-11-30T23:00:10Z', at: '2026-11-30T23:00:10Z', doneAt: '2026-11-30T23:00:10Z', doneBy: 'auto' } };
  ok(LW.waitState(OLD) === 'lsa', 'computed at read time: "lsa" (waiting — not marked yet); nothing stored changes', LW.waitState(OLD));
  ok(LW.waitState(Object.assign({}, OLD, { lsaCheck: 'good', leadExtra: { leadSource: 'Google LSA', lsaCheck: 'good' } })) === '' && LW.waitState(Object.assign({}, OLD, { lsaCheck: 'bad', leadExtra: { lsaCheck: 'bad' } })) === '', 'marked 👍 GOOD → a lead; 👎 BAD → closed (neither waits)');
  ok(LW.waitState(Object.assign({}, crmCopy(w1), { assignedBy: 'Ann Owner', assignConfirmed: true })) === '' && LW.waitState(Object.assign({}, crmCopy(w1), { stage: 'Site Visit' })) === '', 'a person\'s own assignment / stage move is a lead as before');
  ok(LW.waitState({ id: 'LEADIN-x', source: 'Website', origin: 'website', websiteLead: true, pm: 'Pat Miller', assignedBy: 'Ann Owner', hold: { state: 'approved', doneBy: 'Ann Owner' } }) === '' && LW.waitState({ id: 'B', source: 'BuildingConnected', gc: 'Big GC', leadKind: 'Commercial', estimator: 'Eddie Est', hold: { state: 'auto', doneBy: 'auto', field: 'estimator' } }) === '', 'an admin\'s approval and an estimator\'s bid invite never wait');

  console.log('3. ✅ Make it a lead / ✕ Not a lead');
  const C1 = crmCopy(w1), mk = LW.makeFields(C1, { name: 'Ben Owner', email: EM.o2 }, T), C2 = Object.assign({}, C1, mk);
  ok(LW.waitState(C2) === '' && mk.lwMade.by === 'Ben Owner' && mk._fe && mk._fe.lwMade && mk._fe.lwMade.at === mk.lwMade.at && /Made it a lead/.test(mk.activity.slice(-1)[0].text), '✅ Make it a lead → a lead (lwMade, stamped in _fe as a person\'s edit, a history line)', mk);
  const nl = LW.notLeadFields(C1, 'Only had a question', { name: 'Ben Owner', email: EM.o2 }, T), C3 = Object.assign({}, C1, nl);
  ok(C3.archived === true && !C3.deleted && /not a lead — Only had a question/.test(C3.archivedWhy) && LW.closed(C3) && LW.waitState(C3) === '' && nl._fe.lwNot.v.why === 'Only had a question', '✕ Not a lead → archived with the reason (never deleted), off the clock', nl);

  console.log('4. 👍 GOOD runs the existing flow (Send to PM (GOOD) = GOOD <code> <PM>)');
  SMS.length = 0; T = MON('2026-12-01T15:00:00Z');   /* Tue 9 AM */
  const g = await SA.lsaAssign({ leadId: 'LI-a62a91ac75182360', pmEmail: EM.pat }, { name: 'Ann Owner', email: EM.o1, admin: true });
  const a62g = item('LI-a62a91ac75182360');
  ok(g && g.ok && a62g.lsaCheck === 'good' && a62g.pm === 'Pat Miller', 'GOOD → marked good, Pat is the PM', { g, a62g: { pm: a62g.pm, chk: a62g.lsaCheck } });
  ok(toPh(PAT).some(x => /^GrayCo: Google LSA lead [A-Z0-9]{4} for you/.test(x.Body)), 'Pat gets the Google LSA lead text (as today)', toPh(PAT).map(x => x.Body));
  ok(LW.waitState(Object.assign({}, a62g.leadExtra, a62g)) === '' && LW.waitState(Object.assign({}, OLD, { lsaCheck: 'good', leadExtra: { lsaCheck: 'good' }, pm: 'Pat Miller' })) === '', 'after GOOD it is a lead (GOODJOB: a job in Pipeline as Bidding) — no "Make it a lead" step after a GOOD');
  const n4 = SMS.length; await BI._lib.defaultAssign([]);
  ok(SMS.length === n4 && item('LI-a62a91ac75182360').pm === 'Pat Miller', 'the 5 PM rule leaves it alone afterwards');

  console.log('5. weekend → Monday morning');
  world(); SMS.length = 0;
  setKv('gc_lead_inbox', [LSA('LI-fri1', iso(MON('2026-11-27T16:00:00Z')))]);   /* Fri 10 AM */
  T = MON('2026-11-28T16:00:00Z');   /* Sat 10 AM: its Friday 5 PM point passed while nothing ran */
  let w = await BI._lib.defaultAssign([]);
  ok(!SMS.length && w.remind && w.remind.waiting === 1 && !item('LI-fri1').lwRemind && !item('LI-fri1').pm, 'Saturday → nothing sent, not claimed (waits for Monday)', w);
  T = MON('2026-11-29T22:00:00Z'); await BI._lib.defaultAssign([]);
  ok(!SMS.length, 'Sunday → nothing');
  T = MON('2026-11-30T13:05:00Z');   /* Mon 7:05 AM */
  let wm = await BI._lib.defaultAssign([]);
  /* OWNWEEK: the reminder is the office To-Do now (no text) */
  ok(!SMS.length && (getKv('gc_office_tasks') || []).some(x => x.id === 'LSAUNM_LI-fri1') && item('LI-fri1').lwRemind && !item('LI-fri1').pm, 'Monday 7:05 AM → the one reminder (the office To-Do, OWNWEEK)', { wm, sms: SMS.map(x => x.Body.slice(0, 60)) });
  const n5 = SMS.length; T += 3 * H; await BI._lib.defaultAssign([]);
  ok(SMS.length === n5, 'later Monday → not again');

  console.log('6. the hold expiry (releaseHolds): a held website lead → its PM, waiting; a held Google lead → nobody');
  world(); SMS.length = 0; T = MON('2026-11-30T20:00:00Z');
  const hold = until => ({ state: 'held', name: 'Pat Miller', email: EM.pat, field: 'pm', label: 'Roofing PM', k: 'roofing', until, at: iso(T) });
  setKv('gc_lead_inbox', [WEB('LI-h1', 3, iso(T), { hold: hold('2026-11-30T23:00:00Z') }), LSA('LI-h2', iso(T), { hold: hold('2026-11-30T23:00:00Z') })]);
  T = MON('2026-11-30T23:02:00Z');
  const rh = await BI._lib.releaseHolds([]);
  const h1 = item('LI-h1'), h2 = item('LI-h2');
  ok(h1.pm === 'Pat Miller' && h1.lwSent && h1.lwSent.how === 'hold' && LW.waitState(Object.assign({}, h1.leadExtra, h1)) === 'pm', 'the held website lead → Pat, "sent — waiting for him", not a lead', { rh, h1 });
  ok(!h2.pm && h2.hold.state === 'held', 'the held Google lead → nobody (waits for 👍 / 👎)', h2);
  ok(toPh(PAT).some(x => /^GrayCo: new lead sent to you — open to review and make it a lead:/.test(x.Body)) && !toPh(PAT).some(x => /Google LSA lead/.test(x.Body)), 'Pat\'s text: "new lead sent to you — open to review and make it a lead"', toPh(PAT).map(x => x.Body));

  console.log('7. a person\'s own assignment is unchanged');
  world(); SMS.length = 0; T = MON('2026-12-01T15:00:00Z'); const A7 = BI._lib.alertsApi(); await A7.loadPeople(USERS);
  const P1 = WEB('LI-p1', 4, iso(T), { status: 'imported', pm: 'Pat Miller', pmEmail: EM.pat, assignedBy: 'Ann Owner', assignedAt: iso(T) });
  setKv('gc_lead_inbox', [P1]);
  await A7.notifyAssigned(Object.assign({}, P1, { id: 'LEADIN-p1', name: P1.title }), { by: EM.o1 });
  ok(/^GrayCo: GrayCo website lead [A-Z0-9]{4} for you/.test((toPh(PAT)[0] || {}).Body || '') && LW.waitState(crmCopy(P1)) === '', 'assigned by an owner → the usual "lead for you" text, and it is a lead', toPh(PAT).map(x => x.Body));

  console.log('8. nobody outside GrayCo');
  ok(!custOther().length, 'no text to a customer except the switched ones that exist today (the qualify ask / "a PM will reach out")', custOther().map(x => x.Body));
  console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
