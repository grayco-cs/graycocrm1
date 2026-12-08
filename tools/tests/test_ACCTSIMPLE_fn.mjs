// test_ACCTSIMPLE_fn.mjs [build-dir] — patch ACCTSIMPLE, the server side (owner 12/4: "how do i get these in crm automatically").
// A supplier's monthly STATEMENT e-mailed to invoices@ (netlify/functions/_lib/money-mail.js → _lib/stmt-read.js) is kept as kind
// 'statement' — never a sub invoice / new cost; a single invoice is not; the same statement again is not kept twice; an admin-listed
// sender counts. Also the pure rules of the CRM block (window._gcAcctSimpleCore) in node: report detection, the A/R aging reader, the
// QuickBooks invoice PDF reader, the statement check (never a sub, merged subs too), the confidence tiers. Made-up data only.
import path from 'path'; import fs from 'fs'; import vm from 'vm'; import crypto from 'crypto'; import { createRequire } from 'module';
import { pdfOf, ABC_STMT, QB_INV } from './acctsimple_pdf.mjs';
import * as WD from './acctsimple_world.mjs';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const SR = require(path.join(BUILD, 'netlify/functions/_lib/stmt-read.js'));
const MM = require(path.join(BUILD, 'netlify/functions/_lib/money-mail.js'));
const SIq = require(path.join(BUILD, 'netlify/functions/_lib/subinv.js'));

console.log('A. stmt-read: is it a statement?');
const stText = SIq.textOf(pdfOf(ABC_STMT), 'pdf');
ok(/2345690/.test(stText), 'A0 the made-up statement PDF reads as text (the same reader the mailbox uses)', stText.slice(0, 200));
const d1 = SR.detect(stText, { subject: 'Your November statement', fileName: 'stmt.pdf' });
ok(d1.yes && d1.lines >= 4, 'A1 an ABC-style statement (Statement Date, Balance Forward, Amount Due, 4 invoice lines) → a statement', d1);
const d2 = SR.detect(SIq.textOf(pdfOf(['Demo Plumbing LLC', 'INVOICE', 'Invoice # DP-77', 'Date 11/21/2026', 'Service call 150.00', 'Amount Due $150.00']), 'pdf'), { subject: 'Invoice DP-77' });
ok(!d2.yes, 'A2 one invoice (Invoice #, Amount Due, one line) → not a statement', d2);
const d3 = SR.detect('Demo Lumber\nSummary\n11/02/2026 LY-1001 100.00\n11/09/2026 LY-1002 250.25\nTotal 350.25', { from: 'ar@lumber.example.test', senders: ['ar@lumber.example.test'] });
ok(d3.yes && d3.listed, 'A3 a sender the admin listed as "sends statements" + 2 invoice lines → a statement', d3);
const sm = SR.summary(stText);
ok(sm.stmtDate === '2026-11-30' && sm.total === 867.59 && sm.lines.length === 4 && sm.lines[0].invNo === '2345678-00', 'A4 the light read: statement date, amount due, 4 lines', sm);

console.log('B. money-mail: a statement e-mailed to invoices@');
const KV = { gc_mail_money: [] }; const stored = {};
const deps = {
  storeFile: async (buf, type, name) => { const h = crypto.createHash('sha256').update(buf).digest('hex'); stored[h] = buf; return { stored: true, ref: 'sb:crm-files/' + h + '.pdf', hash: h }; },
  kvListRead: async k => ({ list: (KV[k] || []).slice() }),
  kvListUpdate: async (k, f) => { const r = f((KV[k] || []).slice()); if (r && r.list) KV[k] = r.list; return { ok: true, unchanged: !r }; },
  crmData: async () => ({ projects: WD.PROJECTS(), subs: WD.SUBS(), vendors: WD.VENDORS(), invs: WD.INVS() }),
  doneRead: async () => ({}), stmtSenders: async () => [], via: 'invoices@', now: Date.parse('2026-12-01T15:00:00Z'), ai: null
};
const mail = (mid, files, subject) => ({ messageId: mid, subject: subject || 'Statement for November', from: { email: 'statements@abcsupply.example.test', name: 'ABC Supply Co' }, to: [{ email: 'invoices@grayco-cs.com' }], text: 'Your statement is attached.', date: '2026-12-01', files });
const pdf = pdfOf(ABC_STMT);
const r1 = await MM.fromEmail(mail('<s1@abc.test>', [{ name: 'Statement_445566_Nov.pdf', type: 'application/pdf', size: pdf.length, buf: pdf }]), 'sub_invoice', deps);
const rec = KV.gc_mail_money.find(x => x.id === r1.id);
ok(r1.ok && r1.kind === 'statement' && r1.statement === true, 'B1 the e-mailed statement PDF is kept as kind "statement"', r1);
ok(rec && rec.kind === 'statement' && !rec.si && rec.stmt && /2345701-00/.test(rec.stmt.text) && rec.stmt.total === 867.59 && rec.stmt.lines === 4, 'B2 never read as a sub invoice (no booking route); its text, date, total and line count are kept for the CRM', rec && { kind: rec.kind, si: !!rec.si, stmt: Object.assign({}, rec.stmt, { text: (rec.stmt || {}).text && rec.stmt.text.slice(0, 40) }) });
const r2 = await MM.fromEmail(mail('<s2@abc.test>', [{ name: 'Statement_445566_Nov.pdf', type: 'application/pdf', size: pdf.length, buf: pdf }]), 'sub_invoice', deps);
ok(r2.already && KV.gc_mail_money.length === 1, 'B3 the same statement sent again → "already", still one record', { r2, n: KV.gc_mail_money.length });
const csv = Buffer.from(fs.readFileSync(path.join(BUILD, 'tools/tests/fixtures/acctsimple/abc_statement.csv')));
const r3 = await MM.fromEmail(mail('<s3@abc.test>', [{ name: 'abc_statement.csv', type: 'text/csv', size: csv.length, buf: csv }], 'ABC Supply statement (CSV)'), 'sub_invoice', deps);
ok(r3.kind === 'statement' && KV.gc_mail_money.length === 2, 'B4 the statement as a CSV → kind "statement" too', r3);
const inv = pdfOf(['Demo Plumbing LLC', 'INVOICE', 'Invoice # DP-78', 'Date 11/22/2026', 'Bill to Demo Builders', 'Service at 100 Demo St 175.00', 'Amount Due $175.00']);
const r4 = await MM.fromEmail(Object.assign(mail('<i1@plumb.test>', [{ name: 'Invoice_DP-78.pdf', type: 'application/pdf', size: inv.length, buf: inv }], 'Invoice DP-78'), { from: { email: 'billing@plumb.example.test', name: 'Demo Plumbing LLC' } }), 'sub_invoice', deps);
ok(r4.ok && r4.kind === 'sub_invoice' && !r4.statement, 'B5 a sub\'s single invoice still takes the sub-invoice path', r4);

console.log('C. the CRM block\'s rules (node)');
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const block = re => { const i = html.search(re); if (i < 0) return ''; const st = html.lastIndexOf('<script', i), en = html.indexOf('</script>', i); return html.slice(html.indexOf('>', st) + 1, en); };
const sb = { window: {} }; vm.createContext(sb);
vm.runInContext(block(/__GC_PATCH_QBCSV__ — /), sb); vm.runInContext(block(/\/\*__GC_PATCH_ACCTSIMPLE__/), sb);
const K = sb.window._gcAcctSimpleCore, M = sb.window._gcQbMatch;
ok(!!K && !!M, 'C0 the rules load in node without a page');
const FX = f => fs.readFileSync(path.join(BUILD, 'tools/tests/fixtures/acctsimple', f), 'utf8');
const kinds = { 'invoice_list.csv': 'qb', 'txn_by_customer.csv': 'qb', 'payments.csv': 'qb', 'bill_list.csv': 'qb', 'ar_aging_summary.csv': 'aging', 'unpaid_bills.csv': 'unpaid', 'abc_statement.csv': 'statement' };
const got = Object.fromEntries(Object.keys(kinds).map(f => [f, K.detect(FX(f))]));
ok(Object.keys(kinds).every(f => got[f] === kinds[f]), 'C1 each QuickBooks export is recognised by itself (Invoice List, by Customer, payments, Bill List → the importer; A/R Aging; Unpaid Bills; a statement)', got);
ok(K.detect(stText, { pdf: true }) === 'statement' && K.detect(SIq.textOf(pdfOf(QB_INV), 'pdf'), { pdf: true }) === 'invoicepdf', 'C2 PDFs: a statement / a QuickBooks invoice');
const ag = K.aging(FX('ar_aging_summary.csv'), M.parseCsv);
ok(ag.rows.length === 4 && ag.rows.find(r => r.name === 'Lee Demo').total === 3300, 'C3 A/R Aging Summary → each customer\'s total (the TOTAL line left out)', ag);
const ip = K.invoicePdf(SIq.textOf(pdfOf(QB_INV), 'pdf'));
ok(ip && ip.num === '1047' && ip.name === 'Pat Demo' && ip.amount === 1200 && ip.open === 1200 && ip.date === '2026-11-28' && /100 Demo St/.test(ip.memo), 'C4 a QuickBooks invoice PDF → #1047, Pat Demo, $1,200, 11/28, the address for the job match', ip);
const dd = { subs: WD.SUBS(), vendors: WD.VENDORS(), subMatch: require(path.join(BUILD, 'sub-match.js')) };
const I = WD.INVS(), by = id => I.find(x => x.id === id);
ok(!K.stmtVendor(by('QA3'), dd) && !K.stmtVendor(by('QA1'), dd), 'C5 the monthly-statement check never runs on a sub ("Q&A construction" = the CRM sub "Q&A Construction LLC")');
ok(!K.stmtVendor({ type: 'sub', sub: 'QA Construction (old)', amt: 5 }, dd), 'C6 … nor on a sub merged into another (its old name)');
ok(K.stmtVendor(by('LYS'), dd) && K.stmtVendor(by('AB1'), dd), 'C7 suppliers (Demo Lumber Yard, ABC Supply) are checked');
ok(K.stmtVendor(by('LYS'), Object.assign({}, dd, { subs: WD.SUBS().concat(WD.VENDORS()) })), 'C7b … also when the CRM keeps the suppliers in its subs list (isSub false / Supplier)');
ok(!K.stmtVendor({ type: 'sub', sub: 'Somebody Unknown', amt: 9 }, dd), 'C8 a sub invoice from a name nobody knows is not checked');
ok(K.stmtVendor({ type: 'sub', sub: 'Demo Bank Visa', amt: 9 }, dd), 'C9 a card account is checked');
ok(K.tier({ action: 'pay', rec: { amount: 9999 }, target: { amt: 5000, openBalance: 3000 } }, { openOf: t => t.openBalance }).t === 'need', 'C10 a payment above what the invoice owes waits for the office');
ok(K.tier({ action: 'new', make: 'income', rec: { amount: 5 } }, {}).t === 'need', 'C11 a payment with no invoice waits');
ok(K.tier({ action: 'new', make: 'invoice', pid: 'PJ3', match: { conf: 95 }, rec: {} }, { pastJob: p => p === 'PJ3' }).t === 'need', 'C12 a record on a past / closed job waits');
ok(K.tier({ action: 'new', make: 'bill', pid: 'PJ4', match: { conf: 93, how: 'address' }, rec: {} }, { pastJob: () => false }).t === 'need' && K.tier({ action: 'new', make: 'bill', pid: 'PJ4', match: { conf: 97, how: 'po' }, rec: {} }, { pastJob: () => false }).t === 'auto', 'C13 a bill whose memo names the job address → waits as a question (MATCHOK, owner 12/8 "no guessing to match"); by its PO → applied by itself');
ok(K.tier({ action: 'new', make: 'bill', pid: 'PJ4', match: { conf: 40 }, rec: {} }, {}).t === 'need', 'C14 a weak job guess waits');
ok(K.tier({ action: 'dup' }).t === 'have' && K.tier({ action: 'same' }).t === 'have', 'C15 already in the CRM → nothing (no duplicate)');
ok(K.invRef('Invoice #1043 second payment') === '1043' && K.invRef('inv 1042') === '1042' && K.invRef('deposit') === '', 'C16 an invoice # in a payment memo');
console.log('D. a payment is counted once (QuickBooks Invoice List + Received Payments)');
const P1 = [{ id: 'PJ1', name: 'Demo Kitchen Remodel', client: 'Pat Demo', address: '100 Demo St', status: 'active' }];
const INV = x => Object.assign({ id: 'I1', type: 'client', pid: 'PJ1', client: 'Pat Demo', invNum: '1042', amt: 5000, status: 'partial', amountPaid: 2000, openBalance: 3000, qbListPaid: 2000, qbKey: 'invoice|1042', source: 'quickbooks' }, x || {});
const PAY = (amt, k, x) => Object.assign({ kind: 'payment', side: 'income', key: 'pay|' + k, baseKey: 'pay|' + k, name: 'Pat Demo', amount: amt, date: '2026-11-20', memo: 'Invoice #1042', invRef: '1042', num: '50' + k }, x || {});
const one = (r, iv) => { const p = M.plan({ recs: [r], kind: 'payments' }, { projects: P1, invs: [iv || INV()], expenses: [] }).rows[0]; return { row: p, out: p.action === 'pay' ? M.recordsFor(p, { importId: 'T', today: '2026-12-01' }) : null }; };
let q = one(PAY(2000, 1));
ok(q.row.action === 'pay' && q.row.reflected && JSON.stringify(q.out.updates[0].set) === '{"qbPayApplied":2000}' && K.tier(q.row, { openOf: t => t.openBalance }).t === 'auto', 'D1 the Invoice List already showed $2,000 paid → the $2,000 payment is remembered, not added again (still owes $3,000)', q.row.becomes);
q = one(PAY(2500, 2));
ok(q.row.extra === 500 && q.out.updates[0].set.amountPaid === 2500 && q.out.updates[0].set.openBalance === 2500, 'D2 a $2,500 payment there → only the new $500 is added (paid $2,500, owes $2,500)', q.out.updates);
q = one(PAY(5500, 3));
ok(q.row.action === 'skip' && q.row.over && K.tier(q.row).t === 'need', 'D3 more than it owes after what was counted → waits in Needs a match', q.row.becomes);
q = one(PAY(1200, 4), INV({ qbListPaid: undefined, amountPaid: 0, openBalance: 5000, status: 'sent', payments: [{ id: 'P9', amount: 1200, date: '2026-11-18', by: 'office' }] }));
ok(q.row.action === 'skip' && q.row.handDup && K.tier(q.row).t === 'need', 'D4 the same $1,200 already typed by hand on that invoice 2 days before → waits (never counted twice)', q.row.becomes);
q = one(PAY(1200, 5), INV({ qbListPaid: undefined, amountPaid: 0, openBalance: 5000, status: 'sent' }));
ok(q.row.action === 'pay' && !q.row.reflected && q.out.updates[0].set.amountPaid === 1200 && q.out.updates[0].set.openBalance === 3800 && q.out.updates[0].set.status === 'partial', 'D5 a part payment on an invoice with nothing counted yet → paid $1,200, still owes $3,800', q.out.updates);
const IL = (num, amt, open, k) => ({ kind: 'invoice', side: 'income', key: 'QB:invoice:' + num + ':' + k, baseKey: 'QB:invoice:' + num + ':' + k, num, name: 'Pat Demo', cust: 'Pat Demo', amount: amt, open, date: '2026-09-01', lines: [] });
q = M.plan({ recs: [IL('1042', 5000, 3000, 'pat')], kind: 'invoicelist' }, { projects: P1, invs: [INV({ date: '2026-09-01', status: 'paid', paid: true, paidDate: '2026-12-04', amountPaid: undefined, openBalance: undefined, qbListPaid: undefined })], expenses: [] }).rows[0];
ok(q.action === 'update' && q.set.status === 'partial' && q.set.paid === false && q.set.qbOpen === true && q.set.openBalance === 3000 && q.set.amountPaid === 2000, 'D6 an old QuickBooks invoice the CRM counted paid only by its date — the Invoice List says $3,000 is still open → open again (qbOpen), paid $2,000', q.set);
q = M.plan({ recs: [IL('1042', 5000, 3000, 'pat')], kind: 'invoicelist' }, { projects: P1, invs: [INV({ date: '2026-09-01', status: 'paid', paid: true, paidDate: '2026-11-02', checkNo: '771', amountPaid: 5000, openBalance: 0, qbListPaid: undefined })], expenses: [] }).rows[0];
ok(!q.set || q.set.status === undefined, 'D7 … but one paid by a check the office recorded stays paid (flagged, not changed)', q.set);
console.log((fail ? 'FAIL' : 'PASS') + ' test_ACCTSIMPLE_fn: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
