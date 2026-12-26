// test_PAYAPPONE_fn.mjs <build-dir> — a new pay application the same size as an old, paid draw is billed. Made-up data.
import path from 'path'; import { createRequire } from 'module'; import { tally } from './lib/cutpage.mjs';
const MR = createRequire(import.meta.url)(path.join(path.resolve(process.argv[2] || '.'), 'moneyreview.js')), T = tally(), ok = T.ok;
const J = apps => ({ id: 'J1', name: 'Made-up clubhouse', client: 'Made Up GC', payApps: apps });
const A = (n, more) => Object.assign({ id: 'PA' + n, n, status: 'sent', due: 40000, approvalId: 'c' + n }, more), C = [1, 2].map(n => ({ id: 'c' + n, status: 'sent', sentAt: '2027-01-02T15:00:00Z' }));
const D1 = { id: 'D1', pid: 'J1', type: 'client', desc: 'Draw 1', amt: 40000, status: 'paid', paidDate: '2026-11-20', date: '2026-10-25' }, A2 = A(2, { periodTo: '2026-12-31' });
let r = MR.plans([J([A2])], [D1], C);
ok(r.length === 1 && r[0].op === 'make' && r[0].inv.amt === 40000 && r[0].inv.status === 'sent' && r[0].inv.payAppId === 'PA2', '1 draw 1 paid in November, pay app 2 for the same 40,000 approved Jan 2: a new invoice', r);
r = MR.plans([J([A(1, { periodTo: '2026-10-31' }), A2])], [Object.assign({}, D1, { status: 'sent', paidDate: '' })], C);
ok(r.length === 2 && r[0].op === 'link' && r[0].id === 'D1' && r[1].op === 'make' && r[1].inv.payAppId === 'PA2', '2 pay apps 1 and 2 both approved, one open typed invoice: the first takes it, the second gets its own', r);
r = MR.plans([J([A(2, { periodFrom: '2026-12-01', periodTo: '2026-12-31' })])], [Object.assign({}, D1, { status: 'sent', paidDate: '' })], C);
ok(r[0].op === 'make', '3 an open invoice dated before the pay app\'s period is not its invoice', r);
r = MR.plans([J([Object.assign({}, A2, { status: 'paid', paidAt: '2027-01-20T12:00:00Z' })])], [Object.assign({}, D1, { date: '2027-01-03', paidDate: '2027-01-20' })], C);
ok(r[0].op === 'link' && r[0].id === 'D1', '4 the pay app is marked paid and its typed invoice too: linked, not billed again', r);
r = MR.plans([J([A2])], [Object.assign({}, D1, { date: '2027-01-03', paidDate: '2027-01-05' })], C);
ok(r[0].op === 'make' && r[0].inv.status === 'pm_review' && r[0].inv.note === undefined && /D1|same amount/.test(r[0].inv.reviewWhy || ''), '5 paid after the pay app went out: could be this one — a person decides (it waits in Approvals, not sent)', r);
{ const v = Object.assign({}, r[0].inv, { status: 'void' }); ok(MR.plans([J([A2])], [Object.assign({}, D1, { date: '2027-01-03', paidDate: '2027-01-05' }), v], C).length === 0, '6 voided there: it is not made again'); }
r = MR.plans([J([A2])], [{ id: 'T1', pid: 'J1', type: 'client', amt: 40000, status: 'sent', date: '2027-01-02' }], C);
ok(r[0].op === 'link' && r[0].id === 'T1', '7 the office typed the same invoice already: linked, as before', r);
T.end();
