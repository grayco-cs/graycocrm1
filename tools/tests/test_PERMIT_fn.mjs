// test_PERMIT_fn.mjs <build-dir> — patch PERMIT, the server side (node only, mocked storage: custportal_world.mjs's in-memory Supabase;
// nothing leaves the machine; made-up data).
//   A. _lib/jobpermits.js: who pays by job type (owner's rules), what reaches the portal, nothing internal.
//   B. portal.js view (the customer's link, the real handler): the sample job's permits — a posted one with its card (a short-lived
//      link), a "needed" one without a number / cost not shown, an archived / hidden one not shown; never the notes or the invoice.
//   C. no e-mail: the "new in your portal" notice lists no permit; Resend is never called; notify-docs sends nothing for a permit.
//   D. portal.html has the 🏛 Permits card in home().
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const W = await import(path.join(build, 'tools/tests/custportal_world.mjs'));
const JP = require(path.join(build, 'netlify/functions/_lib/jobpermits.js'));

/* A */
ok('A1 residential / environmental / new construction → the homeowner pays directly', ['Residential Reno', 'Kitchen', 'Environmental', 'New Construction'].every(t => JP.payerDefault({ type: t }) === 'owner') && JP.payerDefault({ type: 'Other', companyId: 'environmental' }) === 'owner');
ok('A1 insurance / mitigation → billed to the claim at cost; commercial → per contract', ['Insurance Claim', 'Water Damage', 'Fire Damage', 'Mitigation'].every(t => JP.payerDefault({ type: t }) === 'claim') && JP.payerDefault({ type: 'Commercial Reno' }) === 'contract');
ok('A2 the customer words for who pays', JP.PAYERS.owner.cust === 'Paid by you directly to the permit office — at cost, no markup' && JP.PAYERS.claim.cust === 'Billed to your insurance claim at cost');
ok('A3 posted = a number or a cost, not archived, not hidden', JP.posted({ number: 'A' }) && JP.posted({ cost: 5 }) && !JP.posted({}) && !JP.posted({ number: 'A', archived: true }) && !JP.posted({ number: 'A', portal: false }));

/* B */
W.seedSample({ photos: 4, crmDocs: false }); W.resetCaches();
const S = W.S;
const cardRef = W.storeFile(W.pdfOf('Permit card', ['Building permit BLD-1']), 'pdf', 'application/pdf');
const jobs = W.get('projects'), j = jobs.find(x => x.id === S.pid);
j.permits = [
  { id: 'PM1', kind: 'roofing', type: 'Roofing permit', number: 'RF-26-118', office: 'Memphis & Shelby County Construction Code Enforcement', applied: '2026-10-02', issued: '2026-10-05', expires: '2027-04-05', cost: 185, payer: 'owner', portal: true,
    notes: 'INTERNAL inspector cell 901-555-0999', card: { ref: cardRef, name: 'roof-permit.pdf', type: 'application/pdf' }, invoiced: null, history: [{ at: '2026-10-05T12:00:00Z', by: S.pm.name, what: 'added' }], updatedBy: S.pm.name },
  { id: 'PM2', type: 'Building / reroof permit', status: 'Needed', number: '', by: 'Automations' },
  { id: 'PM3', kind: 'electrical', number: 'EL-ARCH', archived: true },
  { id: 'PM4', kind: 'plumbing', number: 'PL-HID', portal: false }];
W.put('projects', jobs);
W.put('gc_job_inspections', { [S.pid]: [{ id: 'I1', type: 'final', date: '2026-10-28', status: 'passed', permitId: 'PM1', notes: 'INTERNAL tag' }] });
const mails0 = W.RESEND.length;
const r = await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': S.link });
const v = r.data, P = (v && v.permits) || [], js = JSON.stringify(P);
ok('B1 the view has the posted permit: Roofing permit, number, office, Issued, $185, homeowner pays (at cost, no markup)', r.status === 200 && P.length === 1 && P[0].type === 'Roofing permit' && P[0].number === 'RF-26-118' && P[0].status === 'Issued' && P[0].cost === 185 && P[0].payer === 'owner', P.length ? P : r.data);
ok('B1 … the permit card as a short-lived https link', !!P[0] && !!P[0].card && /^https:\/\/.*sign/.test(P[0].card.url) && P[0].card.kind === 'pdf', P[0] && P[0].card);
ok('B1 … its inspection (Final, Passed)', !!P[0] && P[0].inspections.length === 1 && P[0].inspections[0].type === 'Final inspection' && P[0].inspections[0].result === 'Passed', P[0] && P[0].inspections);
ok('B2 not shown: a "Needed" row with no number / cost, an archived one, a hidden one', !/PM2|EL-ARCH|PL-HID/.test(js), P.map(x => x.id));
ok('B3 never the notes, the phone in them, who saved it, the history', !/INTERNAL|555-0999|Dana Rivers|history|notes|updatedBy/.test(js), js);
{ const jobs2 = W.get('projects'); jobs2.find(x => x.id === S.pid).portalInspections = false; W.put('projects', jobs2); W.resetCaches();
  const r2 = await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': S.link });
  ok('B4 the job\'s "show inspections on the portal" off → the permit stays, its inspections go', (r2.data.permits || []).length === 1 && !(r2.data.permits[0].inspections || []).length, r2.data.permits); }

/* C */
const C = require(path.join(build, 'netlify/functions/portal.js'))._core;
const data = await C.crmData(true), items = C.noticeItems(data, C.findProject(data, S.pid));
ok('C1 the "new in your portal" notice lists papers only — no permit', Array.isArray(items) && !items.some(x => /permit|RF-26/i.test(x.title + ' ' + x.key)), items.map(x => x.title));
ok('C2 no e-mail went out (Resend never called)', W.RESEND.length === mails0, W.RESEND.slice(mails0).map(m => m && m.subject));

/* D */
const ph = fs.readFileSync(path.join(build, 'portal.html'), 'utf8');
ok('D1 portal.html draws 🏛 Permits (permitCard in home(), next to the inspections)', /function permitCard\(\)/.test(ph) && /var pmc = permitCard\(\)/.test(ph) && /id: 'gcPermits'/.test(ph));

const n = R.filter(Boolean).length;
console.log('\nPERMIT_fn ' + n + '/' + R.length + ' passed');
process.exit(n === R.length ? 0 : 1);
