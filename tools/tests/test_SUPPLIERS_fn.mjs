// test_SUPPLIERS_fn.mjs [build-dir] — patch SUPPLIERS, the rules (netlify/functions/_lib/suppliers.js = index.html's
// <script id="gc-patch-suppliers">). MADE-UP names, numbers and e-mails only; nothing leaves the computer.
//   A. classification per supplier (sample e-mails: Home Depot, Lowe's, Farrell-Calhoun, Ferguson, Sherwin-Williams, ABC, a domain the office
//      added; a non-supplier → nothing; GrayCo's own "5792 Ferguson Rd" is never the supplier Ferguson).
//   B. how it was paid (tender): charge (house charge / on account / Pro Xtra Credit / LAR / business account), card (type + last 4),
//      debit, cash, check, unknown (never guessed); "REMIT CHECK TO" / "service charge" are not tenders.
//   C. the Farrell-Calhoun house-charge ticket: blank Cust PO# / Cust Job → no job → ASK (never guessed); GrayCo's own office address is
//      never a job address; "Recv'd by" → a hint only; SW color codes → Materials / Paint; Net 30; charge.
//   D. the double check: every inconsistency type, sure links only on the same # / PO + amount + date / supplier + date + exact total;
//      charge ticket then invoice (no double count, billed); card (paid, not expected on the statement); cash (reimburse?); invoice first
//      with no ticket (it is the cost; job by PO, else ask); a ticket moved between jobs keeps its payment status; decisions.
//   E. role gate; accounts keep only the last 4; money-mail tags a supplier e-mail on arrival; the page carries the same rule; idempotent patch.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const FN = path.join(BUILD, 'netlify/functions/_lib');
const S = require(FN + '/suppliers.js'), MO = require(FN + '/matchok.js');
const TODAY = '2026-12-09';
const P = [
  { id: 'PJ1', name: 'Demo Kitchen', client: 'Pat Demo', address: '100 Demo St, Memphis, TN', autoPO: 'T601', status: 'active', pm: 'Demo PM' },
  { id: 'PJ2', name: 'Lee Bath', client: 'Lee Sample', address: '200 Sample Ave, Memphis, TN', autoPO: 'B202', status: 'active', crew: ['Demo Painter'] },
  { id: 'PJ3', name: 'Closed Porch', client: 'Old Demo', address: '9 Orchard Ln, Memphis, TN', autoPO: 'C303', status: 'completed', completedAt: '2026-11-01' }
];
const STAFF = [{ name: 'Demo Painter', email: 'painter@example.test', role: 'Field' }, { name: 'Office Demo', role: 'Office Manager' }];

console.log('A. classification per supplier');
const A = S.accounts({});
const mails = [
  [{ from: { email: 'proaccounts@email.homedepot.com', name: 'The Home Depot' }, subject: 'Your Invoice #H123456 is ready', text: 'Invoice # H123456\nInvoice Date: 12/01/2026\nPO/Job Name: T601\nTotal Due: $412.50\nCHARGED TO YOUR ACCOUNT' }, 'homedepot', 'invoice'],
  [{ from: { email: 'statements@lowes.com', name: "Lowe's" }, subject: 'Your monthly statement', text: 'Statement Date: 11/30/2026\nBalance Forward 0.00\n11/03/2026 INV 77001 120.00\n11/09/2026 INV 77002 80.50\nNew Balance 200.50' }, 'lowes', 'statement'],
  [{ from: { email: 'noreply@ferguson.com', name: 'Ferguson' }, subject: 'Order Confirmation 5550012', text: 'Order # 5550012 has shipped. Delivery date 12/12/2026' }, 'ferguson', 'order'],
  [{ from: { email: 'receipts@sherwin-williams.com', name: 'Sherwin-Williams' }, subject: 'Your e-receipt', text: 'Transaction # 88123\nTOTAL 63.20\nVISA XXXXXXXXXXXX4321 63.20 AUTH CODE 0099' }, 'sherwin', 'receipt'],
  [{ from: { email: 'billing@farrell-calhoun.com', name: 'Farrell Calhoun' }, subject: 'Invoice 4410021', text: 'Invoice # 4410021\nHOUSE CHARGE 152.00' }, 'farrell', 'invoice'],
  [{ from: { email: 'ar@abcsupply.com', name: 'ABC Supply' }, subject: 'Invoice 9001234-00', text: 'Invoice # 9001234-00 Amount Due $1,250.00 PO: B202' }, 'abc', 'invoice']
];
mails.forEach(([m, acct, kind]) => { const t = S.tag(m, { accounts: A }); ok(t && t.acct === acct && t.kind === kind, 'A ' + acct + ' mail → ' + kind, t && { acct: t.acct, kind: t.kind }); });
ok(S.tag({ from: { email: 'friend@example.test', name: 'Friend' }, subject: 'Lunch?', text: 'hi' }, { accounts: A }) === null, 'A a non-supplier e-mail is not tagged');
const A2 = S.accounts({ items: { c_acme: { name: 'Acme Demo Supply', domains: ['acmedemo.test'] } } });
const tA = S.tag({ from: { email: 'ar@acmedemo.test' }, subject: 'Invoice 3001', text: 'Invoice # 3001 Total $10.00' }, { accounts: A2 });
ok(tA && tA.acct === 'c_acme' && tA.kind === 'invoice', 'A a domain the office added on an account is recognized', tA);
ok(!S.accountFor({ text: 'GrayCo Construction, 5792 Ferguson Rd, Bartlett, TN 38134' }), 'A GrayCo\'s own "5792 Ferguson Rd" is never the supplier Ferguson');
ok(S.accountFor({ name: 'Ferguson Enterprises' }).id === 'ferguson', 'A "Ferguson Enterprises" is Ferguson');
const hd = S.tag(mails[0][0], { accounts: A });
ok(hd.invoiceNo === 'H123456' && hd.amount === 412.5 && hd.date === '2026-12-01' && hd.po === 'T601' && hd.paidWith === 'charge', 'A the invoice #, amount, date, PO and tender are read from labelled fields', hd);
const blank = S.tag({ from: { email: 'x@homedepot.com' }, subject: 'Invoice', text: 'Thanks for your business' }, { accounts: A });
ok(blank.amount == null && !blank.invoiceNo && blank.look.indexOf('amount') >= 0 && blank.look.indexOf('invoice / ticket #') >= 0, 'A a field that cannot be read is blank and flagged "needs a look" (never invented)', blank);
const read = S.tag({ from: { email: 'x@lowes.com' }, subject: 'Invoice', text: 'Total $5.00' }, { accounts: A, read: { invoiceNumber: 'L-998', total: 55.1, invoiceDate: '2026-11-20' } });
ok(read.invoiceNo === 'L-998' && read.amount === 55.1 && read.date === '2026-11-20', 'A the existing reader\'s answer (attachments) wins over the e-mail text', read);

console.log('B. how it was paid');
const T = (t) => S.tender(t);
const cases = [
  ['HOUSE CHARGE 763.86', 'charge'], ['ON ACCOUNT  120.00', 'charge'], ['PRO XTRA CREDIT 45.00', 'charge'], ['LAR 300.00', 'charge'], ['BUSINESS ACCOUNT 99.10', 'charge'],
  ['COMMERCIAL ACCOUNT ****  TOTAL 50.00', 'charge'], ['Terms: NET 30 DAYS\nTOTAL 10.00', 'charge'],
  ['VISA XXXXXXXXXXXX1234 45.10\nAUTH CODE 000123', 'card'], ['AMEX ************3005 12.00', 'card'], ['DEBIT ****9876 12.00', 'card'],
  ['CASH 50.00\nCHANGE DUE 4.90', 'cash'], ['CHECK # 1043 200.00', 'check'],
  ['TOTAL 20.00', 'unknown'], ['SERVICE CHARGE 5.00\nTOTAL 20.00', 'unknown'], ['REMIT CHECK TO: DEMO INC\nTOTAL 20.00', 'unknown'],
  ['HOUSE CHARGE 10.00\nVISA XXXX1111 10.00 AUTH CODE 1', 'unknown']
];
cases.forEach(([t, k]) => { const r = T(t); ok(r.paidWith === k, 'B "' + t.replace(/\n/g, ' / ') + '" → ' + k, r); });
const v = T('VISA XXXXXXXXXXXX1234 45.10 AUTH CODE 1');
ok(v.card === 'Visa' && v.last4 === '1234' && v.label === 'Visa …1234' && !/XXXX/.test(JSON.stringify(v)), 'B a card shows its type + last 4 only ("Visa …1234")', v);
ok(T('TOTAL 20.00').look === true, 'B unknown is flagged needs a look');
ok(S.payStatus({ paidWith: 'charge' }).k === 'owed' && S.payStatus({ paidWith: 'charge' }, true).k === 'billed' && S.payStatus({ paidWith: 'charge', paid: true }).k === 'paid'
  && S.payStatus({ paidWith: 'card', cardLast4: '1234' }).k === 'paid' && S.payStatus({ paidWith: 'cash' }).k === 'paid' && S.payStatus({ paidWith: 'check' }).k === 'paid', 'B status chips: charge → owed → billed → paid; card / cash / check → paid');
ok(S.payStatus({ payMethod: 'Bill (to pay)' }).k === 'owed', 'B a supplier bill booked "to pay" is owed');

console.log('C. the Farrell-Calhoun house-charge ticket (retyped, made-up names)');
const FARRELL = `FARRELL CALHOUN INC
SOLD TO: GRAYCO CONSTRUCTION SERVICES     SHIP TO: GRAYCO CONSTRUCTION SERVICES
4007 BROADWAY ROAD                         4007 BROADWAY ROAD
BARTLETT TN 38135                          BARTLETT TN 38135
Ph#:(901)555-0100        Store:B
Cust PO#        Cust Job                   Terms          Ship Via
   .                                        NET 30 DAYS
Trc Qty UOM Item#      Description                 Retail   Price   Total
I   4   PLS 003035005  350 INT FLAT LAT WHT BASE   212.14   101.00  404.00
                       SW7036 ACCESSIBLE BEIGE
I   2   PLS 003225005  2250 EXT SATIN WHITE BASE   298.59   146.00  292.00
                       SW7008 ALABASTER
                                         Subtotal:   696.00
                                         Tax:         67.86
Recv'd By:DEMO PAINTER                   Grand Total: 763.86
REMIT CHECK TO:  FARRELL CALHOUN INC     HOUSE CHARGE 763.86
P O BOX 1000 DEPT 473 Memphis TN 38148-0473`;
const f = S.tag({ from: { email: 'tickets@farrell-calhoun.com', name: 'Farrell Calhoun' }, subject: 'House charge ticket', text: FARRELL }, { accounts: A, kind: 'receipt' });
ok(f.acct === 'farrell' && f.paidWith === 'charge' && f.amount === 763.86 && f.terms === 'NET 30 DAYS', 'C Farrell-Calhoun, HOUSE CHARGE 763.86 = charge account (owed, Net 30)', f);
ok(!f.po && !f.jobName && f.look.some(x => /job/.test(x)), 'C Cust PO# and Cust Job are blank → no job read, flagged (never guessed)', f);
ok(f.ownAddress === true && !f.shipTo, 'C bill-to / ship-to is GrayCo\'s own office → never a job address', f);
const f2 = S.readFields(FARRELL.replace(/4007 BROADWAY ROAD/g, '5792 FERGUSON RD').replace(/38135/g, '38134'));
ok(f2.ownAddress === true && !f2.shipTo && !S.accountFor({ text: '5792 FERGUSON RD BARTLETT TN' }), 'C the new office (5792 Ferguson Rd) is also our own address — and not the supplier Ferguson', f2);
ok(/demo painter/i.test(f.receivedBy) && f.category === 'Materials' && f.subCategory === 'Paint', 'C "Recv\'d By" is read; SW color codes → Materials / Paint', f);
// the ticket booked as a cost with no job → the office is asked; the picker's job is a hint, never filed
const fe = { id: 'EF1', vendor: 'Farrell Calhoun', amt: 763.86, date: '2026-12-02', paidWith: 'charge', receivedBy: 'DEMO PAINTER', shipTo: '4007 Broadway Rd, Bartlett, TN 38135', source: 'field', aiRead: true };
const rf = S.check({ expenses: [fe], projects: P.concat([{ id: 'PJX', name: 'Office Shop', address: '4007 Broadway Rd, Bartlett, TN 38135', autoPO: 'O100', status: 'active' }]), staff: STAFF, decide: MO.decide, today: TODAY });
const nj = rf.issues.find(i => i.type === 'nojob');
ok(nj && nj.fix.action !== 'setJob' || (nj && !nj.fix.sure), 'C no PO → a question (never filed by itself)', nj);
ok(nj && nj.cands.some(c => c.pid === 'PJ2' && /hint/.test(c.why)) && !nj.cands.some(c => c.pid === 'PJX'), 'C the picker\'s active job is a hint; the job at GrayCo\'s office address is never suggested', nj && nj.cands);
ok(/ask|Put it on Lee Bath/i.test(nj.fix.label), 'C the fix asks the person (or offers the hinted job to ✓)', nj && nj.fix);

console.log('D. the double check');
const MM = (id, o) => Object.assign({ id, kind: 'sub_invoice', at: '2026-12-03T10:00:00Z', from: 'ar@farrell-calhoun.com', fromName: 'Farrell Calhoun', subject: 'Invoice', files: [] }, o);
const supInv = (acct, o) => Object.assign({ acct, acctName: acct, kind: 'invoice', look: [] }, o);
// 1. charge ticket, then its invoice (same #) → linked, billed, counted once
let r = S.check({ expenses: [{ id: 'E1', vendor: 'Farrell Calhoun', amt: 152, date: '2026-12-01', invNum: '4410021', pid: 'PJ1', paidWith: 'charge' }],
  mail: [MM('MM-1', { sup: supInv('farrell', { invoiceNo: '4410021', amount: 152, date: '2026-12-01' }) })], projects: P, today: TODAY });
ok(r.links.some(l => l.sure && l.a === 'MM-1' && l.b === 'E1'), 'D1 charge ticket + its invoice (same #) → linked by itself (certain)', r.links);
ok(!r.issues.some(i => /^(dup|noexp|nojob)$/.test(i.type)), 'D1 no second cost, no "invoice without cost", no duplicate', r.issues.map(i => i.type));
let fa = r.accounts.find(a => a.id === 'farrell');
ok(fa.openTotal === 152 && fa.openCount === 1, 'D1 the account balance counts it once (' + fa.openTotal + ')', fa);
ok(r.byJob.PJ1.lines[0].status === 'billed' && r.byJob.PJ1.owed === 152 && r.byJob.PJ1.total === 152, 'D1 on its job: 📄 Billed, still owed', r.byJob.PJ1);
// supplier + date + exact total (no # on the ticket) → sure; ±2 days → a proposal
r = S.check({ expenses: [{ id: 'E2', vendor: 'Sherwin-Williams', amt: 80, date: '2026-12-01', pid: 'PJ1', paidWith: 'charge' }], mail: [MM('MM-2', { from: 'ar@sherwin.com', sup: supInv('sherwin', { invoiceNo: 'S-55', amount: 80, date: '2026-12-01' }) })], projects: P, today: TODAY });
ok(r.links.some(l => l.sure && l.a === 'MM-2'), 'D2 same supplier + date + exact total → linked (certain)', r.links);
r = S.check({ expenses: [{ id: 'E3', vendor: 'Sherwin-Williams', amt: 80, date: '2026-12-01', pid: 'PJ1', paidWith: 'charge' }], mail: [MM('MM-3', { from: 'ar@sherwin.com', si: { route: 'dup', dup: { expId: 'E3' } }, sup: supInv('sherwin', { invoiceNo: 'S-56', amount: 80, date: '2026-12-03' }) })], projects: P, today: TODAY });
ok(!r.links.some(l => l.a === 'MM-3' && l.sure) && r.issues.some(i => i.type === 'link' && i.fix.action === 'link'), 'D2 same amount, 2 days apart → a proposal "the same purchase?", never linked by itself', r.issues.map(i => i.type));
// 3. card receipt → paid, not owed, never expected on the statement
r = S.check({ expenses: [{ id: 'E4', vendor: 'Home Depot', amt: 45.1, date: '2026-11-01', pid: 'PJ1', paidWith: 'card', cardType: 'Visa', cardLast4: '1234' }],
  mail: [MM('MM-S', { kind: 'statement', from: 'statements@homedepot.com', sup: supInv('homedepot', { kind: 'statement', stmtDate: '2026-11-30', balance: 0, lines: [] }) })], projects: P, today: TODAY });
ok(!r.issues.some(i => i.type === 'noinv' || i.type === 'stmtbal') && r.accounts.find(a => a.id === 'homedepot').openTotal === 0 && /Visa …1234/.test(r.byJob.PJ1.lines[0].chip), 'D3 card receipt: ✅ Paid (Visa …1234), not in the supplier balance, not expected on the statement', r.byJob.PJ1);
// card receipt with no card-statement line (the card statement is in past it) → flagged; a matching line → linked
const cardLine = { id: 'CL1', vendor: 'THE HOME DEPOT #123', amt: 45.1, date: '2026-11-02', source: 'card statement', payMethod: 'Credit Card', pid: 'PJ1' };
r = S.check({ expenses: [{ id: 'E4', vendor: 'Home Depot', amt: 45.1, date: '2026-11-01', pid: 'PJ1', paidWith: 'card' }, Object.assign({}, cardLine, { id: 'CL0', amt: 9.99, date: '2026-11-30' })], projects: P, today: TODAY });
ok(r.issues.some(i => i.type === 'cardnostmt' && i.ref === 'E4'), 'D3 card receipt with no line on the company card statement → needs a look', r.issues.map(i => i.type));
r = S.check({ expenses: [{ id: 'E4', vendor: 'Home Depot', amt: 45.1, date: '2026-11-01', pid: 'PJ1', paidWith: 'card' }, cardLine], projects: P, today: TODAY });
ok(!r.issues.some(i => i.type === 'cardnostmt') && r.links.some(l => l.a === 'E4' && /^CARD:/.test(l.b)), 'D3 … and with its card line it links (no issue)', r.links);
// 4. one purchase counted as charge AND card
r = S.check({ expenses: [{ id: 'E5', vendor: 'Home Depot', amt: 210, date: '2026-11-10', pid: 'PJ1', paidWith: 'charge' }, Object.assign({}, cardLine, { id: 'CL2', amt: 210, date: '2026-11-11' })], projects: P, today: TODAY });
const both = r.issues.find(i => i.type === 'both');
ok(both && both.fix.action === 'archive' && both.fix.exp === 'CL2', 'D4 the same purchase as a charge and a card line → "counted as both", merge proposed (archive, not delete)', both);
// 5. cash by a person → reimburse? (office decides)
r = S.check({ expenses: [{ id: 'E6', vendor: "Lowe's", amt: 23.4, date: '2026-12-01', pid: 'PJ2', paidWith: 'cash', enteredBy: 'Demo Painter' }], projects: P, today: TODAY });
const rb = r.issues.find(i => i.type === 'reimburse');
ok(rb && /Reimburse Demo Painter\?/.test(rb.title) && rb.fix.action === 'ack' && r.byJob.PJ2.lines[0].status === 'paid', 'D5 cash → ✅ Paid on the job, and "Reimburse Demo Painter?" for the office (not decided)', rb);
// 6. invoice first, no ticket → it is the cost (job by PO); no PO → ask
r = S.check({ mail: [MM('MM-4', { from: 'ar@abcsupply.com', si: { route: 'book', job: { pid: 'PJ2', why: 'PO B202' } }, sup: supInv('abc', { invoiceNo: '9001234', amount: 1250, date: '2026-12-01', po: 'B202' }) })], projects: P, today: TODAY });
const ne = r.issues.find(i => i.type === 'noexp');
ok(ne && ne.fix.action === 'book' && ne.fix.pid === 'PJ2' && r.accounts.find(a => a.id === 'abc').openTotal === 1250, 'D6 invoice with no ticket → proposed as the cost on its PO\'s job; counts in the balance once', ne);
r = S.check({ mail: [MM('MM-5', { from: 'ar@abcsupply.com', si: { route: 'match' }, sup: supInv('abc', { invoiceNo: '9001235', amount: 300, date: '2026-12-01' }) })], projects: P, decide: MO.decide, today: TODAY });
const nj2 = r.issues.find(i => i.type === 'nojob');
ok(nj2 && nj2.fix.action === 'asked', 'D6 invoice with no ticket and no PO → ask which job (never guessed)', nj2);
r = S.check({ mail: [MM('MM-6', { from: 'ar@abcsupply.com', si: { route: 'match' }, sup: supInv('abc', { invoiceNo: '9001236', amount: 300, date: '2026-12-01', po: 'T601' }) })], projects: P, decide: MO.decide, today: TODAY });
const nj3 = r.issues.find(i => i.type === 'nojob');
ok(nj3 && nj3.fix.action === 'book' && nj3.fix.pid === 'PJ1' && nj3.fix.sure, 'D6 … a PO that is a CRM job → its job, marked certain', nj3);
// 7. a ticket moved between jobs keeps its payment status
const tk = { id: 'E7', vendor: 'Farrell Calhoun', amt: 99, date: '2026-12-01', pid: 'PJ1', paidWith: 'charge', invNum: '4410099' };
const st1 = S.check({ expenses: [tk], projects: P, today: TODAY }).byJob.PJ1.lines[0], st2 = S.check({ expenses: [Object.assign({}, tk, { pid: 'PJ2' })], projects: P, today: TODAY }).byJob.PJ2.lines[0];
ok(st1.status === 'owed' && st2.status === 'owed' && st1.chip === st2.chip, 'D7 a ticket moved to another job keeps 🧾 Charge – owed', [st1, st2]);
// 8. statement: missing invoice, credit not applied, balance ≠ CRM open total, a charge not on the statement
const stmt = MM('MM-ST', { kind: 'statement', from: 'statements@lowes.com', sup: supInv('lowes', { kind: 'statement', stmtDate: '2026-11-30', balance: 500, lines: [
  { date: '2026-11-03', invNo: '77001', amount: 120 }, { date: '2026-11-09', invNo: '77002', amount: 80.5 }, { date: '2026-11-15', invNo: '77003', amount: -25, credit: true }] }) });
r = S.check({ mail: [stmt], expenses: [{ id: 'E8', vendor: "Lowe's", amt: 120, date: '2026-11-03', invNum: '77001', pid: 'PJ1', paidWith: 'charge' }, { id: 'E9', vendor: "Lowe's", amt: 61, date: '2026-11-20', pid: 'PJ1', paidWith: 'charge' }], projects: P, today: TODAY });
const types = r.issues.map(i => i.type);
const miss = r.issues.find(i => i.type === 'stmtmiss');
ok(miss && /77002/.test(miss.title) && /resend|forward it to invoices@/.test(miss.detail) && miss.fix.action === 'asked', 'D8 a statement line with no invoice → "📨 Missing invoice — ask Lowe\'s to resend / forward to invoices@"', miss);
ok(types.includes('credit'), 'D8 a credit / return on the statement not applied → flagged', types);
ok(types.includes('stmtbal') && r.accounts.find(a => a.id === 'lowes').balance === 500, 'D8 statement balance ≠ CRM open total → flagged; the balance comes from the statement', types);
ok(r.issues.some(i => i.type === 'noinv' && i.ref === 'E9') && !r.issues.some(i => i.type === 'noinv' && i.ref === 'E8'), 'D8 a charge ticket missing from the later statement → flagged; the one on it is billed', types);
ok(r.accounts.find(a => a.id === 'lowes').stale === false && r.accounts.find(a => a.id === 'ferguson').stale === true, 'D8 "data is old": a statement within 35 days is current; none → stale', r.accounts.find(a => a.id === 'lowes'));
// 9. duplicates, amount differs, closed job
r = S.check({ mail: [MM('MM-7', { from: 'ar@abcsupply.com', sup: supInv('abc', { invoiceNo: '7777', amount: 100, date: '2026-12-01' }) }), MM('MM-8', { at: '2026-12-04T00:00:00Z', from: 'ar@abcsupply.com', sup: supInv('abc', { invoiceNo: '7777', amount: 100, date: '2026-12-01' }) })], projects: P, today: TODAY });
ok(r.issues.some(i => i.type === 'dup' && i.fix.action === 'skipMail' && i.fix.mail === 'MM-8'), 'D9 the same invoice e-mailed twice → set the second aside (kept)', r.issues.map(i => [i.type, i.fix.action]));
r = S.check({ expenses: [{ id: 'EA', vendor: 'Home Depot', amt: 64.2, date: '2026-12-01', pid: 'PJ1', paidWith: 'card' }, { id: 'EB', vendor: 'HOME DEPOT #6620', amt: 64.2, date: '2026-12-02', pid: 'PJ1', paidWith: 'card' }], projects: P, today: TODAY });
const dd = r.issues.find(i => i.type === 'dup');
ok(dd && dd.fix.action === 'archive' && dd.fix.exp === 'EB' && dd.fix.keep === 'EA' && !dd.fix.sure, 'D9 a purchase entered twice → merge proposed (archive the second), not certain', dd);
r = S.check({ expenses: [{ id: 'EC', vendor: 'Ferguson', amt: 300, date: '2026-12-01', invNum: 'F-1001', pid: 'PJ1', paidWith: 'charge' }], mail: [MM('MM-9', { from: 'ar@ferguson.com', sup: supInv('ferguson', { invoiceNo: 'F-1001', amount: 330, date: '2026-12-01' }) })], projects: P, today: TODAY });
const am = r.issues.find(i => i.type === 'amt');
ok(am && am.fix.action === 'setAmount' && am.fix.amount === 330, 'D9 the invoice amount differs from the ticket → "use the invoice amount" proposed', am);
r = S.check({ expenses: [{ id: 'ED', vendor: 'Ferguson', amt: 40, date: '2026-11-20', pid: 'PJ3', paidWith: 'card' }], projects: P, today: TODAY });
ok(r.issues.some(i => i.type === 'closed'), 'D9 a charge on a job that closed before it → flagged', r.issues.map(i => i.type));
// 10. a statement line whose ticket has no # (same amount ±3 days) → a proposal, not "missing"
r = S.check({ mail: [MM('MM-ST2', { kind: 'statement', from: 'statements@lowes.com', sup: supInv('lowes', { kind: 'statement', stmtDate: '2026-11-30', balance: 50, lines: [{ date: '2026-11-03', invNo: '77010', amount: 50 }] }) })], expenses: [{ id: 'EE', vendor: "Lowe's", amt: 50, date: '2026-11-04', pid: 'PJ1', paidWith: 'charge' }], projects: P, today: TODAY });
ok(r.issues.some(i => i.type === 'link') && !r.issues.some(i => i.type === 'stmtmiss'), 'D10 statement line ≈ a ticket with no # → "link them?" proposal (not "missing")', r.issues.map(i => i.type));
// 11. unknown tender → how was it paid?
r = S.check({ expenses: [{ id: 'EF', vendor: 'Home Depot', amt: 12, date: '2026-12-01', pid: 'PJ1', paidWith: 'unknown', aiRead: true, source: 'field' }], projects: P, today: TODAY });
ok(r.issues.some(i => i.type === 'tender' && i.fix.action === 'setPaid'), 'D11 a receipt that does not say how it was paid → the office sets it (never guessed)');
// 12. needs a look (unread fields)
r = S.check({ mail: [MM('MM-10', { from: 'x@homedepot.com', subject: 'Invoice', text: 'see attached' })], projects: P, today: TODAY });
ok(r.issues.some(i => i.type === 'look'), 'D12 a supplier e-mail with fields that could not be read → "Needs a look"', r.issues.map(i => i.type));
// 13. decisions: dismissed hides (until it changes), asked stays marked, a manual link resolves it
r = S.check({ mail: [stmt], projects: P, today: TODAY });
const mi = r.issues.find(i => i.type === 'stmtmiss');
let r2 = S.check({ mail: [stmt], projects: P, today: TODAY, decisions: { items: { [mi.id]: { status: 'dismissed', sig: mi.sig } } } });
ok(!r2.issues.some(i => i.id === mi.id), 'D13 ✗ dismissed → gone');
r2 = S.check({ mail: [stmt], projects: P, today: TODAY, decisions: { items: { [mi.id]: { status: 'asked', sig: mi.sig, at: '2026-12-09T10:00:00Z', by: 'Office Demo' } } } });
ok(r2.issues.find(i => i.id === mi.id).asked, 'D13 asked → still listed, marked "asked" until the invoice comes in');
const pr = S.check({ mail: [MM('MM-3', { from: 'ar@sherwin.com', si: { route: 'dup', dup: { expId: 'E3' } }, sup: supInv('sherwin', { invoiceNo: 'S-56', amount: 80, date: '2026-12-03' }) })], expenses: [{ id: 'E3', vendor: 'Sherwin-Williams', amt: 80, date: '2026-12-01', pid: 'PJ1', paidWith: 'charge' }], projects: P, today: TODAY });
const li = pr.issues.find(i => i.type === 'link');
r2 = S.check({ mail: [MM('MM-3', { from: 'ar@sherwin.com', si: { route: 'dup', dup: { expId: 'E3' } }, sup: supInv('sherwin', { invoiceNo: 'S-56', amount: 80, date: '2026-12-03' }) })], expenses: [{ id: 'E3', vendor: 'Sherwin-Williams', amt: 80, date: '2026-12-01', pid: 'PJ1', paidWith: 'charge' }], projects: P, today: TODAY, decisions: { items: { [li.id]: { status: 'applied', link: [li.fix.a, li.fix.b], by: 'Office Demo' } } } });
ok(!r2.issues.length && r2.byJob.PJ1.lines[0].status === 'billed' && r2.accounts.find(a => a.id === 'sherwin').openTotal === 80, 'D13 ✓ link → the ticket is billed, counted once, nothing left', r2.issues);

console.log('E. role gate, accounts, server tag, the page');
ok(S.canSee({ role: 'Admin' }) && S.canSee({ role: 'Office Manager' }) && S.canSee({ role: 'owner' }) && !S.canSee({ role: 'Project Manager' }) && !S.canSee({ role: 'Field' }) && !S.canSee({ role: 'Estimator' }), 'E owners / admins and the office only (PM / field / estimator no)');
const ca = S.cleanAccount({ name: 'Demo', acctLast4: '1234-5678-9012-3456' });
ok(ca.acctLast4 === '3456' && !/1234-5678/.test(JSON.stringify(ca)), 'E only the last 4 of an account number is kept', ca);
const ac = S.accounts({ items: { farrell: { terms: 'Net 30', archived: true } } });
ok(ac.find(a => a.id === 'farrell').archived === true && ac.length >= 10, 'E archived accounts are kept (never purged); 10 suppliers by default (Farrell-Calhoun included)');
// money-mail tags a supplier e-mail on arrival
const MMK = require(FN + '/money-mail.js');
let saved = null;
const deps = { storeFile: async () => ({ stored: true, ref: 'x', hash: 'h' }), kvListRead: async () => ({ list: [] }), kvListUpdate: async (k, fn) => { const o = fn([]); if (o) saved = o.list; return { ok: true }; }, crmData: async () => ({ projects: P, expenses: [] }), doneRead: async () => ({}), supAccounts: async () => ({}), via: 'invoices@' };
try {
  const res = await MMK.fromEmail({ messageId: '<demo-1@homedepot.com>', from: { email: 'pro@homedepot.com', name: 'The Home Depot' }, to: ['invoices@grayco-cs.com'], subject: 'Invoice # H778899', text: 'Invoice # H778899\nInvoice Date: 12/02/2026\nPO/Job Name: T601\nAmount Due $88.40\nCHARGED TO YOUR ACCOUNT', files: [] }, 'sub_invoice', deps);
  const rec = (saved || []).find(x => x.id === res.id);
  ok(rec && rec.sup && rec.sup.acct === 'homedepot' && rec.sup.kind === 'invoice' && rec.sup.paidWith === 'charge' && rec.sup.po === 'T601', 'E money-mail tags a supplier e-mail on arrival (rec.sup)', rec && rec.sup);
} catch (e) { ok(false, 'E money-mail fromEmail ran', String(e && e.stack || e).slice(0, 400)); }
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const lib = fs.readFileSync(path.join(FN, 'suppliers.js'), 'utf8').trimEnd();
ok(html.indexOf('<script id="gc-patch-suppliers">\n' + lib + '\n</script>') >= 0, 'E the page carries the same rule file (gc-patch-suppliers)');
ok(/__GC_PATCH_SUPPLIERS__/.test(html) && /id="gc-patch-suppliers-screen"/.test(html) && /"tenderLines":/.test(html), 'E the page has the screen and the receipt reader asks for the tender lines');
const out = execFileSync('python3', [path.join(BUILD, 'tools/patch_SUPPLIERS.py'), path.join(BUILD, 'index.html')]).toString();
ok(/already patched/.test(out), 'E the patch is idempotent ("already patched")', out);
ok(!/\balert\(|\bconfirm\(/.test(fs.readFileSync(path.join(BUILD, 'tools/suppliers_tail.js'), 'utf8')), 'E no alert() / confirm() in the page');
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
