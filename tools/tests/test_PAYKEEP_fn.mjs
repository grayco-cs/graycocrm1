/* test_PAYKEEP_fn.mjs [repo] — patches STAMPSAFE and PAYKEEP (12/25) without a browser: an older copy never takes a payment off, a person still can. Made-up bills only. */
import fs from 'fs'; import vm from 'vm'; import path from 'path';
const R = path.resolve(process.argv[2] || '.'), t = fs.readFileSync(R + '/index.html', 'utf8');
const cut = (a, b) => { const i = t.indexOf(a); if (i < 0) throw new Error('not found: ' + a); return t.slice(i, t.indexOf(b, i) + b.length); };
const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10), dt = s => { const d = new Date(String(s).slice(0, 10) + 'T12:00:00'); return isNaN(d) ? null : d; };
let p = 0, f = 0; const eq = (a, b, m) => { a === b ? p++ : f++; console.log((a === b ? '  ok ' : '  FAIL ') + m + (a === b ? '' : '  got ' + a + ', want ' + b)); };
/* patch STAMPSAFE: writing the pay date by itself never undoes a payment recorded a moment ago, here or on another computer */
const old = { id: 'B1', type: 'sub', sub: 'Sample Tile LLC', amt: 700, status: 'approved', recvDate: '2026-12-10', updatedAt: '2026-12-24T10:00:00.000Z' }, paid = Object.assign({}, old, { status: 'paid', checkNo: '4451', amountPaid: 700, paidDate: '2026-12-24', updatedAt: '2026-12-24T12:00:00.000Z' });
const stamp = async (saved, live) => { const cp = x => JSON.parse(JSON.stringify(x)), out = {}; let mem = live && cp(live);
  const w = { _gcSubTerms: () => 'friday', _gcSubPayDate: () => '2026-12-25', idbGet: async () => cp(saved), idbSet: async (k, v) => { out.idb = cp(v); }, _supaUpsert: (k, v) => { out.cloud = cp(v); }, _crm: { invoices: mem || [] } }; if (mem) w._setInvoices = fn => { mem = fn(mem); };
  const c = vm.createContext({ window: w, TERMS: { friday: 'Paid Friday' }, setTimeout: () => 0, console, Date, String, Object, Array }); vm.runInContext(cut('window._gcStampSubTerms = async function(quiet){', '\n};'), c); await w._gcStampSubTerms(true); return Object.assign(out, { mem }); };
let z = await stamp([old], [paid]); eq([z.cloud, z.idb, z.mem].map(l => l && l[0].status + ' ' + l[0].checkNo + ' ' + l[0].payDate).join(' | '), 'paid 4451 2026-12-25 | paid 4451 2026-12-25 | paid 4451 2026-12-25', 'the bill was just paid here, the saved copy is older: it stays paid everywhere');
z = await stamp([old], [old]); eq(z.cloud && z.cloud[0].payDate + ' ' + z.cloud[0].updatedAt, '2026-12-25 2026-12-24T10:00:00.001Z', 'the pay date is written without calling the bill the newest, so a payment from another computer wins');
z = await stamp([old, Object.assign({}, old, { id: 'B2' })], []); eq(z.cloud ? z.cloud.length : 'nothing', 'nothing', 'bills not loaded yet: nothing is written');
/* patch PAYKEEP: two copies of one bill meet (onesource-core.js) */
import { createRequire } from 'module'; import pathK from 'path';
const J = createRequire(import.meta.url)(pathK.join(pathK.resolve(process.argv[2] || '.'), 'onesource-core.js')).inv, T = n => '2026-12-10T10:00:' + String(n).padStart(2, '0') + '.000Z';
const h = (id, n, kind) => ({ id, at: T(n), kind, by: 'Demo' }), st = r => [r.status, r.checkNo || '-', r.openBalance == null ? '-' : r.openBalance, (r.payHistory || []).length].join(' ');
for (const type of ['sub', 'client']) {
  const open = { id: 'X', type, amt: 500, status: type === 'client' ? 'sent' : 'approved', updatedAt: T(1) }, was = open.status;
  const paid = { ...open, status: 'paid', paid: true, paidDate: '2026-12-10', checkNo: '4451', amountPaid: 500, openBalance: 0, payInfo: { method: 'check' }, payHistory: [h('H1', 5, 'record')], updatedAt: T(5) }, old = { ...open, desc: 'new words', updatedAt: T(9) };
  eq(st(J.join(old, paid)), 'paid 4451 0 1', type + ': an older copy with a newer stamp: the payment stays'); eq(J.join(old, paid).desc, 'new words', type + ': and what they changed is kept');
  eq(J.join(old, paid).updatedAt > T(9), true, type + ': the joined copy is the newest, so it goes to everybody'); eq(st(J.join(paid, old)), 'paid 4451 0 1', type + ': the other way round the same');
  const books = { ...open, status: 'paid', paid: true, paidDate: '2026-12-10', updatedAt: T(9) }; eq(st(J.join(books, paid)), 'paid 4451 0 1', type + ': an older copy that another program marked paid: the check number stays');
  eq(J.join({ ...books, checkNo: '4470' }, paid).checkNo, '4470', type + ': paid with another check by a person: that check stands');
  const undone = { ...paid, status: was, paid: false, paidDate: '', checkNo: '', amountPaid: 0, openBalance: 500, payInfo: { none: true }, payHistory: [{ ...h('H1', 5, 'record'), undone: true }, h('H2', 20, 'undo')], updatedAt: T(20) };
  eq(st(J.join(undone, paid)), was + ' - 500 2', type + ': a person undid it: it stays off'); eq(st(J.join({ ...paid, updatedAt: T(40) }, undone)), was + ' - 500 2', type + ': an older paid copy does not bring it back');
  const again = { ...paid, checkNo: '4460', payHistory: [...undone.payHistory, h('H3', 30, 'record')], updatedAt: T(30) }; eq(st(J.join({ ...undone, updatedAt: T(50) }, again)), 'paid 4460 0 3', type + ': recorded again afterwards: it stands');
  const reopened = { ...paid, status: was, paid: false, checkNo: '', openBalance: 500, amountPaid: 0, updatedAt: T(30) }; eq(J.join(reopened, paid).status, was, type + ': opened again on another screen by somebody who saw the payment: their change stands');
  const dead = { ...open, status: 'void', updatedAt: T(30) }; eq(J.join(dead, paid).status, 'void', type + ': voided on a computer that had not caught up: void'); eq(J.join(dead, paid).payHistory.length, 1, type + ': but the history shows the payment');
  const part = { ...open, status: 'partial', openBalance: 300, amountPaid: 200, payments: [{ id: 'PD1', amount: 200, date: '2026-12-10', at: T(5) }], payHistory: [h('H1', 5, 'record')], updatedAt: T(5) }; eq(st(J.join(old, part)), 'partial - 300 1', type + ': a part payment stays too'); eq((J.join(old, part).payments || []).length, 1, type + ': once');
  const edit = { ...paid, checkNo: '4452', payHistory: [...paid.payHistory, h('H2', 8, 'edit')], updatedAt: T(8) }; eq(st(J.join({ ...paid, updatedAt: T(12) }, edit)), 'paid 4452 0 2', type + ': a corrected check number stays');
}
{ const a = { id: 'Y', type: 'sub', amt: 500, status: 'approved', updatedAt: T(3) }, b = { ...a, updatedAt: T(2) }; eq(J.join(a, b), a, 'no payment anywhere: nothing is touched'); }
/* localsafe-core.js: a whole list saved from an older copy over a newer one: the two are never mixed into "not paid" with a payment on it */
{ const LS = createRequire(import.meta.url)(pathK.join(pathK.resolve(process.argv[2] || '.'), 'localsafe-core.js')), o = { id: 'X', type: 'sub', amt: 900, approved: true, status: 'approved', updatedAt: T(9), autoNote: 'x' };
  const part = { ...o, autoNote: undefined, status: 'partial', openBalance: 500, amountPaid: 400, checkNo: '4454', payments: [{ id: 'P1', amount: 400, date: '2026-12-10', checkNo: '4454' }], payHistory: [h('H1', 5, 'record')], updatedAt: T(5) }, full = { ...o, autoNote: undefined, status: 'paid', paid: true, checkNo: '4451', openBalance: 0, amountPaid: 900, payHistory: [h('H1', 5, 'record')], updatedAt: T(5) };
  const g = (inc, cur) => LS.guardList([inc], [cur], null, J.join).list[0]; eq(st(g(part, o)), 'partial 4454 500 1', 'an older copy saved last here, then the part payment again: still part paid'); eq(st(g(full, o)), 'paid 4451 0 1', '…and a whole payment'); eq(g(part, o).autoNote, 'x', '…the other words of the newer save stay');
  const off = { ...full, status: 'approved', paid: false, checkNo: '', openBalance: null, amountPaid: null, payHistory: [{ ...h('H1', 5, 'record'), undone: true }, h('H2', 7, 'undo')], updatedAt: T(7) }; eq(st(g(off, { ...full, updatedAt: T(9) })), 'approved - - 2', 'a payment a person took off stays off'); eq(st(g({ ...full, updatedAt: T(6) }, off)), 'approved - - 2', '…also when the older paid copy is saved afterwards'); }
/* patch PARTLABEL: the same payment on both copies, one says part paid, the other overdue / sent */
{ const pay = { id: 'P1', amount: 1500, date: '2026-12-10', at: T(5) }, a = { id: 'V', type: 'client', amt: 8000, status: 'partial', openBalance: 6500, amountPaid: 1500, payments: [pay], updatedAt: T(9) };
  for (const s of ['overdue', 'sent']) { const b = { ...a, status: s, payHistory: [h('H1', 5, 'record')], updatedAt: T(7) };
    eq(st(J.join(a, b)), 'partial - 6500 1', 'part paid next to ' + s + ' with the history: part paid'); eq(st(J.join({ ...b, updatedAt: T(12) }, a)), 'partial - 6500 1', '…the other way round'); eq(J.join({ ...b, updatedAt: T(12) }, a).updatedAt > T(12), true, '…and it goes to everybody'); }
  const off = { ...a, status: 'overdue', openBalance: 8000, amountPaid: 0, payments: [], voidedPayments: [{ ...pay, status: 'void', voidedAt: T(20) }], updatedAt: T(20) }; eq(J.join(off, a).status !== 'partial', true, 'the payment was taken off: not part paid any more');
  const both = { ...a, status: 'overdue' }; eq(J.join(both, { ...both, updatedAt: T(3) }), both, 'both say overdue: nothing is touched'); }
console.log('PAYKEEP_fn: ' + p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
