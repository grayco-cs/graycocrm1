// test_MONEYFLOW_fn.mjs <build-dir> — patch MONEYFLOW (owner 12/23: "all money data shared throughout company, portal, all employees …
// everything has to be working together with accounting, office, money, P&L, the right approvals").
// Offline, made-up data only. The question every check asks: do all the places that say "paid" and "still owed" say the SAME number?
//   A  one invoice in 20 real-life shapes (check, card, partial, marked paid, voided payment …) through every shared rule and server file
//   B  a payment put on / taken off an invoice: every field agrees afterwards, the same payment twice counts once
//   C  the customer portal: paid so far + balance = what the office sees (two equal payments the same day, an online payment after a check,
//      payments kept on the job AND on an invoice, a credit)
//   D  the Data check: a sub bill and its cost row are one cost; the extra money problems it now explains
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module'; import Module from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const near = (a, b) => Math.abs((+a || 0) - (+b || 0)) < 0.005;
/* a file's own inner functions, read without changing the file (they are hoisted, so they are taken right before the first one) */
function priv(rel, names){
  const f = path.join(build, rel), m = new Module(f); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f));
  const src = fs.readFileSync(f, 'utf8'), at = src.search(new RegExp('^function ' + names[0] + '\\(', 'm'));
  if (at < 0) throw new Error(rel + ' has no ' + names[0]);
  m._compile(src.slice(0, at) + '\n;globalThis.__mfp={' + names.map(n => n + ':' + n).join(',') + '};\n' + src.slice(at), f); const o = globalThis.__mfp; delete globalThis.__mfp; return o;
}
const OS = require(path.join(build, 'onesource-core.js')), inv = OS.inv;

/* ══ A ══ */
console.log('A one invoice, every shape, every place');
const I = o => Object.assign({ id: 'I1', pid: 'J1', type: 'client', invNum: '100', amt: 1000, status: 'sent', date: '2026-11-01', dueDate: '2026-12-01' }, o);
/* [name, record, received, still owed] */
const SHAPES = [
  ['sent, nothing paid', I({}), 0, 1000],
  ['marked paid, no payment rows', I({ status: 'paid', paidDate: '2026-11-20' }), 1000, 0],
  ['paid tick only', I({ paid: true, paidDate: '2026-11-20' }), 1000, 0],
  ['one part check as a row', I({ status: 'partial', payments: [{ id: 'p1', amount: 300, date: '2026-11-10' }] }), 300, 700],
  ['a row + amountPaid + openBalance (all three say the same $500)', I({ status: 'partial', payments: [{ id: 'p1', amount: 500 }], amountPaid: 500, openBalance: 500 }), 500, 500],
  ['the row says amt, not amount', I({ status: 'partial', payments: [{ id: 'p1', amt: 250 }] }), 250, 750],
  ['the payment ledger / an online payment: partialPaid only', I({ status: 'partial', partialPaid: 400 }), 400, 600],
  ['amountPaid only', I({ status: 'partial', amountPaid: 250 }), 250, 750],
  ['paid:false + amountPaid', I({ status: 'partial', paid: false, amountPaid: 250 }), 250, 750],
  ['open balance only, late', I({ status: 'overdue', openBalance: 600 }), 400, 600],
  ['a bounced check does not count', I({ status: 'partial', payments: [{ id: 'p1', amount: 300, status: 'bounced' }, { id: 'p2', amount: 200 }] }), 200, 800],
  ['earlier money only in amountPaid, a new row beside it', I({ status: 'partial', payments: [{ id: 'p2', amount: 300 }], amountPaid: 800, openBalance: 200 }), 800, 200],
  ['two equal payments on one day', I({ status: 'partial', payments: [{ id: 'p1', amount: 300, date: '2026-11-10' }, { id: 'p2', amount: 300, date: '2026-11-10' }] }), 600, 400],
  ['a stale open balance beside the rows', I({ status: 'partial', payments: [{ id: 'p1', amount: 300 }, { id: 'p2', amount: 300 }], openBalance: 700 }), 600, 400],
  ['marked paid with one part row', I({ status: 'paid', paidDate: '2026-11-20', payments: [{ id: 'p1', amount: 300 }] }), 1000, 0],
  ['paid in full by two rows', I({ status: 'paid', payments: [{ id: 'p1', amount: 600 }, { id: 'p2', amount: 400 }], amountPaid: 1000, openBalance: 0 }), 1000, 0]
];
const PLACES = {};
PLACES['shared rule · owed (portal, reminders)'] = { owed: r => inv.balance(r) };
PLACES['shared rule · received'] = { got: r => inv.got(r) };
{ const B = require(path.join(build, 'billmethods-core.js')); const S1 = r => B.summary({ id: 'J1', contract: 1000 }, [r], {}); PLACES['Financial Summary (job + portal)'] = { got: r => S1(r).paid, owed: r => S1(r).balance }; }
{ const p = priv('cashflow-core.js', ['rulesOf']); PLACES['cash forecast'] = { got: r => p.rulesOf({}).collected(r) }; }
{ const p = priv('netlify/functions/_lib/statement.js', ['paymentsOf']); PLACES['customer statement'] = { got: r => p.paymentsOf(r).reduce((t, x) => t + x.amount, 0) }; }
{ const p = require(path.join(build, 'netlify/functions/_lib/paymatch.js')); PLACES['payment matching'] = { owed: r => p.balanceOf(r) }; }
{ const p = require(path.join(build, 'netlify/functions/_lib/payreview.js')); PLACES['may the job be closed (money still open)'] = { owed: r => p.moneyOpen({ id: 'J1', contract: 1000 }, [r], []).unpaidAmt }; }
{ const p = priv('netlify/functions/_lib/plan.js', ['invBal', 'invClosed']); PLACES['morning plan · overdue'] = { owed: r => p.invClosed(r) ? 0 : p.invBal(r) }; }
{ const p = priv('netlify/functions/_lib/autoideas.js', ['invBal']); PLACES['office ideas · overdue'] = { owed: r => p.invBal(r) }; }
{ const p = require(path.join(build, 'netlify/functions/_lib/brain-tools.js')); PLACES['assistant answers'] = { owed: r => p._h.invBal(r) }; }
{ const p = priv('netlify/functions/_lib/acctjob.js', ['invPaid']); PLACES['maintenance account PO paid?'] = { full: r => p.invPaid(r) }; }
{ const p = priv('netlify/functions/_lib/mktmath.js', ['invPaid']); PLACES['marketing · collected'] = { got: r => p.invPaid(r) }; }
{ const p = priv('jobarchive-core.js', ['invOpen']); PLACES['may the job be archived'] = { full: r => !p.invOpen(Object.assign({}, r, { status: /paid/.test(r.status) ? r.status : '' })) }; }
for (const [name, P] of Object.entries(PLACES)) {
  const bad = [];
  for (const [t, r, got, owed] of SHAPES) {
    const c = JSON.parse(JSON.stringify(r)); let v;
    try {
      if (P.got) { v = P.got(c); if (!near(v, got)) bad.push(t + ': received ' + v + ', should be ' + got); }
      if (P.owed) { v = P.owed(c); if (!near(v, owed)) bad.push(t + ': owed ' + v + ', should be ' + owed); }
      if (P.full) { v = !!P.full(c); if (v !== (owed === 0)) bad.push(t + ': ' + (v ? 'says paid' : 'says open')); }
    } catch (e) { bad.push(t + ': ' + String(e && e.message || e).slice(0, 80)); }
  }
  ok(!bad.length, 'A ' + name + ' — ' + SHAPES.length + ' shapes', bad);
}
{ const a = fs.readFileSync(path.join(build, 'payreview-core.js'), 'utf8'), b = fs.readFileSync(path.join(build, 'netlify/functions/_lib/payreview.js'), 'utf8'); ok(a === b, 'A payreview-core.js and the server copy are the same file'); }

/* ══ B ══ */
console.log('B a payment on, a payment off');
try {
  const agree = r => { const g = inv.got(r), b = inv.balance(r); return near(g + b, r.amt) && near(r.amountPaid, g) && near(r.openBalance, b) && (b === 0 ? r.status === 'paid' && r.paid === true && !!r.paidDate : r.status !== 'paid' && r.paid !== true); };
  let r = I({}); const step = p => { const f = inv.withPayment(r, p); if (f) r = Object.assign({}, r, f); return f; };
  step({ id: 'a', amount: 400, date: '2026-11-10', method: 'Check' });
  ok(agree(r) && inv.got(r) === 400 && r.status === 'partial', 'B1 a $400 check: received 400, open 600, every field agrees', r);
  step({ id: 'b', amount: 100, date: '2026-11-10', method: 'Card' });
  ok(agree(r) && inv.balance(r) === 500, 'B2 a $100 card payment the same day: open 500', r);
  ok(step({ id: 'b', amount: 100, date: '2026-11-10' }) === null && inv.balance(r) === 500, 'B3 the same payment again: nothing changes', r);
  step({ id: 'c', amount: 500, date: '2026-12-02' });
  ok(agree(r) && r.status === 'paid' && r.paidDate === '2026-12-02', 'B4 the last $500: paid, paid date 12/02', r);
  r = Object.assign({}, r, inv.withoutPayment(r, 'c'));
  ok(agree(r) && inv.balance(r) === 500 && r.status === 'partial' && r.payments.length === 2 && (r.voidedPayments || []).length === 1, 'B5 the last payment voided (bounced): open 500 again, not paid, the voided one is kept on file', r);
  r = I({ status: 'partial', amountPaid: 700 }); r = Object.assign({}, r, inv.withPayment(r, { id: 'n', amount: 100, date: '2026-12-01' }));
  ok(agree(r) && inv.got(r) === 800 && r.payments.length === 2, 'B6 $700 recorded the old way + a new $100: received 800 (the earlier money keeps its own row)', r);
  r = I({ status: 'partial', partialPaid: 300 }); r = Object.assign({}, r, inv.withPayment(r, { id: 'n', amount: 700, date: '2026-12-01' }));
  ok(agree(r) && r.status === 'paid', 'B7 $300 online earlier + a $700 check = paid', r);
  r = I({ status: 'paid', paid: true, payments: [{ id: 'a', amount: 1000, date: '2026-11-10' }], amountPaid: 1000, openBalance: 0 }); r = Object.assign({}, r, inv.withPayment(r, { id: 'rf', type: 'Refund', amount: -200, date: '2026-12-05' }));
  ok(inv.got(r) === 800, 'B8 a $200 refund: received goes down to 800', r);
  const B = require(path.join(build, 'billmethods-core.js')); let q = I({ status: 'partial', payments: [{ id: 'a', amount: 200 }], amountPaid: 200, openBalance: 800 }); q = Object.assign({}, q, B.applyPayment(q, { id: 'z', amount: 300, date: '2026-12-01' }).patch);
  ok(inv.balance(q) === 500 && q.openBalance === 500, 'B9 a payment from the billing screen moves the open balance too', q);
} catch (e) { ok(false, 'B payments on / off', String(e && e.stack || e).slice(0, 300)); }

/* ══ C ══ */
console.log('C the customer portal');
const W = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href); W.setDay(); W.seedSample({ photos: 0, crmDocs: false });
const P = require(path.join(W.FNDIR, 'portal.js'));
const J = { id: 'MF1', name: 'Moneyflow Sample Kitchen', status: 'active', contract: 5000, client: 'Sample Customer', address: '1 Sample St, Memphis, TN' };
const view = async (invs, more) => { const d = Object.assign({ projects: [J], invs, invoices: [], changeOrders: [], estimates: [], projectDocs: [], customers: [], users: [], projectPayments: [] }, more || {}); return (await P._core.buildView(d, Object.assign({}, J, (more || {}).job || {}), { noGateQueue: true })).money; };
{
  const c = o => I(Object.assign({ pid: 'MF1', projectName: J.name }, o));
  let m = await view([c({ id: 'A', invNum: '1', status: 'paid', paidDate: '2026-11-05', payments: [{ id: 'x', amount: 1000, date: '2026-11-05' }] }), c({ id: 'B', invNum: '2', status: 'paid', paidDate: '2026-11-05', payments: [{ id: 'y', amount: 1000, date: '2026-11-05' }] }), c({ id: 'C', invNum: '3' })]);
  ok(m.paid === 2000 && m.due === 1000, 'C1 two invoices of the same amount paid the same day: paid so far 2,000 (both), 1,000 due', { paid: m.paid, due: m.due });
  m = await view([c({ id: 'A', invNum: '1', status: 'paid', paidDate: '2026-11-05', payments: [{ id: 'x', amount: 1000, date: '2026-11-05' }] }), c({ id: 'B', invNum: '2', status: 'partial', payments: [{ id: 'y', amount: 300, date: '2026-11-09' }] })], { projectPayments: [{ id: 'x', pid: 'MF1', amount: 1000, date: '2026-11-05' }] });
  ok(m.paid === 1300 && m.due === 700, 'C2 one payment on the job (also on its invoice) and one only on an invoice: paid 1,300, due 700 — nothing twice, nothing missing', { paid: m.paid, due: m.due });
  m = await view([c({ id: 'B', invNum: '2', status: 'partial', payments: [{ id: 'y', amount: 400, date: '2026-11-09' }, { id: 'PMT-e1', amount: 200, date: '2026-11-12' }], amountPaid: 400, openBalance: 600, onlinePays: ['e1'] })]);
  ok(m.paid === 600 && m.due === 400 && m.invoices[0].balance === 400, 'C3 a check, then an online payment: the customer sees 600 paid and 400 due (never asked again for the 200)', { paid: m.paid, due: m.due });
  m = await view([c({ id: 'B', invNum: '2' }), c({ id: 'K', invNum: 'CR-1', amt: -150 })]);
  ok(m.due === 850, 'C4 a $150 credit comes off what the customer owes', { due: m.due });
  m = await view([c({ id: 'A', invNum: '1' })], { projectPayments: [{ id: 'dep', pid: 'MF1', amount: 500, date: '2026-10-05', type: 'Deposit' }] });
  ok(m.paid === 500 && m.due === 1000, 'C5 a deposit kept on the job only: it shows as paid; the invoice stays open until it is applied', { paid: m.paid, due: m.due });
}

/* ══ D ══ */
console.log('D the Data check');
{
  const base = { projects: [{ id: 'J1', name: 'Sample Roof', autoPO: 'S1', status: 'active', contract: 3000, type: 'Residential' }], customers: [], subs: [] };
  const codes = d => OS.jobFlags(Object.assign({}, base, d), (d.projects || base.projects)[0]).map(f => f.code), all = d => OS.checkAll(Object.assign({}, base, d), { now: Date.parse('2026-12-23T15:00:00Z') }).flags;
  const bill = { id: 'B1', pid: 'J1', type: 'sub', sub: 'Sample Roofer', amt: 1800, status: 'approved', recvDate: '2026-12-01' };
  ok(!codes({ invs: [bill], expenses: [{ id: 'E1', pid: 'J1', subInvId: 'B1', vendor: 'Sample Roofer', amt: 1800, date: '2026-12-01', status: 'approved' }] }).includes('costs_over'), 'D1 a sub bill and its cost row are ONE cost: $1,800 on a $3,000 job is not "over"');
  ok(!codes({ invs: [bill], expenses: [{ id: 'E2', pid: 'J1', vendor: 'Sample Lumber', amt: 2000, date: '2026-12-01', status: 'void' }] }).includes('costs_over'), 'D2 a voided cost does not count');
  ok(codes({ invs: [bill], expenses: [{ id: 'E2', pid: 'J1', vendor: 'Sample Lumber', amt: 2000, date: '2026-12-01' }] }).includes('costs_over'), 'D3 real costs over the contract are still flagged');
  let f = all({ invs: [I({ id: 'N1', pid: '', amt: 700 })], expenses: [] }).filter(x => x.code === 'inv_no_job');
  ok(f.length === 1 && /job/.test(f[0].what) && f[0].fix, 'D4 a customer invoice on no job is listed, with why and a button', f);
  f = all({ invs: [I({ id: 'N2', payments: [{ id: 'a', amount: 1200 }], status: 'paid' })], expenses: [] }).filter(x => x.code === 'overpaid');
  ok(f.length === 1 && /200/.test(f[0].what), 'D5 an invoice paid $200 too much is listed (refund it or use it on another invoice)', f);
  f = all({ invs: [I({ id: 'N3', amt: 1000, lines: [{ desc: 'a', amt: 600 }, { desc: 'b', amt: 300 }] })], expenses: [] }).filter(x => x.code === 'lines_sum');
  ok(f.length === 1 && /900/.test(f[0].what), 'D6 lines that do not add up to the invoice total are listed', f);
  f = all({ projects: [{ id: 'J1', name: 'Sample Roof', autoPO: 'S1', status: 'active', contract: 0, contractStatus: 'signed' }], invs: [], expenses: [] }).filter(x => x.code === 'signed_no_amount');
  ok(f.length === 1, 'D7 a signed job with no contract amount is listed', f);
  const led = { N4: [{ id: 'chk', amount: 400, date: '2026-11-09' }, { id: 'PMT-e1', amount: 200, date: '2026-11-12' }] }, n4 = I({ id: 'N4', status: 'partial', payments: [{ id: 'x9', amount: 400, date: '2026-11-09' }], amountPaid: 400, openBalance: 600 });
  f = all({ invs: [n4], expenses: [], invoicePayments: led }).filter(x => x.code === 'ledger_off');
  ok(f.length === 1 && /200/.test(f[0].what) && /should be \$400/.test(f[0].what) && f[0].fix.act === 'applyLedger', 'D8 a payment in the payment list that never got on its invoice is found, with a fix button (the check typed twice is one payment)', f);
  { const y = inv.withLedger(n4, led.N4); ok(inv.got(y) === 600 && inv.balance(y) === 400 && inv.withLedger(y, led.N4) === y, 'D9 the fix puts it on once (again: nothing)', y); }
  const clean = all({ invs: [I({ status: 'partial', payments: [{ id: 'p', amount: 400 }], lines: [{ desc: 'a', amt: 600 }, { desc: 'b', amt: 400 }] }), bill], expenses: [{ id: 'E1', pid: 'J1', subInvId: 'B1', vendor: 'Sample Roofer', amt: 1800, date: '2026-12-01', status: 'approved' }] });
  ok(!clean.length, 'D10 a clean job raises nothing', clean.map(x => x.code + ': ' + x.what));
  /* money given back on a paid invoice */
  const rf = Object.assign({}, I({ id: 'N5', status: 'paid', payments: [{ id: 'p1', amount: 1000, date: '2026-11-09' }] })); Object.assign(rf, inv.withPayment(rf, { id: 'r1', type: 'Refund', amount: -300, date: '2026-11-20' }));
  f = all({ invs: [rf], expenses: [] }); ok(!f.length, 'D11 a refund that was recorded is not listed as an error', f.map(x => x.code + ': ' + x.what));
  const st = require(path.join(build, 'netlify/functions/_lib/statement.js')).build({ projects: [{ id: 'J1', name: 'Sample Roof', client: 'Sample Owner' }], invs: [rf] }, { pid: 'J1', today: '2026-12-20' });
  ok(st.balanceDue === 0 && st.closing === 0 && st.rows.some(x => /refund/i.test(x.ref) && x.amount !== 0), 'D12 the customer statement shows the refund and still asks for nothing', { due: st.balanceDue, closing: st.closing, rows: st.rows.map(x => x.kind + ' ' + x.ref + ' ' + x.charge + '/' + x.credit) });
  { const B = require(path.join(build, 'billmethods-core.js')).summary({ id: 'J1', contract: 5000 }, [rf, I({ id: 'N6', status: 'pending', amt: 500 })], {}); ok(B.billed === 1500 && B.paid === 700 && B.balance === 500, 'D14 the billing summary: a refund does not re-open a paid invoice, a pending invoice counts as billed (as in A/R and the portal)', { b: B.billed, p: B.paid, o: B.balance }); }
  /* a slow computer: the list on the disk is one invoice behind the screen */
  const disk = [{ id: 'a', amt: 1, updatedAt: '2026-12-01T10:00:00Z' }, { id: 'b', amt: 2, updatedAt: '2026-12-03T10:00:00Z' }], live = [{ id: 'a', amt: 9, updatedAt: '2026-12-02T10:00:00Z' }, { id: 'b', amt: 7, updatedAt: '2026-12-02T10:00:00Z' }, { id: 'new', amt: 3 }];
  const mm = inv.mergeLive ? inv.mergeLive(disk, live) : []; ok(mm.length === 3 && mm[0].amt === 9 && mm[1].amt === 2 && mm[2].id === 'new', 'D13 saving a payment never drops an invoice the disk does not have yet; the newer copy of each is kept', mm);
}

/* the "newest copy wins" guard, taken out of index.html as it is */
{
  const src = fs.readFileSync(path.join(build, 'index.html'), 'utf8'), a = src.indexOf('var MONEY={invs:1'), b = src.indexOf('/* ── 1. the real floor', a);
  const window = { _gcTombstones: () => window.T, T: {} }; if (a > 0 && b > a) new Function('window', src.slice(a, b))(window);
  const G = window._gcNewestMoney || ((k, l) => l), now = Date.now(), at = s => new Date(now + s * 1000).toISOString();
  const old = { id: 'i1', amt: 100, updatedAt: at(-60) }, paid = { id: 'i1', amt: 100, amountPaid: 100, updatedAt: at(-1) }, other = { id: 'i2', amt: 5 };
  G('invs', [paid, other]);
  const r1 = G('invs', [old, other]); ok(r1[0].amountPaid === 100 && r1.length === 2, 'G1 an older copy of an invoice never writes over the payment just typed in', r1);
  const r2 = G('invs', [other]); ok(r2.length === 2, 'G2 an older list that misses the invoice does not lose it', r2);
  window.T = { 'invs:i1': 1 }; const r3 = G('invs', [other]); ok(r3.length === 1, 'G3 a deleted invoice is not brought back', r3);
  const co = { id: 'c1', amt: 5, updatedAt: at(-1) }; G('changeOrders', [co]); window.T = { 'cos:c1': 1 }; const r6 = G('changeOrders', [{ id: 'c2' }]); ok(r6.length === 1, 'G6 a deleted change order is not brought back, whichever of its two list names was used', r6); window.T = {};
  window.__GC_RESTORING__ = true; const r4 = G('invs', [old, other]); window.__GC_RESTORING__ = false; ok(!r4[0].amountPaid, 'G4 a restore from a backup puts the older copy back on purpose', r4);
  G('invs', [paid, other]); if (G.forget) G.forget(); const r5 = G('invs', [old, other]); ok(!r5[0].amountPaid, 'G5 the other restore buttons too', r5);
}

console.log('\nMONEYFLOW_fn ' + (fail ? 'FAILED' : 'passed') + ' — ' + pass + ' ok, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
