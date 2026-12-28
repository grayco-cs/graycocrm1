// test_MONEYFLOW.mjs <build-dir> [shots-dir] — patch MONEYFLOW (owner 12/23: "make sure all money data is shared throughout company, portal, all
// employees … everything has to be working together with accounting, office, money, P&L, the right approvals").
// Offline, made-up jobs and money. Four jobs carried start to finish the way people do it: a residential remodel, an insurance roof (deductible +
// supplement), a commercial job (10% retainage, pay apps) and a maintenance account with several work orders. After EVERY step the job number
// strip, the job P&L, the company P&L, Accounting (jobs + A/R), the billing summary, the customer portal's own view, the customer statement and
// the Data check must say the same billed / paid / owed. Then: who may not see money does not.
//   WHO=super,apm,… runs only those role checks · SKIPROLES=1 leaves them out
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || process.env.GC_SHOTS || '';
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.resolve(build, 'tools/tests/lib/wN/harness_demo.mjs')).href);
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 1800))); };
const W = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href); W.seedSample({ photos: 0, crmDocs: false }); Date.now = W.realNow;   /* the portal world moves the clock; here the server and the browser share today */
const PORTAL = require(path.join(W.FNDIR, 'portal.js'))._core, STMT = require(path.join(W.FNDIR, '_lib/statement.js')), OS = require(path.join(build, 'onesource-core.js'));
const D = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), ACC = H.ACCOUNTS, by = r => Object.keys(ACC).find(k => ACC[k].role === r);
const ADM = by('admin'), PEOPLE = { pm: ['Demo Pm', 'Project Manager'], apm: ['Demo Apm', 'Assistant PM'], super: ['Demo Super', 'Superintendent'], mk: ['Demo Marketing', 'Marketing Manager'], office: ['Demo Office', 'Office'] };
for (const [k, v] of Object.entries(PEOPLE)) ACC['demo.' + k + '@example.com'] = { id: 'uid-' + k, name: v[0], role: 'staff' };
H.resetCloud();
H.cset('users', [{ id: 'u1', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }].concat(Object.entries(PEOPLE).map(([k, v]) => ({ id: 'u-' + k, name: v[0], email: 'demo.' + k + '@example.com', role: v[1], payType: 'salary', active: true }))));
const job = (id, name, o) => Object.assign({ id, name, client: name + ' Customer', autoPO: 'S-' + id, address: '10 Sample St, Memphis, TN', status: 'active', pm: 'Demo Pm', pmEmail: 'demo.pm@example.com', apm: 'Demo Apm', apmEmail: 'demo.apm@example.com', superintendent: 'Demo Super', superEmail: 'demo.super@example.com', super: 'Demo Super', companyId: 'construction', contractStatus: 'signed', contractSignedAt: D(-40), startDate: D(-30), pct: 30, createdAt: D(-60), updatedAt: D(-1) }, o);
H.cset('projects', [job('RES', 'Sample Kitchen', { type: 'Residential', contract: 20000 }), job('INS', 'Sample Roof Claim', { type: 'Residential', isInsurance: true, deductible: 2500, contract: 15000 }),
  job('COM', 'Sample Tenant Finish', { type: 'Commercial', contract: 100000, retainagePct: 10, payApps: [{ id: 'PA1', n: 1, status: 'sent', completed: 40000, retainage: 4000, due: 36000 }] }),
  job('BAD', 'Sample Mismatch', { type: 'Residential', contract: 0 }), job('MNT', 'Sample Apartments', { type: 'Commercial', isAccount: true, accountJob: true, contract: 0, contractStatus: '', contractSignedAt: '', workOrders: [{ id: 'WO-1', title: 'Fix door', price: 200 }, { id: 'WO-2', title: 'Patch wall', price: 350 }, { id: 'WO-3', title: 'Replace fan', price: 450 }] })]);
const inv = (id, pid, num, amt, o) => Object.assign({ id, pid, invNum: num, type: 'client', client: '', amt, status: 'sent', date: D(-20), sentDate: D(-20), dueDate: D(10), due: D(10), companyId: 'construction', updatedAt: D(-1) }, o);
H.cset('invs', [inv('R1', 'RES', '7001', 8000, { drawType: 'Deposit' }), inv('R2', 'RES', '7002', 6000), inv('N1', 'INS', '7101', 12500), inv('N2', 'INS', '7102', 2500, { drawType: 'Deductible' }),
  inv('C1', 'COM', '7201', 36000, { payAppId: 'PA1', retainage: 4000, billKind: 'payapp' }), inv('M1', 'MNT', '7301', 200, { woId: 'WO-1' }), inv('M2', 'MNT', '7302', 350, { woId: 'WO-2' }), inv('M3', 'MNT', '7303', 450, { woId: 'WO-3' }),
  { id: 'SB1', pid: 'RES', type: 'sub', sub: 'Sample Tile Co', invNum: 'T-1', amt: 3000, status: 'approved', approvedAt: D(-3), recvDate: D(-5), date: D(-5), companyId: 'construction', updatedAt: D(-1) }]);
H.cset('subs', [{ id: 'S1', name: 'Sample Tile Co', company: 'Sample Tile Co', trade: 'Tile', isSub: true }]); H.cset('invoices', []); H.cset('invoicePayments', {}); H.cset('projectPayments', []); H.cset('cos', []); H.cset('schedule', []); H.cset('leads', []); H.cset('gc_portal_payments', []); H.cset('estimates', []); H.cset('gcAcctRegister', []);
H.cset('expenses', [{ id: 'X1', pid: 'RES', vendor: 'Sample Lumber', amt: 1234.56, category: 'Materials', date: D(-6), status: 'approved', companyId: 'construction' }, { id: 'X2', pid: 'RES', vendor: 'Sample Tile Co', amt: 3000, category: 'Subcontractor', subInvId: 'SB1', date: D(-5), status: 'approved', companyId: 'construction' }, { id: 'X3', pid: 'COM', vendor: 'Sample Steel', amt: 9000, category: 'Materials', date: D(-6), status: 'approved', companyId: 'construction' }]);
let c;
const near = (a, b) => Math.abs((+a || 0) - (+b || 0)) < 0.006, r2 = x => Math.round((+x || 0) * 100) / 100;
/* every place that shows a job's money, read the way the screen reads it */
async function places(pid) {
  const scr = await c.ev(async pid => {
    const p = window._crm.projects.find(x => x.id === pid), o = {}, cos = (window._crm.changeOrders || []).filter(x => x.pid === pid && /approved|signed/i.test(x.status || ''));
    const pl = window._gcExp2 && window._gcExp2.jobPL(pid); if (pl) o['job P&L box'] = { contract: pl.contract, billed: pl.invoiced, paid: pl.paid, cost: pl.spent };
    const jp = await window._gcJobPnL(pid); o['job profit report'] = { billed: jp.revenue, paid: jp.collected, owed: jp.stillOwed, cost: jp.costs.total };
    const fc = await window._gcJobFullyCollected(pid); o['commission: is it collected?'] = { billed: fc.billed, paid: fc.paid, owed: fc.owing, full: fc.ok };
    o['job collected'] = { paid: window._gcJobCollected(pid) };
    if (window._gcContractWithCOs) o['contract with change orders'] = { contract: window._gcContractWithCOs(pid) };
    if (window._gcJobBilled) o['billed total'] = { billed: window._gcJobBilled(pid) };
    const m = window._gcAcctModel({ basis: 'accrual', jobsPeriod: 'all', pm: '' }); if (m) { const j = m.jobs.rows.find(x => x.pid === pid); if (j) o['Accounting · jobs'] = { contract: j.contract, billed: j.billedAll, paid: j.collected, cost: j.costs };
      o['Accounting · A/R'] = { owed: m.ar.rows.filter(x => x.pid === pid).reduce((t, x) => t + x.balance, 0) }; }
    const B = window._gcBillCore; if (B) { const s = B.summary(p, window._crm.invoices, { cos }); o['billing summary'] = { contract: s.contractToDate, billed: s.billed, paid: s.paid, owed: s.balance }; }
    const cp = await window._gcCompanyPnL(), row = cp && (cp.rows || cp.jobs || []).find(x => x.pid === pid); if (row) o['company P&L'] = { billed: row.revenue, paid: row.collected, owed: row.stillOwed, cost: row.costs.total };
    return { o, snap: JSON.parse(JSON.stringify({ projects: window._crm.projects, invs: window._crm.invoices, changeOrders: window._crm.changeOrders, expenses: window._crm.expenses, projectPayments: window._crm.projectPayments || [] })) };
  }, pid);
  const S = scr.snap, p = S.projects.find(x => x.id === pid), money = (await PORTAL.buildView(Object.assign({ estimates: [], projectDocs: [], customers: [], users: [], invoices: [], cos: S.changeOrders }, S), p, { noGateQueue: true })).money;
  scr.o['customer portal'] = { contract: r2(money.contract + money.changeOrders.reduce((t, x) => t + x.amount, 0)), billed: money.invoices.reduce((t, x) => t + x.amount, 0), paid: money.paid, owed: money.due };
  const st = STMT.build(S, { pid, today: D(0), from: '' }); if (st) scr.o['customer statement'] = { owed: st.balanceDue };
  return scr;
}
async function same(step, pid, want) {
  let r, bad; for (let i = 0; i < 6; i++) { if (i) await wait(1500); r = await places(pid); bad = [];   /* a slow computer gets a moment to catch up */
  for (const [k, v] of Object.entries(r.o)) for (const f of ['contract', 'billed', 'paid', 'owed', 'cost', 'full']) if (want[f] !== undefined && v[f] !== undefined && (f === 'full' ? v[f] !== want[f] : !near(v[f], want[f]))) bad.push(k + ' · ' + f + ' ' + v[f] + ' (should be ' + want[f] + ')');
    if (!bad.length) break; }
  ok(!bad.length, step + ' — ' + Object.keys(r.o).length + ' places agree: ' + Object.entries(want).map(([k, v]) => k + ' ' + v).join(', '), bad); return r;
}
const wait = ms => H.sleep(ms), setInv = (id, f) => c.ev(([id, f]) => window._setInvoices(l => l.map(x => x.id === id ? Object.assign({}, x, f, { updatedAt: new Date().toISOString() }) : x)), [id, f]);
const invOf = id => c.ev(id => window._crm.invoices.find(x => x.id === id), id);
/* the CRM's own notes over the page (a person taps OK and goes on); what they said is kept */
const NOTES = []; async function clear() { for (let i = 0; i < 4; i++) { const x = await c.ev(() => { const e = document.querySelector('.gc-note-sheet'); if (!e) return ''; const t = e.innerText.replace(/\s+/g, ' ').slice(0, 200), b = [...e.querySelectorAll('button')].pop(); if (b) b.click(); else e.remove(); return t || '(empty)'; }); if (!x) return; NOTES.push(x); await wait(250); } }
async function ledger(id, amt, o) {   /* the 💵 Payment Ledger on an invoice, filled in and tapped */
  o = o || {}; await c.ev(id => window.gcPaymentLedger.open(id), id); await wait(500);
  if (o.refund) await c.ev(() => { const d = document.querySelector('#gc-pl-box details'); if (d) d.open = true; });
  await c.page().fill('#gc-pl-amount', String(amt)); if (o.date) await c.page().fill('#gc-pl-date', o.date); if (o.type) await c.page().selectOption('#gc-pl-type', o.type);
  await clear(); await c.page().click(o.refund ? 'text=Save the refund' : 'text=💾 Record Payment'); await wait(1500); const said = await c.ev(() => (document.querySelector('#gc-pl-status') || {}).textContent || ''); if (said && !/✅/.test(said)) console.log('    the ledger says: ' + said); if (o.shot && SHOTS) await c.page().screenshot({ path: path.join(SHOTS, o.shot) });
  await c.ev(() => window.gcPaymentLedger.close()); await wait(600);
}
async function open(email, opt) { const x = await H.computer('mf-' + email.split('@')[0], Object.assign({ build }, opt || {})); await H.signIn(x, email, 9000); await H.waitFor(x, () => (window._crm && window._crm.projects || []).length > 0, null, 60000); await wait(6000); return x; }

c = await open(ADM);
await H.waitFor(c, () => !!(window._gcAcctModel && window._gcJobPnL && window._gcBillCore && window._gcExp2 && window.GCOneSrc && window.gcPaymentLedger), null, 40000);
console.log('1 residential: contract, two invoices, costs, a check, a card payment online, a change order after the invoice, a refund, a void');
await same('1a nothing paid yet', 'RES', { contract: 20000, billed: 14000, paid: 0, owed: 14000, cost: 4234.56, full: false });
await ledger('R1', 3000, { date: D(-9), shot: 'moneyflow_ledger.png' });
await same('1b a $3,000 check in the payment ledger', 'RES', { billed: 14000, paid: 3000, owed: 11000, full: false });
await c.ev(() => window._gcRecordCustomerPayment('RES')); await wait(700);
{ const n = await c.ev(() => { const e = [...document.querySelectorAll('._pay_amt')], h = e.find(x => x.getAttribute('data-id') === 'R1'); if (!h) return null; e.forEach(x => { x.value = x === h ? '2000' : ''; x.dispatchEvent(new Event('input', { bubbles: true })); }); return +h.getAttribute('data-bal'); }); ok(near(n, 5000), '1c the customer payment window offers what is really left on 7001: 5,000', n);
  await c.ev(d => { document.getElementById('_pay_date').value = d; document.getElementById('_pay_save').click(); }, D(-8)); await wait(1800); await c.ev(() => { const b = document.getElementById('_pay_cancel'); if (b) b.click(); }); }
await same('1d $2,000 more through the customer payment window', 'RES', { billed: 14000, paid: 5000, owed: 9000, full: false });
H.cset('gc_portal_payments', [{ id: 'pp_mf1', sid: 'cs_1', pid: 'RES', invId: 'R1', invNum: '7001', amount: 3000, method: 'card', status: 'paid', paidAt: new Date(Date.now() - 6e5).toISOString(), createdAt: new Date(Date.now() - 7e5).toISOString() }]);
await c.ev(() => window._gcAuto5.pullPays(true)); await wait(2500);
await same('1e the last $3,000 by card in the customer portal', 'RES', { billed: 14000, paid: 8000, owed: 6000, full: false });
{ const r = await invOf('R1'); ok(r.status === 'paid' && r.payments.length === 3, '1f invoice 7001: paid, with its three payments, each once', r); }
await c.ev(() => window._gcAuto5.pullPays(true)); await wait(1200);
await same('1g the portal payment pulled again: nothing twice', 'RES', { paid: 8000, owed: 6000 });
await c.ev(o => window._gcSetCOs ? window._gcSetCOs(l => (l || []).concat([o])) : null, { id: 'CO1', pid: 'RES', num: '1', desc: 'Sample pantry', amt: 1500, status: 'approved', approvedAt: D(-1), date: D(-1), updatedAt: new Date().toISOString() }); await wait(1200);
await same('1h a $1,500 change order approved after the invoices', 'RES', { contract: 21500, billed: 14000, paid: 8000, owed: 6000 });
await c.ev(([d, n]) => window._setInvoices(l => l.concat([{ id: 'R3', pid: 'RES', invNum: '7003', type: 'client', drawType: 'change_order', coId: 'CO1', amt: 1500, status: 'sent', date: d, sentDate: d, dueDate: n, due: n, companyId: 'construction', updatedAt: new Date().toISOString() }])), [D(0), D(30)]); await wait(900);
await wait(3000); await same('1i its invoice waits (draft) while the change-order work is not done: nobody is asked for it', 'RES', { contract: 21500, billed: 14000, paid: 8000, owed: 6000 });
await c.ev(() => window._gcCardSrc.coDone('co:CO1')); await wait(1500);
await same('1i2 ✅ CO work done: the invoice counts', 'RES', { contract: 21500, billed: 15500, paid: 8000, owed: 7500 });
await setInv('R2', { amt: 6500 }); await wait(700);
await same('1j invoice 7002 corrected from 6,000 to 6,500', 'RES', { billed: 16000, paid: 8000, owed: 8000 });
await c.ev(async () => { const l = await window.idbGet('invs'); await new Promise((res, rej) => { const q = indexedDB.open('grayco_crm', 3); q.onerror = rej; q.onsuccess = e => { const tx = e.target.result.transaction('kv', 'readwrite'); tx.objectStore('kv').put(l.filter(x => x.id !== 'R3'), 'invs'); tx.oncomplete = res; }; }); });   /* a slow computer: the disk does not have invoice 7003 yet */
await ledger('R1', 500, { refund: true, shot: 'moneyflow_refund.png' });
await same('1k $500 given back on the paid invoice: received goes down, the customer is not asked for it', 'RES', { billed: 16000, paid: 7500, owed: 8000, full: false });
await setInv('R2', { status: 'void', voidReason: 'made-up', voidedAt: D(0) }); await wait(700);
await same('1l invoice 7002 voided', 'RES', { billed: 9500, paid: 7500, owed: 1500 });
{ const old = await c.ev(() => { window.__old = JSON.parse(JSON.stringify(window._crm.invoices)); return window.__old.length; }); await wait(600); await c.ev(() => { window.__GC_FORM_OPEN__ = true; window._setInvoices(window.__old); });   /* a list that arrives while a form is open waits … */
  await ledger('R3', 700, { date: D(0) }); await c.ev(() => { window.__GC_FORM_OPEN__ = false; }); await wait(3500);   /* … a payment is typed, the form closes, the waiting list is drawn */
  await same('1m a payment typed while an older list was waiting to be drawn stays (' + old + ' invoices)', 'RES', { billed: 9500, paid: 8200, owed: 800 }); }
{ await c.ev(async () => { window.__old = JSON.parse(JSON.stringify(await window.idbGet('invs'))); }); await ledger('R3', 300, { date: D(0) });   /* a background job read the invoices, waited for a slow network … */
  const r = await c.ev(async () => { await window.idbSet('invs', window.__old); if (window._supaUpsert) await window._supaUpsert('invs', window.__old); await new Promise(x => setTimeout(x, 2500)); return ((await window.idbGet('invs')).find(x => x.id === 'R3').payments || []).length; });   /* … and wrote its old list back */
  const cl = ((H.cget('invs') || []).find(x => x.id === 'R3') || {}).payments || []; ok(r === 2 && cl.length === 2, '1n a payment typed while a background save was waiting is not wiped on the computer or in the cloud', { disk: r, cloud: cl.length }); }
await same('1o', 'RES', { billed: 9500, paid: 8500, owed: 500 });
console.log('2 costs: the same receipt twice, a bill and its cost row, a refund from the store');
await c.ev(d => window._setExpenses(l => l.concat([{ id: 'X1b', pid: 'RES', vendor: 'Sample Lumber', amt: 1234.56, category: 'Materials', date: d, status: 'approved', companyId: 'construction', updatedAt: new Date().toISOString() }])), D(-6)); await wait(1200);
{ const x = await c.ev(() => window._crm.expenses.find(e => e.id === 'X1b')), f = await c.ev(() => window.GCOneSrc.companyFlags({ projects: window._crm.projects, invoices: window._crm.invoices, expenses: window._crm.expenses }, {}).filter(x => x.code === 'dup_expense').length); ok(f === 1 || (x && x.mergedInto === 'X1' && x.archived), '2a the same receipt again is caught: put with the first one and kept in the archive (or listed for the office)', { f, x }); }
await same('2b the same receipt twice counts once everywhere', 'RES', { cost: 4234.56 });
await c.ev(() => window._setExpenses(l => l.map(x => x.id === 'X1b' ? Object.assign({}, x, { status: 'void', updatedAt: new Date().toISOString() }) : x))); await wait(900);
await same('2c the copy voided', 'RES', { cost: 4234.56 });
await c.ev(d => window._setExpenses(l => l.concat([{ id: 'X9', pid: 'RES', type: 'refund', vendor: 'Sample Lumber', amt: -34.56, category: 'Materials', desc: 'Return', date: d, status: 'approved', companyId: 'construction', updatedAt: new Date().toISOString() }])), D(-2)); await wait(900);
await same('2d $34.56 back from the store lowers the cost', 'RES', { cost: 4200 });
console.log('3 insurance: the insurance check, the deductible in two parts, a supplement');
await same('3a start', 'INS', { contract: 15000, billed: 15000, paid: 0, owed: 15000 });
await ledger('N1', 12500, { date: D(-4) }); await ledger('N2', 1000, { type: 'Deductible', date: D(-4) });
await same('3b the insurance check + $1,000 of the $2,500 deductible', 'INS', { billed: 15000, paid: 13500, owed: 1500, full: false });
await c.ev(o => window._gcSetCOs(l => (l || []).concat([o])), { id: 'SUP1', pid: 'INS', num: 'S1', desc: 'Supplement — decking', amt: 3000, status: 'approved', kind: 'supplement', approvedAt: D(-1), date: D(-1), updatedAt: new Date().toISOString() });
await c.ev(([d, n]) => window._setInvoices(l => l.concat([{ id: 'N3', pid: 'INS', invNum: '7103', type: 'client', coId: 'SUP1', amt: 3000, status: 'sent', date: d, sentDate: d, dueDate: n, due: n, companyId: 'construction', updatedAt: new Date().toISOString() }])), [D(0), D(30)]); await wait(1200);
await c.ev(() => window._gcCardSrc.coDone('co:SUP1')); await wait(1500);
await same('3c a $3,000 supplement, done and billed', 'INS', { contract: 18000, billed: 18000, paid: 13500, owed: 4500 });
await ledger('N2', 1500, { type: 'Deductible' }); await ledger('N3', 3000);
await same('3d the rest paid: collected in full', 'INS', { billed: 18000, paid: 18000, owed: 0, full: true });
console.log('4 commercial: pay app 1 with 10% held, paid in two parts, one check bounces');
{ const r = await same('4a pay app 1: 40,000 done, 4,000 held, 36,000 billed', 'COM', { contract: 100000, billed: 36000, paid: 0, owed: 36000, cost: 9000 });
  const h = await c.ev(() => window._gcBillCore.summary(window._crm.projects.find(p => p.id === 'COM'), window._crm.invoices, {}).retainageHeld); ok(near(h, 4000), '4b retainage held 4,000, not counted as owed yet', h); void r; }
await ledger('C1', 20000, { date: D(-7) }); await ledger('C1', 16000, { date: D(-3) });
await same('4c two checks', 'COM', { billed: 36000, paid: 36000, owed: 0, full: true });
{ const id = await c.ev(() => (window._crm.invoices.find(x => x.id === 'C1').payments || []).slice(-1)[0].id); await c.ev(async ([inv, id]) => { await window.gcPaymentLedger.open(inv); const k = window.confirm, g = window._gcOk; window.confirm = () => true; window._gcOk = () => true; await window.gcPaymentLedger.deletePayment(id); window.confirm = k; window._gcOk = g; window.gcPaymentLedger.close(); }, ['C1', id]); await wait(1500);
  await same('4d the second check bounced (its row removed): owed again', 'COM', { billed: 36000, paid: 20000, owed: 16000, full: false }); const r = await invOf('C1'); ok(r.status === 'partial' && (r.voidedPayments || []).length === 1, '4e the bounced check stays on file as void', r); }
console.log('5 maintenance account: each work order its own invoice');
await ledger('M2', 350); await same('5a one of three work orders paid', 'MNT', { billed: 1000, paid: 350, owed: 650, full: false });
ok(await c.ev(() => { const L = window._gcAcctJobLib, p = window._crm.projects.find(x => x.id === 'MNT'); return L.statusOf(p, L.get(p, 'WO-2'), window._crm.invoices) === 'paid' && L.statusOf(p, L.get(p, 'WO-1'), window._crm.invoices) !== 'paid'; }), '5b WO-2 says paid, WO-1 does not');
console.log('6 sub invoices: in by Wednesday = paid the next week\'s Friday');
{ const f = await c.ev(() => ['2026-12-02', '2026-12-03', '2026-12-04'].map(d => String(window._gcSubPayDate({ id: 'z' + d, type: 'sub', sub: 'Sample Tile Co', recvDate: d, date: d, amt: 10 }) || '').slice(0, 10))); ok(f[0] === '2026-12-11', '6a in Wednesday 12/02 → Friday 12/11', f); ok(f[1] === '2026-12-18' && f[2] === '2026-12-18', '6b late (Thursday 12/03, Friday 12/04) → one week later, Friday 12/18', f); }
console.log('7 the one list of money problems');
{ const d = await c.ev(() => JSON.parse(JSON.stringify({ projects: window._crm.projects, invoices: window._crm.invoices, changeOrders: window._crm.changeOrders, expenses: window._crm.expenses }))); const F = OS.checkAll(d, {}).flags, f = F.filter(x => /ar|job|costs|ap/.test(x.area) && !/dup_contact|no_contract_invoiced|approved_unpaid/.test(x.code) && !(x.where && x.where.pid === 'BAD')), b = F.filter(x => x.code === 'signed_no_amount'); ok(b.length === 1 && /Sample Mismatch/.test(b[0].what + JSON.stringify(b[0].where)) && b[0].fix, '7a0 the signed job with no amount is on the list, with why and a button', b); ok(!f.length, '7a after all of that, no job has a number that does not add up', f.map(x => x.code + ': ' + x.what)); }
{ const tot = await c.ev(async () => { const cp = await window._gcCompanyPnL(), m = window._gcAcctModel({ basis: 'accrual', jobsPeriod: 'all', pm: '' }), T = cp.totals || cp.total || cp; return { owed: T.stillOwed, ar: m.ar.totals.all, paid: T.collected, jobs: m.jobs.totals.collected }; }); ok(near(tot.owed, tot.ar) && near(tot.paid, tot.jobs) && near(tot.ar, 500 + 0 + 16000 + 650), '7b the company totals: owed ' + tot.ar + ' and collected ' + tot.jobs + ' are the jobs added up, on both reports', tot); }
{ await c.ev(() => window._setView('dashboard')); await wait(4000); await H.waitFor(c, () => /46,850/.test((document.getElementById('gc-dashviews') || {}).innerText || ''), null, 12000);   /* a busy computer repaints the strip a few seconds later */ const y = D(0).slice(0, 4), d = await c.ev(y => { const X = window._gcDashViews, R = X.compute('year', y), pick = re => { const k = R.cards.find(c => re.test(c.label)); return k && k.value; }, el = document.getElementById('gc-dashviews'), top = [...document.querySelectorAll('#root main div')].filter(x => x.childElementCount === 0 && /^collected/i.test(x.textContent) && (document.getElementById('gc-five') /* FIVENUM */ || !(el && el.contains(x))))[0];
    return { card: pick(/^Collected/), shown: el ? el.innerText.replace(/\s+/g, ' ').slice(0, 260) : '', tile: top ? top.parentElement.innerText.replace(/\s+/g, ' ').slice(0, 80) : '', ar: X.compute('ar', y) && X.compute('ar', y).cards && X.compute('ar', y).cards.map(c => [c.label, c.value]) }; }, y);
  const all = 8500 + 18000 + 20000 + 350; ok(near(d.card, all) && d.shown.indexOf(all.toLocaleString('en-US')) > 0 && d.tile.indexOf(all.toLocaleString('en-US')) > 0, '7c the Dashboard: the top tile and the This year tab both say ' + all + ' collected', d); if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, 'moneyflow_dash.png') }); }
await wait(1500); if (SHOTS) { await c.ev(() => window._navToJob('RES')); await wait(2500); await c.page().screenshot({ path: path.join(SHOTS, 'moneyflow_job.png') }); }
const errs = c.errs.filter(e => !/net::|Failed to load|favicon/i.test(String(e))); ok(!errs.length, 'no page errors on the way', errs.slice(0, 4)); ok(!c.dialogs.length, 'no pop-ups', c.dialogs.slice(0, 3));
if (NOTES.length) console.log('  notes shown: ' + NOTES.join(' | ')); await c.ctx.close();

/* ══ who sees money ══ */
const MONEY = /(20,?000|21,?500|7,?500\b|8,?000|9,?500|1,?500\.00|100,?000|36,?000|16,?000)/;
if (!process.env.SKIPROLES) for (const who of (process.env.WHO || 'super,apm,mk,pm').split(',')) {
  console.log('8 ' + PEOPLE[who][1]);
  c = await open('demo.' + who + '@example.com', who === 'super' ? { mobile: true } : {});
  await c.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^Later$/.test(x.textContent.trim())); if (b) b.click(); }); await wait(500);
  await c.ev(() => window._navToJob && window._navToJob('RES')); await wait(3500);
  const seen = await c.ev(() => document.body.innerText.replace(/\s+/g, ' ')), hit = (seen.match(new RegExp('.{40}' + MONEY.source + '.{20}', 'g')) || []).slice(0, 4), onJob = /Sample Kitchen/.test(seen);
  if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, 'moneyflow_' + who + '.png') });
  if (who === 'pm') ok(onJob && MONEY.test(seen), 'the job\'s own PM sees its money', seen.slice(0, 500));
  else ok(!hit.length, PEOPLE[who][1] + ': no contract, invoice, payment or change-order amount on the job' + (onJob ? '' : ' (the job itself does not open)'), hit);
  if (who !== 'pm') { const v = await c.ev(async () => { const out = {}; for (const k of ['accounting', 'invoices', 'payments']) { try { window._setView(k); } catch (e) {} await new Promise(r => setTimeout(r, 1200)); out[k] = document.body.innerText.replace(/\s+/g, ' '); } return out; }); const h2 = Object.entries(v).filter(([k, t]) => MONEY.test(t)).map(([k, t]) => k + ': ' + (t.match(new RegExp('.{40}' + MONEY.source)) || [''])[0]); ok(!h2.length, PEOPLE[who][1] + ': Accounting, Invoices and Payments show no amounts', h2); }
  { const n = await c.ev(() => { const X = window._gcOneSrc; if (!X) return null; X.openAll(); const m = document.querySelector('[data-os-modal="admin"]'), all = !!m; if (m) m.remove(); return { flags: X.flags('BAD').length, all }; }); ok(n && (who === 'pm' ? n.flags > 0 : n.flags === 0) && !n.all, PEOPLE[who][1] + ': the Data check notes (they name amounts) ' + (who === 'pm' ? 'show on his job; the company-wide list does not' : 'do not show'), n); }
  await c.ctx.close();
}
console.log('MONEYFLOW ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
