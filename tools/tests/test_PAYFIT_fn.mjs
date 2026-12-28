/* test_PAYFIT_fn.mjs [repo] — patch PAYFIT (12/27) without a browser: a bill paid in full and then corrected to more keeps what was paid and shows the rest open, once. Made-up bills only. */
import path from 'path'; import { createRequire } from 'module';
const R = path.resolve(process.argv[2] || '.'), J = createRequire(import.meta.url)(R + '/onesource-core.js').inv; let p = 0, f = 0;
const eq = (a, b, m) => { a === b ? p++ : f++; console.log((a === b ? '  ok ' : '  FAIL ') + m + (a === b ? '' : '  got ' + a + ', want ' + b)); }, T = n => '2026-12-28T15:' + String(n).padStart(2, '0') + ':00.000Z', st = r => [r.status, r.paid, J.got(r), J.balance(r), (r.payments || []).length].join(' ');
for (const type of ['sub', 'supplier', 'client']) {
  const open = { id: 'B', type, amt: 500, status: type === 'client' ? 'sent' : 'approved', updatedAt: T(0) }, h = { id: 'H1', kind: 'record', at: T(5), by: 'Sam', of: 500, got: 500, prev: { status: open.status } };
  const paid = { ...open, status: 'paid', paid: true, paidDate: '2026-12-28', amountPaid: 500, openBalance: 0, checkNo: '4470', payInfo: { method: 'check', ref: '4470' }, payHistory: [h], updatedAt: T(5) };
  eq(J.payFit(paid) === paid, true, type + ': a paid bill is left alone');
  const z = J.payFit({ ...paid, amt: 700, updatedAt: T(9) }); eq(st(z), 'partial false 500 200 1', type + ': corrected to 700 here: 500 paid, 200 open'); eq(z.payments[0].checkNo + ' ' + z.payments[0].date + ' ' + (z.updatedAt > T(9)), '4470 2026-12-28 true', type + ': the check stays on it, and this copy is the newer one');
  eq(J.payFit(z) === z, true, type + ': done once');
  const far = J.join({ ...open, amt: 700, updatedAt: T(8) }, paid); eq(st(J.payFit(far)), 'partial false 500 200 1', type + ': corrected on a computer that had not seen the payment');
  const both = J.payFit(J.join(J.payFit(far), z)); eq(st(both), 'partial false 500 200 1', type + ': the two meet again: once');
  eq(st(J.payFit({ ...z, status: 'paid', paid: true, openBalance: 0 }, true)), 'partial false 500 200 1', type + ': the old "paid" of that same payment laid over it again changes nothing');
  const done = { ...z, status: 'paid', paid: true, amountPaid: 700, openBalance: 0, updatedAt: T(20) }; eq(J.payFit(done) === done, true, type + ': marked paid afterwards: stays paid');
  const un = { ...paid, amt: 700, payHistory: [{ ...h, undone: true }, { id: 'H2', kind: 'undo', at: T(7), undid: 'H1' }] }; eq(J.payFit(un) === un, true, type + ': an undone payment gives nothing back');
  const old = { ...paid, amt: 700, payHistory: [{ ...h, of: undefined, got: undefined }] }; eq(J.payFit(old) === old, true, type + ': a payment from before this version is not touched');
  const less = { ...paid, amt: 400 }; eq(J.payFit(less) === less, true, type + ': corrected to less: not touched');
  const rows = { ...paid, amt: 700, payments: [{ id: 'P1', amount: 200, date: '2026-12-20' }, { id: 'PD_x', amount: 300, date: '2026-12-28' }] }; eq(st(J.payFit(rows)), 'partial false 500 200 2', type + ': paid in two parts: both stay, 200 open');
  /* patch PAYTWO: two people at the bill in the same minute */
  const mate = { ...paid, amt: 700, payments: [{ id: 'PD_m', source: 'paydetail', amount: 50, date: '2026-12-28', at: T(4) }] }; eq(st(J.payFit(mate)), 'partial false 550 150 2', type + ': a coworker recorded 50 in the same minute: both payments count');
  eq(st(J.payFit(J.payFit(mate))), 'partial false 550 150 2', type + ': once'); const bank = { ...paid, amt: 700, payments: [{ id: 'B1', source: 'bank', amount: 200, date: '2026-12-28', at: T(6) }] }; eq(J.payFit(bank).payments.filter(x => /^PD_/.test(x.id)).length, 0, type + ': a line from the bank may be this very payment: nothing is put beside it');
  eq(st(J.join({ ...paid, amt: 700, updatedAt: T(12) }, z)), 'partial false 500 200 1', type + ': a copy that still says paid meets the copy with the rest open: not paid in full for the larger amount');
  eq(st(J.join({ ...done, payments: [] }, z)).slice(0, 13), 'paid true 700', type + ': marked paid for the larger amount afterwards: stays paid when copies meet');
  const N = m => new Date(Date.now() + m * 6e4).toISOString(), hN = { ...h, at: N(-2), changes: [{ f: 'Method', to: 'Check' }, { f: 'Check # / ref', to: '4470' }, { f: 'Paid date', to: '2026-12-28' }] }, mix = { ...open, amt: 700, status: 'partial', amountPaid: 50, partialPaid: 50, openBalance: 650, updatedAt: N(-1), payHistory: [{ id: 'H0', kind: 'record', at: N(-3), prev: {} }, hN], payments: [{ id: 'PD_m', source: 'paydetail', amount: 50, date: '2026-12-28', at: N(-3) }] };
  const tw = J.payFit(mix); eq(st(tw) + ' ' + (tw.payments[1] || {}).checkNo, 'partial false 550 150 2 4470', type + ': the coworker\'s 50 and a new amount were laid over "paid": the 500 is not lost'); eq(J.payFit(tw) === tw, true, type + ': once');
  const took = { ...mix, payHistory: [mix.payHistory[0], { ...hN, undone: true }, { id: 'H9', kind: 'undo', at: N(-1), undid: 'H1' }] }; eq(J.payFit(took) === took, true, type + ': taken off by a person: stays off'); const late = { ...mix, payHistory: [{ ...hN, at: N(-90) }], payments: [{ ...mix.payments[0], at: N(-91) }] }; eq(J.payFit(late) === late, true, type + ': long ago: left for a person (Data check)');
  eq(J.payFit({ ...mix, amt: 520 }).payments.length, 1, type + ': more than the bill: left for a person');
}
{ /* undone on another computer than the one with the fast clock: the undo carries a later time than the payment it undoes (index.html, _gcPayChanged) */
  const src = (await import('fs')).readFileSync(R + '/index.html', 'utf8').split('\n').find(l => l.startsWith('window._gcPayChanged=')), W = { GCOneSrc: { inv: J } }; new Function('window', src)(W);
  const fast = new Date(Date.now() + 12e5).toISOString(), was = { id: 'B', type: 'sub', amt: 600, status: 'paid', updatedAt: fast }, back = { ...was, status: 'approved' };
  eq(W._gcPayChanged(was, back).updatedAt > fast, true, 'a change to a bill saved by a fast clock is later than that'); const late = new Date(Date.parse(fast) + 5).toISOString(); eq(W._gcPayChanged(was, { ...back, updatedAt: late }).updatedAt, late, 'the later time given to it stays');
  const n = W._gcPayChanged({ ...was, updatedAt: '2026-01-01T10:00:00.000Z' }, { ...back, updatedAt: '' }).updatedAt; eq(Math.abs(Date.now() - Date.parse(n)) < 5000, true, 'otherwise the time now');
}
console.log(`PAYFIT_fn: ${p} passed, ${f} failed`); process.exit(f ? 1 : 0);
