/* test_PAYLOST_fn.mjs [repo] — patch PAYLOST (12/25) without a browser: which bills have a payment in their own history that is not on them any more. Made-up data only. */
import path from 'path'; import { createRequire } from 'module';
const I = createRequire(import.meta.url)(path.join(path.resolve(process.argv[2] || '.'), 'onesource-core.js')).inv; let p = 0, f = 0;
const eq = (a, b, m) => { a = JSON.stringify(a); b = JSON.stringify(b); a === b ? p++ : f++; console.log((a === b ? '  ok ' : '  FAIL ') + m + (a === b ? '' : '  got ' + a + ', want ' + b)); };
const T = n => '2026-12-10T10:00:' + String(n).padStart(2, '0') + '.000Z', ch = (amt, no, st) => [{ f: 'Paid date', from: '', to: '2026-12-10' }, { f: 'Amount paid', from: '', to: amt }, { f: 'Method', from: '', to: 'Check' }, { f: 'Check # / ref', from: '', to: no }, { f: 'Status', from: 'approved', to: st }];
const lost = r => { const h = I.lostPay(r); return h && [h.amount, h.date, h.method, h.ref, h.before, h.half]; };
for (const [type, st] of [['sub', 'approved'], ['supplier', 'open'], ['client', 'sent']]) {
  const rec = { id: 'H1', at: T(5), by: 'Demo', kind: 'record', prev: { status: st, payments: null, amountPaid: null }, changes: ch('$1,200.00', '4451', 'paid') }, open = { id: 'X', type, amt: 1200, status: st, payHistory: [rec] };
  eq(lost(open), [1200, '2026-12-10', 'Check', '4451', 0, false], type + ': the payment is gone: listed as it was');
  eq(lost({ ...open, status: 'paid', paid: true }), null, type + ': still paid: not listed');
  eq(lost({ ...open, amountPaid: 1200, openBalance: 0, checkNo: '4451' }), [1200, '2026-12-10', 'Check', '4451', 0, true], type + ': only the status was opened again: listed');
  eq(lost({ ...open, payHistory: [{ ...rec, undone: true }, { id: 'H2', at: T(9), kind: 'undo', undid: 'H1' }] }), null, type + ': a person undid it: not listed');
  eq(lost({ ...open, voidedPayments: [{ id: 'Z', amount: 1200, status: 'void', voidedAt: T(20) }] }), null, type + ': a person took it off later: not listed');
  eq(lost({ ...open, status: 'void' }), null, type + ': a void bill: not listed'); eq(lost({ ...open, payHistory: [] }), null, type + ': no history: not listed');
  eq(lost({ ...open, status: 'paid', paid: true, payments: [{ id: 'W1', amount: 1200, date: '2026-12-12', checkNo: '4470' }] }), null, type + ': paid again with another check: not listed');
  const part = { id: 'H1', at: T(5), kind: 'record', prev: { status: st, payments: null }, changes: ch('$400.00', '4452', 'partial') }; eq(lost({ ...open, payHistory: [part] }), [400, '2026-12-10', 'Check', '4452', 0, false], type + ': a part payment is gone: 400');
  eq(lost({ ...open, status: 'partial', openBalance: 800, amountPaid: 400, payments: [{ id: 'PD', amount: 400, date: '2026-12-10' }], payHistory: [part] }), null, type + ': the part payment is there: not listed');
  const edit = { id: 'H2', at: T(8), kind: 'edit', prev: { status: 'paid', paid: true, paidDate: '2026-12-10', checkNo: '4451', payInfo: { method: 'check', ref: '4451' }, amountPaid: 1200, openBalance: 0 }, changes: [{ f: 'Check # / ref', from: '4451', to: '4453' }] };
  eq(lost({ ...open, payHistory: [rec, edit] }), [1200, '2026-12-10', 'check', '4453', 0, false], type + ': the check number was corrected before it got lost: the corrected number');
}
eq(lost({ id: 'Q', type: 'sub', amt: 5, status: 'approved' }), null, 'a bill nobody ever touched'); eq(I.lostPay(null), null, 'nothing');
console.log('PAYLOST_fn: ' + p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
