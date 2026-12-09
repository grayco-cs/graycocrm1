// test_JOBMATCH_fn.mjs [build-dir] — patch JOBMATCH, the one job matcher (netlify/functions/_lib/jobmatch.js = index.html's
// <script id="gc-patch-jobmatch">) and the server finder that follows it (_lib/subinv.js analyze). MADE-UP names and data only.
// Owner 12/9: two sub bills whose memo names "214 Lakeview rd Somerville tn 38068" were "✓ matched" to the sub's other job —
// "it should be matching from address pos and dates on invoices".
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const FN = path.join(BUILD, 'netlify/functions/_lib');
const JM = require(FN + '/jobmatch.js'), SI = require(FN + '/subinv.js');
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');

const SUB = { subId: 'S_QZ', name: 'Q&Z Demo Builders LLC' };
const A = { id: 'P_A', name: 'Demo Cadet Hall', address: '1000 Sample Club Dr, Demoton, TN 38018', autoPO: 'T601', status: 'In Progress', startDate: '2026-10-01', subs: [SUB] };
const B = { id: 'P_B', name: 'Demo College Annex', address: '214 Lakeview Road, Somerville, TN 38068', autoPO: 'T702', status: 'In Progress', startDate: '2026-11-01' };
const C = { id: 'P_C', name: 'Ortiz Demo Kitchen', address: '216 Lakeview Rd, Somerville, TN 38068', autoPO: 'T703', status: 'In Progress', subs: [SUB] };
const LOST = { id: 'P_L', name: 'Lost Demo Bid', address: '218 Lakeview Rd, Somerville, TN 38068', autoPO: 'L900', status: 'lost' };
const JOBS = [A, B, C, LOST];
const bill = (desc, extra) => Object.assign({ id: 'INVQ1', type: 'sub', pid: 'P_A', sub: SUB.name, subId: SUB.subId, amt: 8500, desc, source: 'quickbooks', qbKey: 'QB:bill:1530', po: 'T601', date: '2026-11-20' }, extra || {});

console.log('A. the owner\'s case: the sub is on job A, the bill names job B\'s street');
const Q1 = bill('QuickBooks bill #1530 — 214 Lakeview rd Somerville tn 38068 .Grid install . Tile lay in . Grid repairs');
let m = JM.match(Q1, JOBS);
ok(m.certain && m.pid === 'P_B' && m.by === 'address' && m.label === '✓ matched by address 214 Lakeview Rd', 'A1 → job B by its address (not the sub\'s job A, not the PO the import copied from A)', m);
ok(/ZIP 38068/.test(m.why), 'A2 the ZIP confirms it (in the why)', m.why);
let c = JM.check(Q1, 'P_A', JOBS);
ok(c.state === 'conflict' && /214 Lakeview Rd/.test(c.why) && /1000 Sample Club Dr/.test(c.why) && /doesn't match the invoice address/.test(c.label), 'A3 the saved job A is a conflict: "⚠ Job doesn\'t match the invoice address — pick the job"', c);
ok(JM.check(Q1, 'P_A', JOBS, { byPerson: 'Office Demo' }).state === 'conflict', 'A4 …even when an older finder marked it as placed (only a pick made after the warning decides)');
ok(JM.check(Q1, 'P_B', JOBS).state === 'ok' && JM.check(Q1, 'P_B', JOBS).label === '✓ matched by address 214 Lakeview Rd', 'A5 on job B → ✓ matched by address 214 Lakeview Rd');
const Q2 = bill('QuickBooks bill #1531 — 214 Lakeview rd Somerville tn 38068 . Stucco repair entry', { amt: 2000, qbKey: 'QB:bill:1531' });
ok(JM.match(Q2, JOBS).pid === 'P_B' && JM.check(Q2, 'P_A', JOBS).state === 'conflict', 'A6 the second bill (#1531) the same');
ok(!JM.streets('QuickBooks bill #1530 — Grid install').length && JM.streets('Invoice #: 702 Rough-in, 55 Elm St').map(x => x.n).join() === '55', 'A7 a bill / invoice number is never a house number');

console.log('B. no job at the address → needs a job');
m = JM.match(bill('QuickBooks bill #1600 — 9 Nowhere Cv Demoville TN 38000 drywall'), JOBS);
ok(!m.certain && !m.pid && m.noJobAt === '9 Nowhere Cv' && m.why === 'No job at 9 Nowhere Cv — pick a job or create one', 'B1 "No job at 9 Nowhere Cv — pick a job or create one" (never the sub\'s job A)', m);
ok(m.cands.some(x => x.pid === 'P_A' && /is on this job/.test(x.why)), 'B2 the sub\'s job is still a candidate to pick, with why', m.cands);
c = JM.check(bill('QuickBooks bill #1600 — 9 Nowhere Cv Demoville TN 38000 drywall'), 'P_A', JOBS);
ok(c.state === 'conflict', 'B3 a saved job A while the bill names a street with no job → conflict', c);
ok(JM.check(bill('drywall', { pid: '' }), '', JOBS).state === 'none', 'B4 no job saved → none (❓ Needs a job)');

console.log('C. the PO wins');
m = JM.match(bill('Grid install PO# T-702', { po: '', source: 'portal', qbKey: '' }), JOBS);
ok(m.certain && m.pid === 'P_B' && m.by === 'po' && m.label === '✓ matched by PO T702', 'C1 "PO# T-702" → job B (the sub is on A and A was active that day)', m);
m = JM.match({ text: 'Rough-in', address: '', po: 'T703', date: '2026-11-20', subId: 'S_QZ' }, JOBS);
ok(m.certain && m.pid === 'P_C' && m.by === 'po', 'C2 the PO field the sub typed → job C', m);
m = JM.match(bill('PO T702 — 1000 Sample Club Dr Demoton TN', { po: '', source: 'portal', qbKey: '' }), JOBS);
ok(!m.certain && /PO T702 is Demo College Annex, but the invoice says 1000 Sample Club Dr/.test(m.why), 'C3 a PO and an address of two different jobs → a person picks', m);
ok(JM.match(bill('PO T999 Grid', { po: '', source: 'portal', qbKey: '' }), JOBS).why === 'PO T999 is not a CRM job — pick the job', 'C4 a PO no job has → asks (never the sub\'s job)');
ok(JM.check(bill('Grid PO# T702', { po: '', source: 'portal', qbKey: '' }), 'P_A', JOBS).state === 'conflict', 'C5 a saved job whose PO is not the one on the bill → conflict');

console.log('D. two jobs on one street, different house numbers');
m = JM.match(bill('216 Lakeview Rd Somerville TN 38068 tile'), JOBS);
ok(m.certain && m.pid === 'P_C', 'D1 216 Lakeview Rd → job C (not B at 214)', m);
m = JM.match(bill('218 Lakeview Rd Somerville TN 38068 tile'), JOBS);
ok(!m.certain && m.noJobAt === '218 Lakeview Rd' && m.cands.filter(x => /another house number/.test(x.why)).length === 2, 'D2 218 (only a LOST bid there) → no job; 214 and 216 are candidates "the same street — another house number"', m);
ok(!JM.match(bill('214 Lakeview Rd Memphis TN 38117 tile'), JOBS).certain, 'D3 the same house # and street in another ZIP → not that job');

console.log('E. abbreviations and spellings');
const norm = (a, b) => JM.sameStreet(JM.parseAddr(a), JM.parseAddr(b));
ok(norm('214 Lakeview Road, Somerville, TN 38068', '214 LAKEVIEW RD.'), 'E1 Road = RD. (case, punctuation)');
ok(norm('12 North Main Street', '12 N. Main St'), 'E2 North Main Street = N. Main St');
ok(norm('8382 Laurett Cove', '8382 Laurett Cv, Apt 3'), 'E3 Cove = Cv; a unit # is ignored');
ok(norm('500 Lake View Dr', '500 Lakeview Drive'), 'E4 "Lake View" = "Lakeview"; Dr = Drive');
ok(norm('77 Oak Pkwy', '77 Oak Parkway #200') && norm('9 Elm Ct', '9 Elm Court') && norm('3 Kirby Blvd', '3 Kirby Boulevard') && norm('4 Pine Ln', '4 Pine Lane') && norm('5 Poplar Ave', '5 Poplar Avenue'), 'E5 Pkwy / Ct / Blvd / Ln / Ave');
ok(!norm('214 Lakeview Rd', '214 Lakeview Dr'), 'E6 Rd is not Dr');
ok(!norm('214 Lakeview Rd', '241 Lakeview Rd'), 'E7 another house number is another address');
ok(JM.streets('work at 214 lakeview rd. somerville, tn 38068').map(x => x.label + '|' + x.zip + '|' + x.city).join() === '214 Lakeview Rd|38068|somerville', 'E8 the street, city and ZIP are read from a memo');
ok(!JM.streets('2 coats paint 38068').length && !JM.streets('Grid install 2026 Tile').length, 'E9 "2 coats", a ZIP or a year is not a street');

console.log('F. the sub alone, the date');
m = JM.match(bill('Grid install', { date: '2026-09-01' }), JOBS);
ok(!m.certain && !m.pid, 'F1 no PO, no address, the sub on two jobs, none active that day → needs a job (the sub alone is never enough)', m);
m = JM.match(bill('Grid install', { date: '2026-11-20' }), JOBS);
ok(m.certain && m.pid === 'P_A' && m.by === 'date' && /active 11\/20/.test(m.why), 'F2 no PO / address: the ONE job active on the bill\'s date with this sub on it (A started 10/1; C has no start) → A, "matched by date"', m);
const C2 = Object.assign({}, C, { startDate: '2026-11-10' });
ok(!JM.match(bill('Grid install', { date: '2026-11-20' }), [A, B, C2]).certain, 'F3 two of the sub\'s jobs active that day → a person picks');
m = JM.match(bill('Grid install at 9 Nowhere Cv', { date: '2026-11-20' }), JOBS);
ok(!m.certain && m.noJobAt === '9 Nowhere Cv', 'F4 the date tiebreak never runs when the bill names an address (it conflicts with A)', m);
const DONE = Object.assign({}, A, { status: 'Completed', completedAt: '2026-10-15' });
ok(!JM.match(bill('Grid install', { date: '2026-11-20' }), [DONE, B]).certain, 'F5 a job finished before the bill\'s date is not "active"');
ok(!JM.match({ text: 'Grid install', address: '', subName: 'Q&Z Demo Builders' }, JOBS).certain, 'F6 the sub\'s name and nothing else (no date) → needs a job');

console.log('G. one address, several jobs; GrayCo\'s own address; stores');
const B2 = Object.assign({}, B, { id: 'P_B2', name: 'Demo College Annex — old bid', status: 'Completed', completedAt: '2026-03-01', startDate: '2026-01-01', autoPO: 'T100' });
ok(JM.match(Q1, [A, B, B2]).pid === 'P_B', 'G1 the same address on an old finished job and an open one → the open one');
const B3 = Object.assign({}, B, { id: 'P_B3', name: 'Demo College Annex phase 2', autoPO: 'T800', startDate: '2026-12-01' });
m = JM.match(Q1, [A, B, B3]);
ok(m.certain && m.pid === 'P_B' && /active 11\/20/.test(m.why), 'G2 two open jobs at the address → the one active on the bill\'s date', m);
ok(!JM.match(Object.assign({}, Q1, { date: '' }), [A, B, B3]).certain, 'G3 …no date → "2 jobs at 214 Lakeview Rd — pick one"');
ok(!JM.match(bill('remit to 5792 Ferguson Rd Bartlett TN 38134'), JOBS).noJobAt, 'G4 GrayCo\'s own address is never the job\'s');
ok(!JM.match({ vendor: 'HOME DEPOT #4412', memo: 'HOME DEPOT 1234 POPLAR AVE MEMPHIS TN' }, JOBS).noJobAt, 'G5 a store\'s own street on its receipt is not a job address');

console.log('H. the server (an e-mailed / dropped sub invoice, _lib/subinv.js)');
const subs = [{ id: 'S_QZ', name: 'Q&Z Demo Builders LLC', email: 'bills@qz-demo.test', isSub: true }];
async function server(body, extra){
  const mail = { from: { email: 'bills@qz-demo.test', name: 'Q&Z Demo Builders' }, subject: 'Invoice 1530', text: 'INVOICE\nQ&Z Demo Builders LLC\nInvoice #: 1530\nDate: 11/20/2026\nBill To: GrayCo\n' + body + '\nAmount due: $8,500.00\nTotal: $8,500.00\n', date: '2026-11-20T12:00:00Z' };
  return SI.analyze(mail, [], Object.assign({ data: Object.assign({ projects: JOBS, subs, vendors: [], invs: [] }, extra || {}), now: Date.parse('2026-11-20T12:00:00Z'), ai: null }));
}
let sv = await server('Job: 214 Lakeview Rd, Somerville TN 38068\nGrid install');
ok(sv.certain && sv.route === 'book' && sv.job.pid === 'P_B' && sv.jobBy === 'address', 'H1 the job address on the invoice → job B, booked (not the sub\'s job A)', { route: sv.route, why: sv.why, job: sv.job && sv.job.pid, by: sv.jobBy });
sv = await server('Job: 19 Nowhere Cv, Demoville TN 38000\nGrid install');
ok(!sv.certain && sv.route === 'match' && sv.read.jobMatch && sv.read.jobMatch.noJobAt === '19 Nowhere Cv', 'H2 no job at that address → 🧾 Match this invoice ("No job at 19 Nowhere Cv")', { route: sv.route, why: sv.why, jm: sv.read.jobMatch });
sv = await server('Job: 9 Nowhere Cv, Demoville TN 38000\nGrid install');
ok(!sv.certain && sv.route === 'match', 'H2b a street the reader did not take as the job address still stops the date rule (never the sub\'s active job A)', { route: sv.route, why: sv.why, job: sv.job && sv.job.pid });
const rule = { id: 'r1', vendor: 'Q&Z Demo Builders', vendorKey: 'qz demo', pattern: 'grid', patternKey: 'grid', pid: 'P_A', on: true };
sv = await server('Job: 214 Lakeview Rd, Somerville TN 38068\nGrid install', { gc_match_rules: [rule] });
ok(sv.job && sv.job.pid === 'P_B' && sv.certain, 'H3 a remembered rule (this sub + "grid" → A) never beats the address on the invoice', { why: sv.why, job: sv.job && sv.job.pid, top: (sv.top || []).map(x => x.pid) });
sv = await server('Grid install\nPO #: T702');
ok(sv.certain && sv.job.pid === 'P_B', 'H4 the PO on the invoice → job B', { why: sv.why, job: sv.job && sv.job.pid });
sv = await server('Grid install');
ok(sv.certain && sv.job.pid === 'P_A' && sv.jobBy === 'date', 'H5 neither: the ONE job active on 11/20 with this sub on it → A (by date)', { why: sv.why, job: sv.job && sv.job.pid, by: sv.jobBy });

console.log('I. the page');
const tag = '<script id="gc-patch-jobmatch">\n'; const at = html.indexOf(tag);
ok(at > 0 && html.slice(at + tag.length, html.indexOf('\n</script>', at)) === fs.readFileSync(FN + '/jobmatch.js', 'utf8').replace(/\n+$/, ''), 'I1 the page\'s matcher is the server file, word for word');
ok(html.indexOf(tag) < html.indexOf('<script id="gc-patch-matchok">'), 'I2 it loads before MATCHOK / BILLMATCH');
ok((html.match(/__GC_PATCH_JOBMATCH__/g) || []).length === 1 && /id="gc-patch-jobmatch-page"/.test(html), 'I3 the page part is there once');
const cp = path.join(process.env.TMPDIR || '/tmp', 'jm_idem_' + process.pid + '.html'); fs.writeFileSync(cp, html);
const { execFileSync } = await import('child_process');
const out = execFileSync('python3', [path.join(BUILD, 'tools/patch_JOBMATCH.py'), cp]).toString(); fs.unlinkSync(cp);
ok(/already patched/.test(out), 'I4 the patch says "already patched" on a second run');
ok(!/\balert\(|\bconfirm\(/.test(fs.readFileSync(path.join(BUILD, 'tools/jobmatch_tail.js'), 'utf8')), 'I5 no alert() / confirm() in the page part');

console.log((fail ? 'FAILED' : 'OK') + ' JOBMATCH_fn: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
