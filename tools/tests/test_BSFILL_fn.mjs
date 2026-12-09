// test_BSFILL_fn.mjs <build-dir> — patch BSFILL (owner 12/8, on the bid site's new-job form: "Manually entering this but I assume all info
// will be automatically put into here soon, idk if it's ready yet, make sure no duplicate info"). Offline: the REAL netlify functions
// (subportal.js, bid-hub.js, _lib/bid-portal.js) on qaa_world's in-memory Supabase. Made-up people, companies and jobs; nothing leaves this
// computer, nobody is contacted.
//   A. matching (_lib/bsfill.js): title words, street address (Ct = Court), plan room project #; a lead that became a CRM job is that job;
//      closed leads / jobs never; nothing typed / nothing alike → no matches
//   B. "Use this" data: every field the CRM has (title, address, due + time, our due, estimator, PM, visibility, role, owner / GC, scope,
//      site walk, questions due, requirements, plan links, files) — nothing made up, no customer phone / e-mail; a PM waiting for an Owner
//      is never filled in as the PM
//   C. crm-match: staff only (a sub → 403); jobs already on the portal listed; a CRM record already posted → onPortal
//   D. the save: linked to the same CRM lead / job and its PO (no second CRM job, no new PO); no match → saved as before
//   E. no second job: a new job with the same title + address, or the same CRM link → 409 with the existing id; the check action says so first
//   F. CRM files: copied on save; a bid form stays staff only (a sub never gets it); a file not on the record is ignored
//   G. the CRM's 📢 (bid-hub postjob): the job made on the bid site first is linked to the lead when it arrives (same id); a duplicate post is
//      refused with the existing id; the Lead Inbox's copy reuses the job
//   H. PM: an estimator's pick on a linked job waits for an Owner (pmPending); an Owner's pick is the PM
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, STORE, putRow, rowData, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
W.install();
const F = W.fns(BUILD), HT = F.hub._test, SP = F.sp._hub;
const BS = require(path.join(BUILD, 'netlify/functions/_lib/bsfill.js'));
const DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': '10.2.' + (R.length % 200) + '.1' }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const fresh = () => { try { SP.bsfCacheClear(); SP.poCacheClear(); } catch (e) {} };

/* ════ the world ════ */
const OWN = 'owner@grayco-cs.com', EST = 'est@grayco-cs.com', PM = 'pm@grayco-cs.com', PM2 = 'pm2@grayco-cs.com';
W.H.resetCloud(); W.H.cset('subs', []); W.H.cset('vendors', []);
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
  { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'u4', name: 'Demo PM Two', email: PM2, role: 'Project Manager', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: EST, name: 'Demo Estimator', role: 'staff', active: true }, { email: PM, name: 'Demo PM', role: 'pm', active: true }, { email: PM2, name: 'Demo PM Two', role: 'pm', active: true });
const SID = e => 'st_' + e.split('@')[0].replace(/[^a-z0-9]+/g, '_');
[OWN, EST, PM, PM2].forEach((e, i) => { putRow('users', SID(e), { id: SID(e), email: e, name: ['Demo Owner', 'Demo Estimator', 'Demo PM', 'Demo PM Two'][i], role: 'admin', approved: true, company: 'GrayCo', authUserId: 'auth-st' + i }, { user_id: SID(e), email: e }); ACC[e] = { pw: 'x', id: 'auth-st' + i }; });
const SUB = 'dan@demodrywall.test';
putRow('users', 'u_sub', { id: 'u_sub', role: 'sub', approved: true, email: SUB, name: 'Dan Demo', company: 'Demo Drywall LLC', trades: ['Drywall'], authUserId: 'auth-sub', emailVerifiedAt: ago(500) }, { user_id: 'u_sub', email: SUB }); ACC[SUB] = { pw: 'x', id: 'auth-sub' };
const PDF = n => W.PDF(n, 700);
['plans-a.pdf', 'bidform.pdf', 'specs.pdf', 'other-lead.pdf'].forEach(f => STORE.set('crm-files/leads/' + f, PDF(f)));
const LEAD1 = { id: 'L1', name: 'Demo Oak Court Clinic', address: '2817 Demo Oaks Ct', city: 'Memphis', state: 'TN', phone: '901-555-0100', email: 'customer@example.test', status: 'New',
  bidDue: DAY(10) + 'T14:00', estimator: 'Demo Estimator', pm: 'Demo PM', gc: 'Demo Builders Inc', type: 'Commercial', scope: 'Interior paint, 3 floors.', trades: ['Painting', 'Drywall'],
  preBid: DAY(4) + 'T09:30', preBidLocation: 'Main lobby', preBidMandatory: true, questionsDue: DAY(7), bondRequired: true, prevailingWage: true, bidNumber: 'PR-24117', autoPO: 'K482',
  plansLinks: [{ url: 'https://drive.google.com/drive/folders/demo1', label: 'Plans (Drive)' }], leadExtra: { planRoom: { url: 'https://planroom.example/p/24117', fields: { owner: 'Demo Health' } } },
  files: [{ ref: 'sb:crm-files/leads/plans-a.pdf', name: 'A-101 Plans.pdf', type: 'application/pdf', size: 700 }, { ref: 'sb:crm-files/leads/bidform.pdf', name: 'Bid Form.pdf', type: 'application/pdf', size: 700, category: 'bidform' },
    { ref: 'sb:crm-files/leads/specs.pdf', name: 'Specs Div 09.pdf', type: 'application/pdf', size: 700 }, { ref: 'sb:crm-files/leads/x.eml', name: 'invite.eml', kind: 'email' }] };
const LEAD2 = { id: 'L2', name: 'Demo River Warehouse', address: '55 Demo River Rd', city: 'Memphis', state: 'TN', status: 'New', bidDue: DAY(12), estimator: 'Demo Estimator', pmPending: { name: 'Demo PM Two', by: 'Demo Estimator' } };
const LEAD3 = { id: 'L3', name: 'Demo Lost Library', address: '9 Demo Lane', status: 'Lost' };
const LEAD4 = { id: 'L4', name: 'Demo Pine Hall', address: '700 Demo Pine Ave', status: 'New', pid: 'P2' };
const P1 = { id: 'P1', name: 'Demo Elm School Reroof', address: '1200 Demo Elm St, Memphis, TN', autoPO: 'B317', status: 'Bidding', pm: 'Demo PM', estimator: 'Demo Estimator' };
const P2 = { id: 'P2', name: 'Demo Pine Hall', address: '700 Demo Pine Ave', autoPO: 'C222', status: 'Bidding', leadId: 'L4' };
const P3 = { id: 'P3', name: 'Demo Closed Plaza', address: '4 Demo Plaza', autoPO: 'D101', status: 'Completed' };
const P4 = { id: 'P4', name: 'Demo Walnut Annex', address: '300 Demo Walnut St, Memphis, TN', autoPO: 'E404', status: 'Bidding', pm: 'Demo PM' };
const E1 = { id: 'E1', name: 'Demo Maple Office TI', address: '88 Demo Maple Blvd', estimator: 'Demo Estimator', scope: { text: 'Tenant finish-out.', inc: 'Framing', exc: 'Electrical' } };
W.H.cset('leads', [LEAD1, LEAD2, LEAD3, LEAD4]); W.H.cset('projects', [P1, P2, P3, P4]); W.H.cset('estimates', [E1]);
W.H.cset('projectDocs', [{ id: 'd1', pid: 'P1', name: 'Roof Plan.pdf', ref: 'sb:crm-files/leads/plans-a.pdf', cat: 'Plans' }]);
/* already on the portal */
putRow('jobs', 'j_posted', { id: 'j_posted', title: 'Demo Cedar Bank Remodel', address: '42 Demo Cedar Dr', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(9), postedAt: ago(30), postedBy: OWN, poNumber: 'Q900' }, { job_id: 'j_posted' });
putRow('jobs', 'j_p1', { id: 'j_p1', title: 'Demo Elm School Reroof', address: '1200 Demo Elm St', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(9), crmProjectId: 'P1', postedAt: ago(30), postedBy: OWN }, { job_id: 'j_p1' });
const OT = tokOf(OWN), ET = tokOf(EST), STK = tokOf(SUB);

/* ════ A. matching (pure) ════ */
const data = { leads: [LEAD1, LEAD2, LEAD3, LEAD4], projects: [P1, P2, P3], estimates: [E1], projectDocs: [{ id: 'd1', pid: 'P1', name: 'Roof Plan.pdf', ref: 'sb:crm-files/leads/plans-a.pdf', cat: 'Plans' }],
  users: [{ name: 'Demo Estimator', email: EST }, { name: 'Demo PM', email: PM }, { name: 'Demo PM Two', email: PM2 }] };
const ids = m => m.crm.map(c => c.kind + ':' + c.id);
let m = BS.match({ title: 'oak court clinic' }, data, []);
ok('A1 title words ("oak court clinic") → the open lead', ids(m)[0] === 'lead:L1', ids(m));
m = BS.match({ title: 'x', address: '2817 Demo Oaks Court' }, data, []);
ok('A2 the street address (Court = Ct, no city typed) → the lead', ids(m)[0] === 'lead:L1' && /address/.test(m.crm[0].why), m.crm[0]);
m = BS.match({ title: 'Bid PR-24117' }, data, []);
ok('A3 the plan room project # in the title → the lead', ids(m)[0] === 'lead:L1' && /project #/.test(m.crm[0].why), ids(m));
m = BS.match({ title: 'Demo Pine Hall' }, data, []);
ok('A4 a lead that became a CRM job is that job (one match, the CRM job), with its PO', ids(m).join() === 'project:P2' && m.crm[0].po === 'C222', ids(m));
ok('A5 closed leads / CRM jobs never match; an estimate matches', !ids(BS.match({ title: 'Demo Lost Library' }, data, [])).length && !ids(BS.match({ title: 'Demo Closed Plaza' }, data, [])).length && ids(BS.match({ title: 'maple office ti' }, data, []))[0] === 'estimate:E1');
ok('A6 fewer than 4 characters / nothing alike → no matches (the form works as now)', !ids(BS.match({ title: 'Oak' }, data, [])).length && !ids(BS.match({ title: 'Brand new unrelated thing', address: '1 Nowhere Way' }, data, [])).length);

/* ════ B. the fill ════ */
const c1 = BS.match({ title: 'Demo Oak Court Clinic' }, data, []).crm[0], f = c1.fill;
const want = { title: 'Demo Oak Court Clinic', address: '2817 Demo Oaks Ct, Memphis, TN', ourDue: DAY(10), ourDueTime: '14:00', bidDueTime: '14:00', grayCoRole: 'sub', ownerGc: 'Demo Builders Inc', projectType: 'commercial', scope: 'Interior paint, 3 floors.', questionsDue: DAY(7), bidNumber: 'PR-24117', po: 'K482' };
const bad = Object.keys(want).filter(k => f[k] !== want[k]).map(k => [k, f[k]]);
ok('B1 Use this: title, address, our due + time, sub due time, GrayCo\'s role, owner / GC, project type, scope, questions due, project #, the lead\'s PO', !bad.length, bad);
ok('B2 the sub due date is the CRM\'s rule (1 business day before ours)', f.bidDueDate === BS.subDue(DAY(10)) && f.bidDueDate < DAY(10), f.bidDueDate);
ok('B3 estimator + PM as staff (name + e-mail); trades only suggested', f.estimator && f.estimator.email === EST && f.pm && f.pm.email === PM && JSON.stringify(f.tradesSuggested) === '["Painting","Drywall"]', [f.estimator, f.pm, f.tradesSuggested]);
ok('B4 site walk, requirements, plan links (+ the plan room)', f.siteWalk && f.siteWalk.date === DAY(4) && f.siteWalk.time === '09:30' && f.siteWalk.location === 'Main lobby' && f.siteWalk.mandatory === true
  && f.requirements.bond === true && f.requirements.prevailingWage === true && f.plansLinks.length === 2 && f.plansLinks.some(l => l.label === 'Plan room'), [f.siteWalk, f.requirements, f.plansLinks]);
ok('B5 files: the lead\'s plan files (never an e-mail), a bid form keeps category bidform', c1.files.length === 3 && c1.files.find(x => x.name === 'Bid Form.pdf').category === 'bidform' && !c1.files.some(x => /eml/.test(x.name)), c1.files);
ok('B6 nothing made up, never the customer\'s phone / e-mail; no visibility the CRM does not have', !/901-555-0100|customer@example/.test(JSON.stringify(c1)) && f.visibility === undefined && f.startDate === undefined);
const f2 = BS.match({ title: 'Demo River Warehouse' }, data, []).crm[0].fill;
ok('B7 a PM waiting for an Owner (pmPending) is not filled in as the PM', !f2.pm && f2.pmPending && f2.pmPending.name === 'Demo PM Two', f2);

/* ════ C. crm-match ════ */
fresh();
let r = await call(STK, { action: 'crm-match', title: 'Demo Oak Court Clinic' });
ok('C1 a sub never gets CRM matches (403)', r.code === 403, r);
r = await call(ET, { action: 'crm-match', title: 'Demo Oak Court Clinic' });
ok('C2 staff: the lead with its fill, link and files; me.owner false for an estimator', r.code === 200 && r.j.crm[0].id === 'L1' && r.j.crm[0].link.leadId === 'L1' && r.j.crm[0].fill.title && r.j.me.owner === false, r.j);
r = await call(OT, { action: 'crm-match', title: 'Demo Cedar Bank Remodel' });
ok('C3 a job already on the portal is listed (open it), me.owner true for an Owner', r.j.portal && r.j.portal[0] && r.j.portal[0].id === 'j_posted' && r.j.me.owner === true, r.j);
r = await call(OT, { action: 'crm-match', title: 'Demo Elm School Reroof' });
ok('C4 a CRM job already posted → onPortal (its bid job), not "Use this"', r.j.crm[0] && r.j.crm[0].id === 'P1' && r.j.crm[0].onPortal && r.j.crm[0].onPortal.id === 'j_p1', r.j.crm);

/* ════ D. the save ════ */
const jobRec = (id, extra) => Object.assign({ id, title: '', address: '', bidDueDate: DAY(8), pmId: SID(OWN), estimatorId: SID(EST), visibility: 'public', bidResultsSharing: 'private', grayCoRole: 'gc', tradesSought: '', scope: '', specifications: '', notes: '', tradeScopes: [], plans: [], scopeDocs: [], specDocs: [], status: 'open', createdBy: SID(OWN), createdAt: new Date().toISOString() }, extra);
const nJobs = () => rowsOf('jobs').length;
let n0 = nJobs(); fresh();
r = await call(OT, { action: 'save', key: 'jobs', upsert: [jobRec('j_new1', Object.assign({}, f, { estimator: undefined, pm: undefined, pmId: SID(PM), _crmLink: { leadId: 'L1', pid: '', estId: '' }, crmLinkedVia: 'bid-site' }))], del: [] });
let j1 = rowData('jobs/j_new1') || {};
ok('D1 Use this + Save → ONE new bid job linked to the CRM lead, its PO the lead\'s (K482), no new PO / CRM job', r.code === 200 && nJobs() === n0 + 1 && j1.crmLeadId === 'L1' && j1.poNumber === 'K482' && !j1.crmProjectId, { code: r.code, j: r.j, po: j1.poNumber, lead: j1.crmLeadId });
ok('D2 the CRM\'s lists are not touched (still 4 CRM jobs)', JSON.parse(JSON.stringify(W.H.cloud.get('projects').value)).length === 4, W.H.cloud.get('projects'));
fresh();
r = await call(OT, { action: 'save', key: 'jobs', upsert: [jobRec('j_new2', { title: 'Demo Walnut Annex', address: '300 Demo Walnut St, Memphis, TN', _crmLink: { pid: 'P4' }, crmLinkedVia: 'bid-site' })], del: [] });
const j2 = rowData('jobs/j_new2') || {};
ok('D3 linked to a CRM job → that job and ITS PO (E404)', r.code === 200 && j2.crmProjectId === 'P4' && j2.poNumber === 'E404', { r: r.j, j2: { pid: j2.crmProjectId, po: j2.poNumber } });
fresh();
r = await call(OT, { action: 'save', key: 'jobs', upsert: [jobRec('j_plain', { title: 'Demo Unmatched Shed', address: '3 Demo Nowhere Rd' })], del: [] });
const jp = rowData('jobs/j_plain') || {};
ok('D4 no match, no link → saved as before (no CRM link, its own PO)', r.code === 200 && !jp.crmLeadId && !jp.crmProjectId && !jp.crmLinkedVia && /^[A-Z]{1,2}\d{3,4}$/.test(jp.poNumber || ''), jp);
fresh();
r = await call(OT, { action: 'save', key: 'jobs', upsert: [jobRec('j_bad', { title: 'Demo Ghost', _crmLink: { leadId: 'NOPE' } })], del: [] });
ok('D5 a link to a CRM record that is not there → refused, nothing saved', r.code === 404 && !rowData('jobs/j_bad'), r);

/* ════ E. no second job ════ */
n0 = nJobs(); fresh();
r = await call(OT, { action: 'save', key: 'jobs', upsert: [jobRec('j_dup1', { title: 'Demo Cedar Bank Remodel', address: '42 Demo Cedar Drive' })], del: [] });
ok('E1 the same title + street address as a posted job → 409 with the existing id; nothing saved', r.code === 409 && r.j.existingId === 'j_posted' && r.j.duplicate === true && nJobs() === n0 && /Already on the bid portal/.test(r.j.error), r);
r = await call(OT, { action: 'save', key: 'jobs', upsert: [jobRec('j_dup2', { title: 'Something else', address: '', _crmLink: { leadId: 'L1' } })], del: [] });
ok('E2 the same CRM link (the lead already has a bid job) → 409 with that job', r.code === 409 && r.j.existingId === 'j_new1', r);
r = await call(OT, { action: 'crm-match', title: 'Demo Cedar Bank Remodel', address: '42 Demo Cedar Dr', check: true });
ok('E3 the form\'s check says it first (dup → the existing id)', r.j.dup && r.j.dup.id === 'j_posted', r.j);
r = await call(OT, { action: 'crm-match', title: 'Demo Cedar Bank Remodel', address: '77 Other St', check: true });
ok('E4 same title, another address → not a duplicate', r.code === 200 && !r.j.dup, r.j);
r = await call(OT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, rowData('jobs/j_posted'), { scope: 'Edited scope.' })], del: [] });
ok('E5 editing the existing job is still a normal save', r.code === 200 && rowData('jobs/j_posted').scope === 'Edited scope.', r);

/* ════ F. CRM files ════ */
r = await call(OT, { action: 'crm-files', jobId: 'j_new1', refs: ['sb:crm-files/leads/plans-a.pdf', 'sb:crm-files/leads/bidform.pdf', 'sb:crm-files/leads/other-lead.pdf', 'sb:crm-files/leads/x.eml'] });
j1 = rowData('jobs/j_new1') || {}; const pl1 = (rowData('plans/j_new1') || {}).items || [];
ok('F1 the record\'s files copied (2), a file not on the record / an e-mail ignored', r.code === 200 && r.j.files === 2 && pl1.length === 2 && j1.crmFileRefs.length === 2, { r: r.j, pl1 });
ok('F2 the bid form keeps category bidform + 🔒 staff only', pl1.some(x => x.name === 'Bid Form.pdf' && x.category === 'bidform' && x.vis === 'staff'), pl1);
r = await call(OT, { action: 'crm-files', jobId: 'j_new1', refs: ['sb:crm-files/leads/plans-a.pdf'] });
ok('F3 again → nothing copied twice', r.j.files === 0 && ((rowData('plans/j_new1') || {}).items || []).length === 2, r.j);
r = await call(STK, { action: 'crm-files', jobId: 'j_new1', refs: ['sb:crm-files/leads/specs.pdf'] });
ok('F4 a sub cannot copy CRM files (403)', r.code === 403, r);
putRow('invites', 'inv_bs', { id: 'inv_bs', jobId: 'j_new1', email: SUB }, { job_id: 'j_new1', email: SUB });
r = await call(STK, { action: 'load', keys: ['jobs', 'plans:j_new1'] });
const sj = ((r.j.data && r.j.data.jobs) || []).find(j => j.id === 'j_new1') || {}, sp = (r.j.data && r.j.data['plans:j_new1']) || [];
ok('F5 a sub sees the plans, never the bid form, never our due / owner-GC', r.code === 200 && /A-101 Plans/.test(JSON.stringify(sp)) && !/Bid Form/.test(JSON.stringify([sj, sp])) && !sj.ourDue && !sj.ownerGc, { sj: Object.keys(sj), sp: sp.map(x => x.name) });

/* ════ G. the CRM's 📢 and the Lead Inbox ════ */
const OWHO = { ok: true, email: OWN, name: 'Demo Owner', admin: true, estimator: false, canInvite: true };
/* a job made on the bid site FIRST (no CRM link), then the lead arrives in the CRM and is posted from 📢 */
putRow('jobs', 'j_first', { id: 'j_first', title: 'Demo Birch Dental', address: '18 Demo Birch Way', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(9), createdBy: SID(OWN), poNumber: 'Z555' }, { job_id: 'j_first' });
W.H.cset('leads', [LEAD1, LEAD2, LEAD3, LEAD4, { id: 'L5', name: 'Demo Birch Dental', address: '18 Demo Birch Way', status: 'New', bidDue: DAY(11) }, { id: 'L7', name: 'Demo Spruce Depot', address: '61 Demo Spruce Rd', status: 'New', pm: 'Demo PM' }]); fresh();
n0 = nJobs();
let pr = await HT.postjob(OWHO, { leadId: 'L5', title: 'Demo Birch Dental', address: '18 Demo Birch Way', visibility: 'private', trades: ['Painting'] });
const jf = rowData('jobs/j_first') || {};
ok('G1 the lead arriving later is linked to the job made on the bid site first — same id, no second job', pr.ok && pr.jobId === 'j_first' && pr.linkedExisting === true && nJobs() === n0 && jf.crmLeadId === 'L5' && jf.poNumber === 'Z555', { pr, n: nJobs() - n0, lead: jf.crmLeadId, po: jf.poNumber });
pr = await HT.postjob(OWHO, { title: 'Demo Cedar Bank Remodel', address: '42 Demo Cedar Dr.', visibility: 'private', trades: ['Painting'] });
ok('G2 ＋ New bid job in the CRM that is already on the portal → refused with the existing id', pr.code === 409 && pr.existingId === 'j_posted' && pr.duplicate && nJobs() === n0, pr);
const hr = await F.hub.handler({ httpMethod: 'POST', headers: { origin: 'https://app.local', authorization: 'Bearer ' + OT }, body: JSON.stringify({ op: 'postjob', title: 'Demo Cedar Bank Remodel', address: '42 Demo Cedar Dr', visibility: 'private', trades: ['Painting'] }) });
let hj = {}; try { hj = JSON.parse(hr.body); } catch (e) {}
ok('G3 bid-hub answers 409 with existingId (the CRM sheet says "Already on the bid portal")', hr.statusCode === 409 && hj.existingId === 'j_posted', { code: hr.statusCode, hj });
pr = await HT.postjob(OWHO, { leadId: 'L1', title: 'Demo Oak Court Clinic', address: '2817 Demo Oaks Ct', visibility: 'private', trades: ['Painting'] });
ok('G4 📢 for a lead already linked on the bid site → that same job', pr.ok && pr.jobId === 'j_new1' && nJobs() === n0, pr);
pr = await HT.postjob(OWHO, { leadId: 'L2', title: 'Demo Cedar Bank Remodel', address: '42 Demo Cedar Dr', visibility: 'private', trades: ['Painting'] });
ok('G5 a lead posted with the title + address of a portal job not linked to anything → linked to it, still one job', pr.ok && pr.jobId === 'j_posted' && nJobs() === n0, pr);
pr = await HT.postjob(OWHO, { leadId: 'L6', title: 'Demo Birch Dental', address: '18 Demo Birch Way', visibility: 'private', trades: ['Painting'] });
ok('G6 another lead with the same title + address as a job linked to a different lead → refused with its id, never merged', pr.code === 409 && pr.existingId === 'j_first' && nJobs() === n0, pr);
/* the Lead Inbox's bid-portal copy */
const BP = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'))._lib.portalApi();
n0 = nJobs();
const dr = await BP.draft({ id: 'LI-demo-1', title: 'Demo Birch Dental', address: '18 Demo Birch Way', bidDue: DAY(11), files: [] });
ok('G7 the Lead Inbox copy of a job already on the portal → that job, no second row, nothing rewritten', dr.ok && dr.state === 'linked' && dr.jobId === 'j_first' && nJobs() === n0 && rowData('jobs/j_first').title === 'Demo Birch Dental' && !rowData('jobs/j_first').leadInbox, dr);
const dr2 = await BP.draft({ id: 'LI-demo-2', title: 'Demo Brand New Inbox Job', address: '5 Demo Fresh St', bidDue: DAY(11), files: [] });
ok('G8 a Lead Inbox item with no match → its own draft as before', dr2.ok && dr2.state === 'draft' && nJobs() === n0 + 1, dr2);

/* ════ H. the PM rule ════ */
fresh();
r = await call(ET, { action: 'save', key: 'jobs', upsert: [jobRec('j_pm1', { title: 'Demo Maple Office TI', address: '88 Demo Maple Blvd', pmId: SID(PM2), _pmName: 'Demo PM Two', _crmLink: { estId: 'E1' }, crmLinkedVia: 'bid-site' })], del: [] });
const jm = rowData('jobs/j_pm1') || {};
ok('H1 an estimator picks the PM on a linked job → waiting for an Owner (pmPending), not the PM', r.code === 200 && jm.pmPending && jm.pmPending.id === SID(PM2) && jm.pmId !== SID(PM2) && jm.crmEstId === 'E1', { code: r.code, j: r.j, pmId: jm.pmId, pend: jm.pmPending });
r = await call(ET, { action: 'save', key: 'jobs', upsert: [Object.assign({}, jm, { pmId: SID(PM2) })], del: [] });
ok('H2 the same page saving again does not make it the PM', rowData('jobs/j_pm1').pmId !== SID(PM2) && rowData('jobs/j_pm1').pmPending.id === SID(PM2), rowData('jobs/j_pm1'));
r = await call(OT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, rowData('jobs/j_pm1'), { pmId: SID(PM2) })], del: [] });
ok('H3 an Owner picks the one waiting → the PM, nothing waiting', rowData('jobs/j_pm1').pmId === SID(PM2) && !rowData('jobs/j_pm1').pmPending, rowData('jobs/j_pm1'));
fresh();
r = await call(OT, { action: 'save', key: 'jobs', upsert: [jobRec('j_pm2', { title: 'Demo Spruce Depot', address: '61 Demo Spruce Rd', pmId: SID(PM2), _crmLink: { leadId: 'L7' }, crmLinkedVia: 'bid-site' })], del: [] });
ok('H4 an Owner\'s own pick on a new linked job is the PM at once', r.code === 200 && rowData('jobs/j_pm2').pmId === SID(PM2) && !rowData('jobs/j_pm2').pmPending, rowData('jobs/j_pm2'));
r = await call(ET, { action: 'save', key: 'jobs', upsert: [Object.assign({}, rowData('jobs/j_plain'), { pmId: SID(PM2) })], del: [] });
ok('H5 a job not made through "Use this" works as before (an estimator\'s PM pick is saved)', rowData('jobs/j_plain').pmId === SID(PM2) && !rowData('jobs/j_plain').pmPending);

const pass = R.filter(Boolean).length;
console.log(`\n${pass}/${R.length} passed`);
process.exit(pass === R.length ? 0 : 1);
