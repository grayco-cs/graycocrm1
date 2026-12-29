// test_QBJOB_fn.mjs [dir] — patch QBJOB: which job an imported customer invoice / bill belongs to. MADE-UP names and addresses only.
// Owner 12/28: imported invoices sat on the wrong job because the importer used the customer's name alone, though the memo names another
// address. Each case below is one he showed, with made-up names. [dir] = the build to read (index.html + netlify/functions/_lib).
//   1 the text decides (PO, claim, one job's address, the job on the line) · 2 the customer's name alone never · 3 another street, place or
//   town = never that job · 4 a pipeline job never gets an invoice by itself · 5 memo / line / class stay on the record · 6 the wrong-job list
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), DIR = path.resolve(process.argv[2] || '.'), LIB = DIR + '/netlify/functions/_lib/';
const BM = require(LIB + 'billmatch.js'), MO = require(LIB + 'matchok.js'), JM = require(LIB + 'jobmatch.js');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const t = (f, d) => { try { return f(); } catch (e) { return d === undefined ? { error: String(e.message) } : d; } };
const html = fs.readFileSync(DIR + '/index.html', 'utf8');
const block = mark => { const i = html.indexOf(mark), st = html.lastIndexOf('<script', i), en = html.indexOf('</script>', i); return html.slice(html.indexOf('>', st) + 1, en); };
const W = {}; W.window = W; const ctx = vm.createContext(Object.assign(W, { console: { log() {}, warn() {}, error() {} } }));
W._gcBillMatch = BM; W._gcMatchOk = MO; W._gcJobMatch = JM; vm.runInContext(block('__GC_PATCH_QBCSV__ — '), ctx); const Q = W._gcQbMatch;

const J = [
  { id: 'BATH', name: 'Demo Rentals- Bathroom remodel Mt Sample', client: 'Demo Rentals Holdings', address: '2650 Mt Sample Rd, Demoville, TN 38115', status: 'Completed', autoPO: 'O229' },
  { id: 'BUILD', name: 'Arlington New Build', client: 'Demo Rentals Holdings', address: 'Arlington, TN', status: 'Bidding', autoPO: 'A808' },
  { id: 'PORCH', name: 'Porch and beam', client: 'Demo Builder Group', address: '310 Demo Hollow Rd, Memphis, TN 38104', status: 'Completed', autoPO: 'P310' },
  { id: 'CLAIM', name: 'Water loss Elder Ln', client: 'Demo Restore Co', address: '88 Elder Ln, Memphis, TN 38111', claimNumber: '0455501234', status: 'Active', autoPO: 'W088' },
  { id: 'WASH', name: 'Pressure Wash Demo Community Bank, Murfreesboro', client: 'Demo Community Bank', address: '', status: 'Active', autoPO: 'B500' },
  { id: 'ACC', name: 'Demo Community Bank account', client: 'Demo Community Bank', address: '', status: 'Active', acctJob: true, workOrders: [], autoPO: 'B501' },
  { id: 'ONLY', name: 'Garage doors', client: 'Pat Demo', address: '5 Sample Ct, Memphis, TN 38117', status: 'Active', autoPO: 'G005' }];
const inv = (pid, client, memo, o) => Object.assign({ id: 'I' + Math.random(), type: 'client', source: 'quickbooks', qbKey: 'QB:invoice:x', linkedBy: 'QuickBooks import — the only job of this customer', autoLinked: true, pid, client, status: 'paid', amt: 100, qbMemo: memo, desc: 'QuickBooks invoice #11 — ' + memo }, o);
const PL = BM.place || {}, idx = MO.index(J);
const dec = r => t(() => MO.decide(Object.assign({}, r, { pid: '', memo: r.qbMemo, vendor: r.client || r.sub }), { idx }));
const imp = (o) => t(() => Q.matchJob(Object.assign({ side: 'income', kind: 'invoice' }, o), { projects: J, memoMap: {} }));
const rev = r => t(() => PL.review(r, { jobs: J }), 'none');

console.log('3 / 2. customer invoices whose memo names another place than the customer\'s job');
const WRONG = [
  ['a road name ("pebble rd location")', 'BATH', 'Demo Rentals Holdings', 'front column repairs @ pebble rd location'],
  ['a street address', 'BATH', 'Demo Rentals Holdings', 'Front office repairs from water damage at 2511 clover rd.'],
  ['a street address, another customer', 'PORCH', 'Demo Builder Group', 'Painting the exterior cornice paint @4811 juniper walk'],
  ['a street address only', 'CLAIM', 'Demo Restore Co', '377 Sampler LN'],
  ['another claim number and town', 'CLAIM', 'Demo Restore Co', 'claim 0820099887 @ 7300 Demoton BLVD, Horn Lake, MS'],
  ['a town the job\'s NAME does not name (the job has no street)', 'WASH', 'Demo Community Bank', '1700 Demoway avenue Nashville, TN 37203 - Window replacement'],
  ['a branch in another town', 'WASH', 'Demo Community Bank', 'small repair of the front door at the Franklin branch']];
for (const [n, pid, c, memo] of WRONG) {
  const r = inv(pid, c, memo), m = imp({ memo, name: c, cust: c }), d = dec(r), v = rev(r);
  ok(!m.error && !m.pid, 'import, ' + n + ' → no job by itself', m);
  ok(!d.auto && !!d.noJobAt, '  the card says no job is at that place', { auto: d.auto, noJobAt: d.noJobAt, why: d.why });
  ok(v && v.kind === 'place' && v.pid === pid && !(v.prop && v.prop.pid), '  already on ' + pid + ' → in the wrong-job list, with why', v);
}
console.log('2. the customer\'s name alone');
for (const [n, pid, c, memo] of [['no place in the memo', 'BATH', 'Demo Rentals Holdings', 'New door 36x80 birch commercial door slab'], ['a service call', 'BATH', 'Demo Rentals Holdings', 'SERVICE CALL TO FIX GATE'], ['the customer\'s ONLY job', 'ONLY', 'Pat Demo', 'Demo'], ['no memo at all', 'ONLY', 'Pat Demo', '']]) {
  const m = imp({ memo, name: c, cust: c }), v = rev(inv(pid, c, memo)), d = dec(inv(pid, c, memo));
  ok(!m.error && !m.pid && (m.cands || []).some(x => x.pid === pid), 'import, ' + n + ' → no job; that customer\'s job is a suggestion', m);
  ok(!d.auto && (d.cands || []).some(x => x.pid === pid), '  the card has it as a suggestion', d);
  ok(v && v.kind === 'name', '  already placed → in the list as "name only"', v);
}
console.log('1. the text decides');
let r = inv('BATH', 'Demo Rentals Holdings', 'all work Provided for the Upgraded ADA bathroom at 2650 Mt. Sample store');
ok(rev(r) === null, 'the RIGHT one (its memo names the job\'s street) stays: not in the list', rev(r));
let m = imp({ memo: r.qbMemo, name: r.client }); ok(m.pid === 'BATH' && m.how === 'address', 'import: the address of exactly one job → that job', m);
m = imp({ memo: 'claim 0455501234 drying', name: 'Demo Restore Co' }); ok(m.pid === 'CLAIM', 'import: the claim number → its job', m);
m = imp({ memo: 'PO O229 final', name: 'Demo Rentals Holdings' }); ok(m.pid === 'BATH' && m.how === 'po', 'import: the job\'s PO → its job', m);
m = imp({ memo: 'PO O229 at 2511 clover rd', name: 'Demo Rentals Holdings' }); ok(!m.error && !m.pid, 'rule 3 beats the PO: the PO of one job with another street on it → a question', m);
const bill = o => imp(Object.assign({ side: 'cost', kind: 'bill', name: 'DEMO PAINT INC' }, o));
m = bill({ cust: 'Demo Builder Group:Porch and beam' }); ok(m.pid === 'PORCH' && m.how === 'linejob', 'a bill: Customer:Job on its line = one CRM job → that job', m);
m = bill({ lines: [{ cust: 'Porch and beam' }] }); ok(m.pid === 'PORCH', 'a bill: the project on one line → that job', m);
m = bill({ memo: '310 Demo Hollow Rd paint' }); ok(m.pid === 'PORCH' && m.how === 'address', 'a bill: the street in the memo → that job', m);
m = bill({ cust: 'Demo Builder Group' }); ok(!m.error && !m.pid, 'a bill: only the customer on its line → a card', m);
m = bill({ cust: 'Someone Else:Porch and beam' }); ok(!m.error && !m.pid, 'a bill: the job\'s name under another customer → a card', m);
m = bill({ cust: 'Demo Builder Group:Porch and beam', memo: '4811 juniper walk' }); ok(!m.error && !m.pid, 'a bill: line job but the memo names another street → a card', m);
m = imp({ side: 'cost', kind: 'expense', name: 'Demo Store', memo: 'store 310 Demo Hollow Rd' }); ok(!m.error && !m.pid, 'a store purchase prints the store\'s address: a hint only', m);
ok(!BM.ok({ type: 'sub', source: 'quickbooks', sub: 'Porch and Beam Supply 310 Demo Hollow Rd', desc: 'QuickBooks bill #7' }, J[2], J), 'the vendor\'s own name / address never counts');
const TW = J.concat([{ id: 'PORCH2', name: 'Fence', client: 'Demo Builder Group', address: '310 Demo Hollow Rd, Memphis, TN 38104', status: 'Active' }]);
m = t(() => Q.matchJob({ side: 'income', kind: 'invoice', name: 'Demo Builder Group', memo: '310 Demo Hollow Rd' }, { projects: TW, memoMap: {} })); ok(!m.error && !m.pid && (m.cands || []).length >= 2, 'two jobs at one address → a card with both', m);
console.log('4. a pipeline job');
r = inv('BUILD', 'Demo Rentals Holdings', 'wall paper installed at Olive Branch store @ 7011 birch cv.'); m = imp({ memo: r.qbMemo, name: r.client });
ok(!m.error && !m.pid && rev(r) && rev(r).pid === 'BUILD', 'the wallpaper invoice → never on the bidding job; on it already → in the list', [m, rev(r)]);
m = imp({ memo: 'PO A808 deposit', name: 'Demo Rentals Holdings' }); ok(!m.error && !m.pid, 'not even by its PO', m);
r = inv('BUILD', 'Demo Rentals Holdings', 'Arlington deposit'); ok(rev(r) && rev(r).kind === 'pipeline', 'an invoice on it whose text fits → listed as "still in the pipeline"', rev(r));
console.log('6. the list: proposals, and whom it leaves alone');
let v = rev(inv('PORCH', 'Demo Rentals Holdings', 'bathroom at 2650 Mt Sample')); ok(v && v.prop && v.prop.pid === 'BATH', 'another job has the address → that job is proposed', v);
v = rev(inv('WASH', 'Demo Community Bank', '1700 Demoway avenue Nashville, TN 37203 - Window replacement'));
ok(v && v.prop && v.prop.acct === 'ACC' && /1700 Demoway/i.test(v.prop.place) && /Nashville/.test(v.prop.place) && /^Window replacement$/i.test(v.prop.work), 'the customer has a running account → "a small job in this account" with the place and the work', v);
v = rev(inv('BATH', 'Demo Rentals Holdings', 'repairs at 2511 clover rd')); ok(v && !v.prop && /2511 Clover/i.test(v.noJobAt), 'no account → "no job has this address"', v);
const bad = { client: 'Demo Restore Co', memo: '377 Sampler LN' };
ok(PL.review && rev(inv('CLAIM', bad.client, bad.memo, { pidManual: true })) === null && rev(inv('CLAIM', bad.client, bad.memo, { linkedBy: 'accounting import — picked by Office Demo' })) === null && t(() => PL.review(inv('CLAIM', bad.client, bad.memo), { jobs: J, person: () => true }), 'x') === null, 'a job a person picked is never listed');
ok(PL.review && rev(inv('CLAIM', bad.client, bad.memo, { source: '', qbKey: '' })) === null && rev(inv('CLAIM', bad.client, bad.memo, { status: 'void' })) === null, 'invoices made in the CRM and voided ones are not listed');
ok(PL.review && rev(inv('ACC', 'Demo Community Bank', '9 Other St, Franklin', { woId: 'WO-1' })) === null, 'on a small job in the account → right');
const before = JSON.stringify(J); rev(inv('CLAIM', bad.client, bad.memo)); ok(PL.review && JSON.stringify(J) === before, 'reading the list changes nothing');
console.log('5. what an import keeps');
const csv = 'Transaction Detail by Account\nDate,Transaction Type,Num,Name,Customer,Memo/Description,Class,Split,Amount\nJob Materials\n09/29/2026,Bill,0121,DEMO PAINT INC,Demo Builder Group:Porch and beam,porch paint,Construction,Accounts Payable (A/P),237.61\n';
const plan = invs => Q.plan(Q.parseReport(csv), { projects: J, invs, expenses: [], subs: [] });
let row = t(() => plan([]).rows[0]); let made = t(() => Q.recordsFor(row, { pid: 'PORCH', project: J[2], importId: 'X', by: 'T', today: '2026-10-01', at: '2026-10-01', vendor: null, supplier: true }).invs[0]);
ok(row.pid === 'PORCH' && made && /porch paint/.test(made.qbMemo) && JSON.stringify(made).includes('Demo Builder Group:Porch and beam') && /Construction/.test(JSON.stringify(made)), 'a new bill keeps memo, line customer / job and class', made);
row = t(() => plan([{ id: 'B1', type: 'sub', pid: '', sub: 'DEMO PAINT INC', invNum: '0121', amt: 237.61, date: '2026-09-29', recvDate: '2026-09-29', status: 'received', source: 'quickbooks', qbKey: 'QB:bill|0121', desc: 'QuickBooks bill #0121' }]).rows[0]);
ok(row.action === 'update' && row.target && row.target.id === 'B1' && row.pid === 'PORCH' && /porch paint/.test(JSON.stringify(row.set)), 'the same bill again: not a second one; its blanks are filled and its job found', { a: row.action, pid: row.pid, set: row.set });
console.log('page');
for (const f of ['billmatch', 'matchok', 'jobmatch']) ok(html.includes(fs.readFileSync(LIB + f + '.js', 'utf8').trim()), 'index.html has _lib/' + f + '.js word for word');
if (fs.existsSync(DIR + '/tools/matchok_tail.js')) ok(html.includes(fs.readFileSync(DIR + '/tools/matchok_tail.js', 'utf8').trim()), 'index.html has tools/matchok_tail.js word for word');
if (fs.existsSync(DIR + '/tools/qbmatch-core.js')) ok(fs.readFileSync(DIR + '/tools/qbmatch-core.js', 'utf8') === fs.readFileSync(DIR + '/qbmatch-core.js', 'utf8'), 'tools/qbmatch-core.js = qbmatch-core.js');
console.log((fail ? 'FAIL' : 'OK') + ' QBJOB_fn: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
