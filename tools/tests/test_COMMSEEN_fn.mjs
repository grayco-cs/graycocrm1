// test_COMMSEEN_fn.mjs <build-dir> — "Commission ready" goes away once it is paid and shows the ledger's amount. Made-up data.
import { page, world, tally } from './lib/cutpage.mjs';
const P = page(process.argv[2]), T = tally(), ok = T.ok;
const todo = P.L.slice(P.line('// Commission ready to pay (job fully paid'), P.line('// ================= EVERYTHING INCOMPLETE OR INCORRECT = A TASK')).join('\n');
const alert_ = P.L.slice(P.line('// ── COMMISSION READY ALERTS (admin)') + 1, P.L.indexOf('  }catch(_ce){}') + 1).join('\n');
const mk = (ledger, queue) => { const w = world(P, { projects: [{ id: 'J1', name: 'Made-up job', pm: 'Made Up PM', contract: 50000, _commissionUnlocked: true }], users: [{ name: 'Made Up PM', role: 'Project Manager' }], store: { gc_commission_paid: JSON.stringify(ledger), gc_check_queue: JSON.stringify(queue || []) } });
  w._gcJobSpent = () => 0; w.run(P.block('GrayCo Owner Financials')); return w; };
const rows = w => { w.__i = []; w.run('(function(){var items=window.__i,p=window._crm.projects,fmt$=function(n){return "$"+(+n).toFixed(2)};' + todo + '})()'); return w.__i.map(x => x.text); };
const alerts = w => { w.__a = []; w.run('(function(){var alerts=window.__a,isAdmin=true;' + alert_ + '})()'); return w.__a.map(x => x.title); };
const L = { J1: { pm: 'Made Up PM', amount: 9000, payDate: '2026-12-11', checkId: 'C1' } }, ck = st => [{ id: 'C1', dir: 'out', emp: 'Made Up PM', type: 'commission', jobId: 'J1', amount: 9000, status: st }];
ok(rows(mk(L, ck('written'))).length === 0, '1 worked out and the check written: no "Commission ready"', rows(mk(L, ck('written'))));
ok(rows(mk({ J1: { pm: 'Made Up PM', amount: 9000 } })).length === 0, '2 in the ledger with no open check: no row');
ok(rows(mk({})).length === 0, '3 not worked out yet: no made-up amount');
{ const r = rows(mk(L, ck('entered'))); ok(r.length === 1 && /\$9000\.00 to Made Up PM/.test(r[0]), '4 the check still has to be written: the ledger\'s 9,000', r); }
ok(rows(mk(['J1'], [])).length === 0, '5 the old list of paid jobs still counts as paid');
ok(alerts(mk(L, ck('entered'))).length === 1 && alerts(mk(L, ck('written'))).length === 0, '6 the alert: the same rule');
{ const w = mk({ J2: { pm: 'X', amount: 1 } }); w._gcRecordEmployeePayment('Made Up PM', 9000, 'commission', '', 'J1'); const m = JSON.parse(w.__store.gc_commission_paid); ok(m.J1 && m.J1.amount === 9000 && m.J1.paid === true && m.J2.amount === 1, '7 a commission recorded by hand is kept in the ledger', m);
  w._gcRecordEmployeePayment('Made Up PM', 500, 'salary', '', 'J3'); ok(!JSON.parse(w.__store.gc_commission_paid).J3, '8 a salary check on a job is not its commission'); }
{ const w = mk(['J9']); w._gcMarkCommissionPaid('J1'); const m = JSON.parse(w.__store.gc_commission_paid); ok(!Array.isArray(m) && m.J9 && m.J1, '9 an old list becomes the map, nothing lost', m); }
ok(!/JSON\.parse\(localStorage\.getItem\('gc_commission_paid'\)\|\|'\[\]'\)\)?\.indexOf|_paidComm\.indexOf/.test(P.L.join('\n')) && P.line("var paid=[]; try{ paid=JSON.parse(localStorage.getItem('gc_commission_paid')") < 0, '10 nothing on the page reads the map as a list any more');

/* a part / early commission, and two people's checks on one job: the real engine, the real check desk, made-up numbers */
const NM = 'Made Up PM', B2 = 'Other Made Up';
const eng = (o = {}) => { const w = world(P, { projects: [Object.assign({ id: 'J1', name: 'Made-up job', pm: NM, contract: 50000, status: 'completed', _commissionUnlocked: true }, o.job)], invoices: [{ id: 'I1', pid: 'J1', type: 'client', amt: 50000, status: o.inv || 'paid' }], users: [{ name: NM, role: 'Project Manager' }], store: Object.assign({ gc_commission_paid: '{}', gc_check_queue: '[]' }, o.store) });
  Object.assign(w, { __GC_LIVE: (k, l) => l, __GC_NE: l => l, __GC_WAIT() {}, __GC_BEAT() {}, idbGet: async () => [], idbSet: async () => {}, _gcAutoGate: () => true, _gcNextPayrollDate: () => '2027-01-08', _gcPartPaid: { forBill: () => false, voided() {} } });
  w.run(P.block('GrayCo Owner Financials')); w.run(P.block('window._gcMarkCheckWritten = function')); w.run(P.block('window._gcSweepCommissions = async function'));
  w._gcJobExpenses = async () => ({ total: o.costs === undefined ? 20000 : o.costs }); w._gcJobBilled = () => 50000; w._gcCalcCommission = () => ({ pmShare: 9000, revenue: 50000, profit: 22500, structureUsed: 'made up' });
  if (o.split) w._gcPmJobPay = () => ({ method: 'split', runnerAmt: o.split[0], bringer: B2, bringerAmt: o.split[1], billed: 50000 });
  w.led = () => JSON.parse(w.__store.gc_commission_paid); w.q = () => JSON.parse(w.__store.gc_check_queue); w.open = () => w.q().filter(c => c.status === 'entered').map(c => [c.emp, c.amount]);
  w.hand = (emp, amt) => { const c = w._gcDraftCheck({ dir: 'out', emp, jobId: 'J1', type: 'commission', amount: amt }); w._gcMarkCheckWritten(c.id); }; return w; };
const S = JSON.stringify;
{ const w = eng({ inv: 'sent' }); w.hand(NM, 2000); await w._gcSweepCommissions(false); ok(w.open().length === 0 && w.led().J1.amount === 2000, '11 2,000 paid early, the customer still owes: nothing more yet', [w.open(), w.led()]);
  w._crm.invoices[0].status = 'paid'; await w._gcSweepCommissions(false); ok(S(w.open()) === S([[NM, 7000]]), '12 collected: the rest of the 9,000 is worked out, 7,000', [w.open(), w.led()]);
  await w._gcSweepCommissions(false); ok(w.open().length === 1, '13 and only once', w.open());
  ok(w._gcCommTotal && w._gcCommTotal(w.led().J1) === 9000, '14 the job\'s profit counts the whole 9,000');
  w._gcMarkCheckWritten((w.q().find(c => c.status === 'entered') || {}).id); await w._gcSweepCommissions(false); ok(w.open().length === 0 && w.led().J1.paid === true, '15 the rest written: done', w.led()); }
{ const w = eng(); w.hand(NM, 9000); await w._gcSweepCommissions(false); ok(w.open().length === 0 && rows(w).length === 0, '16 the whole commission paid by hand: no second check, nothing on the To-Do', [w.open(), rows(w)]); }
{ const w = eng({ costs: 0 }); w.hand(NM, 2000); await w._gcSweepCommissions(false); const r = rows(w); ok(w.open().length === 0 && r.length === 1 && /2000\.00/.test(r[0]) && /rest/i.test(r[0]), '17 the rest cannot be worked out (no costs yet): the office sees it', r); }
{ const w = eng({ store: { gc_commission_paid: '["J1"]' } }); await w._gcSweepCommissions(false); ok(w.open().length === 0, '18 the old list of paid jobs: not worked out again', w.open()); }
{ const w = eng({ split: [6000, 3000] }); await w._gcSweepCommissions(false); const id = n => (w.q().find(c => c.emp === n) || {}).id; ok(rows(w).length === 2, '19 two people, two checks: both on the To-Do', rows(w));
  const st = async n => { w.projects = () => w._crm.projects; const a = P.line('function commLog(){ try { var v'), b = P.line('function myDataHtml(', a);
    w.run('window.__com=(function(){var W=window,s=function(v){return v==null?"":String(v).trim()},low=function(v){return s(v).toLowerCase()},num=function(v){return parseFloat(v)||0},lsGet=function(k){return localStorage.getItem(k)},projects=function(){return W._crm.projects};' + P.L.slice(a, b).join('\n') + ';return commissionFor})()');
    w._crm.projects[0].soldBy = B2; w._gcCommissionForJob = () => ({ pmShare: 9000 }); return (await w.__com({ name: n })).jobs[0].state; };
  w._gcMarkCheckWritten(id(B2)); ok(w.led().J1.paid !== true && await st(NM) === 'check queued' && await st(B2) === 'paid', '20 the first check written: only that person is "paid"', [w.led(), await st(NM), await st(B2)]);
  ok(rows(w).length === 1 && /6000\.00 to Made Up PM/.test(rows(w)[0]), '21 the other one is still to write', rows(w));
  w._gcMarkCheckWritten(id(NM)); ok(w.led().J1.paid === true && await st(NM) === 'paid' && rows(w).length === 0, '22 both written: the job\'s commission is paid', w.led());
  const v = eng({ inv: 'sent' }); v.hand(NM, 2000); w._crm = v._crm; w.__store.gc_commission_paid = v.__store.gc_commission_paid; w.__store.gc_check_queue = v.__store.gc_check_queue; ok(await st(NM) === 'part paid', '23 a part payment is not "paid" in My Data', await st(NM)); }
{ const w = eng({ split: [0, 3000] }); await w._gcSweepCommissions(false); const r = rows(w); ok(r.length === 1 && /3000\.00 to Other Made Up/.test(r[0]), '24 owed only to the person who brought the job in: it shows', r); }
{ const w = eng({ split: [6000, 3000] }); w.hand(B2, 1000); await w._gcSweepCommissions(false); ok(S(w.open().sort()) === S([[NM, 6000], [B2, 2000]].sort()), '25 a part paid to one of the two comes off that one only', w.open()); }
{ const w = eng(); await w._gcSweepCommissions(false); w.hand(NM, 2000); const r = rows(w); ok(w.led().J1.paid !== true && r.length === 1 && /9000\.00/.test(r[0]) && /2000\.00/.test(r[0]), '26 a part paid by hand while the 9,000 check waits: the row says so', r); }
{ const { createRequire } = await import('module'); const w = eng(); w.hand(NM, 2000); await w._gcSweepCommissions(false); w.__LC = createRequire(import.meta.url)(P.dir + '/netlify/functions/_lib/leadcheck.js'); w._gcCalcCommission = () => ({ pmShare: 6000, revenue: 50000 });
  const a = P.line('function paidLog(){'), b = P.line("/* choice 'company' | 'self'", a);
  w.run('window.__after=(function(){var W=window,LC=W.__LC,s=function(v){return v==null?"":String(v).trim()},arr=function(v){return Array.isArray(v)?v:[]},money=String,nowIso=function(){return new Date().toISOString()},logDecision=function(){},lsJ=function(k,d){return JSON.parse(localStorage.getItem(k)||"null")||d},lsPut=function(k,v){localStorage.setItem(k,JSON.stringify(v))};function checkStatus(id){var c=lsJ("gc_check_queue",[]).filter(function(x){return x.id===id})[0];return c?c.status:""}' + P.L.slice(a, b).join('\n') + ';return moneyAfter})()');
  await w.__after(w._crm.projects[0], 'self', { name: 'Made Up Admin' }); ok(S(w.open()) === S([[NM, 4000]]), '27 the lead source changes the commission to 6,000: the 2,000 already paid still comes off', [w.open(), w.led()]); }
{ const w = eng({ split: [6000, 3000] }), src = P.block('function ledgerFor(ledger, name, projects)'); w.__GC_PAY = null; try { w.run(src); } catch (e) {} const C = w._gcPmPayCheck;
  const J = { ledger: { J1: { pm: NM, amount: 7000, payDate: '2026-12-11', checkId: 'C2', hand: { 'made up pm': 2000 } } }, projects: [], users: [{ id: 'u1', name: NM, role: 'Project Manager', ownOverhead: 15, ownSplit: 40 }], profiles: [{ userId: 'u1', name: NM, payType: 'commission' }], runs: [], today: '2026-12-29' };
  const f = st2 => C.compute(Object.assign({ checkQueue: [{ id: 'C1', dir: 'out', type: 'commission', emp: NM, jobId: 'J1', amount: 2000, status: 'written' }, { id: 'C2', dir: 'out', type: 'commission', emp: NM, jobId: 'J1', amount: 7000, status: st2 }] }, J)).pms[0].sepPaid.length;
  ok(f('entered') === 0 && f('written') === 1, '28 the pay check list follows the ledger\'s own check, not another one of the same job', [f('entered'), f('written')]); }
T.end();
