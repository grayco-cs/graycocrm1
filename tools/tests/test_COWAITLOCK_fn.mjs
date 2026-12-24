// test_COWAITLOCK_fn.mjs — a change-order invoice whose work is not done (an open wait mark) is never the customer's, whatever its status says (12/24).
// Seen: the mark was on it, a sync had put the status back to "sent", and the customer saw it, could open and pay it and got a reminder.
//   1 portal list, amount due, paper, online payment, office reminder, automatic reminders and texts, texts that were already waiting: refused
//   2 paid on, part-paid, shown by a person on purpose, work marked done, an ordinary invoice: as before
// Made-up job only; the real functions on the offline portal world. Usage: node tools/tests/test_COWAITLOCK_fn.mjs
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs';
const require = createRequire(import.meta.url), W = await import('./custportal_world.mjs');
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 400))); };
W.setAt('2026-12-23T17:00:00Z'); W.fullClock(); W.seedSample({ photos: 0, crmDocs: false });
const S = W.S, L = f => require(path.join(W.FNDIR, f)), C = L('portal.js')._core, AGO = d => new Date(Date.now() - d * 864e5).toISOString(), day = d => AGO(d).slice(0, 10);
const fresh = () => { C._reset(); if (W.resetCaches) W.resetCaches(); };
const mark = { coWaitWas: 'sent', coWait: { at: AGO(4), why: 'change order work not done yet' } };
const put = (o, co) => { W.put('invs', [Object.assign({ id: 'COINV', pid: S.pid, coId: 'COX', invNum: '9001', type: 'client', amt: 900, status: 'sent', createdAt: AGO(5), date: day(5), dueDate: day(-20), client: 'Sample Customer' }, mark, o)]); W.put('invoices', []); W.put('gc_approval_queue', []);
  const l = [Object.assign({ id: 'COX', pid: S.pid, desc: 'Extra deck', amt: 900, status: 'approved', signedAt: AGO(6), createdAt: AGO(7) }, co)]; W.put('changeOrders', l); W.put('cos', l); fresh(); };
W.TABLES.gc_portal.find(r => r.token === S.link).last_viewed_at = AGO(40); W.put('gc_inv_seen', [{ id: '_start', at: AGO(4) }]);
const call = async (fn, b) => { fresh(); return (await W.handlerCall(fn, b, { 'x-portal-token': S.link })).data; };
const see = async () => { const v = await call('portal', { action: 'view', preview: true }), m = v.money || {}, d = await call('portal', { action: 'invoice', id: 'COINV' }); return { list: (m.invoices || []).some(x => x.id === 'COINV'), due: m.due, paper: !!d.html }; };

console.log('1. the mark is open');
put({}); let v = await see(); ok(!v.list && !v.due, 'status "sent": not in the portal, nothing due', v); ok(!v.paper, 'its paper does not open');
{ const PP = L('_lib/portalpay.js'), vw = await C.buildView(await C.crmData(true), (await C.crmData(true)).projects.find(p => p.id === S.pid), { noGateQueue: true, keepInv: 'COINV' }); ok(!vw.money.invoices.some(x => x.id === 'COINV') && !!PP.checkout, 'online payment does not know it'); }
put({ dueDate: day(3) }); fresh(); { const r = await L('_lib/offfeat.js').remind({ invoiceId: 'COINV' }, { email: 'admin.sample@grayco-cs.com' }), o = r.out || r.body || r; ok(!W.get('gc_approval_queue').length && /change.order/i.test(JSON.stringify(o)), 'the office presses "remind": refused, and it says why', o); }
const IH = L('_lib/invhold.js'), held = async () => { fresh(); const d = await C.crmData(true); return IH.held(d, d.invs[0]); };
ok(/work/.test(await held()), 'the past-due reminders (7 / 15 / 30, day 31) ask the same rule: held', await held());
for (const f of ['_lib/auto-ar.js', '_lib/due31.js']) ok(/invhold\.js'\)\.held\(data, r, now\)/.test(fs.readFileSync(path.join(W.FNDIR, f), 'utf8')), f + ' asks it before it writes');
{ const ST = L('_lib/custstale.js'), d = ST._D.data; ST._D.data = async () => ({ invs: W.get('invs'), changeOrders: W.get('changeOrders') }); for (const k of ['ctext_invoice:inv|COINV', 'final_reminder:COINV']) { const w = await ST.why({ key: k }, Date.now()); ok(/work/.test(w), 'a message that was already waiting (' + k.split(':')[0] + ') is dropped', w); } ST._D.data = d; }
{ const CT = L('_lib/custtext3.js'), t = fs.readFileSync(path.join(W.FNDIR, '_lib/custtext3.js'), 'utf8'); ok(!!CT.sweep && (t.match(/\.workWait\(/g) || []).length >= 2, 'the automatic texts ask it: at the start and again right before sending'); }
ok(/first && await require\('\.\/_lib\/invhold\.js'\)\.workWait|workWait\(data, inv/.test(fs.readFileSync(path.join(W.FNDIR, 'portal.js'), 'utf8')), 'the first final-invoice e-mail asks it too');
put({}); W.put('gc_inv_seen', [{ id: '_start', at: AGO(4) }, { id: 'COINV', at: AGO(1) }]); ok(!(await see()).list, 'also when it had been seen by mistake'); W.put('gc_inv_seen', [{ id: '_start', at: AGO(4) }]);
put({ coId: 'GONE' }); ok(!(await see()).list, 'the change order cannot be found: still held'); put({ status: 'overdue' }); ok(!(await see()).list, 'status "overdue": held');
W.setAt('2027-03-01T17:00:00Z'); put({}); ok(!(await see()).list, 'after February 1 too (that day is for approvals only)'); W.setAt('2026-12-23T17:00:00Z');
for (const [n, o] of [['a payment marked voided', { payments: [{ id: 'p1', amount: 300, voided: true }] }], ['an online payment that was taken off', { onlinePays: ['e1'], payments: [], voidedPayments: [{ id: 'PMT-e1', amount: 900, status: 'void' }] }], ['an online payment given back in full', { onlinePays: ['e1'], payments: [{ id: 'PMT-e1', amount: 900 }, { id: 'r1', amount: -900 }] }]]) { put(o); ok(!(await see()).list, n + ' is no money: held'); }
{ put({}); const r = await L('_lib/offfeat.js').lienCustomer({ invoiceId: 'COINV', kind: 'conditional' }, { email: 'admin.sample@grayco-cs.com' }); ok(!W.get('gc_approval_queue').length && /change.order/i.test(JSON.stringify(r)), 'no lien waiver to the customer for it', r); }
{ put({ coWait: undefined, coWaitWas: undefined }); const old = W.get('invs')[0]; W.put('invoices', [Object.assign({}, old, mark)]); ok(!(await see()).list, 'the mark is only on the copy in the other list: held');
  W.put('invs', [Object.assign({}, old, { coWaitReleasedAt: AGO(1) })]); ok((await see()).list, '… but not when this copy was released after it'); }
{ put({}); const H = L('_lib/invhold.js'), f = H.forCustomer; H.forCustomer = async () => { throw new Error('made to fail'); }; const e0 = console.error; console.error = () => {}; ok(!(await see()).list, 'the rule cannot run: not shown'); H.forCustomer = f; console.error = e0; }

console.log('2. never taken away');
for (const [n, o, co] of [['part-paid', { status: 'partial', amountPaid: 300, payments: [{ id: 'p1', amount: 300, date: day(2) }] }], ['paid on, the status still says "sent"', { payments: [{ id: 'p1', amount: 300, date: day(2) }] }], ['shown by a person on purpose', { shownAt: AGO(1), shownBy: 'Demo Office' }], ['shown on purpose before an old page put the mark on it', { shownAt: AGO(4.5) }], ['paid online, the payment row not here yet', { onlinePays: ['e1'] }], ['a person sent it after the mark', { sentAt: AGO(1) }],
  ['the work is marked done on the change order', {}, { workDone: { at: AGO(1), by: 'PM' }, workDoneAt: AGO(1) }], ['the work is marked done on the invoice', { coWorkDone: { at: AGO(1) } }], ['an ordinary invoice', { coId: '', coWait: undefined, coWaitWas: undefined }]]) { put(o, co); v = await see(); ok(v.list && v.due > 0 && v.paper, n + ': in the portal, with its paper', v); }

console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
