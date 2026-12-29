// test_COSTKEEP2.mjs <build-dir> — patch COSTKEEP part 2 (found 12/29): the clean-up that ran every 20 s took a cost or a CUSTOMER INVOICE for a double when amount, day,
//   store and words were the same, whatever the job. Two customers with the same monthly bill, the same dump fee on two jobs. MADE-UP data, offline.
import path from 'path';
const BUILD = path.resolve(process.argv[2] || '.');
const H = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs');
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 500))); };
const ADMIN = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === 'admin'), at = new Date(Date.now() - 864e5).toISOString(), day = at.slice(0, 10);
const J = (id, name) => ({ id, name, client: name + ' Owner', status: 'active', contract: 9000, createdAt: at, updatedAt: at });
const X = (id, pid) => ({ id, pid, type: 'expense', category: 'Dump', cat: 'Dump', vendor: 'Demo Landfill', amt: 65, amount: 65, status: 'approved', date: day, desc: 'Dump fee', createdAt: at, updatedAt: at });
const I = (id, pid, num, o) => Object.assign({ id, pid, type: 'client', num, invNum: num, amt: 450, amount: 450, status: 'sent', date: day, desc: 'Monthly maintenance', createdAt: at, updatedAt: at }, o || {});
resetCloud(); cset('users', [{ id: ACCOUNTS[ADMIN].id, name: 'Tess Owner', email: ADMIN, role: 'Admin', active: true }]);
cset('projects', [J('J1', 'Demo Shop'), J('J2', 'Demo Church')]); cset('expenses', [X('E1', 'J1'), X('E2', 'J2')]);
cset('invs', [I('V1', 'J1', '7001'), I('V2', 'J2', '7002'), I('V3', 'J1', '7003', { type: 'sub', sub: 'Demo Lawn', subId: 'S1', desc: 'Mowing', amt: 80, amount: 80, invNum: 'A', num: 'A' }), I('V4', 'J2', '7004', { type: 'sub', sub: 'Demo Lawn', subId: 'S1', desc: 'Mowing', amt: 80, amount: 80, invNum: 'B', num: 'B' })]);
for (const k of ['leads', 'schedule', 'subs', 'vendors', 'gcAcctRegister']) cset(k, []); cset('gc_tombstones', {});
const A = await computer('adm', { build: BUILD }); const logs = []; A.page().on('console', m => { if (/dedup|duplicate|removed/i.test(m.text())) logs.push(m.text().slice(0, 160)); });
ok(await signIn(A, ADMIN, 60000), 'signed in'); await waitFor(A, () => (window._crm && window._crm.projects || []).length > 1, null, 120000); let away = 0; for (let i = 0; i < 100; i++) { const n = await A.ev(() => (window._crm.invoices || []).length + (window._crm.expenses || []).length); if (i > 20 && n < 6) away++; await sleep(500); } ok(away === 0, "nothing goes away for a moment either", away);
const r = await A.ev(async () => ({ e: (window._crm.expenses || []).map(x => x.id).sort().join(), i: (window._crm.invoices || []).map(x => x.id).sort().join(), idb: ((await window.idbGet('invs')) || []).map(x => x.id).sort().join() }));
ok(r.e === 'E1,E2', 'the same dump fee on two jobs: both stay', r); ok(r.i === 'V1,V2,V3,V4', 'two customers with the same monthly bill, and the same sub’s bill on two jobs: all stay', r); ok(r.idb === 'V1,V2,V3,V4', '…also in this computer’s own copy', r);
ok((cget('expenses') || []).length === 2 && (cget('invs') || []).length === 4, 'the shared lists still have them all', [(cget('expenses') || []).map(x => x.id), (cget('invs') || []).map(x => x.id)]);
if (fail) console.log(logs.slice(0, 8).join('\n'));
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
