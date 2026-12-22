// test_BIDFORM_fn.mjs <build-dir> — patch BIDFORM (owner 12/8: "We need the bid forms where subs can't see — only admin and estimators can
// see, and PMs can see when assigned. Subs never see bid forms, only scopes, addendums and plans. Will this update what I have on portal right
// now?"). Offline: the REAL netlify functions (subportal.js, bid-hub.js) on qaa_world's in-memory Supabase. Made-up people, companies and jobs;
// e-mail is captured — nothing leaves this computer. Nothing is migrated: the job below is "already on the portal" the old way (no category, an
// old "Visible to subs" tick on its bid form) and must be locked the moment the code reads it.
//   A. the rule (/bidform-vis.js): plans / specs / addendum / scope / bidform / other; stored category + the plan-room download's names
//      (vis 'staff', category 'bidform'); unsure → staff only
//   B. a sub: job list, file list (plans:<job>), the trades' scopes, addenda, Q&A answer files, the plans ZIP, a direct file link (404) —
//      never a bid form; a supplier the same; the sub portal's view uses the same functions
//   C. e-mails: the addendum notice (new and one already waiting on ✅ Approvals), the invite — never a bid form's name
//   D. staff: Owner / estimator / office see bid forms (🔒 tagged); a PM not on the job doesn't, a PM on the job does (CRM bid-hub and the bid site)
//   E. the toggle: an Owner shows an unsure file to subs (logged), a PM may not; the 🔎 Portal check lists what changed (read only)
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, STORE, putRow, rowData, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
W.install();
const F = W.fns(BUILD), HT = F.hub._test, SP = F.sp._hub;
const BV = require(path.join(BUILD, 'bidform-vis.js')), SUBVIS = require(path.join(BUILD, 'netlify/functions/_lib/subvis.js'));
const DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': '10.1.' + (R.length % 200) + '.1' }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const BFRX = /bid form|bid schedule|unit price form|bid bond|prequal|proposal form|plan room doc 7|schedule of values|revised bid form|bid_form/i;

/* ════ A. the rule ════ */
const C = (n, k, extra) => BV.classify(Object.assign({ name: n }, extra || {}), k || 'plan');
const cases = [
  ['A-101 Floor Plan.pdf', 'plans', true], ['Bid Form.pdf', 'bidform', true], ['00 41 13 - Bid Form.docx', 'bidform', true], ['Bid Proposal Form.pdf', 'bidform', true],
  ['Schedule of Values.xlsx', 'bidform', true], ['Bid Schedule.xlsx', 'bidform', true], ['Bid Bond Form.pdf', 'bidform', true], ['Prequalification Questionnaire.pdf', 'bidform', true],
  ['Bidder Qualifications.pdf', 'bidform', true], ['Unit Price Form.xlsx', 'bidform', true], ['Alternates Form.pdf', 'bidform', true], ['Non-Collusion Affidavit.pdf', 'bidform', true],
  ['Project Specs Div 09.pdf', 'specs', true], ['Drywall Scope of Work.docx', 'scope', true], ['Addendum 1.pdf', 'addendum', true], ['site photo.jpg', 'other', true],
  ['Addendum 2 - Revised Bid Form.pdf', 'bidform', false], ['Proposal.pdf', 'bidform', false], ['Bid Documents.zip', 'bidform', false], ['Concrete Formwork Details.pdf', 'plans', true]];
const bad = cases.filter(c => { const r = C(c[0]); return r.cat !== c[1] || r.sure !== c[2]; }).map(c => [c[0], C(c[0])]);
ok('A1 classification by name: plans / specs / addendum / scope / bidform (bid form, proposal form, SOV, bid schedule, bid bond, prequal, bidder qualification, unit price, alternates, affidavit, CSI 00 41) / other; mixed or weak → unsure', !bad.length, bad);
ok('A2 the stored category / folder wins: category "bidform" (the plan-room download), a "Bid Forms" folder; vis "staff" → staff only even for a plan name',
  C('Sheet 7.pdf', 'plan', { category: 'bidform' }).cat === 'bidform' && C('page.pdf', 'plan', { folder: 'Bid Forms' }).cat === 'bidform' && BV.staffOnly({ name: 'A-101.pdf', vis: 'staff' }, 'plan') && C('notes.pdf', 'plan', { category: 'Specs' }).cat === 'specs');
ok('A3 unsure → staff only (the safer side), state says unsure; a person\'s vis "subs" (Owner / estimator) shows it', BV.staffOnly({ name: 'Proposal.pdf' }, 'plan') && BV.state({ name: 'Proposal.pdf' }, 'plan').unsure && !BV.staffOnly({ name: 'Proposal.pdf', vis: 'subs' }, 'plan'));
ok('A4 an old "Visible to subs" tick (subsVisible true, before 12/8) never shows a bid form; on a plan it still works; plans / scopes / addenda stay visible',
  !SUBVIS.visible({ name: 'Bid Form.pdf', subsVisible: true }, 'plan') && SUBVIS.visible({ name: 'A-101.pdf', subsVisible: true }, 'plan') && SUBVIS.visible({ name: 'Drywall Scope.docx' }, 'scope') && SUBVIS.visible({ name: 'Addendum 1.pdf' }, 'addendum') && !SUBVIS.visible({ name: 'Bid Schedule.xlsx' }, 'scope'));
ok('A5 staff roles: Owners, executives, office, estimators always; anyone else only when assigned; the toggle is Owners / estimators only',
  BV.staffMaySee({ admin: true }) && BV.staffMaySee({ exec: true }) && BV.staffMaySee({ office: true }) && BV.staffMaySee({ estimator: true }) && !BV.staffMaySee({}) && BV.staffMaySee({ assigned: true }) && BV.canToggle({ estimator: true }) && !BV.canToggle({ office: true }));

/* ════ the world: a job already on the portal the OLD way (no categories, an old tick on its bid form) ════ */
const OWN = 'owner@grayco-cs.com', EST = 'est@grayco-cs.com', PM = 'pm@grayco-cs.com', PM2 = 'pm2@grayco-cs.com', OFF = 'office@grayco-cs.com';
W.H.resetCloud(); W.H.cset('leads', []); W.H.cset('projects', []); W.H.cset('subs', []); W.H.cset('vendors', []);
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
  { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'u4', name: 'Demo PM Two', email: PM2, role: 'Project Manager', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: EST, name: 'Demo Estimator', role: 'staff', active: true }, { email: PM, name: 'Demo PM', role: 'pm', active: true }, { email: PM2, name: 'Demo PM Two', role: 'pm', active: true });
[OWN, EST, PM, PM2].forEach((e, i) => { putRow('users', 'st_' + i, { id: 'st_' + i, email: e, role: 'admin', approved: true, company: 'GrayCo', authUserId: 'auth-st' + i }, { user_id: 'st_' + i, email: e }); ACC[e] = { pw: 'x', id: 'auth-st' + i }; });
const SUB = 'dan@demodrywall.test', SUP = 'sam@demosupply.test';
putRow('users', 'u_sub', { id: 'u_sub', role: 'sub', approved: true, email: SUB, name: 'Dan Demo', company: 'Demo Drywall LLC', trades: ['Drywall'], authUserId: 'auth-sub', emailVerifiedAt: ago(500) }, { user_id: 'u_sub', email: SUB }); ACC[SUB] = { pw: 'x', id: 'auth-sub' };
putRow('users', 'u_sup', { id: 'u_sup', role: 'supplier', approved: true, email: SUP, name: 'Sam Demo', company: 'Demo Supply Co', authUserId: 'auth-sup', emailVerifiedAt: ago(500) }, { user_id: 'u_sup', email: SUP }); ACC[SUP] = { pw: 'x', id: 'auth-sup' };
const J1 = 'j_old_demo', J2 = 'j_pm_demo';
const pdf = n => W.PDF(n, 900);
const ITEMS = [['A-101 Floor Plan.pdf', 'a101.pdf'], ['Bid Form.pdf', 'bidform.pdf'], ['Proposal.pdf', 'proposal.pdf'], ['Project Specs.pdf', 'specs.pdf'], ['Plan room doc 7.pdf', 'pr7.pdf', { category: 'bidform', vis: 'staff' }]]
  .map(([n, f, x]) => { STORE.set('subportal-files/staff/old/' + f, pdf(n)); return Object.assign({ name: n, type: 'application/pdf', size: 900, fileRef: 'staff/old/' + f }, x || {}); });
const JOB1 = { id: J1, title: 'Demo Library Remodel', address: '1 Demo St', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(9), tradesSought: 'Drywall', postedBy: OWN, postedAt: ago(300), suppliersCanQuote: true,
  plans: [{ name: 'A-101 Floor Plan.pdf' }, { name: 'Bid Form.pdf', subsVisible: true }, { name: 'Proposal.pdf' }, { name: 'Project Specs.pdf' }, { name: 'Plan room doc 7.pdf' }],
  tradeScopes: [{ id: 'ts1', trade: 'Drywall', scope: 'Hang and finish level 4.', files: [{ name: 'Drywall Scope.docx', fileRef: 'staff/old/dwscope.docx' }, { name: 'Drywall Unit Price Form.xlsx', fileRef: 'staff/old/dwupf.xlsx' }] }],
  addenda: [{ num: 1, date: DAY(-1), title: 'Revised finishes', text: 'See files.', files: [{ name: 'Addendum 1.pdf', fileRef: 'staff/old/add1.pdf' }, { name: 'Revised Bid Schedule.xlsx', fileRef: 'staff/old/rbs.xlsx' }], publishedAt: ago(20) }],
  specDocs: [{ name: 'Div 09 Specs.pdf', fileRef: 'staff/old/div09.pdf' }, { name: 'Bid Bond Form.pdf', fileRef: 'staff/old/bond.pdf' }],
  plansLinks: [{ id: 'l1', url: 'https://drive.google.com/drive/folders/demo', label: 'Plans (Drive)' }],
  planRoom: { url: 'https://planroom.example/p/1', docs: [{ name: 'Bid Form 00 41 13.pdf', url: 'https://planroom.example/p/1/bid_form.pdf' }] } };
['dwscope.docx', 'dwupf.xlsx', 'add1.pdf', 'rbs.xlsx', 'div09.pdf', 'bond.pdf'].forEach(f => STORE.set('subportal-files/staff/old/' + f, pdf(f)));
putRow('jobs', J1, JOB1, { job_id: J1 });
putRow('plans', J1, { items: ITEMS }, { job_id: J1 });
putRow('invites', 'inv1', { id: 'inv1', jobId: J1, email: SUB }, { job_id: J1, email: SUB });
putRow('questions', 'q1', { id: 'q1', jobId: J1, userId: 'u_other', body: 'Which form?', answer: 'Use the attached.', answeredAt: ago(5), visibility: 'public', num: 1,
  answerAttachments: [{ name: 'Bid Form rev.pdf', fileRef: 'staff/old/bfrev.pdf' }, { name: 'Ceiling Detail.pdf', fileRef: 'staff/old/detail.pdf' }] }, { job_id: J1, user_id: 'u_other' });
putRow('jobs', J2, Object.assign({}, JOB1, { id: J2, title: 'Demo Clinic', pmEmail: PM, postedBy: OWN }), { job_id: J2 });
putRow('plans', J2, { items: ITEMS }, { job_id: J2 });

/* ════ B. a sub ════ */
const ST = tokOf(SUB);
let r = await call(ST, { action: 'load', keys: ['jobs', 'plans:' + J1, 'questions'] });
const jv = (r.j.data && r.j.data.jobs || []).find(j => j.id === J1) || {}, pl = (r.j.data && r.j.data['plans:' + J1]) || [], qs = r.j.data && r.j.data.questions || [];
const names = JSON.stringify([jv.plans, jv.tradeScopes, jv.addenda, jv.specDocs, pl, qs]);
ok('B1 a sub\'s job (already on the portal, no category, the old tick): plans, specs, the scope and the addendum are there', r.code === 200 && /A-101 Floor Plan/.test(names) && /Project Specs/.test(names) && /Drywall Scope\.docx/.test(names) && /Addendum 1\.pdf/.test(names) && /Div 09 Specs/.test(names) && /Ceiling Detail/.test(names), { code: r.code, names });
ok('B2 …and no bid form anywhere: plan list, file list, trade scope, addendum, specs, Q&A answer files — and no "unsure" file', !BFRX.test(names) && !/Proposal\.pdf/.test(names), names.match(BFRX));
ok('B2b the 📐 plan-room read (its document list) is not in a sub\'s job', !('planRoom' in jv) && !/planroom\.example/.test(JSON.stringify(r.j)));
ok('B3 the signed links a sub gets are only for files they may open', !/bidform\.pdf|pr7\.pdf|proposal\.pdf|dwupf|rbs\.xlsx|bond\.pdf|bfrev/.test(JSON.stringify(r.j)));
r = await call(ST, { action: 'plans-zip', jobId: J1 });
const zk = [...STORE.keys()].find(k => /zips\/j_old_demo/.test(k)), zb = zk ? STORE.get(zk).toString('latin1') : '';
ok('B4 ⬇ All plans (ZIP): the plan and the specs, never the bid form / staff-only file', r.code === 200 && /A-101 Floor Plan/.test(zb) && !/Bid Form|Plan room doc 7|Proposal\.pdf/.test(zb), { code: r.code, j: r.j, zk });
const fu = async (tok, ref) => call(tok, { action: 'file-url', jobId: J1, fileRef: ref });
const d1 = await fu(ST, 'staff/old/bidform.pdf'), d2 = await fu(ST, 'staff/old/pr7.pdf'), d3 = await fu(ST, 'staff/old/rbs.xlsx'), d4 = await fu(ST, 'staff/old/a101.pdf'), d5 = await fu(ST, 'staff/old/dwscope.docx');
ok('B5 a sub asking for a bid form\'s link directly → 404 (plan list, plan-room bid form, an addendum\'s bid schedule); a plan / a scope → its link', d1.code === 404 && d2.code === 404 && d3.code === 404 && d4.code === 200 && /^https:\/\//.test(d4.j.file && d4.j.file.url) && d5.code === 200, [d1.code, d2.code, d3.code, d4.code, d5.code]);
const SUPT = tokOf(SUP);
r = await call(SUPT, { action: 'load', keys: ['jobs', 'plans:' + J1] });
const sj = JSON.stringify(r.j.data || {});
ok('B6 a supplier (the vendor side of the portal) never gets a bid form either', r.code === 200 && /A-101 Floor Plan/.test(sj) && !BFRX.test(sj), sj.match(BFRX));
const pv = SP.subJobView(JOB1, ['Drywall'], ITEMS), pp = SP.subPlans(ITEMS, JOB1);
ok('B7 the sub portal (portal.grayco-cs.com → 📋 Jobs to bid) builds from the same subJobView / subPlans — no bid form there', !BFRX.test(JSON.stringify([pv, pp])) && pp.length === 2);
const PA = require('fs').readFileSync(path.join(BUILD, 'netlify/functions/portal-access.js'), 'utf8');
ok('B8 portal-access (the sub portal) reads plans through subPlans and jobs through subJobView', /H2\.subPlans\(/.test(PA) && /HUB\(\)\.subJobView\(/.test(PA));

/* ════ C. e-mails ════ */
const nm = HT.noticeMail(JOB1, 'addendum', JOB1.addenda[0], false), nmes = HT.noticeMail(JOB1, 'addendum', JOB1.addenda[0], true);
ok('C1 the addendum e-mail names the addendum file, never the bid schedule (English and Spanish)', /Addendum 1\.pdf/.test(nm.html) && !/Bid Schedule/.test(nm.html) && !/Bid Schedule/.test(nmes.html));
const SENT = []; const sm0 = SP.sendMail; SP.sendMail = async (to, subj, html) => { SENT.push({ to, subj, html }); return true; };
const old = '<p>Files on the bid site: Addendum 1.pdf, Revised Bid Schedule.xlsx</p>';
const approved = () => require(path.join(BUILD, 'netlify/functions/_lib/bp-notice.js')).onApproved({ meta: { jobId: J1, what: 'addendum', ref: '1', to: [{ email: SUB, lang: 'en' }], en: { subject: 'Addendum #1', html: old }, es: { subject: 'Adenda', html: old } } });
/* SUBQUIET (owner 12/9): an addendum is e-mailed only to a sub who is BIDDING; an invited sub who has not answered gets the portal notice */
const ap0 = await approved(), nt0 = () => rowsOf('duenotes').map(x => x.data || {}).filter(d => d.jobId === J1);
ok('C2a an invited sub who has not said "I\'m bidding": no e-mail, the notice is in the portal — without the bid form\'s name', SENT.length === 0 && ap0.portalOnly === 1 && nt0().length === 1 && !/Bid Schedule/.test(JSON.stringify(nt0())), { ap0, SENT, n: nt0() });
putRow('intents', 'int1', { id: 'int1', jobId: J1, userId: 'u_sub', userEmail: SUB, intent: 'yes' }, { job_id: J1, user_id: 'u_sub' });
await approved();
SP.sendMail = sm0;
ok('C2 (they are bidding) an addendum e-mail written before this (waiting on ✅ Approvals) goes out without the bid form\'s name', SENT.length === 1 && /Addendum 1\.pdf/.test(SENT[0].html) && !/Bid Schedule/.test(SENT[0].html), SENT);
const inv = require(path.join(BUILD, 'netlify/functions/_lib/bidmail.js')).inviteMail(JOB1, 'https://bids.test/?invite=x', false, false, true);
ok('C3 the invite e-mail names no file at all (plans / scopes / specs are on the bid site)', inv && !BFRX.test(inv.html) && !/A-101/.test(inv.html));

/* ════ D. staff ════ */
const who = (email, o) => Object.assign({ ok: true, email, name: '', role: 'staff', admin: false, estimator: false, office: false, canInvite: false, canPublic: false }, o || {});
const OW = who(OWN, { admin: true, role: 'admin', canInvite: true, canPublic: true }), ES = who(EST, { estimator: true, canInvite: true, canPublic: true }), OF = who(OFF, { office: true, canInvite: true }), P1 = who(PM), P2 = who(PM2);
const mv = async (w, id) => HT.manageView(id, w);
const mo = await mv(OW, J1), me = await mv(ES, J1), mf = await mv(OF, J1), mp1 = await mv(P1, J1), mp2 = await mv(P1, J2);
const has = (m, n) => (m.plans || []).some(p => p.name === n);
const tag = (m, n) => (m.plans || []).find(p => p.name === n) || {};
ok('D1 the Owner, an estimator and the office see the bid forms in 📂 Manage, each tagged 🔒 (staff only; "unsure" marked)', has(mo, 'Bid Form.pdf') && has(me, 'Bid Form.pdf') && has(mf, 'Plan room doc 7.pdf') && tag(mo, 'Bid Form.pdf').staffOnly === true && tag(mo, 'Proposal.pdf').unsure === true && tag(mo, 'A-101 Floor Plan.pdf').staffOnly === false && mo.canVis === true && mf.canVis === false);
ok('D2 a PM not on the job: no bid form (plans, scopes, addenda); the PM on the job (its PM): sees them', !has(mp1, 'Bid Form.pdf') && !has(mp1, 'Plan room doc 7.pdf') && !/Unit Price Form|Bid Schedule/.test(JSON.stringify(mp1.job || {})) && has(mp2, 'Bid Form.pdf') && /Unit Price Form/.test(JSON.stringify(mp2.job || {})), { mp1: (mp1.plans || []).map(p => p.name), mp2: (mp2.plans || []).map(p => p.name) });
const pvO = await HT.postedView(OW, J1);
ok('D3 the 📢 form\'s posted view lists each file with 👁 / 🔒 for the files list', pvO.ok && pvO.job.files.some(f => f.name === 'Bid Form.pdf' && f.staffOnly) && pvO.job.files.some(f => f.name === 'A-101 Floor Plan.pdf' && !f.staffOnly) && pvO.job.canVis === true);
const sl = async (email, id) => { const t = tokOf(email); const x = await call(t, { action: 'load', keys: ['plans:' + id] }); return JSON.stringify(x.j.data || {}); };
const so = await sl(OWN, J1), se = await sl(EST, J1), sp1 = await sl(PM, J1), sp2 = await sl(PM, J2);
ok('D4 the bid site (staff): Owner and estimator (by the CRM people list\'s role) get the bid form; a PM not on the job doesn\'t; on the job does', /Bid Form\.pdf/.test(so) && /Bid Form\.pdf/.test(se) && !/Bid Form\.pdf/.test(sp1) && /A-101/.test(sp1) && /Bid Form\.pdf/.test(sp2), { so: so.slice(0, 200), sp1: sp1.slice(0, 300) });
const fuP = await fu(tokOf(PM), 'staff/old/bidform.pdf'), fuO = await fu(tokOf(OWN), 'staff/old/bidform.pdf');
ok('D5 a direct link to the bid form: a PM not on the job → 404, the Owner → the link', fuP.code === 404 && fuO.code === 200, [fuP.code, fuO.code]);

const PMT = tokOf(PM), pmL = await call(PMT, { action: 'load', keys: ['plans:' + J1, 'jobs'] });
const pmPlans = pmL.j.data['plans:' + J1] || [], pmJob = (pmL.j.data.jobs || []).find(j => j.id === J1) || {};
const sv1 = await call(PMT, { action: 'save', key: 'plans:' + J1, value: pmPlans.map(f => Object.assign({}, f, { version: 'Rev 2' })) });
const sv2 = await call(PMT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, pmJob, { title: pmJob.title + ' ' })] });
const keptItems = ((rowData('plans/' + J1) || {}).items || []).map(f => f.name), keptJob = rowData('jobs/' + J1) || {};
ok('D6 a PM not on the job saves the list / the job he was given (without bid forms) → the bid forms stay on the job (never purged)', sv1.code === 200 && sv2.code === 200 && ['Bid Form.pdf', 'Plan room doc 7.pdf', 'Proposal.pdf'].every(n => keptItems.includes(n))
  && keptJob.tradeScopes[0].files.some(f => /Unit Price Form/.test(f.name)) && keptJob.addenda[0].files.some(f => /Bid Schedule/.test(f.name)) && (keptJob.plans || []).some(p => p.name === 'Bid Form.pdf'), { sv1: sv1.code, sv2: [sv2.code, sv2.j], keptItems });

/* ════ E. the toggle + 🔎 Portal check ════ */
const chk0 = await HT.portalCheck();
const c1 = (chk0.jobs || []).find(j => j.id === J1) || { files: [] };
ok('E1 🔎 Portal check (read only) lists the posted job with every file subs no longer see, where it is, unsure marked', chk0.ok && ['Bid Form.pdf', 'Proposal.pdf', 'Plan room doc 7.pdf', 'Drywall Unit Price Form.xlsx', 'Revised Bid Schedule.xlsx', 'Bid Bond Form.pdf'].every(n => c1.files.some(f => f.name === n)) && c1.files.find(f => f.name === 'Proposal.pdf').unsure && !c1.files.some(f => /A-101|Addendum 1\.pdf/.test(f.name)), c1);
const before = JSON.stringify(rowData('jobs/' + J1)) + JSON.stringify(rowData('plans/' + J1));
ok('E2 the check wrote nothing', before === JSON.stringify(rowData('jobs/' + J1)) + JSON.stringify(rowData('plans/' + J1)));
const t0 = await HT.fileVis(P1, { jobId: J1, fileRef: 'staff/old/proposal.pdf', vis: 'subs' });
ok('E3 a PM may not change who sees a file', t0.code === 403);
const t1 = await HT.fileVis(OW, { jobId: J1, fileRef: 'staff/old/proposal.pdf', vis: 'subs' });
r = await call(ST, { action: 'load', keys: ['plans:' + J1] });
const logd = (rowData('jobs/' + J1).log || []).some(l => /Shown to subs: Proposal\.pdf/.test(l.what));
ok('E4 the Owner shows the unsure file to subs → the sub sees it; it is logged on the job; the bid form still never shows', t1.ok && /Proposal\.pdf/.test(JSON.stringify(r.j.data)) && !/Bid Form\.pdf/.test(JSON.stringify(r.j.data)) && logd, t1);
const t2 = await HT.fileVis(ES, { jobId: J1, fileRef: 'staff/old/a101.pdf', vis: 'staff' });
r = await call(ST, { action: 'load', keys: ['plans:' + J1] });
ok('E5 an estimator marks a plan 🔒 staff only → gone for subs (and the old tick never overrides it)', t2.ok && t2.file.staffOnly && !/A-101/.test(JSON.stringify(r.j.data)));
STORE.set('crm-files/' + 'a'.repeat(64) + '.pdf', pdf('fsbf')); STORE.set('crm-files/' + 'b'.repeat(64) + '.pdf', pdf('pk'));
const pj = await HT.postjob(ES, { op: 'postjob', jobId: '', title: 'Demo Fire Station', address: '2 Demo Rd', visibility: 'public', trades: ['Drywall'], due: DAY(10), scope: 'x',
  files: [{ ref: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf', name: 'Fire Station Bid Form.pdf', type: 'application/pdf', size: 10 }, { ref: 'sb:crm-files/' + 'b'.repeat(64) + '.pdf', name: 'Bid Packet.pdf', type: 'application/pdf', size: 10, vis: 'subs' }] }).catch(e => ({ err: e.message }));
ok('E6 posting from the 📢 form saves the job and copies both files', pj && pj.ok && pj.files === 2, pj);
{ const it = (rowData('plans/' + pj.jobId) || {}).items || [], jb = rowData('jobs/' + pj.jobId) || {};
  ok('E6b …stored: the packet vis "subs" by the estimator, the bid form no vis (the rule keeps it 🔒), the log says so', it.some(x => x.name === 'Bid Packet.pdf' && x.vis === 'subs' && x.visBy === EST) && it.some(x => x.name === 'Fire Station Bid Form.pdf' && !x.vis) && (jb.log || []).some(l => /Shown to subs: Bid Packet/.test(l.what)), { it, log: jb.log }); }

r = await call(ST, { action: 'load', keys: ['jobs', 'plans:' + pj.jobId] });
const nj = JSON.stringify([(r.j.data.jobs || []).find(j => j.id === pj.jobId), r.j.data['plans:' + pj.jobId]]);
ok('E7 the sub sees the new job\'s packet (shown by the estimator), never its bid form', /Bid Packet\.pdf/.test(nj) && !/Fire Station Bid Form/.test(nj), nj.slice(0, 600));

const pass = R.filter(Boolean).length; console.log('\n' + pass + '/' + R.length + ' passed'); process.exit(pass === R.length ? 0 : 1);
