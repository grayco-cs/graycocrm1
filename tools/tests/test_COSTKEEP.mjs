// test_COSTKEEP.mjs <build-dir> — patch COSTKEEP (found 12/29): two purchases on one job with the same amount and the same words ("Lumber", 321.50) from two stores.
//   The clean-up that runs 6.5 s after opening took the second one off the screen and out of the job's cost. MADE-UP data, offline. Env GC_HARNESS = harness file.
import path from 'path';
const BUILD = path.resolve(process.argv[2] || '.');
const H = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs');
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 500))); };
const ADMIN = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === 'admin'), at = new Date(Date.now() - 864e5).toISOString(), day = at.slice(0, 10);
const X = (id, vendor, o) => Object.assign({ id, pid: 'J1', type: 'expense', category: 'Materials', cat: 'Materials', vendor, amt: 321.5, amount: 321.5, status: 'approved', date: day, desc: 'Lumber', createdAt: at, updatedAt: at }, o || {});
resetCloud(); cset('users', [{ id: ACCOUNTS[ADMIN].id, name: 'Tess Owner', email: ADMIN, role: 'Admin', active: true }]);
cset('projects', [{ id: 'J1', name: 'Demo Kitchen', status: 'active', contract: 9000, createdAt: at, updatedAt: at }]);
cset('expenses', [X('A1', 'Demo Lumber Supply'), X('A2', 'Demo Hardware'), X('A3', 'Demo Tile Shop', { desc: 'Tile', amt: 100, amount: 100 }), X('A4', 'Demo Paint', { desc: 'Paint', amt: 50, amount: 50 })]);
for (const k of ['leads', 'schedule', 'invs', 'invoices', 'subs', 'vendors', 'gcAcctRegister']) cset(k, []); cset('gc_tombstones', {});
/* this computer was cleaned up before the repair: A3 is on its removed list, nobody deleted it. A4 was deleted by a person here. */
const A = await computer('adm', { build: BUILD, init: [() => { try { if (!localStorage.getItem('__ck')) { localStorage.setItem('__ck', '1'); localStorage.setItem('gc_deleted_expenses', JSON.stringify(['A3', 'A4'])); localStorage.setItem('gc_tombstones', JSON.stringify({ 'expenses:A4': Date.now() })); } } catch (e) {} }] });
ok(await signIn(A, ADMIN, 60000), 'signed in'); await waitFor(A, () => (window._crm && window._crm.expenses || []).length > 1 && !!window._gcTombstone, null, 120000);
ok(await A.ev(() => window._gcIsTombstoned('expenses', 'A4') && !window._gcIsTombstoned('expenses', 'A3')), 'the made-up start is as meant (A4 deleted by a person, A3 not)');
let gone = 0, seen = 0; for (const t0 = Date.now(); Date.now() - t0 < 45000;) { const l = await A.ev(() => (window._crm.expenses || []).map(x => x.id)); if (l.includes('A2')) seen++; else if (seen) gone++; await sleep(500); }
ok(seen > 0 && gone === 0, 'the second purchase never leaves the screen', { seen, gone });
const r = await A.ev(async () => { await window.gcDedupeExpenses(); return { dead: JSON.parse(localStorage.getItem('gc_deleted_expenses') || '[]'), ids: (window._crm.expenses || []).map(x => x.id), cost: null }; }); await sleep(16000);
r.cost = await A.ev(() => window._gcJobCost('J1').total);
ok(!r.dead.includes('A2') && r.ids.includes('A1') && r.ids.includes('A2'), 'also when the clean-up is called by hand', r);
ok(!r.dead.includes('A3') && r.dead.includes('A4'), 'the one it took off before the repair counts again; the one a person deleted stays deleted', r.dead);
ok(Math.abs(r.cost - 743) < 0.01, 'the job counts both purchases and the one that came back, not the deleted one', r.cost);
ok((cget('expenses') || []).filter(x => /^A[123]$/.test(x.id) && !x.deleted).length === 3, 'the shared list still has them');
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
