/* patch ACCTBOARD: 🏢 Running accounts, used as the owner does it (made-up data): open the complex, type three finished small jobs one after the
   other, tick two → one invoice, the third its own; one check pays both; a part payment stays owed. An account is a row of Projects → Active since 12/28 (test_ACCTSEC). WHO=admin (computer) | phone | pm */
import { pathToFileURL } from 'url'; import fs from 'fs'; import { createRequire } from 'module';
const AJ = createRequire(import.meta.url)(process.cwd() + '/netlify/functions/_lib/acctjob.js');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href);
const WHO = process.env.WHO || 'admin', SH = process.env.GC_SHOTS || ''; let bad = 0, n = 0;
const ok = (c, m, i) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + WHO + ': ' + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 2600))); };
const mail = r => Object.keys(H.ACCOUNTS).find(e => r(H.ACCOUNTS[e], e)), ADMIN = mail(a => a.role === 'admin'), PM = mail(a => a.id === 'u-pm'), at = new Date().toISOString();
/* the rules: a part payment is not "paid"; a shared invoice is split by its lines */
{ const p = { id: 'P', workOrders: [{ id: 'WO-1', title: 'A', price: 100 }, { id: 'WO-2', title: 'B', price: 300 }], acctJob: true }, i = AJ.invoiceForMany(p, p.workOrders, {});
  ok(i.amt === 400 && i.lines.length === 2 && !AJ.invPaid({ ...i, status: 'partial', amountPaid: 200, payments: [{ amt: 200, amount: 200 }] }) && AJ.owedOf({ ...i, status: 'partial', amountPaid: 200, payments: [{ amt: 200, amount: 200 }] }) === 200, 'half paid is still owed (was read as paid)');
  const t = AJ.totals(p, [{ ...i, status: 'paid' }], []); ok(t.invoiced === 400 && t.byWo['WO-1'].paid === 100 && t.byWo['WO-2'].paid === 300, 'one invoice for two jobs is counted once', t); }
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u5', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'P_A', name: 'Demo Oaks Apartments', client: 'Demo Oaks LLC', address: '100 Demo Pkwy, Demo City, TN', type: 'Commercial', status: 'Active', pm: 'Demo PM', autoPO: 'A777', createdAt: at, acctJob: true, workOrders: [] },
  { id: 'P_B', name: 'Other PM Apartments', client: 'Other', address: '5 Else Rd, Demo City, TN', status: 'Active', pm: 'Someone Else', autoPO: 'A778', createdAt: at, acctJob: true, workOrders: [] }]);
H.cset('invs', []); H.cset('invoices', []); H.cset('leads', []); H.cset('expenses', []);
const c = await H.computer('ab-' + WHO, WHO === 'phone' ? { build: process.argv[2] || '.', phone: true, mobile: true } : { build: process.argv[2] || '.' }); const pg = c.page();
try {
  await H.signIn(c, WHO === 'pm' ? PM : ADMIN, 9000); if (WHO === 'phone') await pg.setViewportSize({ width: 390, height: 844 });
  await H.waitFor(c, () => window._gcAcctBoard && window._gcAcctCanSee && window._gcAcctCanSee() && window._crm && (window._crm.projects || []).length ? 1 : 0, null, 60000);
  if (WHO === 'phone') { const okTile = await c.ev(() => !!(window._gcRoleApps || window._setView)); ok(okTile, 'the phone can open it'); await H.waitFor(c, () => document.querySelector('#_gcJobPick.gc-fh') ? 1 : 0, null, 30000); await H.sleep(3000);   /* he sees Home first (the CRM opens it by itself after the start) */ await c.ev(() => { document.documentElement.classList.contains('_fieldmode') && window._gcFieldExit && window._gcFieldExit(); window._gcAcctBoard.open(''); }); }
  else { await H.waitFor(c, () => { const b = [...document.querySelectorAll('aside button,nav button,button,a')].find(e => /^\W*Projects$/.test(e.textContent.trim())); if (b) b.click(); return b ? 1 : 0; }, null, 20000);
    await H.waitFor(c, () => { const b = [...document.querySelectorAll('#root button')].find(e => /^\d+\s*🔨\s*Active$/.test(e.textContent.trim())); if (b) b.click(); return b ? 1 : 0; }, null, 20000); }
  const ROW = WHO === 'phone' ? '#_gcJobPick ._jpItem[data-id]' : '#root tr[data-pid]', ONE = WHO === 'phone' ? '#_gcJobPick [data-id="P_A"]' : '#root tr[data-pid="P_A"]';   /* a phone: the app's Jobs list */
  ok(await H.waitFor(c, q => document.querySelector(q + ' [data-abs-line]') ? 1 : 0, ONE, 15000), 'the accounts stand in the list');
  const names = await c.ev(q => [...document.querySelectorAll(q)].filter(r => r.querySelector('[data-abs-line]')).map(r => r.innerText.slice(0, 40)), ROW); ok(WHO === 'pm' ? names.length === 1 : names.length === 2, WHO === 'pm' ? 'a PM sees only their own account' : 'every account is listed', names);
  await pg.locator(ONE + (WHO === 'phone' ? '' : ' td:nth-child(2) b')).first().click();
  const add = async (u, t, p, po) => { await pg.fill('[data-a="unit"]', u); await pg.fill('[data-a="title"]', t); await pg.fill('[data-a="price"]', p); await pg.fill('[data-a="custPo"]', po); await pg.press('[data-a="custPo"]', 'Enter'); };
  await pg.selectOption('[data-a="status"]', 'done');
  await add('4B', 'Replace kitchen faucet', '240', '8841'); await add('12', 'Patch drywall', '180', '8842'); await add('Bldg C', 'Fix stair light', '95.50', '');
  await c.ev(() => new Promise(r => setTimeout(r, 1500)));
  let j = await c.ev(() => window._gcAcctJob.proj('P_A').workOrders.map(w => [w.id, w.unit, w.title, w.price, w.status, !!w.doneAt, w.custPo]));
  ok(j.length === 3 && j[0].join() === 'WO-1,Unit 4B,Replace kitchen faucet,240,done,true,8841' && j[2][1] === 'Bldg C' && j.every(x => x[4] === 'done'), 'three finished jobs typed one after the other; the status stays on Done', j);
  ok(await c.ev(() => document.activeElement && document.activeElement.getAttribute('data-a') === 'unit' && document.querySelectorAll('.gcab .jr').length === 3 && document.documentElement.scrollWidth - innerWidth < 3), 'ready for the next one; it fits the screen');
  if (SH) { fs.mkdirSync(SH, { recursive: true }); await pg.screenshot({ path: SH + '/acctboard_' + WHO + '_1.png' }); }
  await pg.check('[data-ab-tick="WO-1"]'); await pg.check('[data-ab-tick="WO-2"]'); await pg.click('[data-ab="one"]'); await c.ev(() => new Promise(r => setTimeout(r, 1200)));
  await pg.click('[data-ab="show"][data-k="done"]'); await pg.check('[data-ab-tick="WO-3"]'); await pg.click('[data-ab="one"]'); await c.ev(() => new Promise(r => setTimeout(r, 1500)));
  const inv = await c.ev(() => window._gcAcctJob.invList().filter(i => i.pid === 'P_A').map(i => ({ a: i.amt, s: i.status, w: i.woIds || [i.woId], l: i.lines.map(l => l.desc) })));
  ok(inv.length === 2 && inv.some(i => i.a === 420 && i.w.join() === 'WO-1,WO-2' && i.s === 'draft' && /your PO 8841/.test(i.l[0])) && inv.some(i => i.a === 95.5), 'two jobs on one invoice (a line each, their PO on it), the third on its own; both drafts', inv);
  if (WHO === 'pm') { ok(!(await c.ev(() => document.querySelector('.gcab [data-ab="pay"]'))), 'a PM does not record payments'); }
  else {
    await pg.click('.gcab [data-ab="pay"]'); for (const b of await pg.$$('[data-ab-ptick]')) { const id = await b.getAttribute('data-ab-ptick').catch(() => null); if (id) await pg.check('[data-ab-ptick="' + id + '"]'); }
    for (const id of await c.ev(() => [...document.querySelectorAll('[data-ab-ptick]')].map(e => e.getAttribute('data-ab-ptick')))) await pg.check('[data-ab-ptick="' + id + '"]');
    ok(await c.ev(() => document.querySelector('[data-p="amount"]').value === '515.5'), 'the amount fills itself from the ticked invoices'); await pg.fill('[data-p="checkNo"]', '4411');
    if (SH) await pg.screenshot({ path: SH + '/acctboard_' + WHO + '_2.png', fullPage: false });
    await pg.fill('[data-p="amount"]', '600'); await pg.click('[data-ab="paysave"]'); ok(/more than the ticked invoices/.test(await pg.textContent('[data-ab-msg]')), 'too much is refused, nothing saved');
    if (process.env.TRAP) await c.ev(() => { const o = window._setInvoices; window.__trap = []; window._setInvoices = f => { const st = new Error().stack; return o(l => { const r = typeof f === 'function' ? f(l) : f; try { (r || []).forEach(x => { const b = (l || []).find(y => y && x && y.id === x.id); if (b && b !== x && (b.status !== x.status)) window.__trap.push(b.id + ' ' + b.status + '>' + x.status + ' ' + st.split('\n').slice(2, 6).join('|')); }); } catch (e) {} return r; }); }; });
    await pg.fill('[data-p="amount"]', '475.50'); await pg.click('[data-ab="paysave"]'); await c.ev(() => new Promise(r => setTimeout(r, 2000)));
    const f = await c.ev(() => { const f = window._gcAcctBoard.facts(window._gcAcctJob.proj('P_A')); return { owed: f.owed, paid: f.paid, st: f.J.map(x => x.st), raw: f.I.map(i => { const { lines, payments, desc, woTitle, drawType, ...r } = i; return r; }), chk: f.I.map(i => (i.payments || []).map(p => p.checkNo + ':' + p.amount)) }; });
    ok(Math.abs(f.owed - 40) < 0.01 && Math.abs(f.paid - 475.5) < 0.01 && JSON.stringify(f.chk).split('4411').length === 3, 'one check on two invoices; the $40 left is still owed', f);
    if (process.env.TRAP) console.log('TRAP', JSON.stringify(await c.ev(() => window.__trap), null, 1));
    await pg.click('[data-ab="show"][data-k="all"]'); if (SH) { await c.ev(() => document.querySelector('.gcab').scrollIntoView()); await pg.screenshot({ path: SH + '/acctboard_' + WHO + '_3.png', fullPage: false }); }
    if (WHO === 'admin') { await pg.click('[data-ab="back"]'); await pg.click('#root [data-abs="new"]'); await pg.fill('[data-n="name"]', 'Demo Pines'); await pg.click('[data-ab="savenew"]'); ok(await H.waitFor(c, () => /Demo Pines/.test((document.querySelector('.gcab h1') || {}).textContent) && document.querySelector('[data-a="title"]') ? 1 : 0, null, 8000), 'a new account opens ready for its first job'); }
  }
  ok(!(c.errs || []).filter(e => !/ResizeObserver/.test(e)).length, 'no page errors', c.errs);
} catch (e) { ok(false, 'ran to the end', String(e && e.stack).slice(0, 900)); }
console.log('ACCTBOARD ' + WHO + ': ' + (n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
