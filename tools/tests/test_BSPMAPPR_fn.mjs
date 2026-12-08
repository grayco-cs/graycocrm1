// test_BSPMAPPR_fn.mjs <build-dir> — patch BSPMAPPR (owner 12/8: "show PM approvals from bid site in CRM approvals too"), the server.
// Offline: the REAL netlify functions (subportal.js, bid-hub.js) on qaa_world's in-memory Supabase. Made-up people and jobs; roles only;
// nothing leaves this computer, nobody is contacted.
//   A. an estimator's PM pick on a CRM-linked bid job (BSFILL's pmPending) is listed by bid-hub ?pmpicks=1 — who (the CRM people list's
//      name + role), for which job, picked by whom, the CRM lead it is linked to
//   B. Owners only: an estimator / the office get 403 for the list and for every decision
//   C. ✅ Approve → the bid job's PM, nothing waiting, the decision kept (pmDecided) and logged; deciding again → 409 "decided already";
//      a card for an older pick → 409 "changed"
//   D. 👤 Pick another → that person is the PM (not the pick); ✕ Decline → cleared, kept as declined, logged
//   E. decided on the bid site (an Owner picks the PM in the job form) → gone from the list, in "decided" (via bid-site) — the CRM closes its card
//   F. a bid-site page loaded before the decision saves the PM it had → no new pick, the decision stays; a later real pick waits again
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
W.install();
const F = W.fns(BUILD), SP = F.sp._hub;
const BS = require(path.join(BUILD, 'netlify/functions/_lib/bspmappr.js'));
const DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const sp = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': '10.3.' + (R.length % 200) + '.1' }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const hub = async (tok, body, qs) => { const r = await F.hub.handler(Object.assign({ httpMethod: body ? 'POST' : 'GET', headers: { origin: 'https://app.local', authorization: 'Bearer ' + tok }, queryStringParameters: qs || {} }, body ? { body: JSON.stringify(body) } : {})); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const fresh = () => { try { SP.bsfCacheClear(); SP.poCacheClear(); } catch (e) {} };

/* ════ the world (made up) ════ */
const OWN = 'owner@grayco-cs.com', EST = 'est@grayco-cs.com', PM = 'pm@grayco-cs.com', PM2 = 'pm2@grayco-cs.com', OFF = 'office@grayco-cs.com';
const SID = e => 'st_' + e.split('@')[0].replace(/[^a-z0-9]+/g, '_');
W.H.resetCloud(); W.H.cset('subs', []); W.H.cset('vendors', []); W.H.cset('schedule', []);
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
  { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'u4', name: 'Demo PM Two', email: PM2, role: 'Senior Project Manager', active: true }, { id: 'u5', name: 'Demo Office', email: OFF, role: 'Office', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: EST, name: 'Demo Estimator', role: 'staff', active: true }, { email: PM, name: 'Demo PM', role: 'pm', active: true },
  { email: PM2, name: 'Demo PM Two', role: 'pm', active: true }, { email: OFF, name: 'Demo Office', role: 'office', active: true });
[[OWN, 'Demo Owner'], [EST, 'Demo Estimator'], [PM, 'Demo PM'], [PM2, 'Demo PM Two'], [OFF, 'Demo Office']].forEach(([e, n], i) => { putRow('users', SID(e), { id: SID(e), email: e, name: n, role: 'admin', approved: true, company: 'GrayCo', authUserId: 'auth-st' + i }, { user_id: SID(e), email: e }); ACC[e] = { pw: 'x', id: 'auth-st' + i }; });
W.H.cset('leads', [{ id: 'LA', name: 'Demo Aspen Clinic', address: '10 Demo Aspen Way', status: 'New', bidDue: DAY(10), estimator: 'Demo Estimator', pm: 'Demo PM' },
  { id: 'LB', name: 'Demo Birch Depot', address: '20 Demo Birch Rd', status: 'New', bidDue: DAY(10), estimator: 'Demo Estimator', pm: 'Demo PM' },
  { id: 'LC', name: 'Demo Cedar Annex', address: '30 Demo Cedar Ln', status: 'New', bidDue: DAY(10), estimator: 'Demo Estimator', pm: 'Demo PM' },
  { id: 'LD', name: 'Demo Dogwood Hall', address: '40 Demo Dogwood St', status: 'New', bidDue: DAY(10), estimator: 'Demo Estimator', pm: 'Demo PM' }]);
W.H.cset('projects', []); W.H.cset('estimates', []); W.H.cset('projectDocs', []);
const OT = tokOf(OWN), ET = tokOf(EST), FT = tokOf(OFF);
const jobRec = (id, extra) => Object.assign({ id, title: '', address: '', bidDueDate: DAY(8), pmId: SID(PM), estimatorId: SID(EST), visibility: 'private', bidResultsSharing: 'private', grayCoRole: 'gc', tradesSought: '', scope: '', specifications: '', notes: '', tradeScopes: [], plans: [], scopeDocs: [], specDocs: [], status: 'open', createdBy: SID(EST), createdAt: new Date().toISOString() }, extra);
/* an estimator makes each job through "Use this" and picks Demo PM Two → waiting for an Owner (BSFILL) */
async function estPick(id, leadId, title, address){
  fresh();
  const r = await sp(ET, { action: 'save', key: 'jobs', upsert: [jobRec(id, { title, address, pmId: SID(PM2), _pmName: 'Demo PM Two', _crmLink: { leadId }, crmLinkedVia: 'bid-site' })], del: [] });
  return { r, j: rowData('jobs/' + id) || {} };
}
const a = await estPick('j_a', 'LA', 'Demo Aspen Clinic', '10 Demo Aspen Way');
await estPick('j_b', 'LB', 'Demo Birch Depot', '20 Demo Birch Rd');
await estPick('j_c', 'LC', 'Demo Cedar Annex', '30 Demo Cedar Ln');
await estPick('j_d', 'LD', 'Demo Dogwood Hall', '40 Demo Dogwood St');
ok('A0 the world: an estimator\'s PM pick on a linked bid job waits for an Owner (BSFILL pmPending)', a.r.code === 200 && a.j.pmPending && a.j.pmPending.id === SID(PM2) && a.j.pmId === SID(PM) && a.j.crmLeadId === 'LA', { code: a.r.code, j: a.j.pmPending, pm: a.j.pmId });

/* ════ A. the list ════ */
let L = await hub(OT, null, { pmpicks: '1' });
const pa = (L.j.picks || []).find(p => p.jobId === 'j_a');
ok('A1 ?pmpicks=1 (Owner): the pick — PM from the people list (name + role), the job, picked by the estimator, its CRM lead', L.code === 200 && (L.j.picks || []).length === 4 && !!pa
  && pa.pm.name === 'Demo PM Two' && pa.pm.role === 'Senior Project Manager' && pa.pm.email === PM2 && pa.pm.id === SID(PM2) && pa.title === 'Demo Aspen Clinic' && pa.by.name === 'Demo Estimator' && pa.crmLeadId === 'LA' && !!pa.at, L.j);
ok('A2 nothing about a customer or a sub in the list', !/phone|customer|@example|sub/i.test(JSON.stringify((L.j.picks || []).map(p => ({ pm: p.pm, by: p.by })))), L.j.picks);

/* ════ B. Owners only ════ */
const lE = await hub(ET, null, { pmpicks: '1' }), lF = await hub(FT, null, { pmpicks: '1' });
const dE = await hub(ET, { op: 'pmpick', jobId: 'j_a', act: 'approve' }), dF = await hub(FT, { op: 'pmpick', jobId: 'j_a', act: 'decline' }), oE = await hub(ET, { op: 'pmpick', jobId: 'j_a', act: 'other', pm: { name: 'Demo PM', email: PM } });
ok('B1 an estimator / the office: 403 for the list and for approve / pick another / decline — nothing changes', lE.code === 403 && lF.code === 403 && dE.code === 403 && dF.code === 403 && oE.code === 403 && rowData('jobs/j_a').pmPending && rowData('jobs/j_a').pmId === SID(PM),
  { lE: lE.code, lF: lF.code, dE: dE.code, dF: dF.code, oE: oE.code });

/* ════ C. approve ════ */
let d = await hub(OT, { op: 'pmpick', jobId: 'j_a', act: 'approve', pendingAt: pa.at });
let ja = rowData('jobs/j_a');
ok('C1 ✅ Approve → the bid job\'s PM is the pick (id, e-mail, name), nothing waiting', d.code === 200 && d.j.ok && ja.pmId === SID(PM2) && ja.pmEmail === PM2 && ja.pmName === 'Demo PM Two' && !ja.pmPending, { d: d.j, ja: { pmId: ja.pmId, pmEmail: ja.pmEmail, pend: ja.pmPending } });
ok('C2 … the answer names the linked CRM lead and the PM (the CRM page assigns it there) and the picker', d.j.job && d.j.job.crmLeadId === 'LA' && d.j.pm && d.j.pm.name === 'Demo PM Two' && d.j.pm.email === PM2 && d.j.picker && d.j.picker.email === EST, d.j);
ok('C3 … the decision is kept (pmDecided: approved, from the CRM) and on the job\'s log', ja.pmDecided && ja.pmDecided.act === 'approved' && ja.pmDecided.via === 'crm' && ja.pmDecided.by === OWN && ja.pmDecided.pendingName === 'Demo PM Two' && (ja.log || []).some(x => /PM approved: Demo PM Two/.test(x.what)), ja.pmDecided);
L = await hub(OT, null, { pmpicks: '1' });
ok('C4 the list: no card for it any more; "decided" has it (approved)', !(L.j.picks || []).some(p => p.jobId === 'j_a') && (L.j.decided || []).some(x => x.jobId === 'j_a' && x.act === 'approved' && x.crmLeadId === 'LA' && x.pm && x.pm.name === 'Demo PM Two'), L.j);
d = await hub(OT, { op: 'pmpick', jobId: 'j_a', act: 'approve' });
ok('C5 approving again → 409 "decided already" (never twice)', d.code === 409 && d.j.already === true && /decided/.test(d.j.error), d);
d = await hub(OT, { op: 'pmpick', jobId: 'j_b', act: 'approve', pendingAt: '2020-01-01T00:00:00.000Z' });
ok('C6 a card for an older pick → 409 "changed", nothing done', d.code === 409 && rowData('jobs/j_b').pmPending && rowData('jobs/j_b').pmId === SID(PM), d);
d = await hub(OT, { op: 'pmpick', jobId: 'nope', act: 'approve' });
const d2 = await hub(OT, { op: 'pmpick', jobId: 'j_b', act: 'whatever' });
ok('C7 no such job → 404; an unknown act → 400', d.code === 404 && d2.code === 400, { d: d.code, d2: d2.code });

/* ════ D. pick another / decline ════ */
d = await hub(OT, { op: 'pmpick', jobId: 'j_b', act: 'other', pm: { name: 'Demo PM', email: PM } });
const jb = rowData('jobs/j_b');
ok('D1 👤 Pick another → that person is the PM (not the pick), logged "instead of"', d.code === 200 && jb.pmId === SID(PM) && jb.pmEmail === PM && jb.pmName === 'Demo PM' && !jb.pmPending && jb.pmDecided.act === 'other' && (jb.log || []).some(x => /PM set to Demo PM instead of Demo PM Two/.test(x.what)), { d: d.j, jb: jb.pmDecided });
d = await hub(OT, { op: 'pmpick', jobId: 'j_c', act: 'other', pm: {} });
ok('D2 pick another with nobody picked → 400, the pick still waits', d.code === 400 && rowData('jobs/j_c').pmPending, d);
d = await hub(OT, { op: 'pmpick', jobId: 'j_c', act: 'decline' });
const jc = rowData('jobs/j_c');
ok('D3 ✕ Decline → cleared (the PM stays who it was), kept as declined, logged; the picker is named for the in-app notice', d.code === 200 && !jc.pmPending && jc.pmId === SID(PM) && jc.pmDeclined && jc.pmDeclined.name === 'Demo PM Two' && jc.pmDecided.act === 'declined' && (jc.log || []).some(x => /PM pick declined: Demo PM Two/.test(x.what)) && d.j.picker.email === EST && !d.j.pm, { d: d.j, jc });

/* ════ E. decided on the bid site ════ */
fresh();
let r = await sp(OT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, rowData('jobs/j_d'), { pmId: SID(PM2) })], del: [] });
const jd = rowData('jobs/j_d');
ok('E1 an Owner picks the waiting PM on the bid site → the PM, nothing waiting, pmDecided approved via bid-site (logged)', r.code === 200 && jd.pmId === SID(PM2) && !jd.pmPending && jd.pmDecided && jd.pmDecided.act === 'approved' && jd.pmDecided.via === 'bid-site' && (jd.log || []).some(x => /PM approved/.test(x.what)), jd);
L = await hub(OT, null, { pmpicks: '1' });
ok('E2 the CRM\'s list: no card for it; "decided" (bid-site, approved, Demo PM Two, its lead) → the CRM closes its own card', !(L.j.picks || []).some(p => p.jobId === 'j_d') && (L.j.decided || []).some(x => x.jobId === 'j_d' && x.via === 'bid-site' && x.act === 'approved' && x.pendingName === 'Demo PM Two' && x.crmLeadId === 'LD' && x.pm.name === 'Demo PM Two'), L.j.decided);

/* ════ F. a stale bid-site page ════ */
fresh();
const stale = Object.assign({}, a.j);   /* the estimator's page, loaded before the Owner approved (PM Demo PM, Demo PM Two waiting) */
delete stale.pmPending; stale.pmId = SID(PM);
r = await sp(ET, { action: 'save', key: 'jobs', upsert: [stale], del: [] });
ja = rowData('jobs/j_a');
ok('F1 a page loaded before the decision saves the PM it had → no new pick, the approved PM and the decision stay', r.code === 200 && ja.pmId === SID(PM2) && !ja.pmPending && ja.pmDecided && ja.pmDecided.act === 'approved', { pmId: ja.pmId, pend: ja.pmPending, dec: ja.pmDecided });
fresh();
r = await sp(ET, { action: 'save', key: 'jobs', upsert: [Object.assign({}, rowData('jobs/j_a'), { pmId: SID(PM), _pmName: 'Demo PM' })], del: [] });
ja = rowData('jobs/j_a');
ok('F2 the same estimator picking again on the up-to-date page → waits for an Owner again (a new card)', r.code === 200 && ja.pmPending && ja.pmPending.id === SID(PM) && ja.pmId === SID(PM2), { pend: ja.pmPending, pmId: ja.pmId });
L = await hub(OT, null, { pmpicks: '1' });
ok('F3 … and the list has the new pick', (L.j.picks || []).some(p => p.jobId === 'j_a' && p.pm.name === 'Demo PM'), L.j.picks);

/* ════ G. the pure rules ════ */
const G = BS.list([{ id: 'x', title: 'T', status: 'archived', pmPending: { id: SID(PM), name: 'Demo PM', at: '2026-01-01' } }, { id: 'y', title: 'T2', pmDecided: { act: 'approved', at: '2020-01-01T00:00:00Z' } }], [], [], Date.now());
ok('G1 an archived job never shows a card; decisions older than 14 days are dropped', !G.picks.length && !G.decided.length, G);

const pass = R.filter(Boolean).length;
console.log(`\nBSPMAPPR_fn ${pass}/${R.length} passed`);
process.exit(pass === R.length ? 0 : 1);
