/* Insurance job in the customer portal: what the customer paid on an invoice (whole or part) stays in "Your part" after an insurance check is
   recorded, and Pay now never asks for it again. Runs the real portal.js and portalpay.js on made-up data. */
import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const W = await import('./custportal_world.mjs'); const S = W.S; W.setDay();
process.env.STRIPE_SECRET_KEY = 'sk_test_FakeForOffline01'; process.env.STRIPE_WEBHOOK_SECRET = 'whsec_FakeFakeFake12';
const C = require(W.FNDIR + '/portal.js')._core, PP = require(W.FNDIR + '/_lib/portalpay.js'), OS = require(W.ROOT + '/onesource-core.js');
let bad = 0; const ok = (c, m, x) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (c ? '' : '  ' + JSON.stringify(x))); if (!c) bad++; };
W.seedSample({ photos: 0, crmDocs: false }); W.put('cos', []); W.put('changeOrders', []);
const base = { isInsurance: true, insuranceTaggedBy: 'admin', deductible: 2500, contract: 30000, payments: [], drawPayments: [] };
const inv = (id, n, type, amt, date) => ({ id, pid: S.pid, invNum: n, type: 'client', drawType: type, amt, status: 'sent', date, emailedAt: date + 'T15:00:00Z' });
const pay = (r, p) => Object.assign({}, r, OS.inv.withPayment(r, p));
const D = inv('INVD', '2001', 'Deductible', 2500, '2026-10-10'), P = inv('INVP', '2002', 'Progress', 12000, '2026-10-20');
const claim = l => [{ id: 'CL1', projectId: S.pid, claimNumber: 'X1', deductible: 2500, payments: l || [] }];
const ck = (id, amount, date, more) => Object.assign({ id, from: 'carrier', amount, date, status: 'deposited' }, more);
async function see(invs, claims, job){
  W.put('projects', W.get('projects').map(p => p.id === S.pid ? Object.assign(p, base, job || {}) : p)); W.put('invs', invs); W.put('gc_claims', claims);
  const d = await C.crmData(true), p = C.findProject(d, S.pid), v = await C.buildView(d, p, { noGateQueue: true }), i = await PP.viewInfo(d, p, v, { list: [] });
  const m = v.insurance.money; return { paid: m.paidByYou, left: m.balance, checks: m.checksReceived.map(x => x.amount), pay: Object.fromEntries(Object.entries(i.invoices).map(([k, x]) => [k, x.pay])) };
}
const online = pay(D, { id: 'pp_abc', amount: 2500, date: '2026-10-12', method: 'Card (online)' });
let r = await see([online, P], claim()); ok(r.paid === 2500 && r.left === 0 && !r.pay.INVP, 'deductible paid online, no insurance check yet: 2,500 paid, 0 left', r);
r = await see([online, P], claim([ck('k1', 9000, '2026-10-15')])); ok(r.paid === 2500 && r.left === 0 && !r.pay.INVP && r.checks.join() === '9000', 'the first insurance check is recorded: still 2,500 paid, Pay now asks nothing', r);
r = await see([pay(D, { id: 'c1', amount: 1000, date: '2026-10-12', method: 'Check' }), P], claim([ck('k1', 9000, '2026-10-15')])); ok(r.paid === 1000 && r.left === 1500 && r.pay.INVP === 1500, 'part payment by check: 1,000 paid, 1,500 left', r);
r = await see([online, pay(P, { id: 'c2', amount: 9000, date: '2026-10-16', method: 'Check' })], claim([ck('k1', 9000, '2026-10-15')])); ok(r.paid === 2500 && r.checks.join() === '9000', 'the insurance check booked on the claim AND on the progress invoice: once, and not as the customer\'s', r);
r = await see([online, P], claim([ck('k1', 2500, '2026-10-12')])); ok(r.paid === 2500 && r.checks.join() === '2500', 'an insurance check of the same amount on the same day does not eat the customer\'s own payment', r);
r = await see([pay(pay(D, { id: 'a1', amount: 500, date: '2026-10-12', method: 'Check' }), { id: 'a2', amount: 500, date: '2026-10-12', method: 'Check' }), P], claim([ck('k1', 9000, '2026-10-15')])); ok(r.paid === 1000, 'two equal payments on one day are two payments', r);
r = await see([online, P], claim([ck('k1', 9000, '2026-10-15'), ck('k2', 2500, '2026-10-12', { from: 'owner' })])); ok(r.paid === 2500 && r.left === 0, 'the customer\'s payment also booked on the claim: once', r);
r = await see([Object.assign(pay(P, { id: 'c3', amount: 12000, date: '2026-10-22', method: 'Check' }), { billTo: 'Insurance' }), D], claim()); ok(r.paid === 0 && r.left === 2500, 'an invoice billed to the insurance company is not the customer\'s part', r);
r = await see([D, P], claim([ck('k1', 9000, '2026-10-15')]), { drawPayments: [{ id: 'd1', amount: 2500, date: '2026-10-12', method: 'Check' }], insChecks: [{ id: 'k9', amount: 9000, date: '2026-10-15' }] }); ok(r.paid === 2500 && r.checks.join() === '9000', 'a payment kept on the job, and the check in both check lists: each once', r);
console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
