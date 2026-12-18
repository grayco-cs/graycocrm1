// test_ASSIGNTEXT.mjs [worktree] — patch ASSIGNTEXT (owner 12/11: "if I move someone to estimator or PM in the bid portal and make a change
// it should send them the text for new lead"). Offline: the REAL bid-hub.js / subportal.js on qaa_world's in-memory Supabase, the real
// smsalert (asgLine, staffDirect, flushHeld) / staffquiet / jobassign; Twilio answered here (recorded, never sent). Made-up people and jobs.
//   A. the bid site's ✎ Edit Job: the PM moved to another person → that person gets the CRM's new-lead text ("You're the PM", job, bid due,
//      the job's link); 🗂 Activity "📱 Texted <name> — new lead (PM)"; job.assignTexted; the old "you are the Project Manager" text is gone
//   B. re-saved / moved away and back → no second text (once per person per job per role)
//   C. the Owner makes himself the estimator → nothing
//   D. 6:30 PM, an employee made the estimator through the CRM (bid-hub details) → held, sent at 7 AM by flushHeld
//   E. an Assistant PM who is only a GrayCo bid-site admin (not on the staff list) → texted by the bid-site profile phone
//   F. a staff person with no phone → no text, "No phone on file for <name> — text not sent" + a 🔔 notice to the admins
//   G. a sub's e-mail in the contacts → nothing; every text went to a staff cell
// Usage: node tools/tests/test_ASSIGNTEXT.mjs [worktree]
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ok   ' : '  FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 1500) : '')); };
W.install();
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-asgt', TWILIO_FROM: '+19015550000', TWILIO_FROM_ALERTS: '+19015550099', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'SMS_ALERTS_OFF'].forEach(k => delete process.env[k]);
const SMS = [];
const base = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = new URL(String(url));
  if (u.host === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(init && init.body))); return { ok: true, status: 201, headers: { get: () => 'application/json' }, json: async () => ({ sid: 'SM' + SMS.length }), text: async () => '{}' }; }
  return base(url, init); };
const F = W.fns(BUILD), SPH = F.sp._hub;
const AUTO = require(path.join(FN, '_lib/automations.js'));
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? Object.assign(AUTO.defaults(), { staff_text_alerts: true }) : null, put: async () => true });
const SA = require(path.join(FN, '_lib/smsalert.js')), SQ = require(path.join(FN, '_lib/staffquiet.js')), JA = require(path.join(FN, '_lib/jobassign.js'));
/* TEXTDIET (owner 12/16): a bid-portal job assignment defaults to 🔔 now (tools/tests/test_TEXTDIET_fn.mjs); this test is about the
   assignment text itself (once, quiet hours, who), so an admin has set "A lead / job assigned to you" to Text (an explicit choice wins) */
{ const ST = require(path.join(FN, '_lib/stafftext.js')); ST.settings = async () => ST.clean({ modes: { a_assigned: 'text' }, chosen: { a_assigned: true }, dv: ST.DEFV }); }
let T = Date.parse('2026-12-10T10:00:00-06:00');   /* a Thursday, 10 AM Central */
const clock = () => T; SA._D.now = clock; SQ.D.now = clock; JA._D.now = clock;
{ const AP = require(path.join(FN, '_lib/adminpost.js')); AP._D.now = clock; AP._D.textsOn = async () => false; }
const CT = (d, hm) => Date.parse('2026-12-' + d + 'T' + hm + ':00-06:00');
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const sp = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': '10.5.' + (R.length % 200) + '.1' }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const hub = async (tok, body) => { const r = await F.hub.handler({ httpMethod: 'POST', headers: { origin: 'https://app.local', authorization: 'Bearer ' + tok }, queryStringParameters: {}, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const fresh = () => { try { SPH.bsfCacheClear(); SPH.poCacheClear(); } catch (e) {} };

const OWN = 'owner@grayco-cs.com', OWN2 = 'owner2@grayco-cs.com', EST = 'est@grayco-cs.com', PM = 'pm@grayco-cs.com', PM2 = 'pm2@grayco-cs.com', NOPH = 'nophone@grayco-cs.com', APM = 'apm@grayco-cs.com', SUB = 'bob@roofsub.test';
const CELL = { [OWN]: '9015554001', [OWN2]: '9015554002', [EST]: '9015554003', [PM]: '9015554004', [PM2]: '9015554005', [APM]: '9015554009' };
const SID = e => 'st_' + e.split('@')[0].replace(/[^a-z0-9]+/g, '_');
W.H.resetCloud(); ['subs', 'vendors', 'schedule', 'estimates', 'projectDocs', 'gc_job_messages', 'leads', 'projects'].forEach(k => W.H.cset(k, []));
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true, phone: CELL[OWN] }, { id: 'u6', name: 'Demo Owner Two', email: OWN2, role: 'Admin', payType: 'owner', active: true, phone: CELL[OWN2] },
  { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true, phone: CELL[EST] }, { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true, phone: CELL[PM] },
  { id: 'u4', name: 'Demo PM Two', email: PM2, role: 'Project Manager', active: true, phone: CELL[PM2] }, { id: 'u5', name: 'Demo No Phone', email: NOPH, role: 'Project Manager', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: OWN2, name: 'Demo Owner Two', role: 'admin', active: true }, { email: EST, name: 'Demo Estimator', role: 'staff', active: true },
  { email: PM, name: 'Demo PM', role: 'pm', active: true }, { email: PM2, name: 'Demo PM Two', role: 'pm', active: true }, { email: NOPH, name: 'Demo No Phone', role: 'pm', active: true });
[[OWN, 'Demo Owner'], [EST, 'Demo Estimator'], [PM, 'Demo PM'], [PM2, 'Demo PM Two'], [NOPH, 'Demo No Phone']].forEach(([e, n], i) => { putRow('users', SID(e), { id: SID(e), email: e, name: n, role: 'admin', approved: true, company: 'GrayCo', authUserId: 'auth-at' + i }, { user_id: SID(e), email: e }); ACC[e] = { pw: 'x', id: 'auth-at' + i }; });
/* the Assistant PM: a GrayCo bid-site admin only (not on gc_staff, not in the CRM people list) */
putRow('users', 'u_apm', { id: 'u_apm', email: APM, name: 'Demo Assistant PM', role: 'admin', approved: true, company: 'GrayCo', phone: '(901) 555-4009', authUserId: 'auth-apm' }, { user_id: 'u_apm', email: APM });
const OT = tokOf(OWN);
const to = e => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(CELL[e]));
const job = id => { fresh(); return rowData('jobs/' + id) || {}; };
const logs = id => (job(id).log || []).map(x => x.what);
const P = v => typeof v === 'string' ? JSON.parse(v) : v;
const heldOf = async e => { let v = null; try { v = P(await SA._D.kvGet(SA.SKEY)); } catch (er) { v = null; } const h = (v || {}).held || {}; return h[e] || []; };
const save = async (id, patch) => sp(OT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, job(id), patch)], del: [] });

(async () => {
  console.log('A. the bid site: PM moved to another person');
  let r = await hub(OT, { op: 'postjob', title: 'Demo Aspen Clinic', address: '10 Demo Aspen Way, Memphis, TN', due: '2026-12-18', dueTime: '14:00', visibility: 'private', trades: ['Roofing'], pmEmail: PM, pmName: 'Demo PM' });
  const J1 = r.j.jobId;
  /* BEFORE→AFTER (PMTEXTONLY, owner 12/18): "GrayCo: new lead assigned to you — You're the PM — <job> · bid due …" → a staff PM /
     estimator's only lead text is the assignment text: "GrayCo: <first name> assigned you a lead: <name> · <phone> · <link>". */
  const PTFMT = /^GrayCo: Demo assigned you a lead: Demo Aspen Clinic · no phone number yet · Bid portal: https:\/\/bids\.grayco-cs\.com\/\?open=/;
  ok('A0 posted with a PM → that PM gets the assignment text (PMTEXTONLY format)', r.code === 200 && to(PM).length === 1 && PTFMT.test(to(PM)[0].Body), { r, SMS });
  const n0 = SMS.length;
  r = await save(J1, { pmId: SID(PM2), pmEmail: PM2, pmName: 'Demo PM Two' });
  const b = (to(PM2)[0] || {}).Body || '';
  /* BEFORE→AFTER (PMTEXTONLY): role + bid due date in the text → the owner's assignment format (who, job, phone, link). */
  ok('A1 the save texts the NEW PM once, the assignment format, job, the job\'s link', r.code === 200 && to(PM2).length === 1 && SMS.length === n0 + 1
    && PTFMT.test(b) && b.indexOf('?open=' + J1) > 0 && b.length <= 300, { r, b, SMS: SMS.slice(n0) });
  ok('A2 not the old "you are the Project Manager on" text', !SMS.some(x => /you are the Project Manager on/.test(x.Body)), SMS.map(x => x.Body));
  ok('A3 🗂 Activity "📱 Texted Demo PM Two — new lead (PM)" and job.assignTexted["pm:' + PM2 + '"]', logs(J1).some(w => w === '📱 Texted Demo PM Two — new lead (PM)') && !!(job(J1).assignTexted || {})['pm:' + PM2], { log: logs(J1), at: job(J1).assignTexted });
  ok('A4 the Owner who made the change is not texted; nobody else either', !to(OWN).length && !to(OWN2).length, SMS.map(x => x.To));

  console.log('B. once per person per job per role');
  r = await save(J1, {});
  ok('B1 re-saved → nothing', SMS.length === n0 + 1, SMS.slice(n0));
  r = await save(J1, { pmId: SID(PM), pmEmail: PM, pmName: 'Demo PM' }); r = await save(J1, { pmId: SID(PM2), pmEmail: PM2, pmName: 'Demo PM Two' });
  ok('B2 moved away and back → no second text to either', to(PM2).length === 1 && to(PM).length === 1, SMS.slice(n0).map(x => [x.To, x.Body]));

  console.log('C. the Owner makes himself the estimator');
  const n1 = SMS.length;
  r = await save(J1, { estimatorId: SID(OWN) });
  ok('C1 → no text', r.code === 200 && SMS.length === n1, SMS.slice(n1));

  console.log('D. 6:30 PM, the CRM (bid-hub details) makes an employee the estimator');
  T = CT(10, '18:30');
  r = await hub(OT, { op: 'details', jobId: J1, contacts: { estName: 'Demo Estimator', estEmail: EST, estPhone: '' } });
  const hE = await heldOf(EST);
  ok('D1 nothing sent at 6:30 PM; held for 7 AM; 🗂 Activity says so', r.code === 200 && !to(EST).length && hE.length === 1 && PTFMT.test(hE[0].body) /* BEFORE→AFTER (PMTEXTONLY): was /You're the estimator/ */ && logs(J1).some(w => /^📱 Texted Demo Estimator — new lead \(estimator\) · quiet hours: it goes at 7 AM/.test(w)), { r, held: hE, log: logs(J1) });
  T = CT(11, '06:30'); await SA.flushHeld();
  ok('D2 still held at 6:30 AM', !to(EST).length, to(EST));
  T = CT(11, '07:05'); await SA.flushHeld();
  ok('D3 sent at 7 AM, as the same assignment text', to(EST).length === 1 && PTFMT.test(to(EST)[0].Body), to(EST));   /* BEFORE→AFTER (PMTEXTONLY): was "new lead assigned to you — You're the estimator" */

  console.log('E. an Assistant PM on the bid site only');
  T = CT(11, '10:00');
  r = await save(J1, { pmId: 'u_apm', pmEmail: '', pmName: '' });
  ok('E1 texted by the bid-site profile phone; logged', r.code === 200 && to(APM).length === 1 && /You're the PM/.test(to(APM)[0].Body) && logs(J1).includes('📱 Texted Demo Assistant PM — new lead (PM)'), { r, SMS: to(APM), log: logs(J1) });

  console.log('F. no phone on file');
  const n2 = SMS.length, m0 = (P(W.H.cget('gc_job_messages')) || []).length;
  r = await save(J1, { estimatorId: SID(NOPH) });
  const nm = (P(W.H.cget('gc_job_messages')) || []).slice(m0).filter(m => /^📵 No phone on file for Demo No Phone/.test(m.text));
  ok('F1 no text; "No phone on file for Demo No Phone — text not sent" on the job; a 🔔 notice to the admins', r.code === 200 && SMS.length === n2 && logs(J1).some(w => /^No phone on file for Demo No Phone — text not sent/.test(w)) && nm.length === 1 && nm[0].notify.some(x => x.e === OWN2) && !nm[0].notify.some(x => x.e === OWN),
    { r, log: logs(J1), nm });
  r = await save(J1, {}); ok('F2 re-saved → no second note', logs(J1).filter(w => /^No phone on file for Demo No Phone/.test(w)).length === 1, logs(J1));

  console.log('G. never a sub; staff cells only');
  const n3 = SMS.length;
  r = await hub(OT, { op: 'details', jobId: J1, contacts: { pmName: 'Bob Roofsub', pmEmail: SUB } });
  ok('G1 a sub\'s e-mail as the PM contact → nothing', SMS.length === n3, SMS.slice(n3));

  console.log('H. a bid job linked to a CRM lead: one new-lead text per person per role');
  const KA = require(path.join(FN, '_lib/bid-alerts.js')).KA;
  r = await hub(OT, { op: 'postjob', title: 'Demo Birch Depot', address: '20 Demo Birch Rd', due: '2026-12-19', visibility: 'private', trades: ['Framing'] });
  const J4 = r.j.jobId; putRow('jobs', J4, Object.assign({}, job(J4), { crmLeadId: 'LEADIN-x41' }));
  await SA._D.kvCas(KA, v => { const st = P(v) || {}; st.asgText = Object.assign({}, st.asgText, { 'LEADIN-x41': { e: PM, at: new Date(T).toISOString(), texted: true, manual: true, role: 'pm' } }); return st; });
  const n4 = SMS.length;
  r = await save(J4, { pmId: SID(PM), pmEmail: PM, pmName: 'Demo PM' });
  ok('H1 the lead\'s ASGTEXT already texted the PM (same person, PM) → the bid job sends no second text', r.code === 200 && SMS.length === n4 && !logs(J4).some(w => /Texted Demo PM/.test(w)), { r, SMS: SMS.slice(n4), log: logs(J4) });
  r = await save(J4, { estimatorId: SID(PM2) });
  ok('H2 a different person / role on the same job → texted (the lead record does not cover it)', to(PM2).length === 2 && SMS.length === n4 + 1, SMS.slice(n4).map(x => x.Body));
  ok('H3 … and recorded for the linked lead', (await JA.bidTextedLead('LI-x41', 'est', PM2)) && !(await JA.bidTextedLead('LEADIN-x41', 'pm', PM2)));
  const BI = require(path.join(FN, 'bid-inbox.js'));
  let na = null; try { na = await BI._lib.alertsApi().notifyAssigned({ id: 'LEADIN-x41', name: 'Demo Birch Depot', estimator: 'Demo PM Two', estimatorEmail: PM2, assignedAt: new Date(T).toISOString() }, { by: OWN, manual: true }); } catch (e) { na = { error: String(e && e.message) }; }
  ok('H4 then the CRM assigns the linked lead to the same estimator → ASGTEXT sends no second text', SMS.length === n4 + 1 && !!(na && na.cell && na.cell.viaBidJob), { na, SMS: SMS.slice(n4).map(x => x.Body) });
  ok('G2 every text went to a staff cell, from the alerts number', SMS.every(x => Object.values(CELL).some(c => String(x.To).endsWith(c)) && x.From === '+19015550099'), SMS.map(x => [x.To, x.From]));
  const pass = R.filter(Boolean).length;
  console.log(`\nASSIGNTEXT ${pass}/${R.length} passed`);
  process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
