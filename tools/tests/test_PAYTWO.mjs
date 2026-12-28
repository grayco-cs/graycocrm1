/* PAYTWO — two people record a customer's check on the same invoice in the same second (12/29, made-up data): node tools/tests/test_PAYTWO.mjs [build]
   The first check closes the invoice, the second is another check. Both windows say "Recorded", so both must stay on the invoice (it then shows as paid too much),
   on both computers and in the shared copy: a payment never disappears. */
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), build = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const H = await import(pathToFileURL(path.join(build, 'tools/tests/lib/wN/harness_demo.mjs')).href), OFFICE = 'office@example.com', OWNER = 'demo_29@example.com';
let n = 0, bad = 0; const ok = (t, c, i) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + t + (c || i === undefined ? '' : '   ' + JSON.stringify(i).slice(0, 900))); };
const U = '2026-12-20T10:00:00.000Z'; H.resetCloud(); H.ACCOUNTS[OFFICE].role = 'staff';
H.cset('users', [{ id: 'u1', name: 'Owner Demo', email: OWNER, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true }]);
H.cset('projects', [{ id: 'C1', name: 'Sample Roof', client: 'Lee Sample', status: 'active', companyId: 'construction', contract: 20000, contractSigned: true, autoPO: 'C1', created: '2026-10-05', updatedAt: U, pm: 'Demo PM' }]);
const I = (id, desc, rows) => ({ id, type: 'client', pid: 'C1', client: 'Lee Sample', companyId: 'construction', invNum: id, amt: 5000, date: '2026-12-10', dueDate: '2027-01-09', status: rows ? 'partial' : 'sent', desc, updatedAt: U, savedAt: U, ...(rows ? { payments: [{ id: 'PMT0_' + id, amount: 2000, date: '2026-12-12', method: 'Check', note: 'Ref 900' }], amountPaid: 2000, partialPaid: 2000, openBalance: 3000 } : {}) });
H.cset('invs', [I('V1', 'Draw 1', true)]); for (const k of ['subs', 'vendors', 'customers', 'expenses', 'cos', 'changeOrders', 'gcAcctRegister', 'projectPayments', 'leads', 'estimates']) H.cset(k, []); H.cset('gc_tombstones', {});
const F = { timeout: 8000 }, up = async (name, mail) => { const c = await H.computer(name, { build, viewport: { width: 1366, height: 768 } }); await H.signIn(c, mail, 9000); await H.waitFor(c, () => (window._crm && window._crm.invoices || []).length >= 1 && window._gcRecordCustomerPayment && window.GCOneSrc, null, 90000); return c; };
const a = await up('office', OFFICE), b = await up('owner', OWNER); await H.sleep(4000);
const fill = async (c, tot, ref) => { await c.ev(() => window._gcRecordCustomerPayment()); if (!await H.waitFor(c, () => !!document.getElementById('_pay_total'), null, 15000)) console.log('  no window: ' + JSON.stringify(await c.ev(() => ({ inv: window._crm.invoices.map(x => [x.id, x.status, x.amt, window._gcInvoiceBalance(x, {})]), top: [...document.querySelectorAll('body > div')].slice(-3).map(e => e.id + ':' + (e.innerText || '').slice(0, 200)) })))); const P = c.page(); await P.fill('#_pay_total', tot, F); await P.fill('#_pay_ref', ref, F); await P.click('#_pay_auto', F); };
await fill(a, '3000', '955'); await fill(b, '2000', '4433');
await Promise.all([a.page().click('#_pay_save', F), b.page().click('#_pay_save', F)]);
const rows = v => (v && v.payments || []).filter(x => !/void/.test(x.status || '')).map(x => +x.amount).sort((x, y) => x - y).join('+'), see = () => Promise.all([a, b].map(c => c.ev(() => window._crm.invoices.find(x => x.id === 'V1'))));
let got = {}; for (let i = 0; i < 25; i++) { await H.sleep(2000); const [x, y] = await see(), z = (H.cget('invs') || []).find(x => x.id === 'V1'); const g = { office: rows(x), owner: rows(y), cloud: rows(z), paid: [x, y, z].map(v => [v.status, +v.amountPaid]) }; if (JSON.stringify(g) !== JSON.stringify(got)) console.log('  ' + (i + 1) * 2 + ' s ' + JSON.stringify(g)); got = g; }
ok('the shared copy has all three payments', got.cloud === '2000+2000+3000', got); ok('the office sees all three', got.office === '2000+2000+3000', got); ok('the owner sees all three', got.owner === '2000+2000+3000', got);
ok('the invoice says 7,000 was received', got.paid.every(p => p[0] === 'paid' && p[1] === 7000), got.paid);
ok('no page errors', !a.errs.length && !b.errs.length, [a.errs, b.errs]); console.log('PAYTWO ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
