// test_PAYAPPONE_fn.mjs <build-dir> — a new pay application the same size as an old, paid draw is billed. Made-up data.
import path from 'path'; import { createRequire } from 'module'; import { tally } from './lib/cutpage.mjs';
const MR = createRequire(import.meta.url)(path.join(path.resolve(process.argv[2] || '.'), 'moneyreview.js')), T = tally(), ok = T.ok;
const J = apps => ({ id: 'J1', name: 'Made-up clubhouse', client: 'Made Up GC', payApps: apps });
const A = (n, more) => Object.assign({ id: 'PA' + n, n, status: 'sent', due: 40000, approvalId: 'c' + n }, more), C = [1, 2].map(n => ({ id: 'c' + n, status: 'sent', sentAt: '2027-01-02T15:00:00Z' }));
const D1 = { id: 'D1', pid: 'J1', type: 'client', desc: 'Draw 1', amt: 40000, status: 'paid', paidDate: '2026-11-20', date: '2026-10-25' }, A2 = A(2, { periodTo: '2026-12-31' });
let r = MR.plans([J([Object.assign({}, A2, { periodFrom: '2026-12-01' })])], [D1], C);
ok(r.length === 1 && r[0].op === 'make' && r[0].inv.amt === 40000 && r[0].inv.status === 'sent' && r[0].inv.payAppId === 'PA2', '1 draw 1 paid in November, pay app 2 (December) for the same 40,000 approved Jan 2: a new invoice', r);
r = MR.plans([J([A2])], [D1], C);
ok(r.length === 1 && r[0].op === 'make' && r[0].inv.payAppId === 'PA2' && r[0].inv.status === 'pm_review', '1b the same, but the pay app has no "period from": the new invoice waits in Approvals', r);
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
/* the pay app typed in late: its own invoice is already there, sometimes already paid */
const N = more => A(1, Object.assign({ date: '2026-12-15', periodFrom: '2026-11-01', periodTo: '2026-11-30' }, more)), own = { id: 'T9', pid: 'J1', type: 'client', invNum: '1042', amt: 40000, status: 'paid', paidDate: '2026-12-10', date: '2026-11-20' };
const waits = x => x.length === 1 && x[0].op === 'make' && x[0].inv.status === 'pm_review' && /1042/.test(x[0].inv.reviewWhy || '');
r = MR.plans([J([N({ status: 'paid', paidAt: '2026-12-15T12:00:00Z' })])], [own], C);
ok(r.length === 1 && r[0].op === 'link' && r[0].id === 'T9', '8 typed in late and marked paid: its own paid invoice is tied, no second one', r);
r = MR.plans([J([N()])], [own], C); ok(waits(r) && /already paid/.test(r[0].inv.reviewWhy), '9 typed in late, approved, its invoice was paid before that: a person decides, nothing is sent', r);
for (const [nm, a] of [['no periods at all', { periodFrom: '', periodTo: '' }], ['only a period to', { periodFrom: '' }]]) { r = MR.plans([J([N(a)])], [own], C); ok(waits(r), '10 ' + nm + ': a person decides', r); }
const before = Object.assign({}, own, { status: 'sent', paidDate: '', date: '2026-10-31' });
r = MR.plans([J([N()])], [before], C); ok(waits(r) && /still open/.test(r[0].inv.reviewWhy), '11 an open invoice dated the day before the period: a person decides, no second one is sent', r);
r = MR.plans([J([N()])], [Object.assign({}, own, { date: '2026-10-31' })], C); ok(waits(r), '12 the same invoice, paid by then: a person decides', r);
{ const paidApp = N({ status: 'paid', paidAt: '2026-12-15T12:00:00Z' }); r = MR.plans([J([paidApp])], [before], C); ok(waits(r), '13 the pay app is marked paid: still a question', r);
  if (r[0] && r[0].inv) { const wait = r[0].inv; ok(MR.plans([J([paidApp])], [before, wait], C).length === 0, '14 while it waits it is not turned into a paid invoice by itself');
    r = MR.plans([J([paidApp])], [before, Object.assign({}, wait, { status: 'sent' })], C); ok(r.length === 1 && r[0].op === 'update' && r[0].patch.status === 'paid', '15 a person approved it: then it is marked paid like its pay app', r); } }
T.end();
