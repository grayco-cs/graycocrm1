// test_CHKNEXT_fn.mjs <build-dir> — two people approve payroll on two computers: no check number is given out twice. Made-up data.
import { page, world, tally } from './lib/cutpage.mjs';
const P = page(process.argv[2]), T = tally(), ok = T.ok;
const RULE = () => P.line('window._gcCheckCounter=') > 0 ? P.cut('window._gcCheckCounter=', '};') : '';
const merge = P.L.slice(P.L.findIndex(x => x.startsWith('var PULL_SKIP = { navOrders:1')), P.L.findIndex(x => x.startsWith('/* before each push: the localStorage-backed lists'))).join('\n');
const setSrc = P.L.slice(P.line('nextCheckNo: 1001,') - 8, P.line('window._gcPayrollSettings = settings;') + 1).join('\n').replace(/^[\s\S]*?(?=[^\n]*taxYear: 2026)/, 'var SET_DEFAULT={');
/* the lines of each approval that hand out the numbers */
const a1 = P.L.slice(P.line('  var set=await P.settings();'), P.line('await P.saveSettings(set);') + 1).join('\n');
const from2 = P.line('/* check numbers, from the same counter the payroll screen uses */'), a2 = P.L.slice(from2 + 1, P.line('  live.forEach(function(L){ L.status=', from2)).join('\n');
const computer = db => { const w = world(P); w.idb = db; w.get = async k => (db[k] === undefined ? null : JSON.parse(JSON.stringify(db[k]))); w.put = async (k, v) => { db[k] = JSON.parse(JSON.stringify(v)); }; w.idbGet = w.get; w.idbSet = w.put;
  if (RULE()) w.run(RULE()); w.run('var K_SET="payrollSettings";' + setSrc + '; var P={settings:settings, saveSettings:saveSettings}; window.__P=P;(function(){' + merge + '})();'); 
  w.approve = async (which, runs, live) => { w.__x = { runs, live }; await w.run('(async function(){ var all=window.__x.runs, runs=all, live=window.__x.live, n2=function(v){ return parseFloat(v)||0; };' + (which === 1 ? a1 : a2) + '})()'); return live.map(l => l.checkNo).join(); };
  w.pull = async inc => { db.payrollSettings = await w._gcPullMerge('payrollSettings', inc, db.payrollSettings === undefined ? null : db.payrollSettings); }; return w; };
const lines = n => Array.from({ length: n }, () => ({})), run = (id, l) => ({ id, status: 'approved', approvedAt: '2026-12-29T15:00:00Z', lines: l });
for (const which of [1, 2]) {
  const dbA = { payrollSettings: { nextCheckNo: 1001 } }, dbB = { payrollSettings: { nextCheckNo: 1001 } }, A = computer(dbA), B = computer(dbB); await B.run('__P.settings()');   /* B's page is open since the morning */
  const L1 = lines(3), g1 = await A.approve(which, [], L1), r1 = run('R1', L1); await B.pull(dbA.payrollSettings);
  const g2 = await B.approve(which, [r1], lines(2)); ok(g1 === '1001,1002,1003' && g2 === '1004,1005', which + 'a ' + (which === 1 ? 'the payroll screen' : 'Approvals') + ': the second computer goes on at 1004', [g1, g2]);
  ok(dbB.payrollSettings.nextCheckNo === 1006, which + 'b its counter is 1006', dbB.payrollSettings.nextCheckNo);
  const C = computer({ payrollSettings: { nextCheckNo: 1001 } }); ok(await C.approve(which, [r1], lines(1)) === '1004', which + 'c the counter has not arrived but the run has: 1004'); }
{ const B = computer({}); const m = B._gcMergeValue('payrollSettings', { nextCheckNo: 1004, sutaRate: 0.03 }, { nextCheckNo: 1011, sutaRate: 0.04 }); ok(m.nextCheckNo === 1011 && m.sutaRate === 0.03, '3 merging keeps the larger counter, in the cloud too', m); }
{ const db = { payrollSettings: { nextCheckNo: 10010 } }, A = computer(db); await A.run('(async function(){ var s=await __P.settings(); await __P.saveSettings(Object.assign({}, s, { nextCheckNo: 2001, nextCheckSetAt: "2026-12-30T10:00:00Z" })); })()');
  await A.pull({ nextCheckNo: 10010 }); ok(db.payrollSettings.nextCheckNo === 2001, '4 a number typed in Settings (a new check book) stays, also when it is lower', db.payrollSettings.nextCheckNo);
  ok(await A.approve(1, [run('R1', [{ checkNo: '10009' }])], lines(1)) === '2001', '5 and the next check uses it'); }
ok(/nextCheckSetAt/.test(P.cut("body.querySelector('#_setSave').onclick=async function(){", '  };')), '6 the Settings button stamps a typed number');
{ const A = computer({ payrollSettings: { nextCheckNo: 1001 } }); ok(await A.approve(2, [run('R1', [{ checkNo: '993311228844' }, { checkNo: 'ACH 5' }])], lines(1)) === '1001', '7 a bank reference is not a check number'); }
/* past payroll typed from old paystubs: approvedAt is the day it was typed, the numbers are from an old check book */
for (const [nm, mk] of [['from paystubs', { source: 'paystub-entry', noBooks: true, enteredManually: true }], ['entered by hand', { enteredManually: true }], ['not booked', { noBooks: true }]]) {
  const old = Object.assign(run('PS1', [{ checkNo: '20415' }]), mk);
  const A = computer({ payrollSettings: { nextCheckNo: 1001 } }); ok(await A.approve(1, [old, run('R1', [{ checkNo: '1001' }])], lines(1)) === '1002', '8 past payroll ' + nm + ' does not move the counter');
  const B = computer({ payrollSettings: { nextCheckNo: 2001, nextCheckSetAt: '2026-12-01T10:00:00Z' } }); ok(await B.approve(2, [old], lines(1)) === '2001', '9 ' + nm + ': also after a number typed earlier'); }
{ const A = computer({ payrollSettings: { nextCheckNo: 1001 } }); ok(await A.approve(2, [run('R1', [{ checkNo: '20415', source: 'paystub-entry' }, { checkNo: '1004' }])], lines(1)) === '1005', '10 a paystub line inside another run does not count either'); }
T.end();
