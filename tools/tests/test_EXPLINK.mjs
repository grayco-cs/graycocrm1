// test_EXPLINK.mjs <build-dir> — the office fixes a phone receipt in 📊 Accounting (found 12/23): change the amount of one, delete another. Before: the
// job, the P&L and the Dashboard kept the old amounts and the deleted one came back (the Accounting copy has its own id). Made-up data only.
import path from 'path'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const R = []; const ok = (c, n, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
const mail = r => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === r), OFFICE = mail('office'), ADMIN = mail('admin'), ago = h => new Date(Date.now() - h * 3600e3).toISOString(), D = ago(24).slice(0, 10);
H.resetCloud(); H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true }]);
['customers', 'leads', 'vendors', 'invs'].forEach(k => H.cset(k, []));
H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen', autoPO: 'T2001', status: 'active', type: 'Residential', createdAt: ago(300), updatedAt: ago(5) }]);
H.cset('expenses', [['E1', 'Tile', 40], ['E2', 'Grout', 25], ['E3', 'Paint', 60]].map(([id, desc, amt]) => ({ id, pid: 'P1', type: 'purchase', cat: 'Materials', desc, amt, date: D, vendor: 'Demo Supply', status: 'approved', by: 'Demo PM', updatedAt: ago(20) })));
/* as Accounting's own sweep posts them: a new id, and srcInvId = EXPENSE_<the expense's id> */
H.cset('gcAcctRegister', [['E1', 'Tile', 40], ['E2', 'Grout', 25], ['E3', 'Paint', 60]].map(([id, desc, amount]) => ({ _id: 'EXPreg' + id, id: 'EXPreg' + id, srcInvId: 'EXPENSE_' + id, pid: 'P1', projName: 'Demo Kitchen', desc, amount, date: D, payee: 'Demo Supply', category: 'Materials', type: 'purchase', direction: 'out', source: 'expense', enteredBy: 'Demo PM', receiptRef: 'sb:crm-files/demo.jpg', updatedAt: ago(19) })));
const comp = async (n, e) => { const c = await H.computer(n, { build: BUILD, viewport: { width: 1440, height: 900 }, init: [() => { window.confirm = () => true; }] }); await H.signIn(c, e, 60000); await H.waitFor(c, () => !!(window.gcExpCenter && window._crm && (window._crm.expenses || []).length === 3), null, 60000); await H.sleep(5000); return c; };
const c = await comp('Off', OFFICE), cloud = () => (H.cget('expenses') || []).filter(x => x && !x.deleted).map(x => x.id + ':' + x.amt).sort().join();
const openRow = async d => { await c.ev(async () => { await window.gcExpCenter.open(); }); await H.sleep(1200); await c.ev(() => window.gcExpCenter.tab('register')); await H.sleep(1200);
  const n = await c.ev(d => { const e = [...document.querySelectorAll('[onclick*="gcExpCenter.editExpense"]')].filter(e => new RegExp(d).test((e.closest('tr') || e).innerText)); if (e[0]) e[0].click(); return e.length; }, d); await H.sleep(1000); return n; };
const until = async f => { const t = Date.now(); while (Date.now() - t < 25000 && !f()) await H.sleep(500); return f(); };
try {
  ok(await openRow('Tile') === 1, 'the phone receipt is in Accounting, once');
  await c.ev(() => { const e = document.getElementById('gc-exc-f-amt') || [...document.querySelectorAll('input[type=number]')].find(x => x.offsetParent && +x.value === 40); e.value = '44'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await c.ev(() => { const b = document.querySelector('button[onclick*="gcExpCenter.saveExpense"]'); b.click(); });
  ok(await until(() => /E1:44/.test(cloud())), 'a corrected amount reaches the job’s own expense, on every computer', cloud());
  await until(() => (H.cget('gcAcctRegister') || []).some(r => /Tile/.test(r.desc) && +r.amount === 44));
  ok((r => r && r.srcInvId === 'EXPENSE_E1' && r.receiptRef && r.enteredBy === 'Demo PM' && +r.amount === 44)((H.cget('gcAcctRegister') || []).find(r => /Tile/.test(r.desc))), 'the Accounting row keeps its receipt, who entered it and its link', (H.cget('gcAcctRegister') || []).find(r => /Tile/.test(r.desc)));
  await openRow('Grout'); await c.ev(() => document.querySelector('button[onclick="gcExpCenter.deleteExpense()"]').click()); await H.sleep(900);
  await c.ev(() => { const b = [...document.querySelectorAll('#gc-sheet button')].find(b => b.textContent.trim() === 'Delete'); if (b) b.click(); });
  ok(await until(() => !/E2/.test(cloud())), 'a deleted one leaves the job’s expenses too', cloud());
  ok(cloud() === 'E1:44,E3:60', 'the others are untouched', cloud());
  await c.page().reload({ waitUntil: 'domcontentloaded' }); await H.waitFor(c, () => !!(window.gcExpCenter && window._crm && (window._crm.expenses || []).length), null, 60000); await H.sleep(7000);
  ok(await openRow('Grout') === 0 && await openRow('Tile') === 1, 'after a reload it does not come back, and nothing doubled');
  ok(cloud() === 'E1:44,E3:60', 'the shared list is still right', cloud()); ok(!c.errs.length, 'no page errors', c.errs);
} catch (e) { ok(false, 'threw ' + (e && e.stack || e)); }
await c.close().catch(() => {}); const f = R.filter(x => !x).length; console.log(`EXPLINK ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0);
