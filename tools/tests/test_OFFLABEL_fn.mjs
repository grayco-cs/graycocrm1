/* test_OFFLABEL_fn.mjs [build-dir] : patch OFFLABEL (12/28, the checker's shuffled day 14263), the page's real saving code, no browser, made-up data only.
   What the people did: three payments on one bill, each taken off again from another computer, one of them without signal. The amounts were right (nothing paid, all open) but the bill still said "part paid". */
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), here = path.dirname(new URL(import.meta.url).pathname), { world } = await import(pathToFileURL(path.join(here, 'lib/savesim2.mjs')).href);
let n = 0, bad = 0; const ok = (g, t, x) => { n++; if (!g) bad++; console.log((g ? '  ok   ' : '  FAIL ') + t + (g ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 400))); };
const T = '2026-12-27T10:0', v = (no, amt) => ({ id: 'PD_' + no, source: 'paydetail', amount: amt, amt, date: '2026-12-27', method: 'check', checkNo: no, at: T + '0:00.000Z', status: 'void', voidWhy: 'Taken off', voidedAt: T + '5:00.000Z' });
const bill = (id, o) => ({ id, pid: 'RES', type: 'sub', sub: 'Sample Tile ' + id, amt: 900, status: 'partial', approved: true, date: '2026-12-01', updatedAt: T + '5:00.000Z', payments: [], amountPaid: 0, partialPaid: 0, openBalance: 900, ...o });
const W = world(build, 7, {}); W.cset('invs', [bill('X1', { voidedPayments: [v('4002', 58), v('4003', 56), v('4009', 49)] }), bill('X2', { amt: 910, openBalance: 910, sub: 'Sample Paint LLC' }), bill('X3', { amt: 920, sub: 'Sample Roofing LLC', voidedPayments: [v('4010', 40)], payments: [{ ...v('4011', 60), status: undefined, voidWhy: undefined, voidedAt: undefined }], amountPaid: 60, partialPaid: 60, openBalance: 860 })]);
const A = W.computer('A'), B = W.computer('B'); await W.run(20000);
A.act(); A.w._setInvoices(l => l.map(r => ({ ...r, memo: 'x', updatedAt: new A.w.Date().toISOString() }))); await W.run(6000); for (let i = 0; i < 6; i++) for (const X of [A, B]) { X.pull(); await W.run(2500); }
const all = id => [W.cget('invs').find(x => x.id === id), A.bill(id), B.bill(id)], say = q => q.status + ' ' + q.amountPaid + '/' + q.openBalance;
ok(all('X1').every(q => q.status === 'approved' && q.openBalance === 900 && !q.amountPaid), 'every payment was taken off: the bill says approved again, 900 open, everywhere', all('X1').map(say));
ok(all('X2').every(q => q.status === 'partial'), 'a "part paid" a person set by hand (nothing was taken off) is left alone', all('X2').map(say));
ok(all('X3').every(q => q.status === 'partial' && q.openBalance === 860), 'a bill with a payment still on it stays part paid', all('X3').map(say));
console.log('OFFLABEL_fn: ' + (n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
