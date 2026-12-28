/* TAKEOFF — the wrong bill was marked paid in the Sub check run (made-up data): node tools/tests/test_TAKEOFF.mjs [build]
   1 paid by ACH: Payment details takes the payment off (a reason is asked), the bill is open again on both computers and after a reload
   2 paid by check: the same button also marks the check void, and the bill can be paid again. */
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), build = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const H = await import(pathToFileURL(path.join(build, 'tools/tests/lib/wN/harness_demo.mjs')).href), OFFICE = 'office@example.com', OWNER = 'demo_29@example.com';
let n = 0, bad = 0; const ok = (t, c, i) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + t + (c || i === undefined ? '' : '   ' + JSON.stringify(i).slice(0, 900))); };
const U = '2026-12-20T10:00:00.000Z'; H.resetCloud(); H.ACCOUNTS[OFFICE].role = 'staff';
H.cset('users', [{ id: 'u1', name: 'Owner Demo', email: OWNER, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true }]);
H.cset('projects', [{ id: 'C1', name: 'Sample Kitchen', client: 'Pat Sample', status: 'active', companyId: 'construction', contract: 20000, contractSigned: true, autoPO: 'C1', created: '2026-10-05', updatedAt: U, pm: 'Demo PM' }]);
H.cset('subs', [{ id: 'S1', name: 'Sample Tile LLC', company: 'Sample Tile LLC', trade: 'Tile', isSub: true, coi: true, insExp: '2027-12-01', w9: true }]);
const day = k => { const d = new Date(Date.now() - k * 864e5); return d.toISOString().slice(0, 10); };
const I = (id, amt) => ({ id, type: 'sub', companyId: 'construction', pid: 'C1', sub: 'Sample Tile LLC', invNum: id, amt, date: day(9), recvDate: day(9), desc: 'Tile ' + id, status: 'approved', approved: true, updatedAt: U, savedAt: U });
H.cset('invs', [I('T1', 500), I('T2', 800)]); for (const k of ['vendors', 'customers', 'expenses', 'cos', 'changeOrders', 'gcAcctRegister', 'projectPayments', 'leads', 'estimates']) H.cset(k, []); H.cset('gc_tombstones', {});
const F = { timeout: 8000 }, ready = c => H.waitFor(c, () => (window._crm && window._crm.invoices || []).length >= 2 && window._gcPayDetail && window._gcPartPaid && window._gcPartPaid.pay && window._gcOpenPayrollTab && window.GCOneSrc, null, 90000);
const up = async (name, mail) => { const c = await H.computer(name, { build, viewport: { width: 1366, height: 768 } }); await H.signIn(c, mail, 9000); await ready(c); return c; };
const a = await up('office', OFFICE), P = a.page(), bill = (c, id) => c.ev(id => { const x = window._crm.invoices.find(x => x.id === id), p = window._gcPartPaid(x); return { st: x.status, left: p.left, pays: (x.payments || []).length, off: (x.voidedPayments || []).length, no: x.checkNo || '' }; }, id);
await H.sleep(4000);
const run = async (id, via, ref) => { await a.ev(() => { document.querySelectorAll('#gc-pd').forEach(e => e.remove()); window._gcOpenPayrollTab('subrun'); }); const on = await H.waitFor(a, id => !!document.querySelector('[data-sr="paid"][data-id="' + id + '"]'), id, 5000);
  if (!on) for (const v of await a.ev(() => [...document.querySelectorAll('#_srDate option')].map(o => o.value))) { await P.selectOption('#_srDate', v, F); if (await H.waitFor(a, id => !!document.querySelector('[data-sr="paid"][data-id="' + id + '"]'), id, 4000)) break; }
  await P.selectOption('[data-srvia="' + id + '"]', via, F); await P.fill('[data-srref="' + id + '"]', ref, F); await P.click('[data-sr="paid"][data-id="' + id + '"]', F); await H.waitFor(a, id => window._gcPartPaid(window._crm.invoices.find(x => x.id === id)).done, id, 15000); await H.sleep(2500); };
const off = async (id, why) => { await a.ev(id => window._gcPayDetail.open(id), id); await H.sleep(800); const b = P.locator('#gc-pd [data-pd="takeoff"]'); if (!await b.count()) return (await a.ev(() => document.getElementById('gc-pd').innerText)).slice(-200); await b.click(F); await P.click('#gc-bill-ask [data-ask-ok]', F); const m = await a.ev(() => (document.querySelector('#gc-bill-ask [data-ask-msg]') || {}).textContent || ''); await P.fill('#gc-bill-ask input', why, F); await P.click('#gc-bill-ask [data-ask-ok]', F); await H.sleep(2500); return m; };
await run('T1', 'ach', 'A-77'); const t1 = await bill(a, 'T1'); ok('the wrong bill is marked paid by ACH', t1.st === 'paid' && t1.left === 0, t1);
const m = await off('T1', 'wrong bill'); ok('Payment details takes it off, and asks why first', /say why/i.test(m), m);
const o1 = await bill(a, 'T1'); ok('the bill is open again with 500 left, the payment kept as taken off', o1.st === 'approved' && o1.left === 500 && o1.pays === 0 && o1.off === 1, o1);
await run('T2', 'check', '5010'); const m2 = await off('T2', 'wrong bill too'); const o2 = await bill(a, 'T2'), q = await a.ev(() => JSON.parse(localStorage.getItem('gc_check_queue') || '[]').filter(k => k.checkNo === '5010').map(k => [k.status, k.voidNote]));
ok('a payment by check: the bill is open again and check 5010 is void with the reason', o2.st === 'approved' && o2.left === 800 && q.length === 1 && q[0][0] === 'voided' && /wrong bill too/.test(q[0][1]), [m2, o2, q]);
await run('T2', 'check', '5011'); const o3 = await bill(a, 'T2'); ok('and it can be paid again', o3.st === 'paid' && o3.no === '5011' && o3.pays === 1, o3);
await H.sleep(5000); await P.reload(); await ready(a); await H.sleep(3000); const r1 = await bill(a, 'T1'), r2 = await bill(a, 'T2'); ok('the same after a reload', r1.st === 'approved' && r1.left === 500 && r2.st === 'paid' && r2.no === '5011', [r1, r2]);
const b = await up('owner', OWNER); await H.sleep(3000); const w1 = await bill(b, 'T1'), w2 = await bill(b, 'T2'); ok('the owner sees the same', w1.st === 'approved' && w1.left === 500 && w1.pays === 0 && w2.st === 'paid' && w2.no === '5011', [w1, w2]);
ok('no page errors', !a.errs.length && !b.errs.length, [a.errs, b.errs]); console.log('TAKEOFF ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
