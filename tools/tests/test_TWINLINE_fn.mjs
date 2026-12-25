// test_TWINLINE_fn.mjs [repo] — one sub bill counts once on the accounting register, on whatever day each of its lines was written (12/25: a computer that posted before
// its register had loaded added SUB_<bill> beside <bill>, and $1,500 read $3,000). Made-up rows only.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const R = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), t = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
const i = t.indexOf('if(window.__GC_REGDUPES__) return;'), a = t.lastIndexOf('(function(){', i), e = t.indexOf('window._gcRegisterWhy=async function', i), window = {};
new Function('window', 'localStorage', t.slice(a, e) + '})();')(window, { getItem: () => null, setItem() {} });
let n = 0, bad = 0; const ok = (c, m, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c ? '' : '  ' + JSON.stringify(i))); };
const M = l => { const o = window._gcRegisterMark(l), k = o.filter(r => !r._dupOf); return { o, k, ids: k.map(r => r._id).join(','), sum: k.reduce((x, r) => x + +r.amt, 0) }; };
const paid = o => Object.assign({ _id: 'R1', id: 'R1', srcInvId: 'SI1', pid: 'P', payee: 'Demo Plumbing', desc: 'Sub Paid', amt: 1500, date: '2026-11-10', status: 'paid', direction: 'out', source: 'subinvoice' }, o);
const sub = o => Object.assign({ _id: 'X2', srcInvId: 'SUB_SI1', pid: 'P', type: 'expense', desc: 'Demo Plumbing — Rough', amt: 1500, date: '2026-11-02', status: 'paid' }, o); let r;
r = M([paid(), sub()]); ok(r.sum === 1500 && r.ids === 'R1', 'a bill with two lines on two days counts once; the paid line with its check stays', r.k);
r = M([sub(), paid()]); ok(r.sum === 1500 && r.ids === 'R1', '…in the other order too', r.k);
r = M([sub({ status: 'owed' }), paid()]); ok(r.sum === 1500 && r.ids === 'R1', '…and when the second one still says owed', r.k);
ok(r.o.length === 2, 'nothing is deleted: both lines stay on the list', r.o);
r = M(M([paid(), sub()]).o); ok(r.sum === 1500, 'a second pass changes nothing', r.k);
r = M(M([paid(), sub()]).o.filter(x => x._id !== 'R1')); ok(r.sum === 1500 && r.ids === 'X2', 'the kept line deleted: the other one counts again', r.k);
r = M([paid(), sub({ srcInvId: 'SUB_SI2' })]); ok(r.sum === 3000, 'two different bills of the same amount: both count', r.k);
r = M([paid(), sub({ amt: 900 })]); ok(r.k.length === 2, 'different amounts are never folded here', r.k);
r = M([paid({ srcInvId: 'PAYIN_7' }), sub({ srcInvId: '7' })]); ok(r.k.length === 2, 'another kind of line with the same number is not the same bill', r.k);
r = M([paid({ srcInvId: '' }), sub({ srcInvId: '' })]); ok(r.k.length === 2, 'typed lines without a bill on two days: both count', r.k);
r = M([paid({ srcInvId: 'C1', type: 'income', isIncome: true, direction: 'in' }), sub({ srcInvId: 'SUB_C1' })]); ok(r.k.length === 2, 'money in is never folded with money out', r.k);
r = M([paid({ _id: 'A', payee: '', source: '', date: '2026-11-02', srcInvId: 'EXPENSE_E1', status: 'owed' }), sub(), paid()]); ok(r.sum === 1500 && r.ids === 'R1' && r.o.filter(x => x._dupOf).every(x => x._dupOf === 'R1'), 'three lines (cost row, SUB_, paid): one counts, the others point at it', r.o.map(x => [x._id, x._dupOf]));
console.log('TWINLINE ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
