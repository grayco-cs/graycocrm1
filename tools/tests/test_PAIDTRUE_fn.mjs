// test_PAIDTRUE_fn.mjs <build-dir> — a job is not completed on unpaid money, and a voided invoice neither gets "paid" nor holds a paid job. Made-up data.
import { page, world, tally } from './lib/cutpage.mjs';
const P = page(process.argv[2]), T = tally(), ok = T.ok;
const JOB = { id: 'J1', name: 'Made-up job', contract: 50000, pct: 100, status: 'active', _costsVerified: true, _costsOwnerReviewed: true };
const I = (id, amt, status, more) => Object.assign({ id, pid: 'J1', type: 'client', amt, status, date: '2026-11-0' + id.slice(1) }, more);
const mk = (invoices, o = {}) => { const w = world(P, Object.assign({ projects: [Object.assign({}, JOB, o.job)], invoices, users: [{ name: 'Made Up Admin', role: 'Admin' }] }, o)); w._gcAutoGate = () => true;
  w.run(P.block('GrayCo Owner Financials')); w.run(P.block('GrayCo Job-Complete Chain')); w.run(P.block('GrayCo Record a Check')); w.run(P.block('window._gcMarkCheckWritten = function')); return w; };
const inv = (w, id) => w._crm.invoices.find(x => x.id === id), job = w => w._crm.projects[0];

console.log('1 Mark job complete with the last invoice unpaid');
{ const w = mk([I('I1', 40000, 'paid'), I('I2', 10000, 'sent'), I('I3', 10000, 'void')]); w._gcMarkJobCompleted('J1', false); w.later();
  ok(w.__says.some(x => /final payment is not in/.test(x)), '1a it says the final payment is not in');
  ok(job(w).status === 'active' && !job(w)._finalPaymentRecorded, '1b the job stays active', job(w));
  ok(inv(w, 'I2').status === 'sent' && inv(w, 'I3').status === 'void', '1c the unpaid and the voided invoice are left alone', w._crm.invoices); }
{ const w = mk([I('I1', 50000, 'partial', { payments: [{ id: 'p', amount: 20000 }], amountPaid: 20000 })]); w._gcMarkJobCompleted('J1', false); ok(inv(w, 'I1').status === 'partial' && job(w).status === 'active', '1d 20,000 of 50,000 received: not paid, not complete', inv(w, 'I1')); }

console.log('2 paid in full, with an old voided / archived / draft invoice');
for (const [nm, x] of [['void', I('I3', 50000, 'void')], ['void + archived', I('I3', 50000, 'void', { archived: true })], ['archived', I('I3', 50000, 'sent', { archived: true })], ['cancelled', I('I3', 50000, 'cancelled')], ['draft', I('I3', 50000, 'draft')]]) {
  const w = mk([I('I1', 50000, 'paid'), x]); w._gcRunJobCompleteChain(); ok(/J1/.test(w.__store.gc_job_complete_chain || ''), '2 ' + nm + ': the completion steps run');
  const v = mk([I('I1', 50000, 'paid'), x]); v._gcMarkJobCompleted('J1', false); ok(job(v).status === 'completed' && inv(v, 'I3').status === x.status && !inv(v, 'I3').paidDate, '2 ' + nm + ': the button completes the job and leaves that invoice', [job(v).status, inv(v, 'I3')]); }
{ const w = mk([I('I1', 30000, 'paid')], { job: { contract: 0 } }); w._gcMarkJobCompleted('J1', false); ok(job(w).status === 'completed', '2 no contract amount, everything billed is paid: completes as before', w.__says); }
{ const w = mk([I('I1', 50000, 'paid'), I('I2', 5000, 'sent')], { job: { _finalPaymentRecorded: true } }); w._gcMarkJobCompleted('J1', false); ok(job(w).status === 'active' && inv(w, 'I2').status === 'sent', '2 an old "final payment" mark does not hide an invoice still open'); }

console.log('3 Record a check with FINAL ticked');
{ const w = mk([I('I1', 40000, 'paid'), I('I2', 10000, 'sent'), I('I3', 10000, 'void')]); w._gcMarkJobPaid('J1', true); w.later();
  ok(inv(w, 'I2').status === 'sent' && inv(w, 'I3').status === 'void' && job(w).status === 'active', '3a FINAL ticked, 10,000 still owed: nothing becomes paid, the job stays open', w._crm.invoices);
  ok(w.__says.some(x => /still/.test(x)), '3b and it says so', w.__says); }
{ const w = mk([I('I1', 40000, 'paid'), I('I2', 10000, 'paid')]); w._gcMarkJobPaid('J1', true); ok(job(w).status === 'completed' && job(w)._finalPaymentRecorded === true, '3c everything paid: FINAL completes the job as before'); }
{ const w = mk([I('I1', 40000, 'sent'), I('I2', 10000, 'sent')]); w.__store.gc_check_queue = JSON.stringify([{ id: 'C1', dir: 'in', jobId: 'J1', amount: 15000, status: 'entered' }]); w._gcPartPaid = { forBill: () => false }; w._gcMarkCheckWritten('C1');
  ok(P.OneSrc.inv.got(inv(w, 'I1')) === 15000 && inv(w, 'I1').status === 'partial' && inv(w, 'I2').status === 'sent', '3d a 15,000 check from the customer puts 15,000 on the oldest invoice, not "paid" on all', w._crm.invoices); }
{ const w = mk([I('I1', 0, 'sent'), I('I2', -500, 'sent')]); w._gcMarkJobPaid('J1'); ok(inv(w, 'I1').status === 'paid' && inv(w, 'I2').status === 'sent', '3e nothing owed on it = paid; an unused credit stays'); }

console.log('4 commission');
{ const src = P.L.slice(P.line('function jobCommission(job'), P.line('// Record a check / payment to an employee')).join('\n');
  const go = l => { const w = mk(l); w._gcJobBilled = () => 50000; w._gcJobSpent = () => 0; w._gcResolvePayStructure = () => ({ overhead: 15, split: 40 }); return w.run('(function(){' + src + '; return jobCommission(window._crm.projects[0], null, window._crm.invoices, []); })()').ready; };
  ok(go([I('I1', 50000, 'paid'), I('I3', 50000, 'void')]) === true && go([I('I1', 40000, 'paid'), I('I2', 10000, 'sent')]) === false, '4a one voided invoice does not hold the commission; an unpaid one does'); 
  ok(!/clientInvs=invoices\.filter/.test(P.cut('function jobPay(job){', '    }')), '4b the My pay screen uses the same rule'); }
{ const { createRequire } = await import('module'); const srv = createRequire(import.meta.url)(P.dir + '/netlify/functions/_lib/payreview-srv.js'); const f = srv.structureJobs;
  if (f) { const r = f({ name: 'Made Up PM' }, {}, { projects: [{ id: 'J1', pm: 'Made Up PM', contract: 50000 }], invs: [I('I1', 50000, 'paid'), I('I3', 50000, 'void')], expenses: [] }, {}); ok(r[0].allPaid === true && r[0].revenue === 50000, '4c the payroll draft on the server: a voided invoice does not count', r[0]); } else ok(false, '4c structureJobs is not exported'); }
console.log('5 FINAL ticked while an invoice is open is remembered');
{ const go = (l, contract = 60000) => { const w = mk(l, { job: { contract } }); w._gcMarkJobPaid('J1', true); w.later(); return w; }, pay = (w, id, st = 'paid') => { w._crm.invoices = w._crm.invoices.map(x => x.id === id ? Object.assign({}, x, { status: st }) : x); };
  const two = () => [I('I1', 40000, 'paid'), I('I2', 10000, 'sent')];
  { const w = go(two()); w._gcRunJobCompleteChain(); ok(job(w).status === 'active' && !job(w)._finalPaymentRecorded, '5a still owed: the job stays open', job(w)); pay(w, 'I2'); w._gcRunJobCompleteChain(); ok(job(w).status === 'completed' && job(w)._finalPaymentRecorded === true && !job(w)._finalTicked, '5b then it is paid (billed less than the contract): the job completes by itself', job(w)); }
  { const w = go(two()); pay(w, 'I2', 'void'); w._gcRunJobCompleteChain(); ok(job(w).status === 'completed', '5c the open one is voided: completes too', job(w)); }
  { const w = go(two()); pay(w, 'I2'); w._crm.invoices.push(I('I4', 5000, 'draft')); w._gcRunJobCompleteChain(); ok(job(w).status === 'active', '5d a draft invoice is still to go out: not by itself', job(w)); }
  { const w = go(two()); w._crm.invoices = w._crm.invoices.filter(x => x.id !== 'I2'); w._gcRunJobCompleteChain(); ok(job(w).status === 'active', '5e a computer that has not loaded the open invoice does not complete the job', job(w)); }
  { const w = go(two()); w._crm.projects[0].status = 'cancelled'; pay(w, 'I2'); w._gcRunJobCompleteChain(); ok(job(w).status === 'cancelled', '5f a cancelled job is left alone', job(w)); }
  { const w = mk(two(), { job: { contract: 60000 } }); w._gcMarkJobPaid('J1', false); w.later(); pay(w, 'I2'); w._gcRunJobCompleteChain(); ok(job(w).status === 'active', '5g FINAL not ticked: nothing completes', job(w)); } }
T.end();
