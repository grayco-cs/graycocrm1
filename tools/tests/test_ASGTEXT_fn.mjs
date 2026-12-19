// test_ASGTEXT_fn.mjs [worktree] — patch ASGTEXT (owner 12/8: "When I assign leads to people the PM should get a text for new lead —
// did [the assignee] get this text?"). Node only; everything mocked (Supabase REST: an in-memory gc_kv + gc_staff + sign-in; Twilio /
// Resend: recorded, never sent). Made-up people, numbers and leads; roles only.
//   A. a held commercial plan-room bid lead an Owner assigns to another Owner-tier person (the CRM writes the ESTIMATOR, pm empty, the
//      e-mail of the suggested estimator left behind) → bid-inbox ?notify=1 { manual: true }: the Lead Inbox hold is "released by
//      assignment" (who / when), ONE text to the person named (not the suggested estimator), on the lead's text log; again / the
//      page's old report / a second computer → no second text
//   B. quiet hours: assigned at 7 PM to an employee → held, logged "held", sent at 7 AM (and logged on the lead); to an Owner → now
//   C. reassign → the new person is texted; a re-import re-stamping assignedAt for the same person → nothing; back to the first → texted
//   D. the person's own ✗ "Assigned to me" is respected; an automatic assignment keeps the old rule (no text for an Owner)
//   BEFORE→AFTER: an Owner-tier assignee now gets ONE 🔔, not a text (STAFFTEXT 12/16: a_assigned is bell only unless it is a customer to
//   call); a PM / APM / estimator gets the PMTEXTONLY assignment text "GrayCo: <first> assigned you a lead: …" (owner 12/18)
// Usage: node tools/tests/test_ASGTEXT_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-asgtext', TWILIO_FROM: '+19015550000', TWILIO_FROM_ALERTS: '+19015550099', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'SMS_ALERTS_OFF', 'SPEED_TO_LEAD_OFF', 'BID_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY', 'APPR_PING_OFF'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1400) : '')); } }

const KV = new Map(), SMS = [], MAIL = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pat: 'pat@grayco-cs.com', off: 'olive@grayco-cs.com', est: 'eddie@grayco-cs.com' };
const STAFF = { [EM.o1]: ['admin', 'Ann Owner'], [EM.o2]: ['admin', 'Ben Owner'], [EM.off]: ['office', 'Olive Office'], [EM.pat]: ['Project Manager', 'Pat Miller'], [EM.est]: ['Estimator', 'Eddie Est'] };
const TOKENS = { 'tok-o1': EM.o1, 'tok-off': EM.off };
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/auth/v1/user') { const t = String((init.headers || {}).Authorization || '').replace(/^Bearer\s+/, ''); return TOKENS[t] ? J(200, { email: TOKENS[t] }) : J(401, {}); }
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') { const want = (u.searchParams.get('email') || '').replace(/^eq\./, ''); const row = x => ({ email: x, role: STAFF[x][0], active: true, name: STAFF[x][1] }); return J(200, Object.keys(STAFF).filter(x => !want || x === want).map(row)); }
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
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body)); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
const AUTO = require(path.join(SRC, '_lib/automations.js'));
const AUTO_ON = Object.assign(AUTO.defaults(), { staff_text_alerts: true, lead_good_text: false, lead_qualify_text: false });
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const BI = require(path.join(SRC, 'bid-inbox.js'));
let T = Date.now(); const clock = () => T;
SA._D.now = clock; BI._now = clock;
try { require(path.join(SRC, '_lib/staffquiet.js')).D.now = clock; } catch (e) {}

const O1 = '9015552001', O2 = '9015552002', PAT = '9015552003', OFF = '9015552004', EST = '9015552005';
const USERS = [
  { id: 'u-ann', name: 'Ann Owner', email: EM.o1, role: 'Admin', cell: O1, active: true, title: 'Owner 1', createdAt: '2019-01-01T12:00:00Z' },
  { id: 'u-ben', name: 'Ben Owner', email: EM.o2, role: 'Admin', cell: O2, active: true, title: 'Owner 2', createdAt: '2020-06-01T12:00:00Z' },
  { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', cell: PAT, active: true },
  { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', cell: OFF, active: true },
  { id: 'u-est', name: 'Eddie Est', email: EM.est, role: 'Estimator', title: 'Senior Estimator', cell: EST, active: true }];
function world(){ KV.clear(); SMS.length = 0; MAIL.length = 0; setKv('users', USERS); setKv('leads', []); setKv('gc_office_tasks', []); setKv('gc_lead_inbox', []); setKv('projects', []); }
const iso = ms => new Date(ms).toISOString();
const CT = (d, hm) => Date.parse('2026-12-' + d + 'T' + hm + ':00-06:00');   /* Central (UTC−6 in December) */
const toPh = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const item = id => (getKv('gc_lead_inbox') || []).find(x => x.id === id);
const tlog = () => (getKv('gc_text_log') || []);
const notify = async (lead, tok, manual) => { const r = await BI.handler({ httpMethod: 'POST', queryStringParameters: { notify: '1' }, headers: { authorization: 'Bearer ' + (tok || 'tok-o1'), origin: 'https://crm.grayco-cs.com' }, body: JSON.stringify({ lead, manual: manual !== false }) }); let b = {}; try { b = JSON.parse(r.body || '{}'); } catch (e) {} return Object.assign({ status: r.statusCode }, b); };
const HOLD = at => ({ k: 'bid', field: 'estimator', label: 'Senior Estimator', name: 'Eddie Est', email: EM.est, state: 'held', at: iso(at), until: '2026-12-08T23:00:00.000Z' });
const BID = (id, o) => Object.assign({ id, title: 'Clinic interior reno — plan room', source: 'MR plan room', type: 'Commercial Reno', leadKind: 'Commercial', city: 'Bartlett', state: 'TN', bidDue: '2026-12-18 14:00', status: 'imported', receivedAt: iso(T) }, o || {});

(async () => {
  console.log('A. a held bid lead an Owner assigns to another Owner-tier person');
  world(); T = CT('08', '06:17');
  setKv('gc_lead_inbox', [BID('LI-b1', { hold: HOLD(T) })]);
  T = CT('08', '13:36');
  /* what the CRM's Leads table wrote: estimator = the person picked, pm empty, the suggested estimator's e-mail still on it */
  const lead = Object.assign({}, item('LI-b1'), { id: 'LEADIN-b1', inboxId: 'LI-b1', name: 'Clinic interior reno', stage: 'New Lead', estimator: 'Ben Owner', estimatorEmail: EM.est, pm: '', assignedBy: 'Ann Owner', assignedAt: iso(T), hold: HOLD(CT('08', '06:17')) });
  let r = await notify(lead);
  ok(r.status === 200 && r.ok, 'bid-inbox ?notify=1 { manual: true } answers ok', r);
  /* BEFORE→AFTER (STAFFTEXT 12/16, stafftext.js a_assigned "Bell only; a customer lead to call still texts"): an Owner-tier assignee of a
     bid with no customer number got a text → ONE 🔔 with the same words, no text (PMTEXTONLY's assignment text is for PM / APM /
     estimator roles; the Owners keep the 12/16 rule) */
  const bellsTo = e => (getKv('gc_staff_bell') || []).filter(b => b && b.to === e && b.kind === 'a_assigned');
  ok(!toPh(O2).length && bellsTo(EM.o2).length === 1 && /^GrayCo: new lead assigned to you — Clinic interior reno, Bartlett — bid due .+ — open: crm\.grayco-cs\.com\/#leads&lead=LEADIN-b1$/.test(bellsTo(EM.o2)[0].title), 'ONE 🔔 to the Owner-tier assignee (no text): "GrayCo: new lead assigned to you — <title, city> — bid due … — open: <link>"', { sms: toPh(O2).map(x => x.Body), bell: bellsTo(EM.o2) });
  ok(!toPh(EST).length, 'not to the suggested estimator whose e-mail was left on the lead', toPh(EST).map(x => x.Body));
  ok(!toPh(O1).length, 'not to the Owner who assigned it', toPh(O1).map(x => x.Body));
  const h = item('LI-b1').hold;
  ok(h.state === 'released by assignment' && h.to === 'Ben Owner' && h.doneBy === 'Ann Owner' && h.doneAt && item('LI-b1').estimator === 'Ben Owner', 'the Lead Inbox hold is released by the assignment (to, who, when) and the item carries the assignee', item('LI-b1'));
  ok(!tlog().some(x => x.leadId === 'LEADIN-b1' && x.dir === 'out' && x.email === EM.o2), 'the lead\'s activity does not claim a text that was not sent (🔔 only)', tlog());
  r = await notify(lead);
  ok(!toPh(O2).length && bellsTo(EM.o2).length === 1, 'the same assignment reported again (a re-render) → no second 🔔, no text', r);
  r = await notify(lead, 'tok-o1', false);
  ok(!toPh(O2).length && bellsTo(EM.o2).length === 1, '…nor the page\'s older report without manual (the LA badge), nor the 10-minute sweep', r);
  r = await notify(Object.assign({}, lead, { assignedAt: iso(T + 60e3) }), 'tok-off');
  ok(!toPh(O2).length && bellsTo(EM.o2).length === 1, 'a second computer / a re-import re-stamping assignedAt for the same person → nothing', r);

  console.log('B. quiet hours');
  world(); T = CT('08', '19:00');
  setKv('gc_lead_inbox', [BID('LI-q1')]);
  const q1 = Object.assign({}, item('LI-q1'), { id: 'LEADIN-q1', inboxId: 'LI-q1', name: 'Church reroof', estimator: 'Pat Miller', estimatorEmail: EM.pat, assignedBy: 'Ann Owner', assignedAt: iso(T) });
  r = await notify(q1);
  ok(!toPh(PAT).length, 'assigned to an employee at 7 PM → no text now (employees quiet from 6 PM)', r);
  ok(tlog().some(x => x.leadId === 'LEADIN-q1' && x.held === true && x.type === 'assigned'), 'the lead says "⏳ text held until 7 AM (quiet hours)"', tlog());
  T = CT('08', '23:00'); await SA.flushHeld();
  ok(!toPh(PAT).length, 'still held at 11 PM');
  T = CT('09', '07:00'); await SA.flushHeld();
  /* BEFORE→AFTER (PMTEXTONLY, owner 12/18): "new lead assigned to you — Church reroof" → "GrayCo: Ann assigned you a lead: Church reroof · …" */
  ok(toPh(PAT).length === 1 && /^GrayCo: Ann assigned you a lead: Church reroof · /.test(toPh(PAT)[0].Body) && !/GrayCo: GrayCo/.test(toPh(PAT)[0].Body), 'sent at 7:00 AM as itself', toPh(PAT).map(x => x.Body));
  ok(tlog().some(x => x.leadId === 'LEADIN-q1' && !x.held && x.type === 'assigned' && x.overnight), 'the 7 AM send is on the lead\'s activity too', tlog().filter(x => x.leadId === 'LEADIN-q1'));
  T = CT('09', '07:30'); r = await notify(q1);
  ok(toPh(PAT).length === 1, 'reported again in the morning → still one text', r);
  world(); T = CT('08', '19:00');
  setKv('gc_lead_inbox', [BID('LI-q2')]);
  r = await notify(Object.assign({}, item('LI-q2'), { id: 'LEADIN-q2', inboxId: 'LI-q2', name: 'School gym roof', estimator: 'Ann Owner', estimatorEmail: EM.o1, assignedBy: 'Olive Office', assignedAt: iso(T) }), 'tok-off');
  ok(!toPh(O1).length && bellsTo(EM.o1).length === 1 && /School gym roof/.test(bellsTo(EM.o1)[0].title), 'assigned to an Owner at 7 PM → the 🔔 now (BEFORE→AFTER STAFFTEXT 12/16: was a text, Owners quiet from 9 PM)', { sms: toPh(O1).map(x => x.Body), bell: bellsTo(EM.o1) });

  console.log('C. reassign');
  world(); T = CT('08', '10:00');
  setKv('gc_lead_inbox', [BID('LI-r1')]);
  const base = Object.assign({}, item('LI-r1'), { id: 'LEADIN-r1', inboxId: 'LI-r1', name: 'Warehouse roof', assignedBy: 'Ann Owner' });
  await notify(Object.assign({}, base, { estimator: 'Pat Miller', estimatorEmail: EM.pat, assignedAt: iso(T) }));
  ok(toPh(PAT).length === 1, 'first: Pat texted');
  T += 20 * 60e3;
  await notify(Object.assign({}, base, { estimator: 'Ben Owner', estimatorEmail: EM.pat, assignedAt: iso(T) }));
  ok(bellsTo(EM.o2).length === 1 && !toPh(O2).length && toPh(PAT).length === 1, 'reassigned to an Owner → the new person gets the 🔔 (STAFFTEXT 12/16), not Pat again', { sms: SMS.map(x => [x.To, x.Body]), bell: bellsTo(EM.o2) });
  T += 60e3;
  await notify(Object.assign({}, base, { estimator: 'Ben Owner', estimatorEmail: EM.o2, assignedAt: iso(T) }));
  ok(bellsTo(EM.o2).length === 1 && !toPh(O2).length, 'a re-import re-stamping the same person → nothing new');
  T += 20 * 60e3;
  await notify(Object.assign({}, base, { estimator: 'Pat Miller', estimatorEmail: EM.pat, assignedAt: iso(T) }));
  ok(toPh(PAT).length === 2, 'given back to Pat → Pat is texted again (a new assignment)', toPh(PAT).map(x => x.Body));

  console.log('D. a person\'s own ✗, and the automatic paths');
  world(); T = CT('08', '11:00');
  await SA.savePerson(EM.o2, { text: { newMine: false } }, { email: EM.o2 });
  setKv('gc_lead_inbox', [BID('LI-d1'), BID('LI-d2')]);
  await notify(Object.assign({}, item('LI-d1'), { id: 'LEADIN-d1', inboxId: 'LI-d1', name: 'Bank remodel', estimator: 'Ben Owner', estimatorEmail: EM.o2, assignedBy: 'Ann Owner', assignedAt: iso(T) }));
  ok(!toPh(O2).length, 'the assignee\'s own ✗ "New leads assigned to me" is respected', toPh(O2).map(x => x.Body));
  world(); T = CT('08', '11:00');
  setKv('gc_lead_inbox', [BID('LI-d2')]);
  await notify(Object.assign({}, item('LI-d2'), { id: 'LEADIN-d2', inboxId: 'LI-d2', name: 'Fire station roof', estimator: 'Ann Owner', estimatorEmail: EM.o1, assignedBy: 'Auto · Senior Estimator', assignedAt: iso(T) }), 'tok-off');
  ok(!toPh(O1).length, 'an automatic assignment (assignedBy "Auto · …") keeps the old rule — not a person\'s assignment', toPh(O1).map(x => x.Body));
  ok(SMS.every(x => [O1, O2, PAT, OFF, EST].some(p => String(x.To).endsWith(p))), 'nothing ever went to a customer');

  console.log('E. bids never go to a PM by themselves (owner 12/8); the roofing manager is a suggestion');
  const LR = require(path.join(SRC, '_lib/lead-roles.js'));
  world(); T = CT('08', '13:31');
  setKv('gc_team_settings', { leadRoles: { roofingMgr: { email: EM.pat, name: 'Pat Miller' } } });
  setKv('gc_lead_inbox', [BID('LI-e1', { title: 'Office building reroof — plan room', type: 'Commercial', leadKind: 'Commercial', status: 'new' }), BID('LI-e2', { title: 'Clinic interior reno — plan room', status: 'new' })]);
  const re = await BI._lib.routeLead('LI-e1'), rn = await BI._lib.routeLead('LI-e2');
  const e1 = item('LI-e1'), e2 = item('LI-e2');
  ok(e1 && !e1.pm && !(e1.coAssignees || []).length && ((e1.hold && e1.hold.field === 'estimator' && e1.hold.email === EM.est) || e1.estimatorEmail === EM.est), 'a commercial ROOFING bid: routed to the estimator only — no Senior Roofing PM added automatically', { e1, re });
  ok(e2 && !e2.pm && !(e2.coAssignees || []).length && ((e2.hold && e2.hold.field === 'estimator') || e2.estimator), 'a non-roofing bid: the estimator only', { e2, rn });
  ok(LR.coRole(e1, 'bid') === '' && LR.coSuggest(e1, 'bid') === 'roofing' && LR.coSuggest(e2, 'bid') === '' && LR.coSuggest({ type: 'Residential', title: 'roof' }, 'roofing') === '', 'coRole is never automatic; coSuggest names the roofing manager for a roofing bid only', [LR.coRole(e1, 'bid'), LR.coSuggest(e1, 'bid')]);
  ok(!SMS.length, 'nobody texted by the routing (the PM is not told until a person sends it)', SMS.map(x => [x.To, x.Body]));
  /* the Owner taps "➕ Send to roofing manager": the CRM adds him as the second person (by them) and reports it with manual */
  T = CT('08', '13:40');
  const co = { name: 'Pat Miller', email: EM.pat, role: 'roofing', label: 'Senior Roofing PM', at: iso(T), by: 'Ann Owner' };
  const e1l = Object.assign({}, e1, { id: 'LEADIN-e1', inboxId: 'LI-e1', name: 'Office building reroof', estimator: 'Eddie Est', estimatorEmail: EM.est, coAssignees: [co] });
  r = await notify(Object.assign({}, e1l, { pm: 'Pat Miller', pmEmail: EM.pat, estimator: '', estimatorEmail: '', assignedAt: co.at, assignedBy: 'Ann Owner' }));
  /* BEFORE→AFTER (PMTEXTONLY): "(you are the second person on it)" wording → the one assignment text format */
  ok(toPh(PAT).length === 1 && /^GrayCo: Ann assigned you a lead: Office building reroof · /.test(toPh(PAT)[0].Body), 'sent via the suggestion → the roofing manager is texted (as the second person)', toPh(PAT).map(x => x.Body));
  r = await notify(Object.assign({}, e1l, { assignedAt: iso(T), assignedBy: 'Ann Owner' }));
  ok(!toPh(EST).length || toPh(EST).length === 1, 'the estimator\'s own record is separate from the second person\'s', toPh(EST).map(x => x.Body));
  r = await notify(Object.assign({}, e1l, { pm: 'Pat Miller', pmEmail: EM.pat, estimator: '', estimatorEmail: '', assignedAt: co.at, assignedBy: 'Ann Owner' }));
  ok(toPh(PAT).length === 1, 'reported again → no second text to him');

  console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
