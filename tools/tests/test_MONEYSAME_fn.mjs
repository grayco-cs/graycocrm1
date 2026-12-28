// test_MONEYSAME_fn.mjs <build-dir> [out.json] — Verify Job Costs, Tax Center and Company Financials say the same as the shared
//   money rules. Made-up data. out.json: the numbers and the screens' own HTML (for the before / after pictures).
import fs from 'fs'; import { page, world, tally } from './lib/cutpage.mjs';
const P = page(process.argv[2]), T = tally(), ok = T.ok, OUT = {}, admin = [{ id: 'U1', name: 'Office Person', email: 'o@x', role: 'Admin' }], store = { grayco_user: 'Office Person' };
const tile = h => { const o = {}; let m; const r = /(?:font-weight:800;">([^<]*)<\/div><div style="color:#8fa8c4;font-size:11px;">([^<]*)<)|(?:statl">([^<]*)<\/div><div class="gc-da-statv"[^>]*>([^<]*)<)|(?:<span[^>]*>([^<]*)<\/span><span[^>]*>(-?\$[^<]*)<)/g; while ((m = r.exec(h))) o[m[2] || m[3] || m[5]] = m[1] || m[4] || m[6]; return o; };
const screen = w => { const c = w.__made.find(e => /Verify Job Costs|Company Financials/.test(e.innerHTML)); return c ? c.innerHTML : ''; };
const clock = now => { const R = Date; return class extends R { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return R.parse(now); } }; };
const base = w => { w.document.getElementById = () => ({ style: {}, addEventListener() {}, appendChild() {}, set innerHTML(v) { w.__body = v; }, get innerHTML() { return w.__body || ''; } }); for (const t of ['W._gcCostCounts = function(e){', 'W._gcYearMoney = W._gcDashMoney = {']) w.run(P.block(t)); return w; };
const J = { id: 'J1', name: 'Made-up job', contract: 95000, status: 'active' };
/* 5. Verify Job Costs */
{ const w = base(world(P, { users: admin, store, projects: [J], invoices: [
    { id: 'S1', pid: 'J1', type: 'sub', sub: 'Made Up Electric', amt: 18000, status: 'approved' }, { id: 'S2', pid: 'J1', type: 'sub', sub: 'Made Up Electric', amt: 18000, status: 'denied', _pmDenied: true },
    { id: 'S3', pid: 'J1', type: 'supplier', vendor: 'Made Up Supply', amt: 9000, status: 'open' }],
    expenses: [{ id: 'x1', pid: 'J1', amt: 18000, subInvId: 'S1', category: 'Subcontractor', status: 'approved' }, { id: 'x2', pid: 'J1', amt: 5000, category: 'Materials', status: 'approved' }, { id: 'x3', pid: 'J1', amt: 700, category: 'Materials', status: 'denied' }] }));
  w._gcAcctTotal = j => j.contract + 5000;   /* 5,000 approved change order */
  w._gcIsMoneyIn = () => false; w.idbGet = async () => []; w.run(P.block('W._gcCostGate = function(e){')); w.run(P.block('window._gcSpendRows = function(opts)'));   /* patch ONECOST: the shared count, to the cent */
  w.run(P.block('window._gcJobCostsSync = function(pid')); w.run(P.block('window._gcOpenCostVerify = function(jobId){')); w._gcOpenCostVerify('J1');
  const h = screen(w), t = OUT.verify = tile(h); OUT.verifyHtml = h;
  ok(w._gcJobCostsSync('J1') === 32000 && t['Total costs'] === '$32,000.00', '5a Total costs is the job cost rule: 32,000', t);
  ok(t.Subcontractors === '$18,000.00' && t.Suppliers === '$9,000.00' && t.Materials === '$5,000.00', '5b the list adds up: sub 18,000 once, supplier 9,000, materials 5,000', t);
  ok(t.Contract === '$100,000.00' && t['Projected profit'] === '$68,000.00', '5c contract with the approved change order, profit 68,000', t); }
/* 6. Tax Center */
const DATA = { projects: [], cos: [], expenses: [{ date: '2026-11-02', amt: 20000, category: 'Materials', status: 'paid' }], invs: [
  { id: 'a', pid: 'J1', type: 'client', amt: 50000, status: 'paid', date: '2026-11-01', paidDate: '2026-11-20' }, { id: 'b', pid: 'J1', type: 'client', amt: 40000, status: 'partial', amountPaid: 25000, payments: [{ amount: 25000, date: '2026-12-10' }], date: '2026-12-01' },
  { id: 'c', pid: 'J1', type: 'client', amt: 50000, status: 'void', date: '2026-10-01' }, { id: 'd', pid: 'J1', type: 'client', amt: 10000, status: 'draft', date: '2026-12-20' }] };
const tax = (now, box) => { const w = base(world(P, { Date: clock(now), invoices: DATA.invs })); w.DATA = DATA; w.overlay = {}; w._selYear = box; w._selMonth = ''; w.MONTH_NAMES = []; w._gcDAFmt$ = n => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2 });
  for (const f of ['function inSelectedPeriod(', 'function inPeriodPaid(', 'function getAvailableYears(']) w.run(P.cut(f, '}'));
  w.run(P.cut('// ── TAX CENTER ──', '};')); const h = w.renderTax(), t = tile(h); t.year = +(/LLC — (\d+)/.exec(h) || [])[1]; t.pick = [...((/<select id="gc-da-taxyear"[\s\S]*?<\/select>/.exec(h) || [''])[0]).matchAll(/value="(\d+)"/g)].map(m => +m[1]); t.html = h; t.w = w; return t; };
const pub = t => Object.fromEntries(Object.entries(t).filter(([k]) => !/html|^w$/.test(k)));
{ const t = tax('2026-12-30T12:00:00', 2026); OUT.tax = pub(t); OUT.taxHtml = t.html;
  ok(t['Gross Revenue (Billed)'] === '$90,000.00' && t['Collected Revenue (Cash)'] === '$75,000.00' && t['Net Profit (Accrual Basis)'] === '$70,000.00' && t.year === 2026, '6a Dec 30: billed 90,000, collected 75,000, net 70,000 (no void, no draft, part payments in)', pub(t));
  const Y = t.w._gcYearMoney; ok(Y.billed(DATA.invs, 2026) === 90000 && Y.collected(DATA.invs, 2026) === 75000, '6b the same rule as Overview and P&L');
  const q = tax('2027-01-04T12:00:00', 2027); OUT.taxJan = pub(q); ok(q.year === 2026 && q['Gross Revenue (Billed)'] === '$90,000.00' && q['Total Deductible Expenses'] === '$20,000.00', '6c Jan 4 2027 opens on 2026, the year being filed', pub(q));
  ok(q.pick.includes(2026) && q.pick.includes(2027), '6d a year picker is on the Tax page itself', q.pick);
  if (q.w.gcDarkAcct.taxYear) q.w.gcDarkAcct.taxYear('2027'); ok(/LLC — 2027/.test(q.w.__body || '') && /value="2027" selected/.test(q.w.__body), '6e picking 2027 shows 2027');
  ok(tax('2027-04-15T12:00:00', 2027).year === 2026 && tax('2027-04-16T12:00:00', 2027).year === 2027, '6f last year until April 15, then this year');
  ok(/id="gc-tax-year"[^>]*value="2026"/.test(q.html) , '6g the upload box still starts on last year'); }
/* 7. Company Financials */
{ const w = base(world(P, { users: admin, store, projects: [J], invoices: [
    { id: 'a', pid: 'J1', type: 'client', amt: 30000, status: 'paid', paidDate: '2026-11-02', date: '2026-10-20', payments: [{ id: '1', amount: 30000, date: '2026-11-02' }] }, { id: 'b', pid: 'J1', type: 'client', amt: 40000, status: 'partial', date: '2026-11-20', amountPaid: 25000, payments: [{ id: '2', amount: 25000, date: '2026-12-10' }] },
    { id: 'c', pid: 'J1', type: 'client', amt: 10000, status: 'overdue', date: '2026-11-01', due: '2026-12-01' }, { id: 'd', pid: 'J1', type: 'client', amt: 7000, status: 'void', date: '2026-11-01' }, { id: 'e', pid: 'J1', type: 'client', amt: 6000, status: 'draft', date: '2026-11-01' }],
    expenses: [{ id: 'e', pid: 'J1', amt: 20000, date: '2026-11-10', category: 'Materials', status: 'approved' }] }));
  w.run(P.block('window._gcOpenOwnerFinancials = function(){')); w._gcOpenOwnerFinancials(); const h = screen(w), t = OUT.fin = tile(h); OUT.finHtml = h;
  ok(t['Billed (all time)'] === '$80,000' && t.Collected === '$55,000' && t['Net profit'] === '$35,000', '7a billed 80,000, collected 55,000, net 35,000', t);
  ok(t['2026'] === t.Collected, '7b the top says the same as Revenue by Year on the same screen', t['2026']); }
if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(OUT));
T.end();
