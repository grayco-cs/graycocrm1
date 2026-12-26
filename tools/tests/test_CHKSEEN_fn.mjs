// test_CHKSEEN_fn.mjs <build-dir> — a sub's check written before Christmas clears in January: the bank statement import knows it. Made-up data.
import { page, world, tally } from './lib/cutpage.mjs';
const P = page(process.argv[2]), T = tally(), ok = T.ok;
const src = P.block('/* ═════════════════════ 5. duplicates').replace('function importable(r, mode)', 'W.__t = { findDup: findDup, looksLike: typeof looksLike === "function" ? looksLike : null, parseText: parseText };\nfunction importable(r, mode)');
const S1 = { id: 'S1', pid: 'J1', type: 'sub', sub: 'Made Up Electric', invNum: '77', amt: 8500, status: 'paid', paid: true, paidDate: '2026-12-22', date: '2026-12-14', checkNo: '4501', payments: [{ id: 'p1', amount: 8500, date: '2026-12-22', method: 'check', checkNo: '4501' }] };
const X1 = { id: 'X1', pid: 'J1', subInvId: 'S1', type: 'expense', amt: 8500, category: 'Subcontractor', vendor: 'Made Up Electric', date: '2026-12-22', checkNo: '4501', status: 'paid' };
const go = (row, invoices, expenses, acct) => { const w = world(P, { invoices, expenses }); w.idbGet = async () => null; w.idbSet = async () => {}; w.run(src); const r = w.__t.parseText('Date,Description,Amount,Check Number\n' + row, 'bank').rows[0]; const d = w.__t.findDup(r, 'bank', acct || { key: 'made up bank', name: 'Made Up Bank' }); return { d, like: !d && w.__t.looksLike ? w.__t.looksLike(r, 'bank') : '' }; };
const JAN = '01/04/2027,CHECK 4501,-8500.00,4501';
ok(go(JAN, [S1], [X1]).d, '1 written 12/22, cleared 1/4: already in the CRM');
ok(go('12/24/2026,CHECK 4501,-8500.00,4501', [S1], [X1]).d, '2 cleared 12/24: already in, as before');
ok(go(JAN, [S1], []).d, '3 the number is only on the bill: found');
ok(go(JAN, [Object.assign({}, S1, { checkNo: '', payments: [{ id: 'p1', amount: 8500, date: '2026-12-22', checkNo: '#04501' }] })], []).d, '4 only on the bill\'s payment, typed "#04501": found');
ok(go(JAN, [Object.assign({}, S1, { amt: 5000, payments: [{ id: 'p1', amount: 5000, date: '2026-12-22', checkNo: '4501' }] }), Object.assign({}, S1, { id: 'S2', amt: 3500, payments: [{ id: 'p2', amount: 3500, date: '2026-12-22', checkNo: '4501' }] })], []).d, '5 one check for two bills (5,000 + 3,500): found');
ok(!go('01/04/2027,CHECK 4502,-8500.00,4502', [S1], [X1]).d && !go('01/04/2027,CHECK 4501,-990.00,4501', [S1], [X1]).d, '6 another check number, or another amount: not the same check');
ok(!go('12/28/2027,CHECK 4501,-8500.00,4501', [S1], [X1]).d, '7 a year later: not the same check');
ok(!go(JAN, [], [Object.assign({}, X1, { bankAcct: 'Other Bank' })]).d, '8 imported from another bank account: not the same check');
ok(!go(JAN, [Object.assign({}, S1, { status: 'void', archived: true })], []).d, '9 a voided bill does not count');
{ const r = go('01/04/2027,CHECK,-8500.00,', [Object.assign({}, S1, { status: 'approved', paid: false, checkNo: '', payments: [] })], []); ok(!r.d && /77/.test(r.like) && /Made Up Electric/.test(r.like), '10 no number, same amount as a sub bill: "looks like" that bill, left unticked', r); }
{ const r = go('01/04/2027,CHECK 4502,-8500.00,4502', [S1], [X1]); ok(!r.d && !r.like, '11 the bill was paid with another check number: nothing said', r); }
ok(!go('01/04/2027,CHECK 4501,-8500.00,4501', [], []).d, '12 nothing like it in the CRM: a new cost');
{ const L = P.L.slice(P.line('window._gcMoney') >= 0 ? 0 : 0).join('\n'); ok(/r\.on = importable\(r, mode\) && !v && !r\.like/.test(L) && /importable\(r, mode\) && !r\.dup && !r\.like/.test(L), '13 a "looks like" row starts unticked'); }
T.end();
