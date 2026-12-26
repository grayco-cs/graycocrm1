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
/* 12/26: the start-up sweep on a slow computer, before /onesource-core.js is there: a bill that only looks paid must not be marked paid with today's date */
{ const fs = await import('fs'), html = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'index.html'), 'utf8'), i = html.indexOf('window._gcReconcilePaid = async function(){'), src = html.slice(i, html.indexOf('\n};', i) + 3);
  const bill = () => ({ id: 'HALF', type: 'sub', amt: 700, status: 'approved', paid: false, amountPaid: 700, openBalance: 0, checkNo: '4456', payHistory: [{ id: 'H1', at: T(5), kind: 'record', prev: { status: 'approved', payments: null }, changes: ch('$700.00', '4456', 'paid') }] }), done = () => ({ id: 'P', type: 'sub', amt: 90, status: 'approved', paid: true, paidDate: '2026-12-11' });
  for (const [say, late] of [['the rule loads later', 60], ['the rule never loads', 0]]) { const D = { invs: [bill(), done()] }, W = { idbGet: async k => D[k], idbSet: async (k, v) => { D[k] = v; }, _gcInvIsPaid: v => v.paid === true || v.openBalance === 0 };
    if (late) setTimeout(() => { W.GCOneSrc = { inv: I }; }, late); new Function('window', 'today', 'setTimeout', src)(W, () => '2099-01-01', (g, ms) => setTimeout(g, late ? Math.min(ms, 40) : 0)); await W._gcReconcilePaid();
    eq([D.invs[0].status, D.invs[0].paidDate || ''], ['approved', ''], 'start-up sweep, ' + say + ': the bill with the lost payment stays open'); eq([D.invs[1].status, D.invs[1].paidDate], ['paid', '2026-12-11'], 'start-up sweep, ' + say + ': a bill that is paid is paid on both copies'); } }
console.log('PAYLOST_fn: ' + p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
