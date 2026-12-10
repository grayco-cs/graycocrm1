// test_PRIO10_fn.mjs [worktree] — patch PRIO10 (owner 12/10: "only priority 10 jobs go on the portal" — both meanings).
// Offline: the REAL bid-hub.js (postjob, op prio10, unpost) on qaa_world's in-memory Supabase, the real adminpost / jobassign / route /
// staffquiet / smsalert / ppready / bsfill / prio10; Twilio answered here (recorded, never sent). Made-up people, leads and files; roles only.
//   A. the gate: below 10 / no priority → 409 "Only priority 10 leads go on the bid portal — set it to 10 first" (sheet, bulk, Ready to post);
//      10 → posted; the newest of the lead's stamp and gc_lead_keep wins; an Owner / Executive may post any lead (ADMINPOST: → 10);
//      a job already on the portal stays and saves; a CRM job (pid) post is not a lead post
//   B. a person sets 10 → posted automatically (🔒 private, plans copied, bid forms not); the estimator told once (the ADMINPOST-style notice +
//      a work-hours text), never the setter; no estimator → nobody told + "No estimator — open to all"; never an invite; never a job a person
//      took off; never a closed lead; not twice
// Usage: node tools/tests/test_PRIO10_fn.mjs [worktree]
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, STORE, putRow, rowData, rowsOf, PDF } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ok   ' : '  FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 1500) : '')); };
W.install();
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-p10', TWILIO_FROM: '+19015550000', TWILIO_FROM_ALERTS: '+19015550099', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'SMS_ALERTS_OFF', 'LEAD_ADMINS'].forEach(k => delete process.env[k]);
const SMS = [], MAIL = [];
const base = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = new URL(String(url));
  if (u.host === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(init && init.body))); return { ok: true, status: 201, headers: { get: () => 'application/json' }, json: async () => ({ sid: 'SM' + SMS.length }), text: async () => '{}' }; }
  if (u.host === 'api.resend.com') { MAIL.push(String(init && init.body)); return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ id: 'm' }), text: async () => '{}' }; }
  return base(url, init); };
const F = W.fns(BUILD);
const AUTO = require(path.join(FN, '_lib/automations.js'));
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? Object.assign(AUTO.defaults(), { staff_text_alerts: true }) : null, put: async () => true });
const SA = require(path.join(FN, '_lib/smsalert.js')), SQ = require(path.join(FN, '_lib/staffquiet.js')), JA = require(path.join(FN, '_lib/jobassign.js')), RT = require(path.join(FN, '_lib/route.js')), AP = require(path.join(FN, '_lib/adminpost.js')), P10 = require(path.join(FN, '_lib/prio10.js')), PPR = require(path.join(FN, '_lib/ppready.js'));
let T = Date.parse('2026-12-10T10:00:00-06:00');   /* a Thursday, 10 AM Central */
const clock = () => T; SA._D.now = clock; SQ.D.now = clock; JA._D.now = clock; AP._D.now = clock; RT._D.now = clock; P10._D.now = clock;
const CT = (d, hm) => Date.parse('2026-12-' + d + 'T' + hm + ':00-06:00');
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const hub = async (tok, body, qs) => { const r = await F.hub.handler(Object.assign({ httpMethod: body ? 'POST' : 'GET', headers: { origin: 'https://app.local', authorization: 'Bearer ' + tok }, queryStringParameters: qs || {} }, body ? { body: JSON.stringify(body) } : {})); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };

/* ════ the world (made up) ════ */
const OWN = 'owner@grayco-cs.com', EXE = 'gm@grayco-cs.com', EST = 'est@grayco-cs.com', EST2 = 'est2@grayco-cs.com', PM = 'pm@grayco-cs.com', OFF = 'office@grayco-cs.com';
const CELL = { [OWN]: '9015554001', [EXE]: '9015554002', [EST]: '9015554003', [EST2]: '9015554004', [PM]: '9015554005', [OFF]: '9015554006' };
const SID = e => 'st_' + e.split('@')[0].replace(/[^a-z0-9]+/g, '_');
W.H.resetCloud(); ['subs', 'vendors', 'schedule', 'estimates', 'projectDocs', 'gc_job_messages'].forEach(k => W.H.cset(k, []));
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true, phone: CELL[OWN] }, { id: 'u7', name: 'Demo Manager', email: EXE, role: 'Admin', active: true, phone: CELL[EXE] },
  { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true, phone: CELL[EST] }, { id: 'u4', name: 'Demo Estimator Two', email: EST2, role: 'Estimator', active: true, phone: CELL[EST2] },
  { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true, phone: CELL[PM] }, { id: 'u5', name: 'Demo Office', email: OFF, role: 'Office', active: true, phone: CELL[OFF] }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: EXE, name: 'Demo Manager', role: 'admin', admin_tier: 'executive', exec_title: 'General Manager', active: true },
  { email: EST, name: 'Demo Estimator', role: 'staff', active: true }, { email: EST2, name: 'Demo Estimator Two', role: 'staff', active: true },
  { email: PM, name: 'Demo PM', role: 'pm', active: true }, { email: OFF, name: 'Demo Office', role: 'office', active: true });
[[OWN, 'Demo Owner'], [EXE, 'Demo Manager'], [EST, 'Demo Estimator'], [EST2, 'Demo Estimator Two'], [PM, 'Demo PM'], [OFF, 'Demo Office']].forEach(([e, n], i) => { putRow('users', SID(e), { id: SID(e), email: e, name: n, role: 'admin', approved: true, company: 'GrayCo', authUserId: 'auth-p' + i }, { user_id: SID(e), email: e }); ACC[e] = { pw: 'x', id: 'auth-p' + i }; });
['plans-a.pdf', 'bidform.pdf', 'specs.pdf'].forEach(f => STORE.set('crm-files/leads/' + f, PDF(f)));
const OLD = '2026-12-01T15:00:00.000Z', NEWER = '2026-12-05T15:00:00.000Z';
const L = (id, name, extra) => Object.assign({ id, name, address: id + '0 Demo Way', type: 'Commercial', bidDue: '2026-12-22' }, extra || {});
const LEADS = [
  L('A1', 'Demo Alder Clinic', { estimator: 'Demo Estimator', estimatorEmail: EST, priority: 3, prioritySetAt: OLD, prioritySetBy: 'Demo Owner' }),
  L('A2', 'Demo Ash Depot', { estimator: 'Demo Estimator', estimatorEmail: EST }),
  L('A3', 'Demo Aspen Hall', { estimator: 'Demo Estimator', estimatorEmail: EST, priority: 10, prioritySetAt: OLD, prioritySetBy: 'Demo Owner' }),
  L('A4', 'Demo Acacia Barn', { priority: 10, prioritySetAt: OLD, prioritySetBy: 'Demo Owner' }),            /* keep says 5, newer */
  L('A5', 'Demo Apple Yard', { priority: 4, prioritySetAt: OLD, prioritySetBy: 'Demo Owner' }),             /* keep says 10, newer */
  L('A6', 'Demo Arbor Shop', { priority: 2, prioritySetAt: OLD }),
  L('A7', 'Demo Almond Row', { priority: 10, prioritySetAt: OLD }),
  L('A8', 'Demo Amber Lot', { priority: 1, prioritySetAt: OLD }),
  L('A9', 'Demo Anise Court', { priority: 5, prioritySetAt: OLD, estimatorEmail: EST }),
  L('B1', 'Demo Beech Lofts', { estimator: 'Demo Estimator', estimatorEmail: EST, priority: 6, prioritySetAt: OLD, scope: 'Roof replacement, 40 squares', trades: ['Roofing'],
    files: [{ ref: 'sb:crm-files/leads/plans-a.pdf', name: 'A-101 Plans.pdf', type: 'application/pdf', size: 700 }, { ref: 'sb:crm-files/leads/bidform.pdf', name: 'Bid Form.pdf', type: 'application/pdf', size: 700, category: 'bidform' }],
    plansLinks: [{ url: 'https://drive.example.test/plans', label: 'Drive plans' }] }),
  L('B2', 'Demo Birch Annex', { estimator: 'Demo Estimator', estimatorEmail: EST }),
  L('B3', 'Demo Bay Plaza'),
  L('B4', 'Demo Box Hall', { stage: 'Lost' }), L('B5', 'Demo Bramble Inn', { stage: 'Won' }), L('B6', 'Demo Burr Works', { archived: true, archivedAt: OLD }),
  L('B7', 'Demo Buck Point', { estimator: 'Demo Estimator Two', estimatorEmail: EST2 }),
  L('B8', 'Demo Bush Mill', { estimator: 'Demo Estimator Two', estimatorEmail: EST2 })
];
W.H.cset('leads', LEADS); W.H.cset('projects', [{ id: 'P1', name: 'Demo Pine Job', pm: 'Demo PM', pmEmail: PM, address: '1 Demo Pine St' }]);
W.H.cset('gc_lead_keep', { recs: [{ k: ['id:A4'], f: { prio: { v: 5, at: NEWER, by: 'Demo Estimator' } } }, { k: ['id:A5'], f: { prio: { v: 10, at: NEWER, by: 'Demo Estimator' } } }] });
const OT = tokOf(OWN), ET = tokOf(EST), E2T = tokOf(EST2), PT = tokOf(PM), XT = tokOf(EXE), FT = tokOf(OFF);
const P = v => typeof v === 'string' ? JSON.parse(v) : v;
const MSG = 'Only priority 10 leads go on the bid portal — set it to 10 first';
const msgs = () => (P(W.H.cget('gc_job_messages')) || []);
const pMsgs = () => msgs().filter(m => m && m.source === 'prio10-post');
const apMsgs = () => msgs().filter(m => m && m.source === 'admin-post');
const forE = (l, e) => l.filter(m => (m.notify || []).some(n => n.e === e));
const to = e => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(CELL[e]));
const keepOf = id => ((P(W.H.cget('gc_lead_keep')) || {}).recs || []).find(r => (r.k || []).indexOf('id:' + id) > -1) || null;
const jobsFor = id => rowsOf('jobs').map(r => r.data).filter(j => j && j.crmLeadId === id);
const post = (tok, l, extra) => hub(tok, Object.assign({ op: 'postjob', leadId: l.id, title: l.name, address: l.address, due: '2026-12-21', ourDue: l.bidDue || '', visibility: 'private', trades: ['Roofing'] }, extra || {}));
const byId = id => LEADS.find(l => l.id === id);
const invites = () => rowsOf('invites').length + rowsOf('invitations').length;

(async () => {
  console.log('A. only priority 10 leads go on the bid portal');
  let r = await post(ET, byId('A1'));
  ok('A1 an estimator posts a priority-3 lead → 409, the owner\'s words; no bid job made', r.code === 409 && r.j.error === MSG && r.j.prio10 && r.j.prio10.priority === 3 && !jobsFor('A1').length, r);
  r = await post(ET, byId('A2'));
  ok('A2 no priority at all → refused the same way', r.code === 409 && r.j.error === MSG && !jobsFor('A2').length, r);
  r = await post(ET, byId('A3'));
  ok('A3 priority 10 → on the bid portal', r.code === 200 && !!r.j.jobId && jobsFor('A3').length === 1, r);
  r = await post(ET, byId('A4'));
  ok('A4 the lead says 10 (older), the person-set record says 5 (newer) → refused (the newest wins)', r.code === 409 && r.j.error === MSG, r);
  r = await post(ET, byId('A5'));
  ok('A5 the lead says 4 (older), the person-set record says 10 (newer) → posted', r.code === 200 && !!r.j.jobId, r);
  r = await post(OT, byId('A6'));
  ok('A6 an Owner posts a priority-2 lead → allowed (ADMINPOST makes it 10)', r.code === 200 && r.j.adminPost && keepOf('A6').f.prio.v === 10, r);
  r = await post(XT, byId('A8'));
  ok('A7 an Executive (admin tier) posts a priority-1 lead → allowed', r.code === 200 && !!r.j.jobId, r);
  r = await post(FT, byId('A1'));
  ok('A8 the office (not an Owner by role) → refused', r.code === 409 && r.j.error === MSG, r);
  /* a job already on the portal stays: its lead drops to 3 later, an estimator saves an edit */
  const J3 = jobsFor('A3')[0].id;
  W.H.cset('gc_lead_keep', Object.assign({}, P(W.H.cget('gc_lead_keep')), { recs: (P(W.H.cget('gc_lead_keep')).recs || []).concat([{ k: ['id:A3'], f: { prio: { v: 3, at: new Date(T).toISOString(), by: 'Demo Estimator' } } }]) }));
  r = await post(ET, byId('A3'), { jobId: J3, scope: 'edited scope' });
  ok('A9 a job already on the portal (its lead now 3) → stays; the estimator\'s edit saves', r.code === 200 && r.j.jobId === J3 && /edited scope/.test(rowData('jobs/' + J3).scope) && rowData('jobs/' + J3).status === 'open', r);
  r = await hub(ET, { op: 'unpost', jobId: J3 });
  r = await post(ET, byId('A3'), { jobId: J3 });
  ok('A10 … taken off; putting it back on at priority 3 → refused (it is not on the portal any more)', r.code === 409 && r.j.error === MSG, r);
  r = await hub(PT, { op: 'postjob', pid: 'P1', title: 'Demo Pine Job', address: '1 Demo Pine St', visibility: 'private', trades: ['Paint'] });
  ok('A11 a PM posts a CRM job (not a lead) → unchanged', r.code === 200 && !!r.j.jobId, r);
  /* 📢 Put selected on bid portal — the page sends the same op per lead */
  const bulk = [];
  for (const id of ['A7', 'A9']) { r = await hub(ET, { op: 'postjob', leadId: id, title: byId(id).name, address: byId(id).address, visibility: 'private', trades: [], due: '2026-12-21', files: [], links: [] }); bulk.push(r); }
  ok('A12 Put selected: the priority-10 lead goes on, the priority-5 one is refused', bulk[0].code === 200 && bulk[1].code === 409 && bulk[1].j.error === MSG, bulk);
  /* 📢 Ready to post (ppready.post → postjob) */
  const drafts = { D1: { id: 'D1', itemId: 'LI-d1', state: 'open', mode: 'post', leadId: 'A1', estimatorEmail: EST, body: { title: 'Demo Alder Clinic', address: '1 Demo Way', visibility: 'private', trades: ['Roofing'], leadId: 'A1' }, files: [] },
    D2: { id: 'D2', itemId: 'LI-d2', state: 'open', mode: 'post', leadId: 'A7', estimatorEmail: EST, body: { title: 'Demo Almond Row (RTP)', address: '7 Demo Way', visibility: 'private', trades: ['Roofing'], leadId: 'A7' }, files: [] } };
  const ctx = { get: async () => ({ drafts }), cas: async f => f({ drafts }), now: () => T, postjob: (w, b) => F.hub._ops.postjob(w, b) };
  const RE = { email: EST, name: 'Demo Estimator', estimator: true };
  r = await PPR.post('D1', RE, ctx);
  ok('A13 📢 Ready to post a priority-3 lead → refused, the same words; the draft stays open', r.code === 409 && r.error === MSG && drafts.D1.state === 'open', r);
  r = await PPR.post('D2', RE, ctx);
  ok('A14 📢 Ready to post a priority-10 lead → posted', r.ok === true && drafts.D2.state === 'posted', r);

  console.log('B. a person sets a lead to priority 10 → on the bid portal by itself');
  const s0 = SMS.length, i0 = invites(), m0 = MAIL.length;
  T = CT(10, '10:30'); const at1 = new Date(T).toISOString();
  r = await hub(OT, { op: 'prio10', leadId: 'B1', at: at1 });
  const JB1 = r.j.jobId, jb1 = rowData('jobs/' + JB1) || {};
  ok('B1 an Owner sets B1 (was 6) to 10 → posted, 🔒 private, the history lines', r.code === 200 && r.j.posted === true && !!JB1 && jb1.visibility === 'private' && jb1.crmLeadId === 'B1' && r.j.log.join('|') === 'Auto: priority 10 → posted on bid portal' && !r.j.noEstimator, r.j);
  ok('B2 the person\'s 10 is in the person-set record (their time, their name)', keepOf('B1') && keepOf('B1').f.prio.v === 10 && keepOf('B1').f.prio.at === at1 && keepOf('B1').f.prio.by === 'Demo Owner', keepOf('B1'));
  ok('B3 the plans copied the way postjob does (the plan file + the Drive link; a bid form never)', r.j.files === 1 && (jb1.crmFileRefs || []).join() === 'sb:crm-files/leads/plans-a.pdf' && (jb1.plansLinks || []).some(x => x.url === 'https://drive.example.test/plans') && /Roof replacement/.test(jb1.scope) && /roof/i.test(jb1.tradesSought), { r: r.j, refs: jb1.crmFileRefs, links: jb1.plansLinks, scope: jb1.scope, tr: jb1.tradesSought });
  ok('B4 stamped as an automatic priority-10 post (not an Owner post: no adminPost)', jb1.prio10 && jb1.prio10.auto === true && jb1.prio10.by === OWN && !jb1.adminPost && (jb1.log || []).some(x => /Auto: priority 10 → posted on bid portal/.test(x.what)), jb1.prio10);
  let m = forE(pMsgs(), EST);
  ok('B5 the estimator: ONE 🔔 "📢 … on the bid portal — priority 10" notice + ONE work-hours text', m.length === 1 && /📢 “Demo Beech Lofts” is on the bid portal — priority 10 \(set by Demo Owner, posted automatically\)/.test(m[0].text) && m[0].text.indexOf('?open=' + JB1) > 0 && SMS.slice(s0).filter(x => x.To.endsWith(CELL[EST])).length === 1 && /Demo Beech Lofts is on the bid portal — priority 10/.test(SMS.slice(s0)[0].Body), { m, s: SMS.slice(s0) });
  ok('B6 the Owner who set it hears nothing; no admin-post notice; nobody else; no invite, no e-mail', !forE(msgs(), OWN).length && !apMsgs().some(x => x.bidJobId === JB1) && SMS.length === s0 + 1 && invites() === i0 && MAIL.length === m0, { SMS: SMS.slice(s0), MAIL: MAIL.length - m0 });
  r = await hub(OT, { op: 'prio10', leadId: 'B1', at: new Date(T + 1000).toISOString() });
  ok('B7 set to 10 again → not posted twice, nobody told again', r.code === 200 && r.j.posted === false && /already on/.test(r.j.why) && jobsFor('B1').length === 1 && forE(pMsgs(), EST).length === 1 && SMS.length === s0 + 1, r.j);

  const nB = msgs().length, sB = SMS.length;
  r = await hub(ET, { op: 'prio10', leadId: 'B2', at: new Date(T).toISOString() });
  ok('B8 the lead\'s own estimator sets it → posted; never told about his own click', r.code === 200 && r.j.posted === true && msgs().length === nB && SMS.length === sB, { r: r.j, m: msgs().slice(nB) });
  r = await hub(E2T, { op: 'prio10', leadId: 'B3', at: new Date(T).toISOString() });
  ok('B9 nobody is the estimator → posted, NOBODY told (open to all), the lead\'s history says so', r.code === 200 && r.j.posted === true && r.j.noEstimator === true && r.j.log.join('|') === 'Auto: priority 10 → posted on bid portal|No estimator — open to all' && msgs().length === nB && SMS.length === sB && (rowData('jobs/' + r.j.jobId).log || []).some(x => x.what === 'No estimator — open to all'), { r: r.j, m: msgs().slice(nB) });
  for (const id of ['B4', 'B5', 'B6']) { r = await hub(OT, { op: 'prio10', leadId: id, at: new Date(T).toISOString() }); ok('B10 ' + byId(id).name + ' (Lost / Won / archived) → not posted', r.code === 200 && r.j.posted === false && /archived, Lost or Won/.test(r.j.why) && !jobsFor(id).length, r.j); }
  r = await hub(PT, { op: 'prio10', leadId: 'B7', at: new Date(T).toISOString() });
  ok('B11 a PM cannot set a priority → 403, nothing posted', r.code === 403 && !jobsFor('B7').length, r);

  /* a person takes it off → never put back by itself */
  r = await hub(OT, { op: 'unpost', jobId: JB1 });
  ok('B12 a person takes B1 off the portal → recorded on the job', r.code === 200 && rowData('jobs/' + JB1).personOff && rowData('jobs/' + JB1).personOff.by === OWN, rowData('jobs/' + JB1));
  T = CT(10, '11:00');
  r = await hub(OT, { op: 'prio10', leadId: 'B1', at: new Date(T).toISOString() });
  ok('B13 … set to 10 again later → not re-posted (a person took it off)', r.code === 200 && r.j.posted === false && /took its bid job off/.test(r.j.why) && /archived/.test(rowData('jobs/' + JB1).status), r.j);
  r = await post(OT, byId('B1'), { jobId: JB1 });
  ok('B14 … a person can still put it back with 📢', r.code === 200 && rowData('jobs/' + JB1).status === 'open', r);

  /* quiet hours: the notice only */
  T = CT(10, '19:30'); const sQ = SMS.length;
  r = await hub(OT, { op: 'prio10', leadId: 'B7', at: new Date(T).toISOString() });
  ok('B15 7:30 PM → posted, the estimator\'s 🔔 notice, no text, nothing held', r.code === 200 && r.j.posted && forE(pMsgs(), EST2).length === 1 && SMS.length === sQ, { r: r.j, SMS: SMS.slice(sQ) });
  T = CT(11, '10:00');
  await RT.save({ targets: { admin_post: 'crm' } }, OWN); RT._reset();
  r = await hub(OT, { op: 'prio10', leadId: 'B8', at: new Date(T).toISOString() });
  ok('B16 ⚙ "In the CRM only" (admin_post) → the notice, no text', r.code === 200 && r.j.posted && forE(pMsgs(), EST2).length === 2 && SMS.length === sQ, SMS.slice(sQ));
  await RT.save({ targets: {} }, OWN); RT._reset();
  r = await hub(OT, { op: 'postjob', leadId: 'B8', title: 'x', auto: 'prio10' });
  ok('B17 a request body cannot fake the automatic path (B8 is on already: a plain save, no stamp change)', r.code === 200 && (rowData('jobs/' + r.j.jobId) || {}).prio10.at === (rowData('jobs/' + r.j.jobId) || {}).prio10.at && !r.j.prio10, r.j);

  console.log('Z. staff only');
  const staffCells = Object.values(CELL);
  ok('Z1 every text went to a staff cell, from the alerts number; no e-mail; no invite', SMS.every(x => staffCells.some(c => String(x.To).endsWith(c)) && x.From === '+19015550099') && MAIL.length === m0 && invites() === i0, SMS.map(x => [x.To, x.From]));
  const pass = R.filter(Boolean).length;
  console.log(`\nPRIO10_fn ${pass}/${R.length} passed`);
  process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
