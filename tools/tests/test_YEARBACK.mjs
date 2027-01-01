// test_YEARBACK.mjs <build-dir> [shots-dir]   WHO=office|phone
// Owner 12/28: "I also will be entering information into 2026 when I'm in 2027 … make sure it accounts in the year we're adding info in."
// Offline, made-up people, jobs and amounts; the clock of the test and of the page stands at Jan 14 2027, 10 AM in Memphis.
//   office: a job, an invoice, a check, a sub bill (approved and paid) and an expense from October 2026 typed in with their own dates; also money of
//           Dec 31 2026 7 PM and Jan 1 2027; the totals of both years against numbers added up by hand, on every page with a year; nothing sent;
//           the next form keeps the last day; "Counts in 2026"; a new job of today is not marked.
//   phone:  the same job form and Job info on a phone, and a receipt with its own day.
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || process.env.GC_SHOTS || '', WHO = process.env.WHO || 'office';
const R = Date, OFF = R.parse('2027-01-14T16:00:00Z') - R.now();
class F extends R { constructor(...a){ if (a.length) super(...a); else super(R.now() + OFF); } static now(){ return R.now() + OFF; } } F.parse = R.parse; F.UTC = R.UTC; globalThis.Date = F;
const INIT = `(function(){ var R = Date, off = ${OFF}; class F extends R { constructor(...a){ if (a.length) super(...a); else super(R.now() + off); } static now(){ return R.now() + off; } } F.parse = R.parse; F.UTC = R.UTC;
  window.Date = new Proxy(F, { apply: function(){ return new R(R.now() + off).toString(); } }); })();`;
const H = await import(pathToFileURL(path.resolve(build, 'tools/tests/lib/wN/harness_demo.mjs')).href);
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 800))); };
const wait = H.sleep, ADM = Object.keys(H.ACCOUNTS).find(k => H.ACCOUNTS[k].role === 'admin'), was = '2026-11-02T15:00:00.000Z';
H.resetCloud();
H.cset('users', [{ id: 'u1', name: H.ACCOUNTS[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }]);
H.cset('subs', [{ id: 'SB1', isSub: true, name: 'Demo Tile Sub', company: 'Demo Tile Sub', trade: 'Tile', w9: true, insExp: '2027-12-31', wcExp: '2027-12-31', wcExempt: true, status: 'active' }]);
const job = (id, name, o) => Object.assign({ id, name, client: name + ' Customer', clientPhone: '901-555-0100', address: '10 Sample ' + id + ' St, Memphis, TN', type: 'Residential Reno', status: 'active', contractSigned: true, created: '2026-11-02', createdAt: was, updatedAt: was, savedAt: was, companyId: 'construction' }, o || {});
H.cset('projects', [job('JA', 'Sample Porch', { contract: 9000, autoPO: 'P101' }),
  job('JE', 'Sample New Year Eve Bath', { contract: 700, autoPO: 'P102', status: 'completed', completedAt: '2027-01-01T01:00:00.000Z' })]);   /* done Dec 31 at 7 PM */
const inv = (id, o) => Object.assign({ id, pid: 'JE', po: 'P102', invNum: id, type: 'client', client: 'Sample New Year Eve Bath Customer', desc: id, status: 'paid', paid: true, updatedAt: was, savedAt: was, companyId: 'construction' }, o);
const I0 = [inv('E1', { amt: 700, date: '2026-12-31', sentDate: '2026-12-31', paidDate: '2026-12-31', payments: [{ id: 'p1', amount: 700, date: '2027-01-01T01:00:00.000Z' }], amountPaid: 700 }),
  inv('N1', { amt: 300, date: '2027-01-01', sentDate: '2027-01-01', paidDate: '2027-01-01', payments: [{ id: 'p2', amount: 300, date: '2027-01-01' }], amountPaid: 300 }),
  /* a sub bill paid half in December and half in January: 400 + 400 */
  { id: 'S0', type: 'sub', pid: 'JA', po: 'P101', sub: 'Demo Tile Sub', subId: 'SB1', invNum: 'T1', amt: 800, date: '2026-12-10', recvDate: '2026-12-10', status: 'paid', paid: true, paidDate: '2027-01-08', payments: [{ id: 'q1', amount: 400, date: '2026-12-18' }, { id: 'q2', amount: 400, date: '2027-01-08' }], updatedAt: was, savedAt: was }];
H.cset('invs', I0); H.cset('invoices', I0);
H.cset('expenses', [{ id: 'XS0', pid: 'JA', type: 'expense', subType: 'sub-invoice', _fromSub: true, subInvId: 'S0', vendor: 'Demo Tile Sub', desc: 'Sub Invoice P101', amt: 800, category: 'Subcontractor', status: 'paid', date: '2026-12-10', updatedAt: was }]);
for (const k of ['schedule', 'leads', 'estimates', 'gc_office_tasks', 'projectDocs', 'gc_approval_queue', 'changeOrders', 'cos', 'gcAcctRegister', 'payrollRuns', 'timesheets', 'projectPayments', 'customers']) H.cset(k, []);
const B = await H.computer('yb-' + WHO, { build, mobile: WHO === 'phone', init: [INIT], viewport: WHO === 'phone' ? undefined : { width: 1440, height: 900 } });
ok(await H.signIn(B, ADM, 30000), '0 signed in on Jan 14 2027'); await H.waitFor(B, () => !!(window._crm && (window._crm.invoices || []).length >= 3 && (window._crm.projects || []).length >= 2 && window._gcOpenNewProject && window._gcAcctModel), null, 60000); await wait(4000);
const shot = async n => { if (SHOTS) try { await B.page().screenshot({ path: path.join(SHOTS, n + '.png') }); } catch (e) {} };
const J = n => B.ev(n => JSON.parse(JSON.stringify((window._crm.projects || []).find(p => p.name === n) || null)), n), invs = () => B.ev(() => JSON.parse(JSON.stringify(window._crm.invoices || [])));
/* type into a box the way a person does: focus, set, input + change */
const type = (sel, v) => B.ev(([sel, v]) => { const L = [...document.querySelectorAll(sel)].filter(x => x.getClientRects().length), el = L[L.length - 1]; if (!el) return 'no ' + sel; if (el.type === 'checkbox') { if (el.checked !== v) el.click(); return el.checked; }
  const P = el.tagName === 'SELECT' ? HTMLSelectElement : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement; el.focus(); Object.getOwnPropertyDescriptor(P.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return el.value; }, [sel, v]);
const val = sel => B.ev(sel => { const L = [...document.querySelectorAll(sel)].filter(x => x.getClientRects().length), el = L[L.length - 1]; return el ? (el.type === 'checkbox' ? el.checked : el.value) : null; }, sel);
const near = sel => B.ev(sel => { const L = [...document.querySelectorAll(sel)].filter(x => x.getClientRects().length), el = L[L.length - 1], n = el && el.nextElementSibling; return n && n.className === 'gc-yb-h' ? n.textContent : ''; }, sel);
const press = (txt, root) => B.ev(([t, r]) => { const L = [...(r ? document.querySelector(r) || document : document).querySelectorAll('button')].filter(b => b.getClientRects().length && b.textContent.replace(/\s+/g, ' ').trim().indexOf(t) >= 0), b = L[L.length - 1]; if (!b) return false; b.click(); return true; }, [txt, root || '']);
const exact = txt => B.ev(t => { const L = [...document.querySelectorAll('button')].filter(b => b.getClientRects().length && b.textContent.trim() === t), b = L[L.length - 1]; if (!b) return false; b.click(); return true; }, txt);
/* the box under a label on a React form (the open window's one when there are two) */
const lab = async (l, v) => { await B.ev(l => { document.querySelectorAll('[data-t]').forEach(x => x.removeAttribute('data-t')); const L = [...document.querySelectorAll('label,div,span')].filter(x => x.getClientRects().length && x.childElementCount === 0 && x.textContent.replace(/\s+/g, ' ').trim() === l); for (const x of L.reverse()) { let p = x.parentElement; const i = p && p.querySelector('input,select,textarea'); if (i) { i.setAttribute('data-t', '1'); return; } } }, l); return v === undefined ? val('[data-t]') : type('[data-t]', v); };
const SENT = /sms|twilio|send-?email|resend|gmail-?send|invsend|blast/i, sent = () => (B.fn || []).filter(f => SENT.test(f.name) && f.method === 'POST' && !/config|status|check/.test(JSON.stringify(f.body || '').slice(0, 80))).map(f => [f.name, JSON.stringify(f.body).slice(0, 160)]);

console.log('1 the job form');
await B.ev(() => { window._gcOpenNewProject(); }); await H.waitFor(B, () => !!document.querySelector('[data-np="name"]'), null, 15000);
await type('[data-np="cust"]', 'Sample October Customer'); await type('[data-np="ph"]', '901-555-0111'); await type('[data-np="name"]', 'Sample October Deck'); await type('[data-np="status"]', 'completed'); await type('[data-np="contract"]', '5000');
await B.ev(() => { const t = document.querySelector('[data-np="type"]'); t.value = t.options[1].value; t.dispatchEvent(new Event('change', { bubbles: true })); });
ok(await type('[data-np="signed"]', '2026-10-05') === '2026-10-05' && await type('[data-np="fin"]', '2026-10-30') === '2026-10-30', '1a the form has Signed on and Finished on');
ok(await val('[data-np="old"]') === true, '1b "Old job, just adding it in" ticks itself for a day from before the start'); ok(await near('[data-np="signed"]') === 'Counts in 2026', '1c "Counts in 2026" is under the day', await near('[data-np="signed"]'));
await B.ev(() => { const e = document.querySelector('[data-np="old"]'); if (e) e.scrollIntoView({ block: 'center' }); }); await wait(200); await shot('job_form_' + WHO);
await B.ev(() => document.querySelector('[data-np="ok"]').click()); await wait(700); await B.ev(() => { const b = document.querySelector('[data-np="ok"]'); if (b && !b.disabled) b.click(); });
await H.waitFor(B, () => (window._crm.projects || []).some(p => p.name === 'Sample October Deck'), null, 15000); await wait(1500);
let p = await J('Sample October Deck') || {};
ok(p.contractSignedOn === '2026-10-05' && p.completionDate === '2026-10-30' && String(p.completedAt).slice(0, 10) === '2026-10-30' && p.dataEntry && p.dataEntry.via === 'old-job', '1d saved with its own days and the mark', { s: p.contractSignedOn, c: p.completionDate, at: p.completedAt, d: p.dataEntry });
ok(!sent().length, '1e nothing was sent for it', sent());

if (WHO === 'phone') {
  console.log('2 Job info on the phone');
  await B.ev(id => { document.querySelectorAll('.gcji-page').forEach(x => x.remove()); const f = window._gcJobInfo; (f && (f.info || f.open) || f || window._gcOpenJobInfo)(id); }, p.id); await H.waitFor(B, () => !!document.querySelector('.gcji-form'), null, 10000);
  ok(await val('[data-f="contractSignedOn"]') === '2026-10-05' && await val('[data-f="completionDate"]') === '2026-10-30' && await val('.gcji-form [data-yb-old]') === true, '2a the days and the box are there', [await val('[data-f="contractSignedOn"]'), await val('[data-f="completionDate"]')]);
  const w = await B.ev(() => (document.querySelector('.gcji-form [data-yb-why]') || {}).textContent || ''); ok(/Nothing goes out by itself/.test(w) && /old job/.test(w), '2b why it is quiet is said', w);
  await type('[data-f="contractSignedOn"]', '2026-10-06'); await B.ev(() => { const e = document.querySelector('[data-f="contractSignedOn"]'); e && e.scrollIntoView({ block: 'center' }); }); await wait(200); await shot('job_info_phone');
  await B.ev(() => document.querySelector('.gcji-form [data-ji-a="save"]').click()); await wait(1500); p = await J('Sample October Deck'); ok(p.contractSignedOn === '2026-10-06' && p.dataEntry && p.completionDate === '2026-10-30', '2c changed and kept', [p.contractSignedOn, p.dataEntry]);
  await B.ev(() => document.querySelectorAll('.gcji-page').forEach(x => x.remove()));
  console.log('3 a receipt with its own day');
  await B.ev(id => window._gcFieldLogExpense((window._crm.projects || []).find(p => p.id === id)), p.id); await wait(400);
  await type('#_leDate', '2026-10-12'); ok(await near('#_leDate') === 'Counts in 2026', '3a "Counts in 2026"'); await wait(200); await shot('receipt_phone');
  await B.ev(() => { const o = document.getElementById('_gcLogExpOv'); if (o) o.remove(); }); await B.ev(id => window._gcFieldLogExpense((window._crm.projects || []).find(p => p.id === id)), p.id); await B.page().tap('#_lePrice').catch(() => {}); await wait(700);
  ok(await val('#_leDate') === '2026-10-12', '3b the next receipt starts on the day used last', await val('#_leDate'));
} else {
  console.log('2 the invoice');
  await B.ev(() => { window.__GC_INV_TAB__ = { tab: 'client' }; window._setView('invoices'); }); await H.waitFor(B, () => [...document.querySelectorAll('button')].some(b => b.textContent === '+ New Invoice' && b.getClientRects().length), null, 20000); await wait(800);
  await press('Client Invoices'); await wait(500); await press('+ New Invoice'); await wait(800);
  const has = await lab('Invoice Date'); ok(has === '2027-01-14', '2a the invoice form has its own day, starting today', has);
  await lab('Project', p.id || ''); await wait(200); await lab('Invoice Date', '2026-10-20'); await lab('Description', 'Deck, all of it'); await B.ev(() => { document.querySelectorAll('[data-t]').forEach(x => x.removeAttribute('data-t')); }); await lab('Amount', '5000'); await wait(200);
  await lab('Invoice Date'); ok(await near('[data-t]') === 'Counts in 2026', '2b "Counts in 2026"'); await shot('invoice_form');
  await exact('Save'); await wait(1500);
  let I = (await invs()).find(x => x.pid === p.id && x.type === 'client') || {}; ok(I.date === '2026-10-20' && +I.amt === 5000, '2c saved on October 20 2026', { d: I.date, a: I.amt, s: I.status });
  await press('+ New Invoice'); await wait(1500); const nx = await lab('Invoice Date'); ok(nx === '2026-10-20', '2d the next invoice starts on the day used last', nx); await exact('Cancel'); await wait(400);

  console.log('3 the check');
  await B.ev(id => window._gcOpenRecordCheck({ jobId: id }), p.id); await wait(300); await type('#_rcAmt', '5000'); await type('#_rcRef', '1001'); const rd = await type('#_rcDate', '2026-10-28'); ok(rd === '2026-10-28' && await near('#_rcDate') === 'Counts in 2026', '3a Record a check has the day on the check', rd); await shot('payment_form');
  await B.ev(() => document.querySelector('#_rcSave').click()); await wait(2500);
  I = (await invs()).find(x => x.pid === p.id && x.type !== 'sub' && x.status === 'paid') || {}; const pd = (I.payments || [])[0] || {}; ok(I.status === 'paid' && String(I.paidDate).slice(0, 10) === '2026-10-28' && String(pd.date).slice(0, 10) === '2026-10-28', '3b the invoice is paid on October 28 2026', { s: I.status, p: I.paidDate, pay: I.payments });

  console.log('4 the sub bill');
  await press('Sub Invoices'); await wait(600); await press('+ New Invoice'); await H.waitFor(B, () => [...document.querySelectorAll('label,div,span')].some(x => x.getClientRects().length && !x.childElementCount && x.textContent.trim() === 'Subcontractor'), null, 15000); await wait(700); await lab('Project', p.id || ''); await wait(200); await lab('Subcontractor', 'Demo Tile Sub'); await lab('Date Received', '2026-10-15'); await lab('Amount', '1200'); await lab('Description', 'Deck tile'); await wait(200); await exact('Save'); await wait(1500);
  let S = (await invs()).find(x => x.pid === p.id && x.type === 'sub') || {}; ok(S.date === '2026-10-15' && S.recvDate === '2026-10-15', '4a saved on the day it came', { d: S.date, r: S.recvDate });
  await press('✅ Approve'); await wait(1200); let X = await B.ev(id => (window._crm.expenses || []).filter(x => x.subInvId === id).map(x => [x.date, x.amt, x.status]), S.id || '-'); ok(X.length === 1 && X[0][0] === '2026-10-15', '4b its cost counts on that day', X);
  const pb = await type('[data-yb-paid]', '2026-10-30'); ok(pb === '2026-10-30' && await near('[data-yb-paid]') === 'Counts in 2026', '4c the page has "Paid on"', pb); await shot('invoices_paid_on');
  await B.ev(id => { const b = [...document.querySelectorAll('button')].filter(x => x.getClientRects().length && /💰 Pay$/.test(x.textContent.trim())); if (b[0]) b[0].click(); }, S.id); await wait(1500);
  S = (await invs()).find(x => x.id === S.id) || {}; ok(S.status === 'paid' && S.paidDate === '2026-10-30', '4d paid on October 30 2026', { s: S.status, d: S.paidDate });

  console.log('5 an expense');
  await B.ev(id => window._gcFieldLogExpense((window._crm.projects || []).find(p => p.id === id)), p.id || 'JA'); await wait(400); await type('#_lePrice', '250'); await type('#_leStore', 'Demo Lumber'); await type('#_leDate', '2026-10-12'); await press('Save', '#_gcLogExpOv') || await press('Log', '#_gcLogExpOv'); await wait(1500); await B.ev(() => { const o = document.getElementById('_gcLogExpOv'); if (o) o.remove(); });
  await H.waitFor(B, () => (window._crm.expenses || []).some(x => /Demo Lumber/.test(x.vendor || '')), null, 25000);
  X = await B.ev(() => (window._crm.expenses || []).filter(x => /Demo Lumber/.test(x.vendor || x.payee || x.desc || '')).map(x => [x.date, +x.amt || +x.amount])); ok(X.length === 1 && X[0][0] === '2026-10-12', '5a on October 12 2026', X);

  console.log('6 the years, by hand');
  /* 2026 in: 5,000 (Oct 28) + 700 (Dec 31, 7 PM) = 5,700 · 2027 in: 300 · 2026 out: 1,200 + 250 + the December bill 800 = 2,250 · 2027 out: 0 */
  const M = await B.ev(() => { const f = (a, b, k) => { const m = window._gcAcctModel({ range: { from: a, to: b }, basis: k }); return [m.pnl.revenue, m.pnl.jobCosts + m.pnl.overhead]; }; return { c26: f('2026-01-01', '2026-12-31', 'cash'), c27: f('2027-01-01', '2027-12-31', 'cash'), p26: window._gcPnL({ basis: 'cash', from: '2026-01-01', to: '2026-12-31' }).revenue, p27: window._gcPnL({ basis: 'cash', from: '2027-01-01', to: '2027-12-31' }).revenue }; });
  ok(M.c26[0] === 5700 && M.c27[0] === 300, '6a Accounting, money in: 2026 = 5,700.00 · 2027 = 300.00', M); ok(M.c26[1] === 2250 && M.c27[1] === 0, '6b Accounting, costs: 2026 = 2,250.00 · 2027 = 0', M); ok(M.p26 === 5700 && M.p27 === 300, '6c the P&L says the same', M);
  /* 1099, each payment on its day: 2026 = 1,200 + 400 = 1,600 · 2027 = 400 */
  const T = await B.ev(async () => { const out = {}; for (const y of [2026, 2027]) { const n = document.body.children.length; window._gcOpen1099('out', y); for (let k = 0; k < 40; k++) { await new Promise(r => setTimeout(r, 400)); if ([...document.body.children].slice(n).some(x => /Total paid to subs/.test(x.innerText || ''))) break; } const L = [...document.body.children].slice(n), t = L.map(x => x.innerText).join(' '); L.forEach(x => x.remove()); out[y] = (t.match(/Demo Tile Sub[\s\S]{0,60}?\$([\d,.]+)/) || [])[1] || t.slice(0, 300); } return out; });
  ok(/^1,600(\.00)?$/.test(T[2026]) && /^400(\.00)?$/.test(T[2027]), '6d the 1099 list: 2026 = 1,600.00 · 2027 = 400.00, each payment once', T);
  await B.ev(() => { window._setView('projects'); }); for (let k = 0; k < 6; k++) { await wait(1500); if (await B.ev(() => [...document.querySelectorAll('button')].some(b => b.getClientRects().length && /^20\d\d \(\d+\)$/.test(b.textContent.trim())))) break; await B.ev(() => { const b = [...document.querySelectorAll('button')].find(b => b.getClientRects().length && /←\s*All Projects/.test(b.innerText || '')); if (b) b.click(); else window._setView('projects'); }); } await B.ev(() => { const b = [...document.querySelectorAll('button')].find(b => b.getClientRects().length && /^All( |$|\()/.test(b.textContent.trim())); if (b) b.click(); }); await wait(800); const tabs = await B.ev(() => [...document.querySelectorAll('button')].filter(b => b.getClientRects().length && /^20\d\d \(\d+\)$/.test(b.textContent.trim())).map(b => b.textContent.trim()));
  ok(tabs.includes('2026 (2)') && tabs.includes('2027 (1)'), '6e the Projects year tabs: the two finished jobs in 2026, the one still running in this year (YEARTURN)', tabs); await B.ev(() => { const b = [...document.querySelectorAll('button')].find(b => /^2026 \(/.test(b.textContent.trim())); if (b) b.click(); }); await wait(600); await shot('projects_2026');
  /* the picture: the company dashboard of 2026 */
  await B.ev(() => { window._setView('dashboard'); }); await wait(2500); await B.ev(() => { const s = [...document.querySelectorAll('select')].find(s => s.getClientRects().length && [...s.options].some(o => /^2026$/.test(o.textContent.trim())) && /^20\d\d$/.test(s.options[s.selectedIndex].textContent.trim())); if (!s) return; s.value = [...s.options].find(o => o.textContent.trim() === '2026').value; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(1500);
  const dash = await B.ev(() => document.body.innerText.replace(/\s+/g, ' ')); ok(/COLLECTED \(CASH IN\) \$5,700\.00/i.test(dash), '6f the dashboard for 2026: collected 5,700.00', (dash.match(/collected.{0,120}/i) || [])[0]); await shot('year_2026');

  console.log('7 a job of today, and the edit form');
  await B.ev(() => { window._gcOpenNewProject(); }); await H.waitFor(B, () => !!document.querySelector('[data-np="name"]'), null, 15000); await B.ev(() => { const b = document.querySelector('[data-np="more"]'); if (b) b.click(); }); await type('[data-np="start"]', '2027-01-18'); ok(await val('[data-np="old"]') === false, '7a a job that starts January 18 2027 is not marked', await val('[data-np="old"]'));
  await B.ev(() => { const b = document.querySelector('[data-np="x"]'); if (b) b.click(); });
  await B.ev(id => { try { window._navToJob ? window._navToJob(id) : 0; } catch (e) {} }, p.id); await wait(2500); const ln = await B.ev(() => (document.querySelector('[data-yb-line]') || {}).textContent || ''); ok(/marked as an old job/.test(ln), '7b the job page says why it is quiet', ln);
  await press('✏️ Edit Project'); await wait(900); ok(await val('[data-yb-f="signed"]') === '2026-10-05' && await val('[data-yb-old]') === true, '7c Edit project has Signed on and the box', [await val('[data-yb-f="signed"]'), await val('[data-yb-old]')]); await B.ev(() => { const e = document.querySelector('[data-yb-f="signed"]'); e && e.scrollIntoView({ block: 'center' }); }); await wait(300); await shot('edit_project');
  ok(!sent().length, '7d nothing was sent the whole time', sent());
}
ok(!B.errs.filter(e => !/ResizeObserver/.test(e)).length, '9 no page errors', B.errs.slice(0, 4));
console.log((fail ? 'FAILED ' : 'OK ') + pass + ' passed, ' + fail + ' failed'); globalThis.Date = R; try { await B.b.close(); } catch (e) {} process.exit(fail ? 1 : 0);
