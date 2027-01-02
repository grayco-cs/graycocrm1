// test_PAYNOINV_fn.mjs — a customer payment with no invoice becomes its own invoice, already paid, on the right job (owner 12/24: "when a
// payment is found without an invoice make it an invoice and match it to the correct job"). Made-up jobs and payments; the real server sweep.
//   1 the payment names its job, or the payer / address / PO fits exactly one job → one paid invoice, linked to that payment, once
//   2 no sure job → nothing is made, nothing is guessed   3 an open (or draft) invoice it belongs to is used instead
//   6 a job billed in full: a payment is never a new invoice, it goes on the last paid one (owner 12/24: more than the contract = a refund due)
//   4 money already on an invoice, history jobs and older payments are left alone   5 the customer is sent nothing
// Usage: node tools/tests/test_PAYNOINV_fn.mjs
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url), W = await import('./custportal_world.mjs');
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 500))); };
W.setAt('2026-12-22T18:00:00Z'); W.fullClock(); W.seedSample({ photos: 0, crmDocs: false });
const L = f => path.join(W.ROOT, f), SJ = require(L('netlify/functions/_lib/srvjobs.js')), SA = require(L('netlify/functions/_lib/srvapply.js')), AUTO = require(L('netlify/functions/_lib/automations.js')), OS = require(L('onesource-core.js'));
const P = (id, name, client, address, po, o) => Object.assign({ id, name, client, address, autoPO: po, status: 'active', contract: 20000 }, o);
const projects = [P('J1', 'Hall roof', 'Demo Hall', '12 Oak Street, Memphis, TN 38117', 'A101'), P('J2', 'Lake deck', 'Demo Lake LLC', '9 Pine Ave, Memphis, TN 38104', 'A102'),
  P('J3', 'Ridge gutters', 'Demo Ridge', '4 Elm Rd, Bartlett, TN 38134', 'A103'), P('J4', 'Twin A', 'Demo Twin', '1 Fir Ln, Memphis, TN 38104', 'A104'), P('J5', 'Twin B', 'Demo Twin', '2 Fir Ln, Memphis, TN 38104', 'A105'),
  P('J6', 'Old job', 'Demo Old', '3 Ash Ct, Memphis, TN 38104', 'A106', { importedHistory: true }), P('J7', 'Draft job', 'Demo Draft', '5 Yew St, Memphis, TN 38104', 'A107'),
  P('J8', 'Kept job', 'Demo Kept', '6 Bay St, Memphis, TN 38104', 'A108', { drawPayments: [{ amt: 1500, date: '2026-12-20', method: 'Check', note: '#1044' }, { amt: 1500, date: '2026-12-20', method: 'Check', note: '#1044' }, { amt: 900, date: '2026-11-02', method: 'Cash' }] }),
  P('K1', 'Full job', 'Demo Full', '7 Full St, Memphis, TN 38104', 'A109', { contract: 5000 }), P('K2', 'Part job', 'Demo Part', '8 Part St, Memphis, TN 38104', 'A110', { contract: 5000 }), P('K3', 'No contract job', 'Demo None', '9 None St, Memphis, TN 38104', 'A111', { contract: 0 })];
const invs = [{ id: 'I3', pid: 'J3', type: 'client', num: '1003', amt: 2400, status: 'sent', date: '2026-12-03' }, { id: 'I7', pid: 'J7', type: 'client', num: '1007', amt: 3300, status: 'draft', date: '2026-12-03' },
  { id: 'I2', pid: 'J2', type: 'client', num: '1002', amt: 600, status: 'paid', paid: true, paidDate: '2026-12-16', date: '2026-12-03', payments: [{ id: 'other', amount: 600, date: '2026-12-16' }] },
  ...[['K0a', 'K1', 1000, '2026-11-01'], ['K1a', 'K1', 4000, '2026-12-01'], ['K2a', 'K2', 5000, '2026-12-01'], ['K3a', 'K3', 1000, '2026-12-01']].map(([id, pid, amt, d]) => ({ id, pid, type: 'client', num: '2' + id, amt, status: 'paid', paid: true, paidDate: d, date: d }))];
const cos = [{ id: 'C1', pid: 'K2', amt: 500, status: 'approved', signedAt: '2026-12-01T15:00:00Z' }, { id: 'C2', pid: 'K2', amt: 900, status: 'pending' }];
const pays = [{ id: 'PAY1', pid: 'J1', amount: 5000, date: '2026-12-20', method: 'Check', checkNo: '2201' }, { id: 'PAY2', amount: 750, payer: 'Demo Lake, LLC', date: '2026-12-20' }, { id: 'PAY3', amount: 810, payer: 'Demo Twin', date: '2026-12-20' },
  { id: 'PAY4', amount: 820, payer: 'Demo Twin', address: '2 Fir Lane, Memphis TN 38104', date: '2026-12-20' }, { id: 'PAY5', pid: 'J3', amount: 2400, date: '2026-12-20' }, { id: 'PAY6', pid: 'J3', amount: 100, date: '2026-12-20' }, { id: 'PAY7', pid: 'J7', amount: 3300, date: '2026-12-20' },
  { id: 'PAY8', pid: 'J6', amount: 40, date: '2026-12-20' }, { id: 'PAY9', pid: 'J1', amount: 60, date: '2026-10-01' }, { id: 'PAY10', pid: 'J2', amount: 600, date: '2026-12-15' }, { id: 'PAY11', pid: 'J1', amount: 70, date: '2026-12-20', status: 'bounced' }, { id: 'PAY12', amount: 95, memo: 'deposit', date: '2026-12-20' },
  { id: 'PAYK1', pid: 'K1', amount: 700, date: '2026-12-20', method: 'Check', checkNo: '31' }, { id: 'PAYK2', pid: 'K2', amount: 800, date: '2026-12-20' }, { id: 'PAYK3', pid: 'K3', amount: 300, date: '2026-12-20' }];
const kv = { gc_automations: {}, gc_auto_held: {}, gc_srvjobs: { since: { auto_mark_paid: '2026-12-01T00:00:00Z' } }, gc_srv_apply: [], gc_appr_cards: [] }, data = { projects, invs, projectPayments: pays, changeOrders: cos, users: [] }, clone = x => JSON.parse(JSON.stringify(x));
const upd = async (k, fn) => { const r = fn(clone(kv[k] || [])); if (r && r.list) kv[k] = r.list; return { ok: true }; };
const C0 = SJ.D.core(), keep = { core: SJ.D.core, kv: SJ.D.kv };
SJ.D.core = () => ({ AQ_KEY: 'gc_approval_queue', crmData: async () => clone(data), kvRead: async () => ({}), kvListRead: async k => ({ list: kv[k] || [] }), kvListUpdate: upd, pmOf: () => ({}) });
SJ.D.paused = async () => false; SJ.D.kv = { get: async k => kv[k], put: async (k, v) => { kv[k] = clone(v); return true; } }; AUTO._t.setStore({ get: async k => kv[k], put: async (k, v) => { kv[k] = v; return true; } }); AUTO._t.reset();
SA.D.read = async k => ({ list: kv[k] || [] }); SA.D.update = upd; SJ.D.sa = () => SA;
SJ.D.ib = () => ({ addCard: async c => { kv.gc_appr_cards = kv.gc_appr_cards.filter(x => x.key !== c.key).concat([c]); return { ok: true }; } });
const run = () => SJ.run({ only: ['auto_mark_paid'] }), made = () => kv.gc_srv_apply.filter(x => x.op === 'create_invoice').map(x => x.data.invoice).filter(Boolean), of = id => made().filter(v => v.fromPayment === id);
await run(); await run();   /* a few at a time */
const Q6 = clone(kv.gc_srv_apply);
console.log('1 the right job');
{ const v = of('PAY1')[0]; ok(v && v.pid === 'J1' && v.amt === 5000 && v.status === 'paid' && v.payments.length === 1 && v.payments[0].id === 'PAY1' && v.payments[0].checkNo === '2201' && v.client === 'Demo Hall' && v.type === 'client' && v.date === '2026-12-20', '1a a check on a job with no invoice → a paid invoice for that amount on that job, tied to the check', v || made());
  if (v) { const I = OS.inv; ok(I.got(v) === 5000 && I.balance(v) === 0 && I.isCustomer(v) && I.jobReceipts([v], pays.filter(x => x.id === 'PAY1')).reduce((t, x) => t + x.amount, 0) === 5000, '1b the money is counted once (invoice + payment list together)'); } else ok(false, '1b'); }
ok(of('PAY2').length === 1 && of('PAY2')[0].pid === 'J2', '1c no job written on it, but the payer is the customer of exactly one job → that job', of('PAY2'));
ok(of('PAY4').length === 1 && of('PAY4')[0].pid === 'J5', '1d the customer has two jobs, the address says which', of('PAY4'));
{ const k = made().filter(v => v.pid === 'J8'); ok(k.length === 2 && k.every(v => v.amt === 1500) && k[0].id !== k[1].id, '1e two equal payments kept on the job itself → one invoice each; the old one is left alone', k.map(v => [v.id, v.amt])); }
console.log('2 no sure job');
ok(!of('PAY3').length && !of('PAY12').length && !kv.gc_srv_apply.some(x => /PAY3|PAY12/.test(JSON.stringify(x))), '2a two jobs of that customer, or nothing to go by → no invoice, no guess');
console.log('3 the invoice it belongs to is used');
ok(!of('PAY5').length && kv.gc_srv_apply.some(x => x.op === 'apply_payment' && x.data.paymentId === 'PAY5' && x.data.invoiceId === 'I3'), '3a an open invoice of that amount → the payment goes on it');
{ const c = kv.gc_appr_cards.find(x => /PAY6/.test(x.key)); ok(!of('PAY6').length && c && c.meta.choices.every(x => x.pid === 'J3'), '3b an open invoice of another amount on the job → the office is asked, only about that job', c && c.meta.choices); }
ok(!of('PAY7').length && kv.gc_srv_apply.some(x => x.op === 'apply_payment' && x.data.paymentId === 'PAY7' && x.data.invoiceId === 'I7'), '3c a draft invoice of that exact amount on the job → it goes on the draft, no second invoice');
console.log('4 left alone');
ok(!['PAY8', 'PAY9', 'PAY10', 'PAY11'].some(id => of(id).length), '4a a history job, an older payment, money an invoice already has, a bounced check', made().map(v => v.fromPayment));
{ const n = kv.gc_srv_apply.length; kv.gc_srvjobs.done = {}; await run(); await run(); ok(kv.gc_srv_apply.length === n, '4b run again, even with its notes lost → nothing twice', [n, kv.gc_srv_apply.length]); }
{ data.invs = invs.concat(made()); kv.gc_srv_apply = []; kv.gc_srvjobs.done = {}; await run(); ok(!made().length, '4c once the invoices are there nothing more is made', made().map(v => v.fromPayment)); }
{ const C2 = require(L('netlify/functions/_lib/closeout2.js')), was = Object.assign({}, C2.D), q = [], done = []; const card = (id, pid) => ({ key: 'card:paymatch_' + id, status: 'waiting', meta: { payment: { id, amount: 910, pid, date: '2026-12-20' }, choices: [{ invoiceId: 'I3', pid: 'J3', label: 'x' }] } });
  C2.D.ib = () => ({ CARDS: 'c', D: { kvListRead: async () => ({ list: [card('N1', 'J3'), card('N2', '')] }) }, resolveCard: async k => { done.push(k); } }); C2.D.sa = () => ({ queueAuto: async r => { q.push(r); return { ok: true }; } });
  const a = await C2.pick('N1', 'none', { name: 'Demo Office' }), b = await C2.pick('N2', 'none', { name: 'Demo Office' }); Object.assign(C2.D, was);
  ok(a.ok && a.made && q.length === 1 && q[0].op === 'create_invoice' && q[0].pid === 'J3' && q[0].data.payment.id === 'N1' && b.ok && b.none && done.length === 2, '4d the office answers "None of these": on a known job it gets its own paid invoice, without a job it stays theirs to place', { a, b, q }); }
console.log('6 more than the contract');
{ const A = require(L('acctans-core.js')), I = OS.inv, q = Q6, job = id => projects.find(p => p.id === id), base = () => clone(invs), plan = (pay, pid, l, c, o) => A.payinv.plan(pay, job(pid), l, c, Object.assign({ by: 'Demo' }, o)), put = (l, r) => l.some(v => v.id === r.invoice.id) ? l.map(v => v.id === r.invoice.id ? r.invoice : v) : l.concat([r.invoice]);
  { const k = q.filter(x => /PAYK1/.test(JSON.stringify(x))); ok(k.length === 1 && !k[0].data.invoice && k[0].data.on === 'K1a' && k[0].data.payment.amount === 700, '6a server: billed in full → no new invoice; the payment is sent to the last paid one, once', k); }
  { const v = (q.find(x => x.data.invoice && x.data.invoice.fromPayment === 'PAYK2') || { data: {} }).data.invoice; ok(v && v.amt === 500 && v.payments.length === 1 && v.payments[0].amount === 800 && v.amountPaid === 800 && v.status === 'paid', '6b server: 500 left (approved change order counted, the waiting one not) → its own invoice for 500 with the whole 800 on it', v); }
  { const v = (q.find(x => x.data.invoice && x.data.invoice.fromPayment === 'PAYK3') || { data: {} }).data.invoice; ok(v && v.amt === 300, '6c server: no contract amount → as before, its own invoice', v); }
  let l = base(), r = plan(pays.find(p => p.id === 'PAYK1'), 'K1', l, cos); ok(r.act === 'put' && r.invoice.id === 'K1a' && I.got(r.invoice) === 4700 && r.invoice.amt === 4000, '6d the last paid invoice carries it: 4,000 billed, 4,700 received, also when it had no payment rows', r);
  l = put(l, r); const d = A.refund.due(projects, l, cos); ok(d.length === 1 && d[0].pid === 'K1' && d[0].amount === 700 && !/change order/i.test(d[0].why), '6e one refund due, for the whole extra', d);
  ok(plan(pays.find(p => p.id === 'PAYK1'), 'K1', l, cos).act === 'have', '6f the same payment again → nothing more');
  l = put(base(), plan(pays.find(p => p.id === 'PAYK2'), 'K2', base(), cos)); const e = A.refund.due(projects, l, cos); ok(e.length === 1 && e[0].amount === 300 && /change order/i.test(e[0].why) && /900\.00/.test(e[0].why) && /approv/i.test(e[0].why), '6g part left: only the extra is due back, and the card says a change order still waits for approval', e);
  ok(!A.refund.due(projects, put(base(), plan(pays.find(p => p.id === 'PAYK3'), 'K3', base(), cos)), cos).length, '6h no contract amount → never a refund');
  const op = base().concat([{ id: 'K1o', pid: 'K1', type: 'client', num: 'o', amt: 600, status: 'sent', date: '2026-12-10' }]); r = plan({ id: 'X1', amount: 700, date: '2026-12-20' }, 'K1', op, []); ok(r.act === 'put' && r.invoice.id === 'K1o' && I.balance(r.invoice) === 0 && I.got(r.invoice) === 700, '6i an invoice still open is paid off first; what is over shows on it', r);
  const h = Object.assign({}, job('K1'), { importedHistory: true }); ok(A.payinv.plan({ id: 'X2', amount: 50, date: '2026-12-20' }, h, base(), [], {}).act === 'make' && !A.refund.due([h], put(base(), plan({ id: 'X2', amount: 50 }, 'K1', base(), [])), []).length, '6j an old imported job is left as before'); }
console.log('5 nobody is messaged');
{ SJ.D.core = keep.core; SJ.D.kv = keep.kv; W.setAt('2027-01-12T17:00:00Z'); C0._reset(); const v = Object.assign({}, data.invs.find(x => x.fromPayment === 'PAY1') || { id: 'x' }, { pid: W.S.pid, date: '2027-01-12', paidDate: '2027-01-12', createdAt: '2027-01-12T15:00:00Z', created: '2027-01-12' }); v.payments = [{ id: 'PAY1', amount: 5000, date: '2027-01-12' }];
  W.put('invs', [v]); W.put('invoices', []); W.put('gc_approval_queue', []); const n = W.RESEND.length; const r = await C0.receiptSweep({ force: true }); ok(!r.waiting && !r.sent && !r.carded && !r.failed && W.RESEND.length === n && !C0.invMailWanted(v), '5a no receipt, no invoice e-mail, no approval card for it', r); }
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
