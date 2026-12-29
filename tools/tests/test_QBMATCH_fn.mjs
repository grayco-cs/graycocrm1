// test_QBMATCH_fn.mjs <build-dir> — patch QBMATCH (owner 12/16): Import & match, the rules (node, qbmatch-core.js + the accounting import's parser).
// MADE-UP data only: a made-up company "Riverbend Demo Builders" (tools/tests/fixtures/qbcsv/qbm_*.csv) against a made-up CRM.
//   A. normalizers: USPS addresses (123 N Main St = 123 North Main Street; Ste / Suite / #), names (LLC / Inc, & / and, "Last, First")
//   B. reading: contact lists, the PO / address columns, one transaction in two reports = one row, "Total for …" lines
//   C. matching: exact by PO, by address, by name; LLC vs without; two customers with the same name → office; an amount match only → office;
//      another job's PO in the memo → office; invoice # a cent off → office; never auto-create when a close candidate exists
//   D. the same files again → nothing new (row hash ledger); a changed row is seen
//   E. reconcile: totals match (differences explained by cards); an off-by-$0.01 total is caught; per-job contract / invoiced / paid / open
//   F. history only: every record made carries imported · importedHistory · noSend · noAutomations; nothing queued for customers
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (n, c, i) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const block = re => { const i = html.search(re); if (i < 0) return ''; const st = html.lastIndexOf('<script', i), en = html.indexOf('</script>', i); return html.slice(html.indexOf('>', st) + 1, en); };
const sb = { window: {} }; vm.createContext(sb); vm.runInContext(block(/__GC_PATCH_QBCSV__ — /), sb); const P = sb.window._gcQbMatch;
const Q = require(path.join(BUILD, 'qbmatch-core.js'));
const FX = f => fs.readFileSync(path.join(BUILD, 'tools/tests/fixtures/qbcsv', f), 'utf8');
const FILES = ['qbm_customer_list.csv', 'qbm_vendor_list.csv', 'qbm_invoice_list.csv', 'qbm_transactions.csv', 'qbm_bill_list.csv', 'qbm_sales_by_customer.csv'];
const files = (over = {}) => FILES.map(n => ({ name: n, text: over[n] || FX(n) }));
ok('A0 the accounting parser and qbmatch-core load in node', !!P && typeof P.parseReport === 'function' && typeof Q.plan === 'function');
ok('A0b index.html loads qbmatch-core.js then qbmatch-ui.js (after the accounting import)', html.indexOf('src="qbmatch-core.js"') > html.indexOf('__GC_PATCH_QBCSV__') && html.indexOf('src="qbmatch-ui.js"') > html.indexOf('src="qbmatch-core.js"'));
ok('A0c tools/qbmatch-core.js / tools/qbmatch-ui.js are word-for-word copies', fs.readFileSync(path.join(BUILD, 'tools/qbmatch-core.js'), 'utf8') === fs.readFileSync(path.join(BUILD, 'qbmatch-core.js'), 'utf8') && fs.readFileSync(path.join(BUILD, 'tools/qbmatch-ui.js'), 'utf8') === fs.readFileSync(path.join(BUILD, 'qbmatch-ui.js'), 'utf8'));

/* ── the made-up CRM ── */
const CRM0 = () => JSON.parse(JSON.stringify({
  projects: [
    { id: 'J1', name: 'Whitfield Porch Rebuild', client: 'Dana Whitfield', address: '123 N Main St, Demo City, TN 38111', autoPO: 'R4101', contract: 7500, status: 'Active', startDate: '2026-08-15' },
    { id: 'J2', name: 'Oakline Lobby Refresh', client: 'Oakline Properties LLC', address: '88 Elm Avenue, Suite 200, Demo City, TN 38112', autoPO: 'R4102', contract: 3200, status: 'Active' },
    { id: 'J3', name: 'Lee Deck', client: 'Pat Lee', address: '45 Birch Ln, Demo City, TN 38113', autoPO: 'R4103', status: 'Active' },
    { id: 'J4', name: 'Lee Basement', client: 'Pat Lee', address: '900 Cedar Ct, Demo City, TN 38114', autoPO: 'R4104', status: 'Active' },
    { id: 'J5', name: 'Morgan Roof Repair', client: 'Morgan & Sons Roofing, Inc.', address: '7 Pine Rd, Demo City, TN 38116', autoPO: 'R4105', status: 'Active' },
    { id: 'J6', name: 'Avery Kitchen', client: 'Quinn Avery', address: '300 S Lake Dr, Demo City, TN 38117', autoPO: 'R4106', contract: 3000, status: 'Active' }],
  customers: [{ id: 'C1', name: 'Dana Whitfield', address: '123 N Main St, Demo City, TN 38111' }, { id: 'C2', name: 'Oakline Properties LLC', address: '88 Elm Avenue, Suite 200, Demo City, TN 38112' },
    { id: 'C3', name: 'Pat Lee', address: '45 Birch Ln, Demo City, TN 38113' }, { id: 'C4', name: 'Pat Lee', address: '900 Cedar Ct, Demo City, TN 38114' },
    { id: 'C5', name: 'Morgan & Sons Roofing, Inc.', address: '7 Pine Rd, Demo City, TN 38116' }, { id: 'C6', name: 'Quinn Avery', address: '300 S Lake Dr, Demo City, TN 38117' }],
  subs: [{ id: 'S1', name: 'Delta Demo Electric' }, { id: 'S2', name: 'Ridge Demo Plumbing' }],
  changeOrders: [],
  invs: [{ id: 'I6101', type: 'client', pid: 'J6', client: 'Quinn Avery', invNum: '6101', amt: 2000, status: 'paid', paid: true, date: '2026-09-12' },
    { id: 'I6102', type: 'client', pid: 'J6', client: 'Quinn Avery', invNum: '6102', amt: 1250, status: 'paid', paid: true, date: '2026-09-13' }],
  expenses: []
}));

/* ═════ A. normalizers ═════ */
{
  const a = Q.normAddr('123 N Main St, Demo City, TN 38111'), b = Q.normAddr('123 North Main Street, Demo City, TN 38111');
  ok('A1 "123 N Main St" = "123 North Main Street" (number + street + ZIP)', Q.addrCmp(a, b) === 'match' && a.key === b.key, [a, b]);
  ok('A2 Suite / Ste / # are the unit; "88 Elm Avenue, Suite 200" = "88 Elm Ave Ste 200" = "88 Elm Ave #200"', Q.addrCmp(Q.normAddr('88 Elm Avenue, Suite 200, Demo City, TN 38112'), Q.normAddr('88 Elm Ave Ste 200, Demo City, TN 38112')) === 'match' && Q.addrCmp(Q.normAddr('88 Elm Ave #200 38112'), Q.normAddr('88 Elm Avenue Suite 200, TN 38112')) === 'match');
  ok('A3 a different unit, number, ZIP, direction or suffix is a different address', Q.addrCmp(Q.normAddr('88 Elm Ave Ste 300'), Q.normAddr('88 Elm Ave Ste 200')) === 'diff' && Q.addrCmp(Q.normAddr('124 N Main St'), a) === 'diff'
    && Q.addrCmp(Q.normAddr('123 N Main St, TN 38112'), a) === 'diff' && Q.addrCmp(Q.normAddr('123 S Main St'), a) === 'diff' && Q.addrCmp(Q.normAddr('123 N Main Ave'), a) === 'diff');
  ok('A4 no ZIP on one side → "nozip" (number + street agree); no commas → the city is not the street', Q.addrCmp(Q.normAddr('123 North Main Street'), a) === 'nozip' && Q.normAddr('1234 Oak Ridge Dr Demo City TN 38111').key === Q.normAddr('1234 Oak Ridge Drive, Demo City, TN 38111').key);
  ok('A5 an address inside a memo ("88 Elm Ave water line")', Q.addrsInText('88 Elm Ave water line').some(x => x.num === '88' && x.name === 'elm' && x.suf === 'ave'));
  ok('A6 names: "Oakline Properties LLC" = "Oakline Properties"; "Morgan & Sons Roofing, Inc." = "Morgan and Sons Roofing"; "Whitfield, Dana" = "Dana Whitfield"; "Pat Lee (2)" = "Pat Lee"',
    Q.normName('Oakline Properties LLC') === Q.normName('Oakline Properties') && Q.normName('Morgan & Sons Roofing, Inc.') === Q.normName('Morgan and Sons Roofing') && Q.normName('Whitfield, Dana') === 'dana whitfield' && Q.normName('Pat Lee (2)') === 'pat lee' && Q.normName('The Acme Co.') === 'acme' && Q.normName('Smith, John:Smith Garage') === 'john smith' && Q.normName('A.B.C. L.L.C.') === 'abc');
}

/* ═════ B. reading ═════ */
const R = Q.readFiles(files(), P);
{
  ok('B1 six files read: customers, vendors, Invoice List, Transaction List, Bill List, Sales by Customer Detail', R.files.length === 6 && !R.files.some(f => f.error) && ['customers', 'vendors', 'invoicelist', 'transactions', 'billlist', 'salesbycustomer'].every(k => R.files.some(f => f.kind === k)), R.files);
  ok('B2 contact lists: 6 customers (billing address), 3 vendors', R.contacts.filter(c => c.kind === 'customer').length === 6 && R.contacts.filter(c => c.kind === 'vendor').length === 3 && R.contacts[0].address.indexOf('123 North Main Street') === 0);
  const i6001 = R.rows.find(r => r.num === '6001');
  ok('B3 the P.O. Number and Billing Address columns are read', i6001 && i6001.po === 'R4101' && /123 N Main St/.test(i6001.address), i6001);
  ok('B4 one transaction in two reports (Invoice List + Sales by Customer) is ONE row (the Invoice List\'s, with its open balance)', R.rows.filter(r => r.num === '6002').length === 1 && R.rows.find(r => r.num === '6002').open === 0 && R.dupInFiles === 6, R.dupInFiles);
  ok('B5 every row has an accounting key (type + number) and a row hash', R.rows.every(r => /^QBM:/.test(r.acctKey) && r.hash) && i6001.acctKey === 'QBM:invoice:6001');
  ok('B6 "Total for …" lines: Dana Whitfield $8,100 = the 3 rows read under it', R.totals.length === 3 && R.totals.find(t => t.head === 'Dana Whitfield').amount === 8100 && R.totals.find(t => t.head === 'Dana Whitfield').rows === 8100, R.totals);
  const old = Q.readFiles([{ name: 'pl_detail.csv', text: FX('pl_detail.csv') }, { name: 'sales_by_customer.csv', text: FX('sales_by_customer.csv') }], P);
  ok('B7 the older fixtures: P&L Detail "Total for Construction Income" $8,400 and Sales by Customer "Total for Mary Jones" $1,500 = the rows', old.totals.some(t => t.head === 'Construction Income' && t.amount === 8400 && t.rows === 8400) && old.totals.some(t => t.head === 'Mary Jones' && t.rows === 1500), old.totals);
}

/* ═════ C. matching ═════ */
const crm = CRM0();
const pl = Q.plan(R, { crm, ledger: {}, cards: {}, today: '2026-12-16' }, P);
const row = num => pl.rows.find(st => st.rec.num === num);
const pay = (name, amt) => pl.rows.find(st => st.rec.kind === 'payment' && st.rec.name === name && (!amt || st.rec.amount === amt));
{
  ok('C1 exact by PO: invoice 6001 (PO R4101 + Dana Whitfield) → Whitfield Porch Rebuild, 100%, "PO + address + customer name"', row('6001').state === 'auto' && row('6001').pid === 'J1' && /^PO \+ address \+ customer name$/.test(row('6001').by), row('6001').by);
  ok('C2 by address written differently: 6002 "Whitfield, Dana" at "123 North Main Street" → J1 by address + customer name', row('6002').state === 'auto' && row('6002').pid === 'J1' && row('6002').by === 'address + customer name', [row('6002').state, row('6002').by, row('6002').why]);
  ok('C3 LLC vs without: 6003 "Oakline Properties" at "88 Elm Ave Ste 200" → Oakline Lobby Refresh (client "Oakline Properties LLC")', row('6003').state === 'auto' && row('6003').pid === 'J2' && row('6003').by === 'address + customer name');
  ok('C4 "&" vs "and" + Inc: 6006 "Morgan and Sons Roofing" PO R4105 → Morgan Roof Repair by PO + customer name', row('6006').state === 'auto' && row('6006').pid === 'J5' && row('6006').by === 'PO + customer name');
  ok('C5 two customers named Pat Lee at different addresses → office card with both jobs as candidates', row('6004').state === 'office' && /2 customers named "Pat Lee"/.test(row('6004').why) && ['J3', 'J4'].every(p => row('6004').card.cands.some(c => c.pid === p)), row('6004').why);
  const c5 = row('6005');
  ok('C6 an amount match only (Jordan Blake $1,250.00 = an Avery invoice amount) → office; the candidate shows Amount ✓ Customer ✗', c5.state === 'office' && c5.card.cands[0].pid === 'J6' && c5.card.cands[0].keys.amt === true && c5.card.cands[0].keys.cust === false, c5.card);
  ok('C7 another job\'s PO in the row (Dana Whitfield, PO R4102 = Oakline) → office, the reason says so', row('6007').state === 'office' && /R4102/.test(row('6007').why), row('6007').why);
  ok('C8 invoice # + amount: 6101 $2,000.00 = the CRM\'s #6101 → already in the CRM (matched, nothing new)', row('6101').state === 'already' && row('6101').pid === 'J6' && row('6101').by === 'invoice # + amount', [row('6101').state, row('6101').by]);
  ok('C9 the same invoice # a cent off ($1,250.01 vs $1,250.00) → office "off by $0.01"', row('6102').state === 'office' && /off by \$0\.01/.test(row('6102').why), row('6102').why);
  ok('C10 a bill: DE-77 (memo R4101, Customer "Whitfield, Dana:Whitfield Porch Rebuild") → J1 by PO + customer name', row('DE-77').state === 'auto' && row('DE-77').pid === 'J1' && row('DE-77').by === 'PO + customer name');
  ok('C11 a bill whose memo names the address of exactly one job (RP-12 "88 Elm Ave water line") → that job (QBJOB, owner 12/28: was office)', row('RP-12').state === 'auto' && row('RP-12').pid === 'J2' && /the address 88 Elm/i.test(row('RP-12').by));
  ok('C12 payments go with the invoice they pay: $2,500 → 6002, $5,000 → 6001 (both on J1); a payment with no invoice (Quinn Avery $1,000) → office "no invoice found"', pay('Dana Whitfield', 2500).state === 'auto' && pay('Dana Whitfield', 2500).pid === 'J1' && pay('Dana Whitfield', 2500).row.payRow.rec.num === '6002' && pay('Dana Whitfield', 5000).row.payRow.rec.num === '6001' && pay('Quinn Avery').state === 'office', [pay('Dana Whitfield', 2500).by, pay('Quinn Avery').why]);
  const loose = Q.plan(Q.readFiles([{ name: 'c.csv', text: FX('qbm_customer_list.csv') }, { name: 'i.csv', text: FX('qbm_invoice_list.csv') }, { name: 't.csv', text: 'Transaction List by Date\n\nDate,Transaction Type,Num,Name,Memo/Description,Account,Split,Amount\n10/01/2026,Payment,,Morgan and Sons Roofing,,Undeposited Funds,Accounts Receivable (A/R),999.00\n' }], P), { crm: CRM0(), ledger: {}, cards: {} }, P);
  const lp = loose.rows.find(st => st.rec.kind === 'payment');
  ok('C12b a payment whose customer + address point to one job but with no invoice to pay → office ("no invoice found"), never a loose paid-income record', lp.state === 'office' && /no invoice found/.test(lp.why) && lp.card.suggest === 'J5', [lp.state, lp.why]);
  ok('C13 a transfer is not job money → left out (no card)', pl.rows.find(st => st.rec.kind === 'transfer').state === 'left');
  const card = row('6004').card;
  ok('C14 a card: the row, ≤ 3 candidates, each key ✓ / ✗ / —, a reason, grouped by customer', card.cands.length <= 3 && card.cands.every(c => 'po' in c.keys && 'addr' in c.keys && 'cust' in c.keys && 'inv' in c.keys && 'amt' in c.keys) && card.rec.num === '6004' && card.groupKey === 'pat lee' && card.status === 'open');
  const ct = name => pl.contacts.find(c => c.contact.name === name);
  ok('C15 customers: name + address → linked (Dana Whitfield → C1, "Pat Lee (2)" at 900 Cedar Court → C4, Oakline Properties → C2)', ct('Dana Whitfield').state === 'auto' && ct('Dana Whitfield').id === 'C1' && ct('Pat Lee (2)').id === 'C4' && ct('Pat Lee').id === 'C3' && ct('Oakline Properties').id === 'C2');
  ok('C16 never auto-create: Jordan Blake (no customer) → office card with 🆕; "Ridge Demo Plumbers Supply" (close to a sub) → office', ct('Jordan Blake').state === 'office' && ct('Ridge Demo Plumbers Supply').state === 'office' && /close name/.test(ct('Ridge Demo Plumbers Supply').why) && ct('Delta Demo Electric LLC').state === 'auto' && ct('Delta Demo Electric LLC').id === 'S1');
  const g = Q.groups(Object.fromEntries(pl.rows.concat(pl.contacts).filter(s => s.card).map(s => [s.card.id, s.card])));
  ok('C17 the cards group by customer (Quinn Avery: 6102 + the payment in one group)', g.find(x => x.key === 'quinn avery').cards.length === 2, g.map(x => [x.key, x.cards.length]));
  ok('C18 counts: 8 automatic + 1 already · 6 for the office · 1 left out (QBJOB: RP-12 by its address)', pl.counts.auto === 8 && pl.counts.already === 1 && pl.counts.office === 6 && pl.counts.left === 1, pl.counts);
  ok('C18b the office gets a suggestion where a supporting key points one way (Pat Lee "basement framing" → Lee Basement ⭐; "deck stain" → Lee Deck ⭐), never auto', row('6008').state === 'office' && row('6008').card.suggest === 'J4' && row('6004').card.suggest === 'J3');
  /* a competing candidate: the same address + customer on two jobs (a duplicate job in the CRM) → office */
  const crm2 = CRM0(); crm2.projects.push({ id: 'J1b', name: 'Whitfield Porch Rebuild (copy)', client: 'Dana Whitfield', address: '123 N Main St, Demo City, TN 38111', status: 'Active' });
  const pl2 = Q.plan(Q.readFiles([{ name: 'i.csv', text: FX('qbm_invoice_list.csv') }], P), { crm: crm2, ledger: {}, cards: {} }, P);
  ok('C19 two jobs fit equally (same customer + address on two jobs) → office, never a guess', pl2.rows.find(st => st.rec.num === '6002').state === 'office' && pl2.rows.find(st => st.rec.num === '6001').state === 'auto', pl2.rows.find(st => st.rec.num === '6002').why);
  /* scale: 5x the data stays quick (indexes, not every row × every job) */
  const big = CRM0(); for (let i = 0; i < 1500; i++) big.projects.push({ id: 'B' + i, name: 'Demo Job ' + i, client: 'Client ' + i, address: (1000 + i) + ' Oak St, Demo City, TN 381' + String(i % 100).padStart(2, '0'), autoPO: 'X' + (5000 + i), status: 'Active' });
  let csv = 'Invoice List\n\nDate,No.,Customer,P.O. Number,Billing Address,Memo,Amount,Open Balance\n'; for (let i = 0; i < 3000; i++) csv += `09/01/2026,${80000 + i},Client ${i % 1500},X${5000 + (i % 1500)},,draw,100.00,0.00\n`;
  const t0 = Date.now(), plBig = Q.plan(Q.readFiles([{ name: 'big.csv', text: csv }], P), { crm: big, ledger: {}, cards: {} }, P), ms = Date.now() - t0;
  ok('C20 5x data: 3,000 rows × 1,500 jobs matched in under 8 s, all 100% by PO + customer', plBig.counts.auto === 3000 && ms < 8000, [plBig.counts.auto, ms]);
}

/* a stand-in for the page's import (the accounting import's own record maker) — what ✅ Import saves */
function simulateImport(plan, crmIn, importId){
  const c = JSON.parse(JSON.stringify(crmIn)), dctx = () => ({ projects: c.projects, jobs: P.jobIndex(c.projects), invs: c.invs, expenses: c.expenses, memoMap: {}, today: '2026-12-16' });
  const made = [];
  const sorted = plan.rows.filter(st => st.state === 'auto' || st.state === 'already').sort((a, b) => (a.row.payRow ? 1 : 0) - (b.row.payRow ? 1 : 0));
  for (const st of sorted) {
    const row = st.row;
    if (st.state === 'already') { const t = c.invs.find(x => x.id === row.target.id) || c.expenses.find(x => x.id === row.target.id); t.qbKeys = (t.qbKeys || []).concat([row.rec.key]); Object.assign(t, Q.stamp(st, st.by, 'test', 'now', false)); continue; }
    if (row.payRow) { const inv = c.invs.find(x => x.qbKey === row.payRow.rec.key); row.target = inv; row.action = 'pay'; }
    else P.decide(row, st.pid, dctx());
    row.pid = st.pid; if (row.action === 'new') row.include = true;
    const out = P.recordsFor(row, { pid: st.pid, project: c.projects.find(p => p.id === st.pid), importId, by: 'test', today: '2026-12-16', at: 'now' });
    out.invs.forEach(x => { Object.assign(x, Q.stamp(st, 'matched by ' + st.by, 'test', 'now', true)); c.invs.push(x); made.push(x); });
    out.expenses.forEach(x => { Object.assign(x, Q.stamp(st, 'matched by ' + st.by, 'test', 'now', true)); c.expenses.push(x); made.push(x); });
    out.updates.forEach(u => { const t = c.invs.find(x => x.id === u.id); Object.assign(t, u.set); if (u.addKey) t.qbKeys = (t.qbKeys || []).concat([u.addKey]); });
  }
  return { crm: c, made };
}
const cardsOf = p => Object.fromEntries(p.rows.concat(p.contacts).filter(s => s.card).map(s => [s.card.id, Object.assign({}, s.card)]));

/* ═════ D. the same files again ═════ */
const imp1 = simulateImport(pl, crm, 'T1');
const ledger1 = Q.ledgerFor(pl, 'now'), cards1 = cardsOf(pl);
{
  ok('D1 the first import makes the 100% rows (7 auto rows → invoices 6001/6002/6003/6006, bill DE-77 + its cost row) and marks 6002 paid by the payment', ['6001', '6002', '6003', '6006'].every(n => imp1.crm.invs.some(x => x.invNum === n && x.pid)) && imp1.crm.invs.some(x => x.invNum === 'DE-77' && x.pid === 'J1') && imp1.crm.invs.find(x => x.invNum === '6002').status === 'paid', imp1.crm.invs.map(x => [x.invNum, x.pid, x.status]));
  ok('D2 every record says how it matched ("matched by address + customer name")', imp1.made.every(x => /^matched by /.test(x.matchedBy)) && imp1.crm.invs.find(x => x.invNum === '6002').matchedBy === 'matched by address + customer name');
  ok('D3 the ledger keeps a row hash per accounting key; office rows are "card"', ledger1['QBM:invoice:6001'].s === 'imported' && ledger1['QBM:invoice:6004'].s === 'card' && ledger1['QBM:invoice:6001'].h === R.rows.find(r => r.num === '6001').hash);
  const R2 = Q.readFiles(files(), P), pl2 = Q.plan(R2, { crm: imp1.crm, ledger: ledger1, cards: cards1 }, P);
  const imp2 = simulateImport(pl2, imp1.crm, 'T2');
  ok('D4 the SAME files again → every row "same as last import": 0 new records, 0 new cards', pl2.rows.filter(st => st.state !== 'unchanged').length === 0 && pl2.contacts.every(c => c.state === 'unchanged') && imp2.made.length === 0 && imp2.crm.invs.length === imp1.crm.invs.length, pl2.rows.filter(st => st.state !== 'unchanged').map(st => [st.rec.num, st.state]));
  const pl2b = Q.plan(R2, { crm: imp1.crm, ledger: {}, cards: cards1 }, P);
  ok('D5 even with the ledger lost, the accounting key on the records stops duplicates (already in the CRM), and an open card is not made twice', pl2b.rows.filter(st => st.state === 'auto').length === 0 && pl2b.rows.filter(st => st.state === 'already').length >= 6 && pl2b.rows.filter(st => st.card).every(st => !st.card.isNew), pl2b.rows.map(st => [st.rec.num, st.state]));
  const j1i = imp1.crm.invs.filter(x => x.pid === 'J1' && x.type === 'client');
  ok('D1b money is counted once: the $5,000 payment for 6001 (already paid in the Invoice List) adds nothing; J1 invoiced $7,500, no loose "paid income" record', j1i.length === 2 && j1i.reduce((t, x) => t + x.amt, 0) === 7500 && j1i.find(x => x.invNum === '6001').qbPayApplied === 5000 && !imp1.crm.invs.some(x => /no invoice in the CRM/.test(x.desc || '')), j1i.map(x => [x.invNum, x.amt, x.status, x.qbPayApplied]));
  const changed = FX('qbm_invoice_list.csv').replace('09/05/2026,6003,Oakline Properties,,"88 Elm Ave Ste 200, Demo City, TN 38112",lobby paint,"3,200.00",0.00', '09/05/2026,6003,Oakline Properties,,"88 Elm Ave Ste 200, Demo City, TN 38112",lobby paint,"3,250.00",0.00');
  const pl3 = Q.plan(Q.readFiles(files({ 'qbm_invoice_list.csv': changed }), P), { crm: imp1.crm, ledger: ledger1, cards: cards1 }, P);
  ok('D6 a row changed in the accounting system (6003 $3,200 → $3,250) is seen (not "unchanged"); the rest stay unchanged', pl3.rows.find(st => st.rec.num === '6003').state !== 'unchanged' && pl3.rows.filter(st => st.state !== 'unchanged').length === 1, pl3.rows.filter(st => st.state !== 'unchanged').map(st => [st.rec.num, st.state, st.by || st.why]));
}

/* ═════ E. reconcile ═════ */
{
  const rc = Q.reconcile(R, imp1.crm, cards1, Object.assign({}, pl.counts, { openCards: Object.keys(cards1).length }));
  const cu = n => rc.customers.find(c => c.name === n);
  ok('E1 per customer: Oakline $3,200 = $3,200 in the CRM ✅; Dana Whitfield $8,100 = $7,500 + $600 waiting on office (explained by a card)', cu('Oakline Properties').state === 'ok' && cu('Dana Whitfield').state === 'explained' && cu('Dana Whitfield').crm === 7500 && cu('Dana Whitfield').pending === 600, rc.customers);
  ok('E2 totals match (differences explained by office cards) → "… · N need office · totals match (… explained …)"', rc.ok && /\d+% matched automatically · \d+ need office · totals match \(\d+ explained by office cards\)/.test(rc.text) && !rc.done, rc.text);
  const j1 = rc.jobs.find(j => j.pid === 'J1');
  ok('E3 per job: Whitfield Porch Rebuild contract $7,500 · invoiced $7,500 · paid $7,500 · open $0 · bills $1,800', j1 && j1.contract === 7500 && j1.invoiced === 7500 && j1.paid === 7500 && j1.open === 0 && j1.bills === 1800, j1);
  const j6 = rc.jobs.find(j => j.pid === 'J6');
  ok('E4 per job: invoiced more than contract + change orders is flagged (Avery: $3,250 invoiced vs $3,000 contract)', j6 && j6.flags.some(f => /more than contract/.test(f)), j6);
  const off = FX('qbm_sales_by_customer.csv').replace('Total for Oakline Properties,,,,,,,,"$3,200.00",', 'Total for Oakline Properties,,,,,,,,"$3,200.01",');
  const Roff = Q.readFiles(files({ 'qbm_sales_by_customer.csv': off }), P), rcOff = Q.reconcile(Roff, imp1.crm, cards1, pl.counts);
  ok('E5 an off-by-$0.01 total is caught: "✗ off by $0.01 on Oakline Properties", one "Totals to explain" card, not done', !rcOff.ok && /✗ off by \$0\.01 on Oakline Properties/.test(rcOff.text) && rcOff.totalCards.length === 1 && rcOff.totalCards[0].type === 'total' && !rcOff.done, [rcOff.text, rcOff.offs]);
  /* everything decided → done */
  const allDone = Object.fromEntries(Object.entries(cards1).map(([k, c]) => [k, Object.assign({}, c, { status: 'skipped' })]));
  const rcDone = Q.reconcile(R, imp1.crm, allDone, Object.assign({}, pl.counts, { openCards: 0 }));
  ok('E6 when every card is decided (skips explain their amounts) → done, "nothing for the office · totals match"', rcDone.done && rcDone.ok && /nothing for the office · totals match/.test(rcDone.text), rcDone.text);
  const crmU = CRM0(); crmU.invs[0].status = 'sent'; delete crmU.invs[0].paid;
  const plU = Q.plan(R, { crm: crmU, ledger: {}, cards: {} }, P), impU = simulateImport(plU, crmU, 'TU'), rcU = Q.reconcile(R, impU.crm, cardsOf(plU), plU.counts);
  ok('E8 open balances are checked too: the accounting system says #6101 is paid ($0 open), the CRM has it unpaid (the $1,000 payment applied) → "✗ off by $1,000.00 on Quinn Avery (open balance)"', rcU.offs.some(o => o.where === 'Quinn Avery (open balance)' && o.diff === -1000) && /off by \$1,000\.00 on Quinn Avery \(open balance\)/.test(rcU.text), [rcU.text, rcU.offs]);
  const rcMiss = Q.reconcile(R, CRM0(), {}, pl.counts);
  ok('E7 nothing imported and no cards → every customer is off (the import is not done)', !rcMiss.ok && rcMiss.offs.length >= 3 && !rcMiss.done);
}

/* ═════ F. history only ═════ */
{
  ok('F1 every record the import makes is history: imported · importedHistory · noSend · noAutomations · historyOnly · noReminders', imp1.made.length >= 6 && imp1.made.every(x => x.imported === true && x.importedHistory === true && x.noSend === true && x.noAutomations === true && x.historyOnly === true && x.noReminders === true), imp1.made.filter(x => !x.noSend).map(x => x.id));
  const t6101 = imp1.crm.invs.find(x => x.id === 'I6101');
  ok('F2 a record already in the CRM that a row matched only gets how (no history flags — its own reminders are not changed)', t6101.matchedBy === 'invoice # + amount' && t6101.noSend === undefined && t6101.importedHistory === undefined, t6101);
  ok('F3 the plan holds no messages, queue items or job stage changes (only records)', JSON.stringify(pl).indexOf('gc_approval_queue') < 0 && !imp1.crm.projects.some((p, i) => JSON.stringify(p) !== JSON.stringify(crm.projects[i])));
  ok('F4 imported text says "accounting", not the accounting system\'s name', Q.plainWords('QuickBooks invoice #6001 — QuickBooks CSV import (Ann)') === 'accounting invoice #6001 — accounting import (Ann)');
  ok('F5 amounts are the file\'s own (never invented): every made record\'s amount is its row\'s', imp1.made.filter(x => x.qbKey).every(x => { const r = R.rows.find(rr => rr.key === x.qbKey); return r && Math.round(Math.abs(r.amount) * 100) === Math.round(Math.abs(x.amt) * 100); }));
  const ui = fs.readFileSync(path.join(BUILD, 'qbmatch-ui.js'), 'utf8'), core = fs.readFileSync(path.join(BUILD, 'qbmatch-core.js'), 'utf8');
  const uiText = (ui.match(/'[^'\n]*'/g) || []).join(' ');
  ok('F6 the screens say "accounting", never the accounting system\'s name; no alert / confirm / prompt; no navy', !/QuickBooks/i.test(uiText) && !/\b(alert|confirm|prompt)\s*\(/.test(ui.replace(/\/\*[\s\S]*?\*\//g, '')) && !/navy|#1e3a8a|#0b1f44|#001f3f/i.test(ui + core));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
