/* INVFORM — what the office hit on the Invoices page (12/28, made-up data): node tools/tests/test_INVFORM.mjs [build] [shots]
   1 a due date typed on a new customer invoice is THE due date everywhere (it was overwritten with "30 days from today" a minute later);
   2 EDIT on a draft shows "draft", not "paid"; a new due date in EDIT reaches both fields;
   3 the Pay day card says what is really paid on the next pay day (a bank holiday = the business day before);
   4 supplier bills typed in under More are on the Supplier Invoices tab. */
import path from 'path'; import fs from 'fs'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), build = path.resolve(process.argv[2] || path.join(HERE, '../..')), OUT = process.argv[3] || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const H = await import(pathToFileURL(path.join(build, 'tools/tests/lib/wN/harness_demo.mjs')).href), OFFICE = 'office@example.com';
let n = 0, bad = 0; const ok = (t, c, i) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + t + (c || i === undefined ? '' : '   ' + JSON.stringify(i).slice(0, 700))); };
const U = '2026-12-20T10:00:00.000Z', day = d => { const x = new Date(Date.now() + d * 864e5); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); }; H.resetCloud(); H.ACCOUNTS[OFFICE].role = 'staff';
H.cset('users', [{ id: 'u1', name: 'Owner Demo', email: 'demo_29@example.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true }]);
H.cset('projects', [{ id: 'C1', name: 'Sample Kitchen', client: 'Pat Sample', status: 'active', companyId: 'construction', contract: 20000, contractSigned: true, autoPO: 'P901', created: '2026-10-05', updatedAt: U, pm: 'Demo PM' }]);
const I = o => ({ companyId: 'construction', updatedAt: U, savedAt: U, pid: 'C1', ...o });
H.cset('invs', [I({ id: 'B1', type: 'sub', po: 'P901', sub: 'Sample Tile LLC', invNum: 'T-10', amt: 1500, date: day(-5), recvDate: day(-5), payDate: day(40), desc: 'Floor tile', status: 'approved', approved: true }), I({ id: 'B2', type: 'sub', po: 'P901', sub: 'Sample Paint LLC', invNum: 'T-11', amt: 200.25, date: day(-9), recvDate: day(-9), payDate: day(-1), desc: 'Paint', status: 'approved', approved: true }),
  I({ id: 'B3', type: 'supplier', sub: 'Sample Supply Co', supplier: 'Sample Supply Co', invNum: 'SS-31', amt: 410.1, date: day(-5), recvDate: day(-5), dueDate: day(25), desc: 'Grout', status: 'approved', approved: true })]);
H.cset('subs', []); H.cset('vendors', []); H.cset('customers', []); H.cset('expenses', []); for (const k of ['cos', 'changeOrders', 'gcAcctRegister', 'projectPayments', 'leads', 'estimates']) H.cset(k, []); H.cset('gc_tombstones', {});
const A = await H.computer('office', { build, viewport: { width: 1366, height: 768 } }), pg = A.page(), F = { timeout: 8000 };
await H.signIn(A, OFFICE, 9000); await H.waitFor(A, () => (window._crm && window._crm.invoices || []).length >= 3 && window._gcPayDay && window._gcIsSupplierInv && window._gcSupplierBillOpen, null, 90000); await H.sleep(4000);
const shot = f => OUT ? pg.screenshot({ path: OUT + '/' + f + '.png' }) : 0, main = () => A.ev(() => document.querySelector('main').innerText.replace(/\s+/g, ' ')), tab = t => A.ev(t => { const b = [...document.querySelectorAll('main button')].find(b => b.innerText.trim().startsWith(t)); b && b.click(); return b ? b.innerText : ''; }, t);
await A.ev(() => window._setView('invoices')); await H.waitFor(A, () => /Client Invoices \(/.test(document.querySelector('main').innerText), null, 30000); await H.sleep(1500);
const card = (await main()).match(/PAY DAY.{0,140}/i), pd = await A.ev(() => { const t = new Date(), p = window._gcPayDay.forDay(t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0')).payday; return new Date(p + 'T12:00:00').getDate(); });
ok('Pay day card: 200.25 is paid next, the 1,500.00 has a later pay day', /\$200\.25/.test(card) && !/\$1,700\.25/.test(card) && /\$1,500\.00/.test(card) && new RegExp('\\b' + pd + ',').test(card), [card, pd]);
const label = await tab('Supplier Invoices'); await H.sleep(3500); const sup = await main(); ok('Supplier Invoices tab lists the supplier bill of 410.10 and counts it', /Sample Supply Co/.test(sup) && /410\.10/.test(sup) && /\(1\)/.test(label), [label, sup.slice(-500)]); await shot('inv_supplier');
await tab('Client Invoices'); await H.sleep(1200); const gone = await main(); ok('it is not under Client Invoices', !/Open supplier bills/.test(gone));
await pg.locator('main button:visible', { hasText: '+ New Invoice' }).first().click(F); await H.sleep(900); const due = day(-3), due2 = day(4);
const box = l => pg.locator('label:visible', { hasText: l }).first().locator('xpath=..').locator('input,select').first();
await box('Project').selectOption('C1', F); await box('Amount').fill('1250.40', F); await box('Due Date').fill(due, F); await box('Description').fill('Tile draw', F); await pg.locator('button:visible', { hasText: /^Save$/ }).last().click(F); await H.sleep(1500);
const get = () => A.ev(() => { const x = window._crm.invoices.find(x => x.desc === 'Tile draw'); return x ? [x.due, x.dueDate, x.status] : null; }); ok('saved as a draft with the typed due date', JSON.stringify((await get() || []).filter((x, i) => i !== 1)) === JSON.stringify([due, 'draft']), await get());
await H.sleep(65000); let g = await get(); ok('a minute later: one due date, the typed one', g && g[0] === due && g[1] === due, g);
await pg.locator('main tr', { hasText: 'Tile draw' }).first().locator('button', { hasText: 'EDIT' }).click(F); await H.sleep(700);
const st = await A.ev(() => { const s = [...document.querySelectorAll('main tr select')].filter(s => s.offsetParent && [...s.options].some(o => o.value === 'overdue'))[0]; return s ? s.options[s.selectedIndex].value : 'no box'; }); ok('EDIT: the status box says draft', st === 'draft', st); await shot('inv_edit');
await pg.locator('main tr input[type=date]:visible').last().fill(due2, F); await pg.locator('main tr button:visible', { hasText: /^Save$/ }).first().click(F); await H.sleep(4500); g = await get(); ok('EDIT: the new due date is the one everywhere, still a draft', g && g[0] === due2 && g[1] === due2 && g[2] === 'draft', g);
const cl = (H.cget('invs') || []).find(x => x.desc === 'Tile draw'); ok('the shared copy has the same day', cl && cl.due === due2 && cl.dueDate === due2, cl && [cl.due, cl.dueDate]);
ok('no page errors', !A.errs.length, A.errs); console.log('INVFORM ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
