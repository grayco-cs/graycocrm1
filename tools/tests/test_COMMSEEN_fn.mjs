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
T.end();
