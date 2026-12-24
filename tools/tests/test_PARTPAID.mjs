/* test_PARTPAID.mjs [build-dir] — patch PARTPAID (12/24), real clicks: a sub or supplier bill that is partly paid. 🖊 Checks to write, 🧾 Sub check run, 💵 Everyone we owe,
   ⬆ Money Out and the supplier bills show and write only what is still owed, with "Paid so far / Left"; a bill paid in full is not on a list; a list left open while the
   bill was paid somewhere else records nothing. Offline, made-up people, jobs and amounts only. */
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), H = await import(pathToFileURL(path.join(build, 'tools/tests/lib/wN/harness_demo.mjs')).href), SHOT = process.env.GC_SHOTS || ''; let n = 0, bad = 0;
const ok = (g, t, x) => { n++; if (!g) bad++; console.log(g ? '  ok  ' : '  FAIL', t, g ? '' : JSON.stringify(x === undefined ? '' : x).slice(0, 900)); }, ACC = H.ACCOUNTS, ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin');
H.resetCloud(); H.cset('users', [{ id: 'u1', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }]);
H.cset('projects', [{ id: 'RES', name: 'Sample Kitchen', client: 'Sample Customer', autoPO: 'S-RES', address: '10 Sample St, Memphis, TN', status: 'active', type: 'Residential', companyId: 'construction', contract: 60000 }]);
H.cset('subs', [{ id: 'S1', name: 'Sample Tile LLC', company: 'Sample Tile LLC', trade: 'Tile', isSub: true, coi: true, insExp: '2027-12-01', w9: true }]);
const R = '2026-12-01', bill = (id, amt, o) => Object.assign({ id, pid: 'RES', type: 'sub', sub: 'Sample Tile LLC', subId: 'S1', invNum: 'T-' + id, amt, status: 'approved', approved: true, approvedAt: R, recvDate: R, date: R, companyId: 'construction', updatedAt: R + 'T12:00:00Z', savedAt: R + 'T12:00:00Z' }, o);
const row = (id, amount, o) => Object.assign({ id, amount, date: '2026-12-10', method: 'check', checkNo: '900' }, o), st = 'partial';
const BILLS = [
  bill('WHOLE', 600),                                                                                                                          /* nothing paid: as before */
  bill('ONCE', 5000, { status: st, payments: [row('p1', 2000)], amountPaid: 2000, partialPaid: 2000, openBalance: 3000 }),                      /* paid once */
  bill('TWICE', 4000, { status: st, payments: [row('p2', 1000), row('p3', 1500)], amountPaid: 2500, partialPaid: 2500, openBalance: 1500 }),   /* paid twice */
  bill('AGAIN', 1500, { payments: [row('p4', 500)], amountPaid: 500, partialPaid: 500, openBalance: 1000 }),                                  /* a part was paid, then it was approved */
  bill('FULL', 900, { payments: [row('p5', 400), row('p6', 500)], amountPaid: 900, openBalance: 0 }),                                         /* paid in full, the status still says approved */
  bill('DONE', 800, { status: 'paid', paid: true, paidDate: '2026-12-10' }),
  bill('VOID', 1200, { status: st, payments: [row('p7', 700, { voided: true, status: 'void' })], amountPaid: 700, partialPaid: 700, openBalance: 500 }),   /* the check was voided: all of it is owed again */
  bill('BANK', 2500, { status: st, amountPaid: 800, openBalance: 1700 }),                                                                     /* only the bank match knows it: totals, no payment row */
  bill('RET', 2000, { status: st, retainage: 200, payments: [row('p8', 1800)], amountPaid: 1800, partialPaid: 1800, openBalance: 200 }),       /* only the retainage is left */
  bill('RETP', 3000, { status: st, retainage: 300, payments: [row('p9', 1000)], amountPaid: 1000, partialPaid: 1000, openBalance: 2000 }),
  bill('LUM', 1000, { type: 'supplier', sub: '', subId: '', supplier: 'Sample Lumber', vendor: 'Sample Lumber', status: st, dueDate: '2026-12-15', payments: [row('p10', 400)], amountPaid: 400, openBalance: 600 }),
  bill('LUMF', 700, { type: 'supplier', sub: '', subId: '', supplier: 'Sample Lumber', vendor: 'Sample Lumber', status: 'open', dueDate: '2026-12-15', payments: [row('p11', 700)], amountPaid: 700, openBalance: 0 })];
H.cset('invs', BILLS); for (const k of ['invoices', 'cos', 'projectPayments', 'schedule', 'leads', 'expenses', 'estimates', 'gc_portal_payments']) H.cset(k, []); H.cset('vendors', [{ id: 'V1', name: 'Sample Lumber', payeeKind: 'supplier' }]);
const LEFT = { WHOLE: 600, ONCE: 3000, TWICE: 1500, AGAIN: 1000, VOID: 1200, BANK: 1700, RETP: 2000 }, PAID = { ONCE: 2000, TWICE: 2500, AGAIN: 500, BANK: 800, RETP: 1000 }, FD = '2027-01-22';
const usd = v => '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2 }), says = id => 'Paid so far ' + usd(PAID[id]) + ' / Left ' + usd(LEFT[id]);
const A = await H.computer('pp', { build }); await H.signIn(A, ADM, 9000);
await H.waitFor(A, () => (window._crm && window._crm.invoices || []).length > 10 && !!window._gcSubRunRender && !!window._gcAcctModel && !!window._gcEveryoneWeOwe && !!(window.GCOneSrc && window.GCOneSrc.inv), null, 90000); await H.sleep(4000);
const same = (got, want) => JSON.stringify(Object.keys(got).sort().map(k => [k, got[k]])) === JSON.stringify(Object.keys(want).sort().map(k => [k, want[k]]));
const inv = id => A.ev(id => window._crm.invoices.find(x => x.id === id), id), shot = f => SHOT ? A.page().screenshot({ path: path.join(SHOT, f) }) : null, books = () => A.ev(() => JSON.parse(localStorage.getItem('gc_employee_payments') || '[]').map(p => [p.amount, p.note]));
const last = v => (v.payments || []).slice(-1)[0] || {}, sum = v => (v.payments || []).filter(x => !x.voided).reduce((t, x) => t + (x.amount || 0), 0);
const step = async (t, f) => { console.log(t); try { await f(); } catch (e) { ok(false, 'the step ran to its end', String(e.message || e).slice(0, 300)); } };
await A.ev(() => { window.__doc = ''; window._gcOpenDocHTML = h => { window.__doc = h; }; window.prompt = () => '4501'; window.__files = []; const c = URL.createObjectURL; URL.createObjectURL = b => { try { b.text().then(t => window.__files.push(t)); } catch (e) {} return c.call(URL, b); }; return 1; });
const FAST = { timeout: 8000 };

await step('1. 🖊 Checks to write', async () => {
  await A.ev(d => { window._gcOpenCheckRun(d); return 1; }, FD); await H.waitFor(A, () => !!document.querySelector('#_crClose'), null, 60000); await H.sleep(1200);
  const r = await A.ev(() => { const o = { pay: {}, txt: {}, held: '' }; document.querySelectorAll('[data-paid]').forEach(b => { const tr = b.closest('tr'), id = b.getAttribute('data-paid'); o.txt[id] = tr.innerText.replace(/\s+/g, ' '); o.pay[id] = parseFloat(((tr.children[3].innerText.match(/\$([\d,.]+)/) || [])[1] || '').replace(/,/g, '')); }); o.held = [...document.querySelectorAll('tr')].filter(t => !t.querySelector('[data-paid]') && /Sample Tile/.test(t.innerText)).map(t => t.innerText.replace(/\s+/g, ' ')).join(' | '); return o; });
  ok(same(r.pay, LEFT), 'each bill shows what is still owed; the ones paid in full are not on the list', [r.pay, r.held]);
  ok(Object.keys(PAID).every(id => (r.txt[id] || '').includes(says(id))) && !/Paid so far/.test((r.txt.WHOLE || 'Paid so far') + (r.txt.VOID || '')), '"Paid so far / Left" on the partly paid ones only', r.txt);
  ok(/\$200\.00/.test(r.held) && /only retainage/i.test(r.held) && !/\$2,000/.test(r.held), 'only retainage left: held back, $200.00', r.held); await shot('partpaid-checks.png');
  await A.page().locator('#_crPrint').click(FAST); await H.sleep(500); const doc = await A.ev(() => window.__doc);
  ok(doc.includes(says('ONCE')) && doc.includes('$11,000.00') && !doc.includes('$5,000.00'), 'the printed list: the same amounts and total', doc.slice(-1500));
  await A.page().locator('[data-paid="AGAIN"]').click(FAST); await H.sleep(2500); const v = await inv('AGAIN');
  ok(v.status === 'paid' && last(v).amount === 1000 && last(v).checkNo === '4501' && sum(v) === 1500 && v.amountPaid === 1500 && v.openBalance === 0, '"Check written": the bill is paid, the last payment is the $1,000.00 that was left', [v.status, v.payments, v.amountPaid]); });
await A.ev(() => { const b = document.querySelector('#_crClose'); if (b) b.click(); return 1; });

await step('2. 🧾 Sub check run', async () => {
  await A.ev(() => { window._gcOpenPayrollTab('subrun'); return 1; }); await H.sleep(3000); await A.page().selectOption('#_srDate', FD, FAST); await H.sleep(2000); const want = { ...LEFT }; delete want.AGAIN;
  const r = await A.ev(() => { const o = { pay: {}, txt: {}, opts: [...document.querySelectorAll('#_pnInv option')].map(x => x.textContent) }; document.querySelectorAll('[data-sr-line]').forEach(tr => { const id = tr.getAttribute('data-sr-line'); o.txt[id] = tr.innerText.replace(/\s+/g, ' '); o.pay[id] = parseFloat(((tr.children[4].innerText.match(/\$([\d,.]+)/) || [])[1] || '').replace(/,/g, '')); }); return o; });
  ok(same(r.pay, want), 'the lines show what is still owed', r.pay); ok(['ONCE', 'TWICE', 'BANK', 'RETP'].every(id => (r.txt[id] || '').includes(says(id))), '"Paid so far / Left" on the lines', r.txt); await shot('partpaid-run.png');
  ok(r.opts.some(x => /T-ONCE/.test(x) && /\$3,000\.00/.test(x)) && !r.opts.some(x => /T-FULL/.test(x)) && r.opts.some(x => /T-RET$/.test(x) && /\$200\.00/.test(x)), 'Pay now: the open amounts, nothing paid in full', r.opts);
  await A.page().locator('[data-sr="csv"]').click(FAST); await H.sleep(1500); const f = (await A.ev(() => window.__files)).join('\n---\n'); ok(/T-ONCE,3000\.00/.test(f) && !/5000\.00/.test(f), 'the check list file: $3,000.00', f.slice(0, 900));
  await A.page().selectOption('#_pnInv', 'RET', FAST); await A.page().fill('#_pnReason', 'retainage released'); await A.page().locator('[data-sr="payNow"]').click(FAST); await H.sleep(2500); const w = await inv('RET'), log = await A.ev(() => (document.querySelector('[data-sr-log]') || {}).innerText || ''); ok(w.status === 'paid' && last(w).amount === 200 && /\$200\.00/.test(log), 'Pay now writes and logs the $200.00', [w.status, w.payments, log]);
  await A.page().fill('[data-srref="TWICE"]', '4502', FAST); await A.page().locator('[data-sr="paid"][data-id="TWICE"]').click(FAST); await H.sleep(2500); const v = await inv('TWICE'); ok(v.status === 'paid' && last(v).amount === 1500 && sum(v) === 4000 && v.checkNo === '4502', '"Mark paid": the last payment is the $1,500.00 that was left', [v.status, v.payments]); });

const open = async () => A.ev(() => window._crm.invoices.filter(x => x.status !== 'paid').map(x => x.id));
await step('3. ⬆ Money Out', async () => {
  const m = await A.ev(() => { const M = window._gcAcctModel(); return { rows: Object.fromEntries(M.out.subs.map(x => [x.id, x.amount])), wk: M.w8.weeks.reduce((t, w) => t + w.subs, 0) }; }), o = await open(), want = Object.fromEntries(Object.entries(LEFT).concat([['RET', 200]]).filter(e => o.includes(e[0])));
  const tot = Object.values(want).reduce((a, b) => a + b, 0); ok(same(m.rows, want) && m.wk === tot, 'the bills and the next weeks count what is still owed', [m, tot]);
  await A.ev(() => { window._gcAcctOpen('k_out'); return 1; }); await H.sleep(5000); const t = await A.ev(() => (document.querySelector('#gck-root') || document.body).innerText.replace(/\s+/g, ' ')); ok(['ONCE', 'BANK', 'RETP'].every(id => t.includes(says(id))) && !/\$5,000\.00/.test(t), 'the screen says "Paid so far / Left"', t.slice(0, 1500)); await shot('partpaid-out.png'); });

await step('4. 💵 Everyone we owe, and the check that is recorded', async () => {
  await A.ev(() => { window._gcOpenPayEveryone(); return 1; }); await H.waitFor(A, () => !!document.querySelector('#_peOv ._peGo'), null, 60000); await H.sleep(800);
  const r = await A.ev(() => Object.fromEntries([...document.querySelectorAll('#_peOv tr[data-id]')].map(t => [t.getAttribute('data-id'), t.innerText.replace(/\s+/g, ' ')])));
  ok(['ONCE', 'BANK', 'RETP'].every(id => (r[id] || '').includes(says(id))) && /Paid so far \$400\.00 \/ Left \$600\.00/.test(r.LUM || '') && !r.FULL && !r.LUMF && !r.DONE, 'subs and suppliers: what is still owed, nothing that is paid in full', r); await shot('partpaid-everyone.png');
  const go = async id => { await A.page().fill(`#_peOv ._peChk[data-id="${id}"]`, '46' + id.length, FAST); await A.page().locator(`#_peOv ._peGo[data-id="${id}"]`).click(FAST); await H.sleep(2500); return books(); };
  let b0 = (await books()).length, b = await go('ONCE'), v = await inv('ONCE'); ok(b.length === b0 + 1 && b[0][0] === 3000 && v.status === 'paid' && sum(v) === 5000, 'sub: one check recorded, $3,000.00, not $5,000.00', [b, v.status, v.payments]);
  b0 = b.length; b = await go('LUM'); v = await inv('LUM'); ok(b.length === b0 + 1 && b[0][0] === 600 && v.status === 'paid' && sum(v) === 1000, 'supplier: one check recorded, $600.00', [b, v.status, v.payments]);
  await A.ev(() => { window._setInvoices(l => { const x = l.map(x => x.id === 'BANK' ? { ...x, status: 'paid', paid: true, paidDate: '2026-12-24', openBalance: 0, amountPaid: 2500, updatedAt: new Date().toISOString() } : x); window.idbSet('invs', x); return x; }); return 1; }); await H.sleep(2500);   /* the list is still open; somebody else pays the bill */
  b0 = b.length; b = await go('BANK'); const msg = await A.ev(() => (document.querySelector('#_peMsg') || {}).innerText || ''); ok(b.length === b0 && /already paid/i.test(msg), 'paid somewhere else while the list was open: no second check, and it says so', [b, msg]); });

await step('5. the check drafted when the bill was approved', async () => {
  await A.ev(() => { localStorage.setItem('gc_check_queue', JSON.stringify([['CHKA', 'RETP', 3000], ['CHKB', 'ONCE', 5000], ['CHKC', 'WHOLE', 600]].map(x => ({ id: x[0], dir: 'out', isSub: true, subInvId: x[1], emp: 'Sample Tile LLC', type: 'subcontractor', amount: x[2], status: 'entered', createdAt: '2026-12-02T12:00:00Z' })))); return 1; });
  const d = await A.ev(() => window._gcEveryoneWeOwe()), all = [...d.due, ...d.scheduled], mine = all.filter(r => ['RETP', 'CHKA', 'CHKB'].includes(r.id)); ok(mine.length === 1 && mine[0].amt === 2000, 'the partly paid bill stands on the list once, $2,000.00; the paid one not at all', mine.map(r => [r.id, r.amt]));
  { const w = all.filter(r => ['WHOLE', 'CHKC'].includes(r.id)); ok(w.length === 1 && w[0].amt === 600, 'a bill nobody paid yet stands once too (patch BILLONCE)', w); }
  const b0 = (await books()).length; await A.ev(() => { window._gcMarkCheckWritten('CHKB'); return 1; }); await H.sleep(900); let b = await books(); ok(b.length === b0, 'the drafted check of a bill that is paid now records nothing', b);
  await A.ev(() => { document.querySelectorAll('#_peOv').forEach(x => x.remove()); window._gcOpenCheckApprovals(); return 1; }); await H.sleep(700); const t = await A.ev(() => (document.querySelector('[data-chk="CHKA"]') || {}).innerText || ''); ok(/\$2,000/.test(t) && t.includes(says('RETP')), 'the drafted check shows what is left', t);
  await A.ev(() => { window._gcMarkCheckWritten('CHKA'); return 1; }); await H.sleep(900); b = await books(); ok(b.length > b0 && b[0][0] === 2000, '"Mark written" records $2,000.00', b);
  await A.ev(() => { window._gcMarkCheckWritten('CHKC'); return 1; }); await H.sleep(2500); { const w = await inv('WHOLE'); ok(w.status === 'paid' && sum(w) === 600, 'writing its drafted check closes it (patch BILLONCE)', [w.status, w.payments]); } });

await step('6. nothing opens again', async () => { await H.sleep(6000); const v = await A.ev(() => window._crm.invoices.filter(x => ['AGAIN', 'TWICE', 'RET', 'ONCE', 'LUM', 'BANK'].includes(x.id)).map(x => [x.id, x.status, (x.payments || []).reduce((t, p) => t + p.amount, 0) - x.amt])), c = (H.cget('invs') || []).filter(x => ['AGAIN', 'TWICE', 'RET', 'ONCE', 'LUM'].includes(x.id)); ok(v.length === 6 && v.every(x => x[1] === 'paid' && (x[0] === 'BANK' || x[2] === 0)) && c.length === 5 && c.every(x => x.status === 'paid' && x.payments.reduce((t, p) => t + p.amount, 0) === x.amt), 'the paid bills stay paid, here and saved for everyone, each payment once', [v, c.map(x => [x.id, x.status, x.payments.length])]); });
await step('7. nothing saved is changed by looking', async () => { const c = H.cget('invs') || [], k = id => { const a = c.find(x => x.id === id), b = BILLS.find(x => x.id === id); return a && ['amt', 'status', 'amountPaid', 'openBalance', 'retainage'].every(f => JSON.stringify(a[f]) === JSON.stringify(b[f])) && JSON.stringify(a.payments || []) === JSON.stringify(b.payments || []); }, l = ['DONE', 'VOID']   /* WHOLE and RETP: their drafted checks were written in step 5 */   /* a bill whose rows add up to all of it is set to paid by the CRM itself, before this patch too */; ok(l.every(k), 'the bills nobody clicked on are as they were', l.filter(x => !k(x)).map(id => c.find(x => x.id === id))); });
ok(!A.errs.filter(e => !/net::|Failed to load|503/.test(e)).length, 'no page errors', A.errs.slice(0, 3)); console.log(`PARTPAID: ${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
