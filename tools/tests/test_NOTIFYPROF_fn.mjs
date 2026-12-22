// test_NOTIFYPROF_fn.mjs [worktree] — patch NOTIFYPROF (owner 12/1: "when we give a lead to [a PM] on crm or grayco text send it to his
// phone number too, send to the pm it goes to, [he] gets emails from commercial leads he shouldnt get those, we should be able to edit on
// each employees profiles what notifications approvals etc that they have to do"). Node only; everything mocked (Supabase REST: an
// in-memory gc_kv; Twilio / Resend: recorded, never sent). Made-up people, numbers and leads; roles only (no real names).
//   1. assignment by a person in the CRM → the PM's cell (no saved settings; a saved card row "off" from before; the person's own ✗)
//   2. assignment by a GrayCo text code (GOOD <code> <PM>) → the PM's cell; the 5 PM / hold-expiry (automatic) → nobody (NOAUTO2 12/17)
//   3. no cell → no text, notifyAssigned says noCell (the CRM shows "<name> has no cell number"), the owner's GOOD confirmation says so
//   4. a PM (the second person on a commercial roofing bid, on the alert list too) gets NO commercial bid e-mail; the estimator does;
//      the PM's profile switch "Commercial leads / bid invitations" e-mail ON → he does
//   5. profile switches change who gets lead texts (office ✓ residential; an owner ✗ residential; an estimator gets prime bids)
//   6. approvals routing: no duties chosen = exactly today's role rule; ✓ / ✗ on a profile moves a queue
//   7. one row at a time: an older copy of the card never overwrites a newer profile save
//   8. 📨 Send welcome text: the exact text, from the staff-alerts number, in data-entry mode too, never to a STOP phone / no cell, logged
// Usage: node tools/tests/test_NOTIFYPROF_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-notifyprof', TWILIO_FROM: '+19015550000', TWILIO_FROM_ALERTS: '+19015550099', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'SMS_ALERTS_OFF', 'SPEED_TO_LEAD_OFF', 'BID_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY', 'APPR_PING_OFF'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1400) : '')); } }

const KV = new Map(), SMS = [], MAIL = [], ALL = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pat: 'pat@grayco-cs.com', sam: 'sam.pm@grayco-cs.com', off: 'olive@grayco-cs.com', est: 'eddie@grayco-cs.com' };
const STAFF = { [EM.o1]: ['admin', 'Ann Owner'], [EM.o2]: ['admin', 'Ben Owner'], [EM.off]: ['office', 'Olive Office'], [EM.pat]: ['Project Manager', 'Pat Miller'], [EM.sam]: ['Project Manager', 'Sam Roofer'], [EM.est]: ['Estimator', 'Eddie Est'] };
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
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: body.updated_at || new Date(Date.now() + Math.random()).toISOString() }); return J(200, [{ key }]); }
      if (m === 'POST') { (Array.isArray(body) ? body : [body]).forEach(b => KV.set(b.key, { value: b.value, updated_at: b.updated_at || new Date().toISOString() })); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); ALL.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body)); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
const AUTO = require(path.join(SRC, '_lib/automations.js'));
let AUTO_ON = Object.assign(AUTO.defaults(), { staff_text_alerts: true, lead_good_text: false, lead_qualify_text: false });   /* the customer "a PM will reach out" text (an existing switch) off here: this test checks staff alerts only */
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const NP = require(path.join(SRC, '_lib/notifyprefs.js'));
const BI = require(path.join(SRC, 'bid-inbox.js'));
const DG = require(path.join(SRC, '_lib/auto-digest.js'));
let T = Date.now(); const clock = () => T;
SA._D.now = clock; BI._now = clock;
try { require(path.join(SRC, 'missed-call.js'))._now = clock; } catch (e) {}

const O1 = '9015552001', O2 = '9015552002', PAT = '9015552003', OFF = '9015552004', EST = '9015552005';
const CUST = ['9015557001', '9015557002', '9015557003', '9015557004', '9015557005', '9015557006'];
const USERS = [
  { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', cell: PAT, active: true, createdAt: '2022-01-01T12:00:00Z' },
  { id: 'u-sam', name: 'Sam Roofer', email: EM.sam, role: 'Project Manager', title: 'Roofing PM', phone: '', active: true, createdAt: '2022-02-01T12:00:00Z' },   /* no cell on file */
  { id: 'u-ben', name: 'Ben Owner', email: EM.o2, role: 'Admin', cell: O2, active: true, createdAt: '2020-06-01T12:00:00Z' },
  { id: 'u-ann', name: 'Ann Owner', email: EM.o1, role: 'Admin', cell: O1, active: true, createdAt: '2019-01-01T12:00:00Z' },
  { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', cell: OFF, active: true },
  { id: 'u-est', name: 'Eddie Est', email: EM.est, role: 'Estimator', cell: EST, active: true }];
function world(){ KV.clear(); SMS.length = 0; MAIL.length = 0; setKv('users', USERS); setKv('leads', []); setKv('gc_office_tasks', []); setKv('gc_lead_inbox', []); setKv('projects', []); }
const H = 3600e3, iso = ms => new Date(ms).toISOString();
const TUE10 = Date.parse('2026-12-01T16:00:00Z');   /* Tue 10:00 AM Central */
const toPh = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const mailTo = e => MAIL.filter(x => (x.to || []).map(y => String(y).toLowerCase()).indexOf(e) >= 0);
const WEB = (id, n, o) => Object.assign({ id, title: 'Website lead — Cus Tomer' + n, source: 'Website (grayco-cs.com)', origin: 'website', type: 'Residential', status: 'new', receivedAt: iso(T),
  contact: { name: 'Cus Tomer' + n, phone: '(901) 555-' + CUST[n].slice(-4) }, leadExtra: { websiteLead: true, websiteForm: 'Free estimate', said: { message: 'Need a new roof' } } }, o || {});
const LSA = (id, o) => Object.assign({ id, title: 'Google LSA call', source: 'Google LSA', origin: '', type: 'Residential', status: 'new', receivedAt: iso(T),
  contact: { name: 'Lisa Caller', phone: '(901) 555-7001' }, leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaJob: 'Roofing', receivedAt: iso(T) } }, o || {});
const item = id => getKv('gc_lead_inbox').find(x => x.id === id);
let sid = 0; const txt = (ph, body) => SA.staffInbound(ph, body, 'SMT' + (++sid));
const asg = async (lead, by) => { const A = BI._lib.alertsApi(); await A.loadPeople(USERS); return A.notifyAssigned(lead, { by }); };
const patch = (email, p, who) => SA.savePerson(email, p, who || { email: EM.o1, admin: true });

(async () => {
  console.log('1. a person assigns a lead in the CRM → the PM\'s cell (+ the e-mail as today)');
  world(); T = TUE10;
  setKv('gc_lead_inbox', [WEB('LI-w1', 1, { status: 'imported', pm: 'Pat Miller', pmEmail: EM.pat, assignedBy: 'Ann Owner', assignedAt: iso(T) })]);
  let r = await asg(Object.assign({}, item('LI-w1'), { id: 'LEADIN-w1', name: 'Website lead — Cus Tomer1' }), EM.o1);
  /* PMTEXTONLY (owner 12/18): BEFORE "Lead for you …"; AFTER the one PM lead text "GrayCo: <first> assigned you a lead: <name> · <phone> · CRM: <link>" */
  ok(toPh(PAT).some(x => /^GrayCo: Ann assigned you a lead: Cus Tomer1 · /.test(x.Body)), 'no text-alert settings saved at all → Pat (Project Manager) gets the lead text on his CRM cell (PMTEXTONLY format)', toPh(PAT).map(x => x.Body));
  ok(!r.noCell, 'Pat has a cell → no "no cell" note', r);
  /* a card saved before this change: every row written, Pat's "off" (that was not a choice) */
  world(); T = TUE10 + H;
  setKv('gc_sms_alerts', { at: iso(T - 30 * 864e5), by: EM.o1, people: { [EM.o1]: { on: true, emerg: true, newAll: true }, [EM.o2]: { on: true, emerg: true, newAll: true }, [EM.pat]: { on: false, newMine: false, cust: 'off' }, [EM.est]: { on: false } } });
  setKv('gc_lead_inbox', [WEB('LI-w2', 2, { status: 'imported', pm: 'Pat Miller', pmEmail: EM.pat, assignedBy: 'Ann Owner', assignedAt: iso(T) })]);
  await asg(Object.assign({}, item('LI-w2'), { id: 'LEADIN-w2', name: 'Website lead — Cus Tomer2' }), EM.o1);
  ok(toPh(PAT).some(x => /Cus Tomer2/.test(x.Body)), 'an old card row "off" (not chosen) → the PM role default still texts Pat', toPh(PAT).map(x => x.Body));
  /* Pat turns it off himself */
  const sp = await patch(EM.pat, { text: { newMine: false } }, { email: EM.pat });
  ok(sp.ok && sp.row.set.indexOf('t:newMine') >= 0 && sp.row._fe && sp.eff.newMine === false, 'Pat\'s own ✗ "New leads assigned to me" (text) is saved on his row, stamped _fe', sp);
  SMS.length = 0; MAIL.length = 0; T += H;
  setKv('gc_lead_inbox', [WEB('LI-w3', 3, { status: 'imported', pm: 'Pat Miller', pmEmail: EM.pat, assignedBy: 'Ann Owner', assignedAt: iso(T) })]);
  await asg(Object.assign({}, item('LI-w3'), { id: 'LEADIN-w3', name: 'Website lead — Cus Tomer3' }), EM.o1);
  ok(!toPh(PAT).length, 'his ✗ is respected: no text', toPh(PAT).map(x => x.Body));
  ok(mailTo(EM.pat).length === 1 && /Assigned to you/.test(mailTo(EM.pat)[0].subject), '…the e-mail "Assigned to you" goes (as today when no text went)', MAIL.map(x => [x.to, x.subject]));
  const self2 = await SA.savePerson(EM.pat, { appr: { pm: false } }, { email: EM.pat });
  ok(!self2.ok && self2.code === 403, 'a person cannot change their own approval duties', self2);
  const other = await SA.savePerson(EM.o1, { text: { newAll: false } }, { email: EM.pat });
  ok(!other.ok && other.code === 403, 'a person cannot change someone else\'s notifications', other);

  console.log('2. a GrayCo text code (GOOD <code> <PM>) → the PM\'s cell; the 5 PM / hold expiry gives it to nobody');
  world(); T = TUE10;
  setKv('gc_lead_inbox', [LSA('LI-g1')]);
  await SA.leads([{ id: 'LI-g1', key: 'LEADIN-g1', title: 'Google LSA call', source: 'Google LSA', contact: { name: 'Lisa Caller', phone: '(901) 555-7001' } }], { 'LI-g1': item('LI-g1') }, () => false);
  const code = SA._lsaCode('LI-g1');
  ok(!toPh(O1).length && !toPh(PAT).length, 'ASGTEXT (owner 12/22): nobody has the new Google lead yet → no text (the 🔔); the code still works', toPh(O1).map(x => x.Body));
  SMS.length = 0; T += 5 * 60e3;
  const g = await txt(O1, 'GOOD ' + code + ' Pat');
  ok(item('LI-g1').pm === 'Pat Miller', 'GOOD <code> Pat by text → Pat is the PM', g);
  ok(toPh(PAT).some(x => /^GrayCo: Ann assigned you a lead: Lisa Caller · /.test(x.Body)), 'Pat gets the lead text on his cell (PMTEXTONLY format)', toPh(PAT).map(x => x.Body));
  /* a held website lead at 5 PM. BEFORE: released to its PM + his text. AFTER (NOAUTO2, owner 12/17 "assignments are always made by a person";
     PMTEXTONLY 12/18: no text for an automatic assignment): it stays unclaimed, nobody is texted */
  world(); T = Date.parse('2026-12-01T20:00:00Z');
  setKv('gc_lead_inbox', [WEB('LI-h1', 4, { hold: { state: 'held', name: 'Pat Miller', email: EM.pat, field: 'pm', label: 'Roofing PM', k: 'roofing', until: '2026-12-01T23:00:00Z', at: iso(T) } })]);
  T = Date.parse('2026-12-01T23:02:00Z');
  await BI._lib.releaseHolds([]);
  ok(!item('LI-h1').pm && !toPh(PAT).length, 'the hold expiry at 5 PM → the lead is given to nobody, no text to Pat', { it: item('LI-h1'), sms: SMS });

  console.log('3. no cell on file');
  world(); T = TUE10;
  setKv('gc_lead_inbox', [WEB('LI-n1', 5, { status: 'imported', pm: 'Sam Roofer', pmEmail: EM.sam, assignedBy: 'Ann Owner', assignedAt: iso(T) })]);
  r = await asg(Object.assign({}, item('LI-n1'), { id: 'LEADIN-n1', name: 'Website lead — Cus Tomer5' }), EM.o1);
  ok(r.noCell === true && r.noCellName === 'Sam Roofer', 'notifyAssigned answers noCell + the name (the CRM shows "<name> has no cell number — add it in their profile")', r);
  ok(!SMS.some(x => /for you/.test(x.Body)) && mailTo(EM.sam).length === 1, 'no lead text (nowhere to send it); the e-mail goes', { sms: SMS, mail: MAIL.map(x => x.to) });
  const again = await asg(Object.assign({}, item('LI-n1'), { id: 'LEADIN-n1', name: 'Website lead — Cus Tomer5' }), EM.o1);
  ok(again.already && again.noCell === true, 'a second report of the same assignment still says "no cell"', again);
  setKv('gc_lead_inbox', [LSA('LI-g2')]); SMS.length = 0;
  await SA.leads([{ id: 'LI-g2', key: 'LEADIN-g2', title: 'Google LSA call', source: 'Google LSA', contact: { name: 'Lisa Caller', phone: '(901) 555-7001' } }], { 'LI-g2': item('LI-g2') }, () => false);
  SMS.length = 0; T += 5 * 60e3;
  await txt(O1, 'GOOD ' + SA._lsaCode('LI-g2') + ' Sam');
  ok(toPh(O1).some(x => /Sam Roofer has no cell number — add it in their profile to text them/.test(x.Body)), 'the owner\'s GOOD confirmation says "Sam Roofer has no cell number — add it in their profile to text them"', toPh(O1).map(x => x.Body));
  const cs = await patch(EM.sam, { phone: '(901) 555-2006' });
  ok(cs.ok && cs.row.phone === '9015552006' && await SA.cellOf(EM.sam) === '9015552006', 'his cell saved on the profile = the one the texts use (the same row as the 📱 card)', cs.row);

  console.log('4. commercial bid e-mails: not to a PM who is only the second person / on the alert list');
  world(); T = TUE10;
  setKv('gc_lead_inbox_settings', { alertTo: [EM.sam, 'office@grayco-cs.com'] });
  const BID = (id, title) => ({ id, title, source: 'BuildingConnected', origin: 'watch', type: 'Commercial', leadKind: 'Commercial', gc: 'Big GC Inc', bidRole: 'sub', bidDue: '2026-12-10T14:00', status: 'new',
    estimator: 'Eddie Est', estimatorEmail: EM.est, assignedBy: 'Auto · Senior Estimator', coAssignees: [{ name: 'Sam Roofer', email: EM.sam, role: 'roofing', label: 'Senior Roofing PM' }], receivedAt: iso(T) });
  setKv('gc_lead_inbox', [BID('LI-b1', 'Church reroof — Main St')]);
  const A4 = BI._lib.alertsApi(); await A4.loadPeople(USERS);
  const n4 = await A4.notifyNew([item('LI-b1')]);
  ok(!mailTo(EM.est).length && item('LI-b1').estimatorEmail === EM.est, 'the estimator (assigned): the bid is his in the CRM lead list, NO e-mail by default (owner 12/1: "they go in his CRM … we don\'t want to double it")', MAIL.map(x => [x.to, x.subject]));
  ok(!mailTo(EM.sam).length, 'the PM (second person on a commercial roofing bid AND on the alert list) does NOT', { n4, mail: MAIL.map(x => [x.to, x.subject]) });
  MAIL.length = 0;
  const co = await A4.notifyAssigned(Object.assign({}, item('LI-b1'), { id: 'LEADIN-b1', name: 'Church reroof — Main St', pm: 'Sam Roofer', pmEmail: EM.sam, estimator: '', estimatorEmail: '' }), {});
  /* PMLSA (owner 12/18): the bid's assignment was automation's ("Auto · …") → it stops there, before the second-person rule */
  ok(co.sent === 0 && /set by automation/.test(co.why) && !mailTo(EM.sam).length && !SMS.length, 'the CRM\'s "tell the second person" on an automatic assignment → no "Assigned to you" e-mail, no text for the PM', { co, mail: MAIL.map(x => x.to) });
  const rm = await A4.remind({ leads: [], items: [Object.assign({}, item('LI-b1'), { bidDue: iso(T + 60 * 60e3).slice(0, 16) })], users: USERS });
  ok(!mailTo(EM.sam).length, 'the bid-due reminders skip him too', { rm: rm.list, mail: MAIL.map(x => [x.to, x.subject]) });
  /* his profile: Commercial leads / bid invitations e-mail ON */
  await patch(EM.sam, { mail: { bids: true } });
  MAIL.length = 0; setKv('gc_lead_inbox', [BID('LI-b2', 'Office roof — Elm St')]);
  await A4.notifyNew([item('LI-b2')]);
  /* BEFORE: his profile switch ON → the new-bid e-mail. AFTER (PMTEXTONLY, owner 12/18: every other PM lead or bid notice stays in the CRM): none */
  ok(mailTo(EM.sam).length === 0, 'switch "Commercial leads / bid invitations" e-mail ON in his profile → still CRM only for a PM (PMTEXTONLY)', MAIL.map(x => [x.to, x.subject]));
  ok(NP.roleOf(USERS[1]) === 'pm' && NP.roleOf(USERS[5]) === 'estimator' && NP.roleOf({ role: 'Estimator', title: 'Commercial Estimator' }) === 'estimator' && NP.defaults('pm').mail.bids !== true && NP.defaults('pm').text.newMine === true
    && !NP.defaults('estimator').mail.bids && !NP.defaults('estimator').mail.assigned && !NP.defaults('estimator').mail.newAll && NP.defaults('estimator').text.newMine === true, 'role defaults: PM assigned-to-me only; Estimator (any title) no lead / bid e-mails, the assigned text stays (by role, never by name)');
  /* an estimator assigned a bid in the CRM: the CRM notice (the lead list + the assignment recorded), no e-mail; his e-mail switch ON → it goes */
  MAIL.length = 0; setKv('gc_lead_inbox', [BID('LI-b3', 'Warehouse reroof'), BID('LI-b4', 'Clinic roof')]);
  const ea = await A4.notifyAssigned(Object.assign({}, item('LI-b3'), { id: 'LEADIN-b3', name: 'Warehouse reroof', assignedBy: 'Ann Owner' }), { by: EM.o1 });
  const st4 = getKv('gc_lead_inbox_alerts') || {};
  ok(!mailTo(EM.est).length && Object.keys(st4.assigned || {}).some(k => /LEADIN-b3/.test(k)) && item('LI-b3').estimator === 'Eddie Est', 'estimator assigned a bid → no "Assigned to you" e-mail by default; the assignment stays in his CRM (lead list, recorded once)', { ea, mail: MAIL.map(x => [x.to, x.subject]) });
  await patch(EM.est, { mail: { assigned: true, bids: true }, text: { newMine: false } }, { email: EM.est });   /* (texted → no e-mail too: TEXTFIRST; his text is off here so the e-mail shows) */
  await A4.notifyAssigned(Object.assign({}, item('LI-b4'), { id: 'LEADIN-b4', name: 'Clinic roof', assignedBy: 'Ann Owner' }), { by: EM.o1 });
  await A4.notifyNew([Object.assign({}, item('LI-b4'), { id: 'LI-b5' })]);
  ok(mailTo(EM.est).some(x => /Assigned to you/.test(x.subject)) && !mailTo(EM.est).some(x => /New lead/i.test(x.subject)), 'his profile e-mail switches ON → the "Assigned to you" e-mail (an admin\'s assignment) goes; the new-bid e-mail stays in the CRM (PMTEXTONLY)', MAIL.map(x => [x.to, x.subject]));

  console.log('5. profile switches change who gets lead texts');
  world(); T = TUE10;
  setKv('gc_lead_inbox', [WEB('LI-r1', 1)]);
  /* TEXTRULES 1 (owner 12/11): an Owner is texted a website lead only when it is assigned to him → nobody on it: 🔔 only */
  await SA.leads([{ id: 'LI-r0', key: 'LEADIN-r0', title: 'Website lead', source: 'Website', websiteLead: true, contact: { name: 'Cus Tomer0', phone: CUST[0] } }], { 'LI-r0': WEB('LI-r0', 0) }, () => false);
  ok(!SMS.length && [EM.o1, EM.o2].every(e => (getKv('gc_staff_bell') || []).some(b => b.to === e && /Cus Tomer0/.test(b.title))), 'a website lead nobody has → no text, a 🔔 to each owner', { SMS, b: getKv('gc_staff_bell') });
  const OWN = { assigneeEmail: EM.o1, coEmails: [EM.o2] };   /* both owners are on the leads below */
  await SA.leads([{ ...OWN, id: 'LI-r1', key: 'LEADIN-r1', title: 'Website lead', source: 'Website', websiteLead: true, contact: { name: 'Cus Tomer1', phone: CUST[1] } }], { 'LI-r1': item('LI-r1') }, () => false);
  ok(toPh(O1).length && toPh(O2).length && !toPh(OFF).length && !toPh(PAT).length, 'a website lead both owners are on → the owners\' cells only', SMS.map(x => [x.To, x.Body.slice(0, 40)]));
  await patch(EM.off, { text: { resi: true }, on: true });
  await patch(EM.o2, { text: { resi: false } }, { email: EM.o2, admin: true });
  SMS.length = 0; T += 5 * 60e3; setKv('gc_lead_inbox', [WEB('LI-r2', 2)]);
  await SA.leads([{ ...OWN, id: 'LI-r2', key: 'LEADIN-r2', title: 'Website lead', source: 'Website', websiteLead: true, contact: { name: 'Cus Tomer2', phone: CUST[2] } }], { 'LI-r2': item('LI-r2') }, () => false);
  ok(toPh(OFF).length === 1 && toPh(O1).length === 1 && !toPh(O2).length, 'office ✓ Residential → she gets it; Owner 2 ✗ Residential → he does not', SMS.map(x => [x.To, x.Body.slice(0, 40)]));
  SMS.length = 0; T += 5 * 60e3;
  /* TEXTDIET (owner 12/16: texts only for urgent things): BEFORE the owners were texted "PRIME BID …"; AFTER it is their 🔔 */
  const pbBell = rx => (getKv('gc_staff_bell') || []).filter(b => rx.test(b.title)).map(b => b.to).sort().join();
  await SA.leads([{ ...OWN, id: 'LI-pb', key: 'LI-pb', title: 'Generator — Animal Shelter', source: 'City of Bartlett', type: 'Government', leadKind: 'Government', owner: 'City of Bartlett', bidRole: 'prime', bidDue: '2026-12-10T14:00', contact: {} }], { 'LI-pb': { id: 'LI-pb', bidRole: 'prime', source: 'City of Bartlett', origin: 'watch', type: 'Government' } }, () => false);
  ok(!SMS.length && pbBell(/PRIME BID.*Animal Shelter/) === [EM.o1, EM.o2].join(), 'a prime bid invitation → no text; a 🔔 to the owners (LEADWATCH + TEXTDIET), not the estimator or the PM', SMS.map(x => [x.To, x.Body.slice(0, 40)]));
  await patch(EM.est, { text: { bids: true } }, { email: EM.est });
  SMS.length = 0; T += 5 * 60e3;
  await SA.leads([{ ...OWN, id: 'LI-pb2', key: 'LI-pb2', title: 'Fire station roof', source: 'City of Bartlett', type: 'Government', leadKind: 'Government', owner: 'City of Bartlett', bidRole: 'prime', bidDue: '2026-12-11T14:00', contact: {} }], { 'LI-pb2': { id: 'LI-pb2', bidRole: 'prime', source: 'City of Bartlett', origin: 'watch', type: 'Government' } }, () => false);
  /* MYSCOPE (owner 12/8: "Estimator shouldn't get messages for other people's jobs … only his jobs he's bidding on"): a switch no longer
     adds a company-wide bid he is not on — the Owners assign it; once it is his, the bid's own texts reach him */
  ok(!SMS.length && pbBell(/PRIME BID.*Fire station/) === [EM.o1, EM.o2].join(), 'the estimator turns on "Commercial leads / bid invitations" text → still nothing for a bid he is not on (MYSCOPE); the owners have the 🔔', SMS.map(x => [x.To, x.Body.slice(0, 40)]));

  console.log('6. approvals routing: today\'s rule by default; the profile moves a queue');
  world(); T = TUE10;
  const Q = [{ id: 'q1', status: 'waiting', step: 'admin', kind: 'price_change', title: 'Price change on a job', createdAt: iso(T) },
    { id: 'q4', status: 'waiting', step: 'admin', kind: 'change_order', title: 'Change order on a job', createdAt: iso(T) },   /* OWNRULES (owner 12/9): a change order is the PM's, else the office's — never an Owner's */
    { id: 'q2', status: 'waiting', step: 'admin', kind: 'thank_you', title: 'Thank-you text', createdAt: iso(T) },
    { id: 'q3', status: 'waiting', step: 'pm', kind: 'weekly_update_x', pmEmail: EM.pat, title: 'Weekly update', createdAt: iso(T) }];
  setKv('gc_approval_queue', Q);
  setKv('gc_sub_approvals', [{ id: 'si1', status: 'pending_pm', amt: 1200, sub: 'Sub Co', pmName: 'Pat Miller', createdAt: T }]);
  setKv('payrollRuns', [{ id: 'pr1', status: 'pending', payDate: '2026-12-04', lines: [{ status: 'ok' }], totals: { net: 1000 } }]);
  const has = (box, e, key) => (box[e] || []).some(x => x.key === key);
  let c0 = await DG.collect(T), b = c0.box;
  const today = { q1: [EM.o1, EM.o2], q2: [EM.o1, EM.o2, EM.off], q4: [EM.off], q3: [EM.pat], si1: [EM.pat], pr1: [EM.o1, EM.o2] };
  const keyOf = { q1: 'ap2:q1', q2: 'ap2:q2', q4: 'ap2:q4', q3: 'ap2:q3', si1: 'sub:si1', pr1: 'pay:pr1' };
  const who = k => Object.keys(b).filter(e => has(b, e, keyOf[k])).sort();
  ok(Object.keys(today).every(k => JSON.stringify(who(k)) === JSON.stringify(today[k].slice().sort())), 'no duties chosen → exactly today\'s rule (admin step → admins; change order → the office, never an Owner; customer text → office + admins; PM step + sub invoice → the job\'s PM; payroll → admins)', Object.keys(today).map(k => [k, who(k)]));
  await patch(EM.off, { appr: { admin: true } });
  await patch(EM.pat, { appr: { pm: false } });
  await patch(EM.o2, { appr: { payroll: false } });
  c0 = await DG.collect(T); b = c0.box;
  ok(has(b, EM.off, 'ap2:q1'), 'office ✓ "Admin-step approvals" → the price change waits on her too', who('q1'));
  ok(!has(b, EM.pat, 'ap2:q3') && has(b, EM.o1, 'ap2:q3') && !has(b, EM.pat, 'sub:si1') && has(b, EM.off, 'sub:si1'), 'Pat ✗ "PM step" → his PM-step items go to the admins, his job costs to the office (as with no PM)', [who('q3'), who('si1')]);
  ok(!has(b, EM.o2, 'pay:pr1') && has(b, EM.o1, 'pay:pr1'), 'Owner 2 ✗ "Payroll runs" → only Owner 1', who('pr1'));
  const pv = await SA.personView(EM.off);
  ok(pv && pv.duties.admin === true && pv.duties.cust === true && pv.duties.payroll === false && pv.role === 'office', 'the profile shows her duties (✓ chosen + today\'s defaults)', pv && pv.duties);

  console.log('7. one row at a time (SYNC rules)');
  world(); T = TUE10;
  await patch(EM.pat, { mail: { bids: true } }, { email: EM.pat });
  const fe = getKv('gc_sms_alerts').people[EM.pat]._fe;
  /* the 📱 card from an older copy sends Pat's row (stamped before his save) */
  await SA.save({ people: { [EM.pat]: { on: false, newMine: false, _fe: iso(T - 10 * 60e3) }, [EM.est]: { on: true, newMine: true, bids: true, _fe: iso(T) } } }, EM.o1);
  const sv = getKv('gc_sms_alerts').people;
  ok(sv[EM.pat]._fe === fe && sv[EM.pat].mail && sv[EM.pat].mail.bids === true, 'an older copy of the card never overwrites Pat\'s newer profile save', sv[EM.pat]);
  ok(sv[EM.est] && sv[EM.est].on === true, 'the card\'s own changed row is saved', sv[EM.est]);
  await SA.save({ people: { [EM.est]: { cust: 'mine', _fe: iso(T + 60e3) } } }, EM.o1);
  const sv2 = getKv('gc_sms_alerts').people;
  ok(sv2[EM.pat] && sv2[EM.pat].mail && sv2[EM.pat].mail.bids === true && sv2[EM.est].cust === 'mine' && sv2[EM.est].bids === true, 'a card save with one row keeps every other row and the fields it did not send', sv2[EM.est]);

  console.log('9. Google LSA lead texts: the number to tap + the recording / Google LSA link, ≤ 3 SMS segments');
  /* BEFORE→AFTER: ≤ 300 characters → LEADINFO (_lib/leadinfo.js MAX): a lead text may run to 3 SMS segments */
  const LI_MAX = require(path.join(SRC, '_lib/leadinfo.js')).MAX;
  world(); T = TUE10;
  const REC = 'RE' + 'a'.repeat(32), LONG = 'My roof is leaking over the kitchen and the den, water is coming through the ceiling light, we had hail last week and the shingles are missing on the back side, please call me as soon as you can today';
  setKv('gc_lead_inbox', [LSA('LI-c1', { assigneeEmail: EM.o1, leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaJob: 'Roofing', callRecs: [{ rsid: REC, kind: 'call' }], callTranscript: { summary: 'Caller has a roof leak after hail and wants an inspection this week; asked about insurance and how soon someone can come out.' }, said: { message: LONG } } }),
    LSA('LI-c2', { assigneeEmail: EM.o1, contact: { name: 'Google LSA caller' }, leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaLink: 'https://ads.google.com/localservices/lead/1234567890?cid=42', said: { message: LONG } } })]);
  for (const id of ['LI-c1', 'LI-c2']) await SA.leads([{ id, key: id, title: 'Google LSA call', source: 'Google LSA', contact: item(id).contact }], { [id]: item(id) }, () => false);
  const lt1 = toPh(O1).find(x => x.Body.indexOf(SA._lsaCode('LI-c1')) > 0), lt2 = toPh(O1).find(x => x.Body.indexOf(SA._lsaCode('LI-c2')) > 0);
  ok(lt1 && /\(901\) 555-7001/.test(lt1.Body) && /▶ crm\.grayco-cs\.com\/#leads&lead=LI-c1&rec=1/.test(lt1.Body) && !/twilio/i.test(lt1.Body) && lt1.Body.length <= LI_MAX, 'the owners\' LSA text: "(901) 555-7001" (tap to call) + our recording on the CRM lead page (never a Twilio URL), ≤ 300', lt1 && [lt1.Body.length, lt1.Body]);
  ok(lt1 && lt1.Body.indexOf(SA._lsaCode('LI-c1')) > 0 && /Reply GOOD/.test(lt1.Body), 'the code and the GOOD / BAD hint stay (the excerpt is what gets shortened)', lt1 && lt1.Body);
  ok(lt2 && /no number yet — open lead/.test(lt2.Body) && /▶ Google LSA: https:\/\/ads\.google\.com\/localservices\/lead\/1234567890/.test(lt2.Body) && lt2.Body.length <= LI_MAX, 'no number → "no number yet — open lead" + the lead\'s Google LSA page, ≤ 300', lt2 && [lt2.Body.length, lt2.Body]);
  SMS.length = 0;
  /* OWNWEEK (owner 12/9: "LSA reminders → in-CRM only"): the 5 PM "not marked yet" reminder was a text to the Owners (number + recording
     link); it is now the office's "⭐ Mark Google call" To-Do (LSAUNM_<lead>) with the number and the CRM lead link — no text */
  const un = await SA.lsaUnmarkedText(item('LI-c1')); const ut = (getKv('gc_office_tasks') || []).find(x => x.id === 'LSAUNM_LI-c1') || {};
  ok(!SMS.length && un.crmOnly && /\(901\) 555-7001/.test(ut.label || '') && /#leads&lead=\w/.test(ut.note || ''), 'the 5 PM "not marked yet" reminder: no text — the office To-Do with the number + the CRM lead link', [un, ut]);
  SMS.length = 0;
  /* PMTEXTONLY (owner 12/18 "assigned you lead with phone number and link to lsa"): BEFORE "Google LSA lead <code> for you … no number yet
     … ▶ recording"; AFTER "GrayCo: <first> assigned you a lead: <name>[ · <phone>] · CRM: <link>[ · LSA: <Google link>]". The leads carry
     Ann's assignment record (what her assignment stamps), the only way a PM gets a lead text */
  setKv('gc_lead_inbox', (getKv('gc_lead_inbox') || []).map(x => Object.assign({}, x, { pm: 'Pat Miller', pmEmail: EM.pat, assignedBy: 'Ann Owner' })));
  await SA.pmAssignText({ name: 'Pat Miller', email: EM.pat }, { leadId: 'LI-c2', by: 'Ann Owner', notes: LONG });
  const pb = (toPh(PAT)[0] || {}).Body || '';
  ok(/^GrayCo: Ann assigned you a lead: New caller · no phone number yet · CRM: https:\/\/crm\.grayco-cs\.com\/#leads&lead=LEADIN-c2 · LSA: https:\/\/ads\.google\.com\/localservices\/lead\/1234567890/.test(pb) && pb.length <= 300, 'the PM\'s Google LSA lead text, no number yet: the CRM link + the Google LSA link, ≤ 300', [pb.length, pb]);
  await SA.pmAssignText({ name: 'Pat Miller', email: EM.pat }, { leadId: 'LI-c1', by: 'Ann Owner', notes: LONG });
  const pb1 = (toPh(PAT).find(x => /LEADIN-c1/.test(x.Body)) || {}).Body || '';
  ok(/^GrayCo: Ann assigned you a lead: .* · \(901\) 555-7001 · CRM: https:\/\/crm\.grayco-cs\.com\/#leads&lead=LEADIN-c1/.test(pb1) && !/twilio/i.test(pb1) && pb1.length <= 300, 'with a number: the number + the CRM link (the recording is on the CRM lead), ≤ 300', [pb1.length, pb1]);

  console.log('8. 📨 Send welcome text');
  world(); T = TUE10;
  let w = await SA.welcome(EM.pat, EM.o1);
  /* WELCOMEPROFILE (owner 12/10): + "Finish your profile (2 min): <his own signed link>." while the 👋 New-hire profile link switch is on */
  const wb = (toPh(PAT)[0] || {}).Body || '', wm = /^GrayCo: Welcome to GrayCo texts, Pat! You'll get your lead and job alerts here\. Finish your profile \(2 min\): (https:\/\/crm\.grayco-cs\.com\/hire-profile\.html#t=[\w.-]+)\. Reply STOP to turn them off\.$/.exec(wb);
  ok(w.ok && w.to === '(901) 555-2003' && toPh(PAT).length === 1 && wm && wm[1] === w.link, 'one text with the exact wording (+ his profile link) to his cell', { w, sms: SMS });
  ok(toPh(PAT)[0].From === '+19015550099', 'from the GrayCo staff-alerts number', toPh(PAT)[0].From);
  ok((getKv('gc_text_log') || []).some(x => x.type === 'welcome' && /Welcome to GrayCo texts/.test(x.text)), 'logged in the text log', getKv('gc_text_log'));
  w = await SA.welcome(EM.sam, EM.o1);
  ok(!w.ok && /no cell number/.test(w.why), 'no cell → not sent, says why', w);
  const MC = require(path.join(SRC, 'missed-call.js'))._test; await MC.stateCas(x => { x.optout = Object.assign({}, x.optout || {}, { [OFF]: new Date(T).toISOString() }); return true; });
  w = await SA.welcome(EM.off, EM.o1);
  ok(!w.ok && /texted STOP/.test(w.why) && !toPh(OFF).length, 'a phone that texted STOP → not sent', w);
  /* data-entry mode ON: staff texts go (tag 'staff'); a customer text does not */
  setKv('gc_automation_pause', { on: true, by: EM.o1, at: iso(T) });
  require(path.join(SRC, '_lib/pause.js')).install(); await require(path.join(SRC, '_lib/pause.js')).isPaused({ fresh: true });
  SMS.length = 0;
  w = await SA.welcome(EM.est, EM.o1);
  ok(w.ok && toPh(EST).length === 1, 'data-entry mode on → the admin-pressed staff welcome text still goes (staff texts pass, as every staff alert)', w);
  const cr = await require(path.join(SRC, '_lib/custquiet.js')).run('customer', () => MC.sendSms(CUST[3], 'hello customer'));
  ok(!toPh(CUST[3]).length, '…while a customer text is still held back by data-entry mode', cr);
  ok(ALL.length > 10 && ALL.every(x => [O1, O2, PAT, OFF, EST, '9015552006'].some(p => String(x.To).endsWith(p))), 'nothing ever went to a customer in this whole test', ALL.filter(x => ![O1, O2, PAT, OFF, EST, '9015552006'].some(p => String(x.To).endsWith(p))));

  console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
