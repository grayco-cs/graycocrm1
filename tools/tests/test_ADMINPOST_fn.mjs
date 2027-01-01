// test_ADMINPOST_fn.mjs [worktree] — patch ADMINPOST (owner 12/10: "if admin post a job in portal it is auto priority 10 and notified to
// estimator"). Offline: the REAL netlify functions (bid-hub.js, subportal.js) on qaa_world's in-memory Supabase, the real smsalert /
// staffquiet / route / jobassign / adminpost; Twilio answered here (recorded, never sent). Made-up people, numbers and jobs; roles only.
//   A. an Owner posts a CRM lead (📢 Put on the bid portal) → the lead's priority 10 (gc_lead_keep, "Auto: posted by an Owner/admin"),
//      the lead's estimator: ONE 🔔 notice ("📢 Owner put … — priority 10 · bid due …") — BEFORE→AFTER PMTEXTONLY (owner 12/18): no text any
//      more (an estimator's only lead text is the assignment text); the Owner hears nothing
//   B. a PM posts → nothing (no priority, no admin-post notice)
//   C. saved again / a bid-site re-save → nothing new, the priority not forced again
//   D. a person's later manual priority is kept; taken off + put back on by an Owner → 10 again (a re-post)
//   E. no estimator anywhere (bid job, lead, CRM job) → NOBODY is told (open to all); still priority 10; the job's log: "No estimator — open to all"
//   F. the estimator IS the poster → no self-notice; the same save names the estimator → ONE combined notice (no second assignment notice)
//   G. after work hours → the notice only; ⚙ "In the CRM only" → the notice only
//   H. 📢 Put selected on bid portal (several leads, one by one) → each lead 10 + its estimator told
//   I. the bid site: an Owner ▶ Publishes a draft → 10 + told; a PM publishes → nothing; an Executive (admin tier) → "<title> put …"
// Usage: node tools/tests/test_ADMINPOST_fn.mjs [worktree]
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ok   ' : '  FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 1500) : '')); };
W.install();
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-apost', TWILIO_FROM: '+19015550000', TWILIO_FROM_ALERTS: '+19015550099', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'SMS_ALERTS_OFF', 'LEAD_ADMINS'].forEach(k => delete process.env[k]);
const SMS = [];
const base = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = new URL(String(url));
  if (u.host === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(init && init.body))); return { ok: true, status: 201, headers: { get: () => 'application/json' }, json: async () => ({ sid: 'SM' + SMS.length }), text: async () => '{}' }; }
  return base(url, init); };
const F = W.fns(BUILD), SPH = F.sp._hub;
const AUTO = require(path.join(FN, '_lib/automations.js'));
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? Object.assign(AUTO.defaults(), { staff_text_alerts: true }) : null, put: async () => true });
const SA = require(path.join(FN, '_lib/smsalert.js')), SQ = require(path.join(FN, '_lib/staffquiet.js')), JA = require(path.join(FN, '_lib/jobassign.js')), RT = require(path.join(FN, '_lib/route.js')), AP = require(path.join(FN, '_lib/adminpost.js'));
/* TEXTDIET (owner 12/16): a bid-portal job assignment defaults to 🔔 now (tools/tests/test_TEXTDIET_fn.mjs); this test is about the
   assignment text itself (once, quiet hours, who), so an admin has set "A lead / job assigned to you" to Text (an explicit choice wins) */
{ const ST = require(path.join(FN, '_lib/stafftext.js')); ST.settings = async () => ST.clean({ modes: { a_assigned: 'text' }, chosen: { a_assigned: true }, dv: ST.DEFV }); }
let T = Date.parse('2026-12-10T10:00:00-06:00');   /* a Thursday, 10 AM Central */
const clock = () => T; SA._D.now = clock; SQ.D.now = clock; JA._D.now = clock; AP._D.now = clock; RT._D.now = clock;
const CT = (d, hm) => Date.parse('2026-12-' + d + 'T' + hm + ':00-06:00');
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
let ipN = 0;
const sp = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': '10.5.' + (++ipN % 200) + '.1' }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const hub = async (tok, body, qs) => { const r = await F.hub.handler(Object.assign({ httpMethod: body ? 'POST' : 'GET', headers: { origin: 'https://app.local', authorization: 'Bearer ' + tok }, queryStringParameters: qs || {} }, body ? { body: JSON.stringify(body) } : {})); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const fresh = () => { try { SPH.bsfCacheClear(); SPH.poCacheClear(); } catch (e) {} };

/* ════ the world (made up) ════ */
const OWN = 'owner@grayco-cs.com', EXE = 'gm@grayco-cs.com', EST = 'est@grayco-cs.com', EST2 = 'est2@grayco-cs.com', PM = 'pm@grayco-cs.com', OFF = 'office@grayco-cs.com', SUB = 'bob@roofsub.test';
const CELL = { [OWN]: '9015554001', [EXE]: '9015554002', [EST]: '9015554003', [EST2]: '9015554004', [PM]: '9015554005', [OFF]: '9015554006' };
const SID = e => 'st_' + e.split('@')[0].replace(/[^a-z0-9]+/g, '_');
W.H.resetCloud(); ['subs', 'vendors', 'schedule', 'estimates', 'projectDocs', 'gc_job_messages'].forEach(k => W.H.cset(k, []));
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true, phone: CELL[OWN] }, { id: 'u7', name: 'Demo Manager', email: EXE, role: 'Admin', active: true, phone: CELL[EXE] },
  { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true, phone: CELL[EST] }, { id: 'u4', name: 'Demo Estimator Two', email: EST2, role: 'Estimator', active: true, phone: CELL[EST2] },
  { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true, phone: CELL[PM] }, { id: 'u5', name: 'Demo Office', email: OFF, role: 'Office', active: true, phone: CELL[OFF] },
  { id: 'u9', name: 'Bob Roofsub', email: SUB, role: 'Estimator', active: true, phone: '9015554099' }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: EXE, name: 'Demo Manager', role: 'admin', admin_tier: 'executive', exec_title: 'General Manager', active: true },
  { email: EST, name: 'Demo Estimator', role: 'staff', active: true }, { email: EST2, name: 'Demo Estimator Two', role: 'staff', active: true },
  { email: PM, name: 'Demo PM', role: 'pm', active: true }, { email: OFF, name: 'Demo Office', role: 'office', active: true });
[[OWN, 'Demo Owner'], [EXE, 'Demo Manager'], [EST, 'Demo Estimator'], [EST2, 'Demo Estimator Two'], [PM, 'Demo PM'], [OFF, 'Demo Office']].forEach(([e, n], i) => { putRow('users', SID(e), { id: SID(e), email: e, name: n, role: 'admin', approved: true, company: 'GrayCo', authUserId: 'auth-ap' + i }, { user_id: SID(e), email: e }); ACC[e] = { pw: 'x', id: 'auth-ap' + i }; });
const T0 = '2026-12-01T15:00:00.000Z';
const LEADS = [
  { id: 'L1', name: 'Demo Aspen Clinic', address: '10 Demo Aspen Way', estimator: 'Demo Estimator', estimatorEmail: EST, priority: 3, prioritySetAt: T0, prioritySetBy: 'Demo Owner', bidDue: '2026-12-18' },
  { id: 'L2', name: 'Demo Birch Depot', address: '20 Demo Birch Rd', pm: 'Demo PM', pmEmail: PM, estimator: 'Demo Estimator', estimatorEmail: EST, bidDue: '2026-12-19', priority: 10, prioritySetAt: T0, prioritySetBy: 'Demo Estimator' },   /* PRIO10: a PM posts only a priority-10 lead */
  { id: 'L3', name: 'Demo Cedar Annex', address: '30 Demo Cedar Ln', bidDue: '2026-12-20' },
  { id: 'L4', name: 'Demo Dogwood Hall', address: '40 Demo Dogwood St', estimator: 'Demo Owner', estimatorEmail: OWN },
  { id: 'L5', name: 'Demo Elm Shop', address: '50 Demo Elm Ave', estimator: 'Demo Estimator Two', estimatorEmail: EST2 },
  { id: 'L6', name: 'Demo Fir Lofts', address: '60 Demo Fir Ct', estimator: 'Demo Estimator', estimatorEmail: EST },
  { id: 'L7', name: 'Demo Gum Plaza', address: '70 Demo Gum Blvd', estimator: 'Demo Estimator Two', estimatorEmail: EST2 },
  { id: 'L8', name: 'Demo Hazel Barn', address: '80 Demo Hazel Pl', estimator: 'Demo Estimator', estimatorEmail: EST }
];
W.H.cset('leads', LEADS); W.H.cset('projects', []);
const OT = tokOf(OWN), PT = tokOf(PM), XT = tokOf(EXE);
const P = v => typeof v === 'string' ? JSON.parse(v) : v;
const msgs = () => (P(W.H.cget('gc_job_messages')) || []);
const apMsgs = () => msgs().filter(m => m && m.source === 'admin-post');
const asgMsgs = () => msgs().filter(m => m && m.source === 'job-assign');
const forE = (l, e) => l.filter(m => (m.notify || []).some(n => n.e === e));
const to = e => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(CELL[e]));
const keepOf = id => ((P(W.H.cget('gc_lead_keep')) || {}).recs || []).find(r => (r.k || []).indexOf('id:' + id) > -1) || null;
const held = e => { const h = (P(W.H.cget(SA.SKEY)) || {}).held || {}; return (h[e] || []).length; };
/* what a CRM page does with the record (patch LEADKEEP apply): the newer time wins */
const pageApply = (l, rec) => { const x = rec && rec.f && rec.f.prio; if (x && Date.parse(x.at) > (Date.parse(l.prioritySetAt) || 0) && +l.priority !== x.v) return Object.assign({}, l, { priority: x.v, prioritySetAt: x.at, prioritySetBy: x.by }); return l; };
const post = (tok, l, extra) => hub(tok, Object.assign({ op: 'postjob', leadId: l.id, title: l.name, address: l.address, due: '2026-12-17', ourDue: l.bidDue || '', visibility: 'private', trades: ['Roofing'] }, extra || {}));

(async () => {
  console.log('A. an Owner puts a lead on the bid portal');
  let r = await post(OT, LEADS[0]);
  const J1 = r.j.jobId;
  ok('A0 posted; the answer says priority 10 for the lead', r.code === 200 && !!J1 && r.j.adminPost && r.j.adminPost.priority === 10 && r.j.adminPost.leadId === 'L1' && r.j.adminPost.leadPrio === true, r);
  let k1 = keepOf('L1'); const j1a = id => ((rowData('jobs/' + id) || {}).adminPost || {}).at;
  ok('A1 the lead\'s priority → 10, stamped "Auto: posted by an Owner/admin" (the pages\' person-set record, newest time wins)', k1 && k1.f.prio.v === 10 && k1.f.prio.by === 'Auto: posted by an Owner/admin' && k1.f.prio.at === r.j.adminPost.at && j1a(J1) === k1.f.prio.at, k1);
  ok('A2 … a CRM page with the lead at priority 3 (set earlier) shows 10', pageApply(LEADS[0], k1).priority === 10 && pageApply(LEADS[0], k1).prioritySetBy === 'Auto: posted by an Owner/admin');
  const j1 = rowData('jobs/' + J1);
  ok('A3 the bid job keeps the stamp (no priority field of its own) and a log line', j1.adminPost && j1.adminPost.prio === 10 && j1.adminPost.at && (j1.log || []).some(x => /Priority 10/.test(x.what)), j1 && j1.adminPost);
  let m = forE(apMsgs(), EST);
  ok('A4 ONE 🔔 notice to the lead\'s estimator: "📢 Owner put “job” on the bid portal — priority 10 · bid due …", a link', m.length === 1 && /📢 Owner put “Demo Aspen Clinic” on the bid portal — priority 10 · bid due Fri 12\/18\/2026/.test(m[0].text) && m[0].text.indexOf('?open=' + J1) > 0, apMsgs());
  /* BEFORE→AFTER (PMTEXTONLY, owner 12/18: an estimator's only lead text is the assignment text an admin / the office sends): the 📢 notice
     + ONE text → the 🔔 notice only (A4); no text */
  ok('A5 no text to the estimator — the 🔔 notice is his (PMTEXTONLY)', to(EST).length === 0, SMS);
  ok('A6 the Owner who posted it hears nothing; nobody else is told', !forE(msgs(), OWN).length && SMS.length === 0 && apMsgs().length === 1, { SMS, m: msgs().map(x => x.text) });

  console.log('B. a PM posts → nothing new');
  const n0 = msgs().length, s0 = SMS.length;
  r = await post(PT, LEADS[1]);
  const J2 = r.j.jobId;
  ok('B1 (12/28) the PM\'s post goes to an admin to approve; no priority, no admin-post notice, no text', r.code === 409 && !!r.j.toAdmin && !J2 && !r.j.adminPost && !keepOf('L2') && !(rowData('jobs/' + J2) || {}).adminPost && apMsgs().length === 1 && SMS.length === s0, { r: r.j, m: msgs().slice(n0) });

  console.log('C. saved again — nothing forced again');
  const at1 = k1.f.prio.at; T = CT(10, '11:00');
  r = await post(OT, LEADS[0], { jobId: J1 });
  fresh(); const r2 = await sp(OT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, rowData('jobs/' + J1))], del: [] });
  ok('C1 the same 📢 again and a bid-site re-save → no new notice, no text, the priority stamp unchanged', r.code === 200 && r2.code === 200 && !r.j.adminPost && forE(apMsgs(), EST).length === 1 && to(EST).length === 0 && keepOf('L1').f.prio.at === at1, { r: r.j, r2: r2.code, k: keepOf('L1') });

  console.log('D. a person\'s manual priority wins; a re-post after it was taken off');
  /* a person sets 4 on the Leads table (the page writes its record with the person's newer time) */
  await AP.gcKvCas('gc_lead_keep', v => { v = P(v); const rec = v.recs.find(x => x.k.indexOf('id:L1') > -1); rec.f.prio = { v: 4, at: new Date().toISOString(), by: 'Demo Estimator' }; return v; });   /* the page stamps the person's own (real) time */
  await new Promise(r0 => setTimeout(r0, 15));
  T = CT(10, '11:30');
  r = await post(OT, LEADS[0], { jobId: J1, scope: 'Roof replacement' });
  fresh(); await sp(OT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, rowData('jobs/' + J1), { scope: 'Roof replacement, edited' })], del: [] });
  ok('D1 edits / re-saves after a manual change → the person\'s 4 stays', keepOf('L1').f.prio.v === 4 && keepOf('L1').f.prio.by === 'Demo Estimator' && forE(apMsgs(), EST).length === 1, keepOf('L1'));
  r = await hub(OT, { op: 'unpost', jobId: J1 });
  ok('D2 taken off the bid portal', r.code === 200 && /archived/i.test((rowData('jobs/' + J1) || {}).status), r);
  T = CT(10, '12:00');
  r = await post(OT, LEADS[0], { jobId: J1 });
  ok('D3 an Owner puts it back on → 10 again (newer than the 4) + the estimator told again (🔔; BEFORE→AFTER PMTEXTONLY: no text)', r.code === 200 && r.j.adminPost && keepOf('L1').f.prio.v === 10 && keepOf('L1').f.prio.at === r.j.adminPost.at && forE(apMsgs(), EST).length === 2 && to(EST).length === 0, { notices: forE(apMsgs(), EST).length, texts: to(EST).length, r: r.j, k: keepOf('L1') });

  console.log('E. no estimator anywhere → nobody told (open to all)');
  const sE = SMS.length;
  r = await post(OT, LEADS[2]);
  const J3 = r.j.jobId, e3 = apMsgs().filter(x => x.bidJobId === J3);
  const j3 = rowData('jobs/' + J3) || {}, l3 = (j3.log || []).filter(x => x && x.what === 'No estimator — open to all');
  ok('E1 priority 10 still goes on; nobody gets a notice or a text', r.code === 200 && keepOf('L3').f.prio.v === 10 && !!j3.adminPost && j3.adminPost.prio === 10 && e3.length === 0 && SMS.length === sE && r.j.adminPost && r.j.adminPost.told === 0, { e3, SMS: SMS.slice(sE), r: r.j });
  ok('E1b the job\'s log says "No estimator — open to all" (once), by the auto rule', l3.length === 1 && l3[0].by === AP.BY && !(j3.log || []).some(x => x && /the estimator was told/.test(String(x.what || ''))), j3.log);
  ok('E2 never the office, a PM, the poster or a sub (a sub listed as "Estimator" in the people list)', ![OFF, PM, OWN, SUB].some(e => forE(e3, e).length) && !SMS.some(x => /9015554099|9015554006|9015554005/.test(x.To)), e3.map(x => x.notify));

  console.log('F. no self-notice; one combined notice');
  const nF = msgs().length, sF = SMS.length;
  r = await post(OT, LEADS[3]);
  ok('F1 the Owner is the lead\'s estimator → priority 10, nobody is told (not himself, not the estimators)', r.code === 200 && keepOf('L4').f.prio.v === 10 && msgs().length === nF && SMS.length === sF, msgs().slice(nF));
  r = await post(OT, LEADS[4], { details: { contacts: { estName: 'Demo Estimator', estEmail: EST } } });
  const J5 = r.j.jobId;
  r = await post(OT, LEADS[5], { pmEmail: EST, pmName: 'Demo Estimator' });
  const J6 = r.j.jobId, c6 = forE(msgs(), EST).filter(x => x.bidJobId === J6);
  ok('F2 the same post makes the lead\'s estimator the PM → ONE notice ("· you are the Project Manager"), ONE text — no second assignment notice', c6.length === 1 && c6[0].source === 'admin-post' && /you are the Project Manager/.test(c6[0].text) && to(EST).filter(x => /Fir Lofts/.test(x.Body)).length === 1, { c6: forE(msgs(), EST).filter(x => /Fir/.test(x.text)).map(x => x.text), SMS: to(EST).map(x => x.Body) });
  fresh(); r = await sp(OT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, rowData('jobs/' + J6))], del: [] });
  ok('F3 … and it never comes later as an assignment notice either', forE(msgs(), EST).filter(x => /Fir Lofts/.test(x.text)).length === 1, forE(msgs(), EST).filter(x => /Fir/.test(x.text)).map(x => x.text));
  ok('F4 (the job posted with Details naming another estimator: the lead\'s estimator is told, the new one hears of the assignment)', !!J5 && forE(apMsgs(), EST2).some(x => x.bidJobId === J5), apMsgs().filter(x => x.bidJobId === J5));

  console.log('G. after work hours; ⚙ In the CRM only');
  T = CT(10, '19:00'); const sG = SMS.length;
  r = await post(OT, LEADS[6]);
  ok('G1 7 PM → the estimator\'s notice, no text, nothing held', r.code === 200 && forE(apMsgs(), EST2).some(x => x.bidJobId === r.j.jobId) && SMS.length === sG && !held(EST2), SMS.slice(sG));
  T = CT(11, '10:00');
  await RT.save({ targets: { admin_post: 'crm' } }, OWN); RT._reset();
  r = await post(OT, LEADS[7]);
  ok('G2 ⚙ "In the CRM only" → the notice, no text', r.code === 200 && forE(apMsgs(), EST).some(x => x.bidJobId === r.j.jobId) && SMS.length === sG, SMS.slice(sG));
  await RT.save({ targets: {} }, OWN); RT._reset();

  console.log('H. 📢 Put selected on bid portal (the page posts each lead with op postjob)');
  const BL = [{ id: 'L10', name: 'Demo Ivy Court', address: '100 Demo Ivy Ct', estimator: 'Demo Estimator', estimatorEmail: EST, bidDue: '2026-12-21' }, { id: 'L11', name: 'Demo Juniper Row', address: '110 Demo Juniper Row', estimator: 'Demo Estimator Two', estimatorEmail: EST2, bidDue: '2026-12-22' }];
  W.H.cset('leads', LEADS.concat(BL)); await new Promise(r0 => setTimeout(r0, 30)); T += 31000;
  const sH = SMS.length;
  for (const l of BL) { r = await hub(OT, { op: 'postjob', leadId: l.id, title: l.name, address: l.address, visibility: 'private', trades: [], due: '2026-12-20', ourDue: l.bidDue, pmName: '', pmEmail: '', files: [], links: [] }); ok('H0 ' + l.name + ' posted', r.code === 200 && r.j.adminPost, r.j); }
  ok('H1 each lead → 10; each lead\'s estimator → its notice (BEFORE→AFTER PMTEXTONLY: no text)', keepOf('L10').f.prio.v === 10 && keepOf('L11').f.prio.v === 10 && apMsgs().some(x => /Ivy Court/.test(x.text) && forE([x], EST).length) && apMsgs().some(x => /Juniper Row/.test(x.text) && forE([x], EST2).length) && SMS.length === sH, { k: [keepOf('L10'), keepOf('L11')], SMS: SMS.slice(sH) });

  console.log('I. the bid site\'s own publish');
  const draft = (id, title, extra) => putRow('jobs', id, Object.assign({ id, title, address: title + ' St', status: 'draft', draft: true, visibility: 'private', bidDueDate: '2026-12-23', tradesSought: 'Roofing', createdAt: new Date(T).toISOString(), updatedAt: new Date(T).toISOString() }, extra || {}));
  draft('jb_k', 'Demo Kapok House', { crmLeadId: 'L6' }); draft('jb_l', 'Demo Linden Yard', { crmLeadId: 'L8' }); draft('jb_m', 'Demo Maple Works', { crmLeadId: 'L5' });
  ['jb_k', 'jb_m'].forEach(id => { W.STORE.set('subportal-files/staff/' + id + '.pdf', W.PDF(id)); putRow('plans', id, { items: [{ name: 'A-1 Floor Plan.pdf', type: 'application/pdf', fileRef: 'staff/' + id + '.pdf', size: 900 }] }, { job_id: id }); });   /* patch PLANSPUB: public only with plans */
  const sI = SMS.length, aI = apMsgs().length;
  fresh(); r = await sp(PT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, rowData('jobs/jb_l'), { _publish: true })], del: [] });
  ok('I1 (12/28) a PM ▶ Publishes on the bid site → refused (its lead has a job on the portal already), stays a draft (no priority, no notice)', r.code === 409 && (rowData('jobs/jb_l') || {}).draft === true && !(rowData('jobs/jb_l') || {}).adminPost && apMsgs().length === aI && SMS.length === sI, { r, j: rowData('jobs/jb_l') });
  T += 60000;
  fresh(); r = await sp(OT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, rowData('jobs/jb_k'), { _publish: true })], del: [] });
  const ik = apMsgs().filter(x => x.bidJobId === 'jb_k');
  ok('I2 an Owner ▶ Publishes a draft on the bid site → the lead 10 + its estimator: the notice (BEFORE→AFTER PMTEXTONLY: no text)', r.code === 200 && (rowData('jobs/jb_k') || {}).adminPost && keepOf('L6').f.prio.at === j1a('jb_k') && ik.length === 1 && forE(ik, EST).length === 1 && SMS.length === sI, { r: r.code, j: rowData('jobs/jb_k'), ik, k: keepOf('L6') });
  fresh(); r = await sp(OT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, rowData('jobs/jb_k'), { scope: 'edited' })], del: [] });
  ok('I3 … edited afterwards → nothing again', apMsgs().filter(x => x.bidJobId === 'jb_k').length === 1 && SMS.length === sI);
  T += 60000;
  fresh(); r = await sp(XT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, rowData('jobs/jb_m'), { _publish: true })], del: [] });
  const im = apMsgs().filter(x => x.bidJobId === 'jb_m');
  ok('I4 an Executive (admin tier) publishes → 10 + "📢 General Manager put …" to the estimator', r.code === 200 && keepOf('L5') && keepOf('L5').f.prio.v === 10 && im.length === 1 && forE(im, EST2).length === 1 && /📢 General Manager put “Demo Maple Works”/.test(im[0].text), { r: r.code, im });

  console.log('Z. staff only');
  const staffCells = Object.values(CELL);
  ok('Z1 every text went to a staff cell, from the alerts number; never e-mail', SMS.every(x => staffCells.some(c => String(x.To).endsWith(c)) && x.From === '+19015550099'), SMS.map(x => [x.To, x.From]));
  const pass = R.filter(Boolean).length;
  console.log(`\nADMINPOST_fn ${pass}/${R.length} passed`);
  process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
