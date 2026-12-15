/* patch SAMEBUY tests (server): node tools/tests/test_SAMEBUY_fn.mjs — made-up stores, jobs, statements and amounts only (invmail_world.mjs mocks
   Supabase, storage and Gmail at fetch()). Owner 12/15: "Bank statements can go in as a statement but ... we can't double pay or double count
   expenses because of any conflicting tools ... when they send a bill for the month it auto checks everything" + "Also marks any returns". */
import assert from 'assert';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
import { kv, money, gmail, sync, pdf, file, DATA, MM, FN, put } from './invmail_world.mjs';
const SB = require(FN + '/_lib/samebuy.js');
const SUP = require(FN + '/_lib/suppliers.js');

let passed = 0;
async function t(name, fn){ try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); process.exitCode = 1; } }
console.log('SAMEBUY');
const PM = 'pat@grayco-cs.com';
const tasks = () => kv('gc_office_tasks') || [];
const setExp = l => put('gc_kv', 'expenses', JSON.stringify(l));

await t('same(): the same e-mail / file / receipt # = sure; vendor + amount (± tax) + date = maybe; a return is never the purchase', () => {
  const em = { id: 'EXPM-1', vendor: 'The Home Depot', amt: 81.23, date: '2026-12-10', invNum: 'H0101-202020', mailId: 'MM-1' };
  const photo = { id: 'E-photo', vendor: 'HOME DEPOT #0999', amt: 81.23, date: '2026-12-10', ticketNo: 'H0101-202020', receipt: 'sb:crm-files/' + 'a'.repeat(64) + '.jpg' };
  assert.strictEqual(SB.same(em, photo).level, 'sure'); assert.match(SB.same(em, photo).why, /receipt \/ invoice #/);
  assert.strictEqual(SB.same({ id: 'a', vendor: 'X', amt: 10, receipt: 'sb:crm-files/' + 'b'.repeat(64) + '.pdf' }, { id: 'b', vendor: 'Y', amt: 10, files: [{ ref: 'sb:crm-files/' + 'b'.repeat(64) + '.pdf' }] }).level, 'sure', 'the same file');
  assert.strictEqual(SB.same({ id: 'a', vendor: 'Lowe\'s', amt: 74.18, date: '2026-12-10' }, { id: 'b', vendor: 'LOWES #0777', amt: 81.23, date: '2026-12-11' }).level, 'maybe', 'the subtotal vs the total (tax)');
  assert.strictEqual(SB.same({ id: 'a', vendor: 'Home Depot', amt: 81.23, date: '2026-12-10' }, { id: 'b', vendor: 'Home Depot', amt: 81.23, date: '2026-12-20' }).level, '', '10 days apart');
  assert.strictEqual(SB.same(em, Object.assign({}, photo, { id: 'R', amt: -81.23, isReturn: true })).level, '', 'a return is not the purchase');
  const sw = SB.sweep([em, Object.assign({ enteredAt: '2026-12-11T00:00:00Z' }, photo), { id: 'E3', vendor: 'Home Depot', amt: 81.23, date: '2026-12-11', enteredAt: '2026-12-12T00:00:00Z' }]);
  assert.deepStrictEqual(sw.archive.map(x => [x.id, x.keep]), [['E-photo', 'EXPM-1']], JSON.stringify(sw)); assert.deepStrictEqual(sw.flag.map(x => x.id), ['E3']);
  assert.strictEqual(SB.sweep([em, Object.assign({ notSameAs: ['EXPM-1'] }, photo)]).archive.length, 0, '"not the same" is remembered');
});

await t('the same receipt snapped in the app first, then e-mailed → ONE expense (the e-mail is the same purchase, never booked)', async () => {
  setExp([{ id: 'E-snap', vendor: 'The Home Depot', amt: 64.10, date: '2026-12-09', ticketNo: 'H0404-505050', pid: 'P1', status: 'pending', source: 'receipt photo' }]);
  const P = pdf(['THE HOME DEPOT', 'Order # H0404-505050', 'Date: 12/09/2026', 'PO/JOB NAME: A101', 'TOTAL $64.10', 'VISA XXXX1111']);
  await sync(PM, [gmail(PM, 'sb1', { from: 'The Home Depot <HomeDepotReceipt@order.homedepot.com>', toHdr: [PM], subject: 'your Home Depot receipt for # H0404-505050 is here', mid: '<hd-0404@order.homedepot.com>', files: [file('r.pdf', P)] })]);
  const rec = money().find(x => /H0404-505050/.test(x.subject)); assert.ok(rec);
  assert.strictEqual(rec.si.route, 'dup', rec.si.why); assert.strictEqual(rec.si.dup.expId, 'E-snap'); assert.ok(rec.si.dup.same, JSON.stringify(rec.si.dup));
});

await t('a bank / card statement → kept as a statement (never booked): ✓ the booked receipt, ↩ the return, ❓ no receipt → the office notice', async () => {
  setExp([
    { id: 'E-hd', vendor: 'The Home Depot', amt: 81.23, date: '2026-12-10', invNum: 'H0101-202020', pid: 'P1', status: 'pending' },
    { id: 'E-ret', vendor: 'The Home Depot', amt: -26.86, isReturn: true, date: '2026-12-12', pid: 'P1', status: 'pending' }
  ]);
  const P = pdf(['BIG BANK BUSINESS CARD STATEMENT', 'Statement closing 12/15/2026', '12/10 THE HOME DEPOT #0999 MEMPHIS TN 81.23', '12/11 QUIKFUEL 0042 BARTLETT TN 54.00',
    '12/12 THE HOME DEPOT #0999 RETURN -26.86', '12/13 LOWES #0777 REFUND -10.00', '12/14 PAYMENT - THANK YOU -500.00']);
  const before = (kv('expenses') || []).length;
  await sync(PM, [gmail(PM, 'sb2', { from: 'Regions Bank <statements@regions.test>', toHdr: [PM], subject: 'Your business card statement is ready', mid: '<stmt-12@regions.test>', files: [file('Statement_Dec.pdf', P)] })]);
  const rec = money().find(x => x.bank); assert.ok(rec, 'kept');
  assert.strictEqual(rec.kind, 'statement'); assert.ok(!rec.si, 'never read as a bill / receipt to book'); assert.ok(!rec.sup, 'no supplier statement');
  const st = rec.stmt.lines.map(l => l.status);
  assert.deepStrictEqual(st, ['match', 'none', 'refund', 'refund-none', 'payment'], JSON.stringify(rec.stmt.lines));
  assert.strictEqual(rec.stmt.lines[0].expId, 'E-hd'); assert.strictEqual(rec.stmt.lines[2].expId, 'E-ret');
  assert.strictEqual((kv('expenses') || []).length, before, 'no expense made from the statement');
  const task = tasks().find(x => x.id === 'bankstmt_' + rec.id); assert.ok(task); assert.match(task.label, /2 lines with no receipt/); assert.match(task.note, /QUIKFUEL/); assert.match(task.note, /no return/);
});

/* the supplier running account + the monthly statement check */
const HD_STMT = { id: 'MM-stmt1', kind: 'statement', at: '2026-12-31T12:00:00Z', subject: 'Home Depot Pro statement', sup: { acct: 'homedepot', acctName: 'Home Depot Pro', kind: 'statement', stmtDate: '2026-12-31', balance: 0,
  lines: [
    { date: '2026-12-10', invNo: 'H0101-202020', amount: 81.23, credit: false, payment: false },   /* paid by card at the counter */
    { date: '2026-12-11', invNo: 'H0505-606060', amount: 120.00, credit: false, payment: false },  /* on the account, in the CRM — but $110 there */
    { date: '2026-12-12', invNo: 'H0606-707070', amount: 45.50, credit: false, payment: false },   /* not in the CRM */
    { date: '2026-12-12', invNo: 'H0606-707070', amount: 45.50, credit: false, payment: false },   /* charged twice */
    { date: '2026-12-14', invNo: 'H0707-808080', amount: -26.86, credit: true, payment: false },   /* the credit memo for the CRM's return */
    { date: '2026-12-15', invNo: 'H0808-909090', amount: 200.00, credit: false, payment: false }   /* on the account, matches */
  ] } };
const EXPS = [
  { id: 'E1', vendor: 'The Home Depot', amt: 81.23, date: '2026-12-10', invNum: 'H0101-202020', pid: 'P1', paidWith: 'card', cardType: 'Visa', cardLast4: '1111', status: 'pending' },
  { id: 'E2', vendor: 'Home Depot', amt: 110.00, date: '2026-12-11', invNum: 'H0505-606060', pid: 'P2', paidWith: 'charge', status: 'pending' },
  { id: 'E3', vendor: 'Home Depot', amt: -26.86, isReturn: true, date: '2026-12-13', invNum: 'H0303-404040', pid: 'P1', status: 'pending' },
  { id: 'E4', vendor: 'Home Depot', amt: -15.00, isReturn: true, date: '2026-12-01', invNum: 'H0909-010101', pid: 'P2', status: 'pending' },
  { id: 'E5', vendor: 'Home Depot', amt: 200.00, date: '2026-12-15', invNum: 'H0808-909090', pid: 'P1', paidWith: 'charge', status: 'pending' }
];

await t('statement check: ⚠ already paid (card at the counter), ⚠ amount differs, ⚠ missing, ⚠ charged twice, credit memo ↔ return, ⚠ credit not applied', () => {
  const r = SUP.check({ mail: [HD_STMT], expenses: EXPS, projects: DATA.projects, today: '2027-01-02' });
  const iss = r.issues.filter(i => i.acct === 'homedepot'), by = ty => iss.filter(i => i.type === ty);
  assert.strictEqual(by('paid').length, 1, JSON.stringify(iss.map(i => [i.type, i.title]))); assert.match(by('paid')[0].title, /Already paid — #H0101-202020/); assert.match(by('paid')[0].title, /Visa …1111/);
  assert.ok(by('amt').some(i => /H0505-606060/.test(i.title) && /\$120\.00/.test(i.title) && /\$110\.00/.test(i.title)), 'amount differs');
  assert.ok(by('stmtmiss').some(i => /H0606-707070/.test(i.title)), 'missing receipt');
  assert.ok(by('stmtdup').some(i => /H0606-707070/.test(i.title)), 'charged twice');
  assert.ok(!by('credit').length, 'the credit memo matched the CRM return');
  assert.ok(r.links.some(l => /^SL:MM-stmt1:4$/.test(l.a) && l.b === 'E3'), 'credit ↔ return linked');
  assert.ok(by('nocredit').some(i => i.ref === 'E4'), 'the older return not credited on the statement');
  assert.ok(!iss.some(i => i.ref && /E5/.test(i.ref) && i.type !== 'tender'), 'the matched unpaid one has no issue');
});

await t('a supplier statement e-mailed in → ONE office notice "🧾 Home Depot Pro statement — N issues"', async () => {
  setExp(EXPS);
  const deps = { kvListUpdate: async (k, fn) => { const cur = kv(k) || []; const m = fn(JSON.parse(JSON.stringify(cur))); if (!m || !m.list) return { ok: true, unchanged: true }; put('gc_kv', k, JSON.stringify(m.list)); return { ok: true }; },
    crmData: async () => ({ expenses: EXPS, projects: DATA.projects }), supAccounts: async () => ({}), doneRead: async () => ({}) };
  await MM.stmtNotice(HD_STMT, [], deps);
  const task = tasks().find(x => x.id === 'supstmt_MM-stmt1'); assert.ok(task);
  assert.match(task.label, /^🧾 Home Depot Pro statement — \d+ issues$/); assert.match(task.note, /Already paid/); assert.match(task.note, /Supplier statements/);
  await MM.stmtNotice(HD_STMT, [], deps);
  assert.strictEqual(tasks().filter(x => x.id === 'supstmt_MM-stmt1').length, 1, 'one notice per statement');
});

await t('bank lines: dates, refunds / credits negative, payments apart', () => {
  const L = SB.bankLines('12/10/2026 THE HOME DEPOT #0999 81.23\n12/12 LOWES REFUND 10.00\n12/13 ACME SUPPLY 42.00 CR\n12/14 PAYMENT - THANK YOU -500.00\nnot a line');
  assert.deepStrictEqual(L.map(l => [l.amount, l.refund, l.payment]), [[81.23, false, false], [-10, true, false], [-42, true, false], [-500, false, true]]);
});

console.log(passed + ' passed');
