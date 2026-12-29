/* RUNTYPE — pay Friday, two checks right after each other (made-up data): node tools/tests/test_RUNTYPE.mjs [build]
   The office presses "Mark paid" on the first bill and types the check number of the next one while the first is still being saved. The number stays in its box
   when the list is drawn again, and it is on the bill, in the check list, after a reload and on the owner's computer. */
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), build = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const H = await import(pathToFileURL(path.join(build, 'tools/tests/lib/wN/harness_demo.mjs')).href), OFFICE = 'office@example.com';
let n = 0, bad = 0; const ok = (t, c, i) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + t + (c || i === undefined ? '' : '   ' + JSON.stringify(i).slice(0, 900))); };
const U = '2026-12-20T10:00:00.000Z'; H.resetCloud(); H.ACCOUNTS[OFFICE].role = 'staff';
H.cset('users', [{ id: 'u2', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true }]);
H.cset('projects', [{ id: 'C1', name: 'Sample Kitchen', client: 'Pat Sample', status: 'active', companyId: 'construction', contract: 20000, contractSigned: true, autoPO: 'C1', created: '2026-10-05', updatedAt: U, pm: 'Demo PM' }]);
H.cset('subs', ['Sample Tile LLC', 'Sample Paint LLC', 'Sample Drywall LLC'].map((x, i) => ({ id: 'S' + i, name: x, company: x, trade: 'Tile', isSub: true, coi: true, insExp: '2027-12-01', w9: true })));
const day = k => new Date(Date.now() - k * 864e5).toISOString().slice(0, 10);
const I = (id, sub, amt) => ({ id, type: 'sub', companyId: 'construction', pid: 'C1', sub, invNum: id, amt, date: day(9), recvDate: day(9), desc: 'Work ' + id, status: 'approved', approved: true, updatedAt: U, savedAt: U });
H.cset('invs', [I('T1', 'Sample Tile LLC', 500), I('T2', 'Sample Paint LLC', 800), I('T3', 'Sample Drywall LLC', 900)]); for (const k of ['vendors', 'customers', 'expenses', 'cos', 'changeOrders', 'gcAcctRegister', 'projectPayments', 'leads', 'estimates']) H.cset(k, []); H.cset('gc_tombstones', {});
const F = { timeout: 8000 }, a = await H.computer('office', { build, viewport: { width: 1366, height: 768 } }), P = a.page(), ready = () => H.waitFor(a, () => (window._crm && window._crm.invoices || []).length >= 3 && window._gcPartPaid && window._gcPartPaid.pay && window._gcOpenPayrollTab && window.GCOneSrc, null, 90000);
await H.signIn(a, OFFICE, 9000); await ready(); await H.sleep(5000); const btn = id => '[data-sr="paid"][data-id="' + id + '"]', has = (id, ms) => H.waitFor(a, q => !!document.querySelector(q), btn(id), ms);
await a.ev(() => window._gcOpenPayrollTab('subrun')); if (!await has('T1', 6000)) for (const v of await a.ev(() => [...document.querySelectorAll('#_srDate option')].map(o => o.value))) { await P.selectOption('#_srDate', v, F); if (await has('T1', 3000)) break; }
await H.sleep(2500);
const t = Date.now(); await P.fill('[data-srref="T1"]', '7001', F); await P.click(btn('T1'), F); await P.selectOption('[data-srvia="T3"]', 'ach', F); await P.fill('[data-srref="T3"]', 'A-9', F); await P.click('[data-srref="T2"]', F); await P.keyboard.type('70'); const typed = Date.now() - t;
await H.waitFor(a, () => !document.querySelector('[data-sr-line="T1"]'), null, 15000); console.log('  typed ' + typed + ' ms after the click, list drawn again after ' + (Date.now() - t) + ' ms'); await P.keyboard.type('02');
const box = await a.ev(() => ['T2', 'T3'].map(i => [document.querySelector('[data-srref="' + i + '"]').value, document.querySelector('[data-srvia="' + i + '"]').value]));
ok('what was typed for the next bills is still in their lines', JSON.stringify(box) === '[["7002","check"],["A-9","ach"]]', box);
await P.click(btn('T2'), F); await H.waitFor(a, () => !document.querySelector('[data-sr-line="T2"]'), null, 15000); await P.click(btn('T3'), F); await H.waitFor(a, () => !document.querySelector('[data-sr-line="T3"]'), null, 15000); await H.sleep(3000);
const see = () => a.ev(() => ['T1', 'T2', 'T3'].map(i => { const x = window._crm.invoices.find(x => x.id === i), p = (x.payments || []).slice(-1)[0] || {}; return [x.status, x.checkNo || '', p.checkNo || p.ref || '', p.method]; }));
const want = JSON.stringify([['paid', '7001', '7001', 'check'], ['paid', '7002', '7002', 'check'], ['paid', '', 'A-9', 'ach']]); let g = await see(); ok('each bill has its own number', JSON.stringify(g) === want, g);
const q = await a.ev(() => JSON.parse(localStorage.getItem('gc_check_queue') || '[]').filter(k => k.status === 'written').map(k => k.checkNo).sort()); ok('the check list has 7001 and 7002', JSON.stringify(q) === '["7001","7002"]', q);
await H.sleep(4000); await P.reload(); await ready(); await H.sleep(3000); g = await see(); ok('the same after a reload', JSON.stringify(g) === want, g); const c = (H.cget('invs') || []).map(x => x.status + ' ' + ((x.payments || []).slice(-1)[0] || {}).ref).sort(); ok('and in the shared copy', JSON.stringify(c) === '["paid 7001","paid 7002","paid A-9"]', c);
ok('no page errors', !a.errs.length, a.errs); console.log('RUNTYPE ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
