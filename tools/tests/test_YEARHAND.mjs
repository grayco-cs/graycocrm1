// test_YEARHAND.mjs <build-dir>   DAY=2027-01-14|2027-03-03
// Old work typed in by a busy person in January / March 2027, in the wrong order: a day left empty and filled later, an invoice edited to its real
// day, paid a year later than invoiced, refunds in both years, a voided invoice, small jobs of a running account, a sub paid in January.
// Both years are added up by hand below. Offline; made-up people, jobs and amounts; every call to the server is looked at.
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.env.GC_SHOTS || '', DAY = process.env.DAY || '2027-01-14';
const R = Date, OFF = R.parse(DAY + 'T16:00:00Z') - R.now();
class F extends R { constructor(...a){ if (a.length) super(...a); else super(R.now() + OFF); } static now(){ return R.now() + OFF; } } F.parse = R.parse; F.UTC = R.UTC; globalThis.Date = F;
const INIT = `(function(){ var R = Date, off = ${OFF}; class F extends R { constructor(...a){ if (a.length) super(...a); else super(R.now() + off); } static now(){ return R.now() + off; } } F.parse = R.parse; F.UTC = R.UTC;
  window.Date = new Proxy(F, { apply: function(){ return new R(R.now() + off).toString(); } }); })();`;
const H = await import(pathToFileURL(path.resolve(build, 'tools/tests/lib/wN/harness_demo.mjs')).href);
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 900))); };
const wait = H.sleep, ADM = Object.keys(H.ACCOUNTS).find(k => H.ACCOUNTS[k].role === 'admin'), was = '2026-11-02T15:00:00.000Z';
H.resetCloud();
H.cset('users', [{ id: 'u1', name: H.ACCOUNTS[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }]);
H.cset('subs', [{ id: 'SB1', name: 'Demo Tile Sub', company: 'Demo Tile Sub', trade: 'Tile', w9: true, insExp: '2027-12-31', wcExp: '2027-12-31', wcExempt: true, status: 'active' }]);
H.cset('projects', [{ id: 'JA', name: 'Sample Oaks Apartments', client: 'Sample Oaks', clientPhone: '901-555-0100', address: '10 Sample Oak St, Memphis, TN', type: 'Commercial', status: 'active', created: '2026-11-02', createdAt: was, updatedAt: was, savedAt: was, companyId: 'construction', acctJob: true, workOrders: [], autoPO: 'P201' }]);
for (const k of ['invs', 'invoices', 'expenses', 'schedule', 'leads', 'estimates', 'gc_office_tasks', 'projectDocs', 'gc_approval_queue', 'changeOrders', 'cos', 'gcAcctRegister', 'payrollRuns', 'timesheets', 'projectPayments', 'customers']) H.cset(k, []);
const B = await H.computer('yh', { build, init: [INIT], viewport: { width: 1440, height: 900 } }), pg = B.page();
ok(await H.signIn(B, ADM, 30000), '0 signed in on ' + DAY); await H.waitFor(B, () => !!(window._crm && (window._crm.projects || []).length && window._gcOpenNewProject && window._gcAcctModel && window._gcAcctBoard), null, 60000); await wait(4000);
const shot = async n => { if (SHOTS) try { await pg.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.textContent.trim() === 'OK' && b.offsetParent).forEach(b => b.click())); await pg.waitForTimeout(500); await pg.screenshot({ path: path.join(SHOTS, n + '.png') }); } catch (e) {} };
const invs = () => B.ev(() => JSON.parse(JSON.stringify(window._crm.invoices || []))), inv = async d => (await invs()).find(x => x.desc === d) || {};
const type = (sel, v) => B.ev(([sel, v]) => { const L = [...document.querySelectorAll(sel)].filter(x => x.getClientRects().length), el = L[L.length - 1]; if (!el) return 'no ' + sel; if (el.type === 'checkbox') { if (el.checked !== v) el.click(); return el.checked; }
  const P = el.tagName === 'SELECT' ? HTMLSelectElement : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement; el.focus(); Object.getOwnPropertyDescriptor(P.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return el.value; }, [sel, v]);
const val = sel => B.ev(sel => { const L = [...document.querySelectorAll(sel)].filter(x => x.getClientRects().length), el = L[L.length - 1]; return el ? (el.type === 'checkbox' ? el.checked : el.value) : null; }, sel);
const press = (txt, root) => B.ev(([t, r]) => { const L = [...(r ? document.querySelector(r) || document : document).querySelectorAll('button')].filter(b => b.getClientRects().length && b.textContent.replace(/\s+/g, ' ').trim().indexOf(t) >= 0), b = L[L.length - 1]; if (!b) return false; b.click(); return true; }, [txt, root || '']);
const lab = async (l, v) => { await B.ev(l => { document.querySelectorAll('[data-t]').forEach(x => x.removeAttribute('data-t')); const L = [...document.querySelectorAll('label,div,span')].filter(x => x.getClientRects().length && x.childElementCount === 0 && x.textContent.replace(/\s+/g, ' ').trim() === l); for (const x of L.reverse()) { const p = x.parentElement, i = p && p.querySelector('input,select,textarea'); if (i) { i.setAttribute('data-t', '1'); return; } } }, l); return v === undefined ? val('[data-t]') : type('[data-t]', v); };
const ledger = async (id, a, d, refund) => { await B.ev(id => window.gcPaymentLedger.open(id), id); await wait(700); if (refund) await B.ev(() => { const d = document.querySelector('#gc-pl-type'); d.closest('details').open = true; }); await type('#gc-pl-amount', String(a)); await type('#gc-pl-date', d); await press(refund ? 'Save the refund' : 'Record Payment'); await wait(1800); await B.ev(() => window.gcPaymentLedger.close()); };
const editor = async (id, f) => { await B.ev(id => { window._gcInvoiceEditor(id); }, id); await H.waitFor(B, () => !!document.querySelector('#_ie_save'), null, 8000); for (const k of Object.keys(f)) await type(k, f[k]); await B.ev(() => document.querySelector('#_ie_save').click()); await wait(1500); };
const newInv = async (d, a) => { await B.ev(id => { window._gcInvoiceEditor(null, id); }, J.id); await H.waitFor(B, () => !!document.querySelector('#_ie_save'), null, 8000); await type('#_ie_desc', d); await type('#_ie_amt', String(a)); await type('#_ie_status', 'sent'); await B.ev(() => document.querySelector('#_ie_save').click()); await wait(1500); return inv(d); };

console.log('1 a finished job typed in without a day, the days filled in later');
await B.ev(() => { window._gcOpenNewProject(); }); await H.waitFor(B, () => !!document.querySelector('[data-np="name"]'), null, 15000);
await type('[data-np="cust"]', 'Sample September Customer'); await type('[data-np="ph"]', '901-555-0111'); await type('[data-np="name"]', 'Sample September Bath'); await type('[data-np="contract"]', '4000'); await type('[data-np="status"]', 'completed');
await B.ev(() => { const t = document.querySelector('[data-np="type"]'); t.value = t.options[1].value; t.dispatchEvent(new Event('change', { bubbles: true })); });
ok(await val('[data-np="old"]') === true, '1a Completed with no day ticks "Old job, just adding it in"');
await type('[data-np="fin"]', DAY); ok(await val('[data-np="old"]') === false, '1b … and a finished day of this month takes the tick off again'); await type('[data-np="fin"]', '');
await B.ev(() => document.querySelector('[data-np="ok"]').click()); await wait(700); await B.ev(() => { const b = document.querySelector('[data-np="ok"]'); if (b && !b.disabled) b.click(); });
await H.waitFor(B, () => (window._crm.projects || []).some(p => p.name === 'Sample September Bath'), null, 15000); await wait(1500);
const job = () => B.ev(() => JSON.parse(JSON.stringify((window._crm.projects || []).find(p => p.name === 'Sample September Bath') || {}))); let J = await job();
ok(J.dataEntry && J.dataEntry.via === 'old-job', '1c saved as an old job', J.dataEntry);
await B.ev(id => window._navToJob(id), J.id); await wait(2500); await press('✏️ Edit Project'); await wait(900); await type('[data-yb-f="signed"]', '2026-09-08'); await lab('Completion Date (for 30-day tracking)', '2026-09-30'); await press('Save'); await wait(1500);
J = await job(); ok(J.contractSignedOn === '2026-09-08' && J.completionDate === '2026-09-30' && J.dataEntry, '1d the days filled in later stay', [J.contractSignedOn, J.completionDate, J.dataEntry]);

console.log('2 invoices, wrong order');
let A = await newInv('Bath part one', 1234.56); await editor(A.id, { '#_ie_date': '2026-12-15' }); A = await inv('Bath part one'); ok(A.date === '2026-12-15' && A.status === 'sent', '2a its real day typed later', [A.date, A.sentDate, A.status]);
let C = await newInv('Bath part two', 800.10); await editor(C.id, { '#_ie_date': '2026-11-10' });
let V = await newInv('Typed twice', 999.99); await editor(V.id, { '#_ie_date': '2026-12-20' });
const E = await newInv('Really this year', 500); ok(E.date === DAY || E.date === '2026-12-20', '2b (the day it starts on)', E.date); if (E.date !== DAY) await editor(E.id, { '#_ie_date': DAY });
await ledger(A.id, 1234.56, '2027-01-08'); await ledger(C.id, 800.10, '2026-11-20'); await ledger(C.id, 100.05, '2026-12-28', true); await ledger(C.id, 50.02, '2027-01-05', true);
{ const can = await B.ev(id => { window._gcInvoiceEditor(id); return new Promise(r => setTimeout(() => { const e = document.querySelector('#_ie_status'), y = !!(e && [...e.options].some(o => o.value === 'void')); document.querySelector('#_ie_cancel').click(); r(y); }, 1200)); }, V.id); if (can) await editor(V.id, { '#_ie_status': 'void' }); else await B.ev(id => window._setInvoices(l => l.map(x => x.id === id ? Object.assign({}, x, { status: 'void', updatedAt: new Date().toISOString() }) : x)), V.id); await wait(800); }
A = await inv('Bath part one'); C = await inv('Bath part two'); ok(A.status === 'paid' && A.paidDate === '2027-01-08' && A.date === '2026-12-15', '2c invoiced in December, paid in January', [A.status, A.paidDate, A.date]);
ok((C.payments || []).length === 3 && (await inv('Typed twice')).status === 'void', '2d paid, two refunds; the double one is void', [C.payments, (await inv('Typed twice')).status]);

console.log('3 a small job of a running account');
await B.ev(() => window._gcAcctBoard.open('JA')); await H.waitFor(B, () => !!document.querySelector('.gcab [data-a="title"]'), null, 15000); await B.ev(() => document.querySelector('.gcab').click()); await wait(500);
const small = async (t, p) => { await type('.gcab [data-a="title"]', t); await type('.gcab [data-a="price"]', p); await B.ev(() => document.querySelector('.gcab [data-ab="add"]').click()); await wait(900); };
await type('.gcab [data-a="status"]', 'done'); const days = async () => { await type('.gcab [data-a="requestedAt"]', '2026-12-09'); return type('.gcab [data-a="doneAt"]', '2026-12-09'); }; ok(await days() === '2026-12-09', '3a a small job has the day it was done'); await small('Fix kitchen faucet', '200.25'); await wait(500);
ok(await val('.gcab [data-a="status"]') === 'done', '3b the next one starts with the same status', await val('.gcab [data-a="status"]')); await days(); await small('Fix stair light', '125.25');
let W = await B.ev(() => JSON.parse(JSON.stringify(window._gcAcctJob.proj('JA').workOrders))); ok(W.length === 2 && W.every(w => w.doneAt === '2026-12-09' && w.requestedAt === '2026-12-09'), '3c both done on December 9', W.map(w => [w.requestedAt, w.doneAt]));
await B.ev(() => document.querySelector('.gcab [data-ab="show"][data-k="done"]').click()); await wait(300); for (const k of ['WO-1', 'WO-2']) { await B.ev(k => document.querySelector('[data-ab-tick="' + k + '"]').click(), k); await wait(300); }
ok(await val('.gcab [data-ab-invdate]') === '2026-12-09', '3d the invoice starts on the day the work was done', await val('.gcab [data-ab-invdate]')); await wait(400); await shot('small_jobs'); await B.ev(() => document.querySelector('[data-ab="one"]').click()); await wait(1500);
let Q = (await invs()).find(x => x.pid === 'JA') || {}; ok(Q.date === '2026-12-09' && +Q.amt === 325.5, '3e one invoice of December 9 2026', [Q.date, Q.amt]);
await B.ev(() => document.querySelector('.gcab [data-ab="pay"]').click()); await wait(400); await B.ev(() => document.querySelector('[data-ab-ptick]').click()); await wait(400); await type('.gcab [data-p="date"]', '2026-12-22'); await type('.gcab [data-p="checkNo"]', '5511'); await shot('small_jobs_paid'); await B.ev(() => document.querySelector('[data-ab="paysave"]').click()); await wait(2000);
Q = (await invs()).find(x => x.pid === 'JA') || {}; ok(Q.status === 'paid' && String(Q.paidDate).slice(0, 10) === '2026-12-22' && !/^2027/.test(Q.sentDate || ''), '3f paid December 22 2026', [Q.status, Q.paidDate, Q.sentDate]);

console.log('4 a sub bill of December paid in January, a receipt of December 30');
await B.ev(() => { window.__GC_INV_TAB__ = { tab: 'sub' }; window._setView('invoices'); }); await H.waitFor(B, () => [...document.querySelectorAll('button')].some(b => b.textContent === '+ New Invoice' && b.getClientRects().length), null, 20000); await wait(800); await press('Sub Invoices'); await wait(600);
await press('+ New Invoice'); await H.waitFor(B, () => [...document.querySelectorAll('label,div,span')].some(x => x.getClientRects().length && !x.childElementCount && x.textContent.trim() === 'Subcontractor'), null, 15000); await wait(700); await lab('Project', J.id); await wait(200); await lab('Subcontractor', 'Demo Tile Sub'); await lab('Date Received', '2026-12-18'); await lab('Amount', '600'); await lab('Description', 'Bath tile'); await wait(200); await B.ev(() => { const b = [...document.querySelectorAll('button')].filter(b => b.getClientRects().length && b.textContent.trim() === 'Save').pop(); b && b.click(); }); await wait(1500);
await press('✅ Approve'); await wait(1200); await type('[data-yb-paid]', '2027-01-07'); await B.ev(() => { const b = [...document.querySelectorAll('button')].filter(x => x.getClientRects().length && /💰 Pay$/.test(x.textContent.trim())); if (b[0]) b[0].click(); }); await wait(1500);
const S = (await invs()).find(x => x.type === 'sub') || {}; ok(S.status === 'paid' && S.paidDate === '2027-01-07' && S.date === '2026-12-18', '4a the bill', [S.status, S.paidDate, S.date]);
await B.ev(id => window._gcFieldLogExpense((window._crm.projects || []).find(p => p.id === id)), J.id); await wait(400); await type('#_lePrice', '45.25'); await type('#_leStore', 'Demo Lumber'); await type('#_leDate', '2026-12-30'); await press('Save', '#_gcLogExpOv') || await press('Log', '#_gcLogExpOv'); await H.waitFor(B, () => (window._crm.expenses || []).some(x => /Demo Lumber/.test(x.vendor || '')), null, 25000); await wait(1500);

console.log('5 both years, by hand');
/* billed 2026 = 1,234.56 + 800.10 + 325.50 = 2,360.16 · billed 2027 = 500.00 (the void 999.99 in neither)
   received 2026 = 800.10 − 100.05 + 325.50 = 1,025.55 · received 2027 = 1,234.56 − 50.02 = 1,184.54
   costs, on the day of the bill or receipt: 2026 = 600.00 + 45.25 = 645.25 · 2027 = 0 · paid to the sub: 2026 = 0 · 2027 = 600.00 */
const M = await B.ev(() => { const o = {}; for (const y of ['2026', '2027']) { const r = { from: y + '-01-01', to: y + '-12-31' }, m = k => { const z = window._gcAcctModel({ range: r, basis: k }).pnl; return [z.revenue, z.jobCosts + z.overhead].map(v => Math.round(v * 100) / 100); };
  o[y] = { cash: m('cash'), billed: m('accrual'), pl: Math.round(window._gcPnL({ basis: 'cash', from: r.from, to: r.to }).revenue * 100) / 100, plb: Math.round(window._gcPnL({ basis: 'accrual', from: r.from, to: r.to }).revenue * 100) / 100, sub: window._gcYB.subPaid(y).filter(x => x.name === 'Demo Tile Sub').reduce((a, x) => a + x.amount, 0) }; } return o; });
ok(M[2026].billed[0] === 2360.16 && M[2027].billed[0] === 500, '5a billed: 2,360.16 · 500.00', M); ok(M[2026].cash[0] === 1025.55 && M[2027].cash[0] === 1184.54, '5b received: 1,025.55 · 1,184.54', M);
ok(M[2026].pl === 1025.55 && M[2027].pl === 1184.54 && M[2026].plb === 2360.16 && M[2027].plb === 500, '5c the P&L says the same, both ways', M); ok(M[2026].cash[1] === 645.25 && M[2027].cash[1] === 0, '5d costs: 645.25 · 0', M); ok(M[2026].sub === 0 && M[2027].sub === 600, '5e paid to the sub: 0 · 600.00', M);

console.log('6 nothing went out');
const read = /^(get|list|status|state|read|load|config|check|look|count|ping|peek|info|who|me|feed|meta|has|find|search|sync|log|beat)/i, calls = (B.fn || []).filter(f => f.method === 'POST').map(f => [f.name, typeof f.body === 'object' && f.body ? String(f.body.action || f.body.op || f.body.do || '') : '', JSON.stringify(f.body || '').slice(0, 140)]);
const out = calls.filter(c => /sms|text|twilio|mail|resend|push|notify|blast|invsend|announce/i.test(c[0] + ' ' + c[1]) && !read.test(c[1])); console.log('  calls: ' + JSON.stringify([...new Set(calls.map(c => c[0] + (c[1] ? ':' + c[1] : '')))])); ok(!out.length, '6a no text, e-mail or notice was asked for', out.slice(0, 6));
ok(!B.errs.filter(e => !/ResizeObserver/.test(e)).length, '6b no page errors', B.errs.slice(0, 4));
console.log((fail ? 'FAILED ' : 'OK ') + pass + ' passed, ' + fail + ' failed'); globalThis.Date = R; try { await B.b.close(); } catch (e) {} process.exit(fail ? 1 : 0);
