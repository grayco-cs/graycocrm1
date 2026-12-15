/* patch ALLRECEIPTS tests (server): node tools/tests/test_ALLRECEIPTS_fn.mjs — made-up stores, jobs, receipts and mailboxes only;
   Supabase, storage and Gmail are mocked at fetch() (invmail_world.mjs). No real order numbers: only the FORMAT of a Home Depot one.
   Owner 12/15: "I need all receipts we get emailed to go directly into the CRM from all Grayco emails" + "All receipts goes into CRM as the
   correct address po Job if no for sure match go to office notifications in CRM so they can move to correct job". */
import assert from 'assert';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
import { W, kv, money, gmail, sync, pdf, file, DATA, INV, MB, MM, FN, put } from './invmail_world.mjs';
const AR = require(FN + '/_lib/allreceipts.js');

let passed = 0;
async function t(name, fn){ try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); process.exitCode = 1; } }
console.log('ALLRECEIPTS');

const PM = 'pat@grayco-cs.com', EST = 'est@grayco-cs.com';
/* a made-up third job (one address only, no PO on the receipt) and a second user for the "two mailboxes" case */
const D2 = JSON.parse(JSON.stringify(DATA));
D2.projects.push({ id: 'P3', name: 'Quill Porch', address: '4410 Maple Bend Rd, Bartlett, TN 38133', autoPO: 'K552', pm: 'Pat Mason', client: 'Avery Quill', status: 'Active' });
D2.users.push({ name: 'Evan Estimator', email: EST, role: 'Estimator', active: true });
Object.keys(D2).forEach(k => put('gc_kv', k, JSON.stringify(D2[k])));
const poGuard = () => kv('gc_po_guard', 'gc_lead_inbox_kv') || { list: {} };
const tasks = () => kv('gc_office_tasks') || [];
const recBy = re => money().find(x => re.test(x.subject));

/* a Home Depot e-receipt like the owner's screenshot — made-up values, the real FORMAT (order # H0000-000000) */
const HD_PDF = pdf(['THE HOME DEPOT', 'Store 0999  100 Made Up Pkwy, Memphis TN', 'Order # H0101-202020', 'Date: 12/10/2026', 'PO/JOB NAME: A101',
  '2x4x8 STUD  12 @ 4.10   49.20', 'ROOF NAILS 5LB   24.98', 'SUBTOTAL 74.18', 'SALES TAX 7.05', 'TOTAL $81.23', 'VISA XXXXXXXXXXXX1111']);
const hd = (id, o) => gmail(o.box || PM, id, Object.assign({ from: 'The Home Depot <HomeDepotReceipt@order.homedepot.com>', toHdr: [o.box || PM], subject: 'Hi Pat, your Home Depot receipt for # H0101-202020 is here',
  mid: '<hd-0101@order.homedepot.com>', text: 'Please find attached your Home Depot receipt for order # H0101-202020.', files: [file('HD_Receipt_H0101-202020.pdf', HD_PDF)] }, o));

await t('judge / rowCandidate: store receipts in; newsletters, shipping, password, payroll, bank, GrayCo\'s own and a customer\'s payment out', () => {
  const ctx = { accounts: undefined, knownEmail: () => false };
  const J = o => AR.judge(Object.assign({ from: { email: 'x@y.test', name: '' }, subject: '', text: '', html: '', files: [], headers: {} }, o), ctx);
  assert.strictEqual(J({ from: { email: 'homedepotreceipt@order.homedepot.com', name: 'The Home Depot' }, subject: 'your Home Depot receipt for # H0101-202020 is here', files: [file('r.pdf', HD_PDF)] }).verdict, 'receipt');
  assert.strictEqual(J({ from: { email: 'homedepotreceipt@order.homedepot.com', name: 'The Home Depot' }, subject: 'your Home Depot receipt', files: [file('r.pdf', HD_PDF)] }).maybePersonal, false);
  const nl = J({ from: { email: 'deals@shop.test' }, subject: 'Your receipt for savings: 20% off this week', text: 'Shop now', headers: { 'list-unsubscribe': '<mailto:u@shop.test>' } });
  assert.strictEqual(nl.verdict, 'skip'); assert.match(nl.why, /newsletter/);
  assert.strictEqual(J({ from: { email: 'ship@store.test' }, subject: 'Your order has shipped', text: 'Order # 55-1234 Track your package' }).verdict, 'skip');
  assert.strictEqual(J({ from: { email: 'no-reply@store.test' }, subject: 'Reset your password', text: 'receipt' }).verdict, 'skip');
  assert.strictEqual(J({ from: { email: 'alerts@bigbank.test', name: 'Big Bank' }, subject: 'Your statement is ready', text: 'Balance $1,000.00' }).verdict, 'skip');
  assert.match(J({ from: { email: 'payroll@gusto.test', name: 'Gusto' }, subject: 'Payroll receipt for 12/12', text: 'Total $9,999.00' }).why, /payroll/);
  assert.match(J({ from: { email: 'quickbooks@notification.intuit.com', name: 'GrayCo Construction Services' }, subject: 'Payment receipt from GrayCo Construction Services', text: 'Total $500.00 Receipt # 1001' }).why, /own receipt/);
  assert.match(J({ from: { email: 'payments@square.test', name: 'Square' }, subject: 'Receipt: payment received from Lou Brent', text: 'You received a payment. Total $500.00 Receipt # 77881' }).why, /payment/);
  assert.strictEqual(J({ from: { email: 'casey@ridgelineroof.test' }, subject: 'Invoice RR-4001', files: [file('RR-4001.pdf', INV)] }).verdict, 'none', 'invoices keep the invoice road');
  const row = (o) => Object.assign({ id: 'r1', dir: 'in', from: 'x@y.test', subject: '', snippet: '', att: false, labels: ['INBOX'] }, o);
  assert.ok(AR.rowCandidate(row({ subject: 'Your e-receipt from a store' }), ctx));
  assert.ok(AR.rowCandidate(row({ from: 'orders@lowes.com', subject: 'Your Lowe\'s order 1234' }), ctx), 'a known store + an order word');
  assert.ok(!AR.rowCandidate(row({ from: 'pat@grayco-cs.com', subject: 'receipt' }), ctx), 'staff (not forwarded)');
  assert.ok(AR.rowCandidate(row({ from: 'pat@grayco-cs.com', subject: 'Fwd: your receipt' }), ctx), 'a forwarded receipt counts');
  assert.ok(!AR.rowCandidate(row({ subject: 'Dinner Sunday?' }), ctx));
});

await t('readStore: the Home Depot fields (order #, store, date, total, PO/JOB NAME) — format only', () => {
  const st = AR.readStore('THE HOME DEPOT\nStore 0999\nOrder # H0101-202020\nDate: 12/10/2026\nPO/JOB NAME: RIDGEWAY\nTOTAL $81.23');
  assert.deepStrictEqual(st, { orderNo: 'H0101-202020', store: '0999', date: '2026-12-10', total: 81.23, poJob: 'RIDGEWAY' });
});

let hdId = '';
await t('a PM\'s mailbox: a Home Depot e-receipt (PDF) → a receipt, PO A101 on it → placed on Hollis Reroof (book), "from" the PM\'s mailbox', async () => {
  const s = await sync(PM, [hd('g1', {})]);
  assert.strictEqual(s.n, 1, 'queued');
  const rec = recBy(/H0101-202020/); assert.ok(rec, JSON.stringify(s.out));
  hdId = rec.id;
  assert.strictEqual(rec.kind, 'receipt'); assert.ok(rec.cameTo.includes(PM), JSON.stringify(rec.cameTo));
  assert.strictEqual(rec.si.read.invoiceNumber, 'H0101-202020'); assert.strictEqual(rec.si.read.total, 81.23); assert.strictEqual(rec.si.read.invoiceDate, '2026-12-10');
  assert.strictEqual(rec.si.route, 'book', rec.si.why); assert.strictEqual(rec.si.job.pid, 'P1'); assert.match(rec.si.placedBy, /^Placed by PO A101/);
  assert.ok(!rec.maybePersonal);
  assert.ok(!Object.values(poGuard().list).some(a => a.mailId === rec.id), 'a sure match → no office notice');
});

await t('the same receipt CC\'d to a second mailbox → ONE record, cameTo lists both', async () => {
  await sync(EST, [hd('g2', { box: EST, toHdr: [PM], cc: [EST] })]);
  const all = money().filter(x => /H0101-202020/.test(x.subject));
  assert.strictEqual(all.length, 1); assert.ok(all[0].cameTo.includes(PM) && all[0].cameTo.includes(EST), JSON.stringify(all[0].cameTo));
});

await t('a Lowe\'s receipt in the e-mail body only (no PDF) → kept as text, read, the job NAME (the customer) → Brent Kitchen', async () => {
  const body = 'Thanks for shopping at Lowe\'s!\nStore # 0777\nTransaction # 7777-12345\nDate: 12/11/2026\nPO/JOB NAME: Lou Brent\nDECK SCREWS   19.98\nSUBTOTAL 19.98\nTAX 1.90\nTOTAL $21.88\nPaid: MASTERCARD XXXX2222';
  await sync(PM, [gmail(PM, 'g3', { from: 'Lowe\'s <receipts@email.lowes.com>', toHdr: [PM], subject: 'Your Lowe\'s Receipt', mid: '<lw-777@email.lowes.com>', text: body })]);
  const rec = recBy(/Lowe's Receipt/); assert.ok(rec);
  assert.strictEqual(rec.files.length, 1); assert.match(rec.files[0].name, /e-receipt/); assert.strictEqual(rec.si.read.total, 21.88);
  assert.strictEqual(rec.si.route, 'book', rec.si.why); assert.strictEqual(rec.si.job.pid, 'P2'); assert.match(rec.si.placedBy, /job name/);
});

await t('address match: a receipt shipped to a job\'s street → that job', async () => {
  const P = pdf(['SHERWIN-WILLIAMS', 'Ticket # 4455-0001', 'Date: 12/11/2026', 'Ship To: 4410 Maple Bend Rd, Bartlett, TN 38133', 'PAINT 5GAL   210.00', 'TOTAL $224.70', 'ON ACCOUNT']);
  await sync(PM, [gmail(PM, 'g4', { from: 'Sherwin-Williams <receipts@sherwin.com>', toHdr: [PM], subject: 'Your Sherwin-Williams receipt', mid: '<sw-1@sherwin.com>', files: [file('receipt.pdf', P)] })]);
  const rec = recBy(/Sherwin-Williams receipt/); assert.ok(rec);
  assert.strictEqual(rec.si.route, 'book', rec.si.why); assert.strictEqual(rec.si.job.pid, 'P3'); assert.match(rec.si.placedBy, /address|Placed/);
});

await t('not sure (no PO, no address, no name) → waits (route match) + the office notice; no expense', async () => {
  const P = pdf(['THE HOME DEPOT', 'Order # H0202-303030', 'Date: 12/11/2026', 'TARP 20X30  39.97', 'TOTAL $42.77', 'VISA XXXX1111']);
  await sync(PM, [gmail(PM, 'g5', { from: 'The Home Depot <HomeDepotReceipt@order.homedepot.com>', toHdr: [PM], subject: 'your Home Depot receipt for # H0202-303030 is here', mid: '<hd-0202@order.homedepot.com>', files: [file('r.pdf', P)] })]);
  const rec = recBy(/H0202-303030/); assert.ok(rec);
  assert.strictEqual(rec.si.route, 'match');
  const a = Object.values(poGuard().list).find(x => x.mailId === rec.id); assert.ok(a, 'office notice made');
  assert.ok(tasks().some(x => x.poGuard === a.id), 'an office To-Do for it');
});

await t('an unknown sender\'s "your receipt" → in, flagged ❓ Maybe personal, never booked by itself, office notice', async () => {
  const P = pdf(['BAIT AND TACKLE TOWN', 'Receipt # 9001', 'Date: 12/11/2026', 'PO A101', 'WORMS  5.00', 'TOTAL $5.35']);
  await sync(PM, [gmail(PM, 'g6', { from: 'Bait Town <hello@baittown.test>', toHdr: [PM], subject: 'Your receipt from Bait Town', mid: '<bt-1@baittown.test>', files: [file('receipt.pdf', P)] })]);
  const rec = recBy(/Bait Town/); assert.ok(rec);
  assert.ok(rec.maybePersonal); assert.strictEqual(rec.si.route, 'match'); assert.match(rec.si.why, /Maybe personal/);
  const a = Object.values(poGuard().list).find(x => x.mailId === rec.id); assert.ok(a); assert.match(require(FN + '/_lib/poguard.js').headOf(a), /maybe personal/);
});

await t('a newsletter with no order / amount, and GrayCo\'s own customer receipt → nothing kept', async () => {
  const before = money().length;
  const s1 = await sync(PM, [gmail(PM, 'g7', { from: 'Deals <deals@shop.test>', toHdr: [PM], subject: 'Your receipt for savings: 20% off', mid: '<nl-1@shop.test>', text: 'Shop now', headers: { 'List-Unsubscribe': '<mailto:u@shop.test>' } })]);
  const s2 = await sync(PM, [gmail(PM, 'g8', { from: 'GrayCo Construction Services <quickbooks@notification.intuit.com>', toHdr: [PM], subject: 'Payment receipt from GrayCo Construction Services', mid: '<qb-1@intuit.com>', text: 'Receipt # 1001 Total $500.00', files: [file('Receipt_1001.pdf', pdf(['GrayCo Construction Services', 'Receipt # 1001', 'TOTAL $500.00']))] })]);
  assert.strictEqual(money().length, before);
  assert.match(s1.out.filed[0].ignored, /not a GrayCo purchase/); assert.match(s2.out.filed[0].ignored, /not a GrayCo purchase/);
});

await t('a RETURN of the Home Depot order → negative-to-be, linked to the original, placed on its job (book), no new purchase', async () => {
  const P = pdf(['THE HOME DEPOT', 'RETURN', 'Receipt # H0303-404040', 'Original Order # H0101-202020', 'Date: 12/12/2026', 'ROOF NAILS 5LB  -24.98', 'REFUND TOTAL $26.86', 'VISA XXXX1111']);
  await sync(PM, [gmail(PM, 'g9', { from: 'The Home Depot <HomeDepotReceipt@order.homedepot.com>', toHdr: [PM], subject: 'Your Home Depot return receipt', mid: '<hd-ret@order.homedepot.com>', files: [file('return.pdf', P)] })]);
  const rec = recBy(/return receipt/); assert.ok(rec);
  assert.ok(rec.ret, 'marked a return'); assert.strictEqual(rec.ret.origId, hdId); assert.strictEqual(rec.si.route, 'book', rec.si.why); assert.strictEqual(rec.si.job.pid, 'P1'); assert.match(rec.si.placedBy, /return/);
});

await t('a return with no original found → waits + "↩ Return to place" notice', async () => {
  const P = pdf(['LOWES', 'RETURN', 'Receipt # 8888-1', 'REFUND TOTAL $10.00']);
  await sync(PM, [gmail(PM, 'g10', { from: 'Lowe\'s <receipts@email.lowes.com>', toHdr: [PM], subject: 'Your Lowe\'s return receipt', mid: '<lw-ret@email.lowes.com>', files: [file('return.pdf', P)] })]);
  const rec = recBy(/Lowe's return receipt/); assert.ok(rec && rec.ret); assert.strictEqual(rec.si.route, 'match');
  const a = Object.values(poGuard().list).find(x => x.mailId === rec.id); assert.ok(a); assert.match(require(FN + '/_lib/poguard.js').headOf(a), /Return to place/);
});

await t('invoices still flow from a PM\'s mailbox', async () => {
  await sync(PM, [gmail(PM, 'g11', { from: 'Casey Ortiz <casey@ridgelineroof.test>', toHdr: [PM], subject: 'Invoice RR-5001 - 8382 Laurett Cove', mid: '<rr5001@ridgeline.test>', files: [file('RR-5001.pdf', INV)] })]);
  const rec = recBy(/RR-5001/); assert.ok(rec); assert.notStrictEqual(rec.kind, 'receipt');
});

await t('MONEY_RECEIPT_ALL=0 → the old behaviour: a PM\'s mailbox gives invoices only', async () => {
  process.env.MONEY_RECEIPT_ALL = '0';
  try {
    const s = await sync(PM, [gmail(PM, 'g12', { from: 'The Home Depot <HomeDepotReceipt@order.homedepot.com>', toHdr: [PM], subject: 'your Home Depot receipt for # H0909-090909 is here', mid: '<hd-0909@order.homedepot.com>', files: [file('r.pdf', HD_PDF)] })]);
    assert.strictEqual(s.n, 0, 'not queued'); assert.ok(!recBy(/H0909-090909/));
  } finally { delete process.env.MONEY_RECEIPT_ALL; }
});

await t('patch SAMEBUY2: ❓ maybe personal / ↩ return notices → the office To-Do + the CRM 🔔 only — no phone push, nothing to the PM or the sender', async () => {
  const PG = require(FN + '/_lib/poguard.js');
  const pushes = [], bells = [], todos = [];
  const deps = { data: D2, bell: async (to, o) => { bells.push([to, o]); return { added: to }; },
    core: { kvListUpdate: async (k, fn) => { const m = fn(todos.slice()); if (m && m.list) { todos.length = 0; todos.push(...m.list); } return { ok: true }; },
      pushTo: async (to, p) => { pushes.push([to, p]); return { sent: to.length }; }, officeEmails: () => ['office@grayco-cs.com'], adminEmails: () => ['exec@grayco-cs.com'], pmOf: () => ({ email: EST, name: 'Evan Estimator' }) } };
  const item = kind0 => ({ key: 'k-' + (kind0 || 'plain'), src: 'mail', mailId: 'MM-q' + (kind0 || 'plain'), amt: 42.5, vendor: 'Corner Store', date: '2026-12-12', by: { kind: 'pm', name: 'Pat Mason', email: PM }, kind0,
    sug0: [{ pid: 'P3', name: 'Quill Porch', conf: 70, why: 'job name' }] });
  for (const k of ['personal', 'return']) {
    const out = await PG.notify(deps, PG.make(item(k), D2, '2026-12-12T10:00:00Z'), 99);   /* even past the digest count */
    assert.strictEqual(out.push, 0); assert.strictEqual(out.bell, 2); assert.ok(!out.pm);
  }
  assert.strictEqual(pushes.length, 0, JSON.stringify(pushes));
  assert.strictEqual(bells.length, 2); assert.deepStrictEqual(bells[0][0].sort(), ['exec@grayco-cs.com', 'office@grayco-cs.com']); assert.match(bells[0][1].title, /maybe personal/); assert.match(bells[1][1].title, /Return to place/);
  assert.deepStrictEqual(todos.map(x => x.id).length, 2); assert.ok(todos.every(x => !(x.assignees || []).length), 'no PM To-Do');
  await PG.notify(deps, PG.make(item(''), D2, '2026-12-12T10:00:00Z'), 1);
  assert.ok(pushes.length > 0, 'an ordinary 🧾 No PO alert is unchanged (still pushes)');
});

console.log(passed + ' passed');
