// test_YEARROLL.mjs <build-dir> — the CRM's first year turn (Dec 31 2026 → Jan 1 2027) on a moved clock. MADE-UP data only.
// Owner rule (cash basis): income counts in the year the payment is RECEIVED, spending on its receipt / spend date; A/R aging runs
// from the invoice's due date. Central time is 6 h behind UTC in winter: 6 PM Dec 31 Central is already Jan 1 in UTC.
//   F. the server's date math with an injected clock (no browser): A/R reminder stages 7 / 15 / 30 and the PM call at 45 across the
//      boundary, the Monday scorecard for Dec 28 – Jan 3 (collected + A/R aging), tax calendar (Q4 2026 941, Dec 2026 deposit, W-2 /
//      1099 for 2026, Jan 1 holiday), ISO weeks (2026-W53), last month on Jan 1, payroll Friday Jan 1, money-in day in Central,
//      PO numbers unique.
//   B. the page on a moved clock (page Date and the test's own Date move together, so sign-in tokens stay good):
//      2026-12-31 19:00 CT (= Jan 1 01:00 UTC), 2026-12-31 23:59 CT, 2027-01-01 00:01 CT, 2027-01-04, 2027-01-15 —
//      "today" helpers, Accounting (P&L by year, cash and accrual, job costing per year, A/R aging), Classic P&L "This year" /
//      "Last year", week labels, the backup reminder over the W53 week, the payroll year warning, invoice numbers, dashboard (report only).
import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BUILD = path.resolve(process.argv[2] || ROOT);
const FN = path.join(BUILD, 'netlify/functions');
const require = createRequire(import.meta.url);

/* ── one clock for the test process and the page: real time + OFF ── */
const RealDate = Date; let OFF = 0;
class FakeDate extends RealDate { constructor(...a){ if (a.length) super(...a); else super(RealDate.now() + OFF); } static now(){ return RealDate.now() + OFF; } }
FakeDate.parse = RealDate.parse; FakeDate.UTC = RealDate.UTC;
globalThis.Date = FakeDate;
const setNow = iso => { OFF = RealDate.parse(iso) - RealDate.now(); };

let pass = 0, fail = 0; const info = [];
const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const note = (m, i) => { info.push(m); console.log('  · ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const T = { eve: '2027-01-01T01:00:00Z', d31: '2027-01-01T05:59:00Z', j1: '2027-01-01T06:01:00Z', j4: '2027-01-04T18:00:00Z', j15: '2027-01-15T18:00:00Z' };

/* ════════ F. functions ════════ */
console.log('F. server date math (injected clock)');
const A = require(path.join(FN, '_lib/auto-common.js'));
ok(A.central(RealDate.parse(T.eve)).ymd === '2026-12-31' && A.central(RealDate.parse(T.d31)).ymd === '2026-12-31' && A.central(RealDate.parse(T.j1)).ymd === '2027-01-01',
  'F1 Central day: Dec 31 7 PM / 11:59 PM CT stay 2026-12-31 though UTC is Jan 1; 12:01 AM CT is 2027-01-01');
const AR = require(path.join(FN, '_lib/auto-ar.js'));
const due = '2026-12-20', st = day => AR.stageFor(A.daysBetween(due, day));
ok(st('2026-12-26') === 0 && st('2026-12-27') === 7 && st('2027-01-03') === 7 && st('2027-01-04') === 15 && st('2027-01-18') === 15 && st('2027-01-19') === 30,
  'F2 past-due reminders for a 2026 invoice (due Dec 20) fire at 7 days (Dec 27), 15 (Jan 4 2027), 30 (Jan 19 2027)', [st('2026-12-27'), st('2027-01-04'), st('2027-01-19')]);
ok(A.daysBetween(due, '2027-02-03') === 45 && A.daysBetween('2026-12-31', '2027-01-01') === 1, 'F3 the PM call at 45 days lands Feb 3 2027; Dec 31 → Jan 1 is one day');
const SC = require(path.join(FN, '_lib/auto-score.js'));
const scData = { leads: [], projects: [{ id: 'J1', name: 'Yearroll Demo Kitchen', status: 'active', contract: 30000 }],
  invoices: [
    { id: 'I1', type: 'client', pid: 'J1', amt: 10000, date: '2026-11-20', dueDate: '2026-12-20', status: 'paid', payments: [{ date: '2026-12-15', amount: 10000 }] },
    { id: 'I3', type: 'client', pid: 'J1', amt: 5000, date: '2026-12-01', dueDate: '2026-12-20', status: 'sent' },
    { id: 'I6', type: 'client', pid: 'J1', amt: 1000, date: '2026-09-01', dueDate: '2026-10-01', status: 'sent' },
    { id: 'I5', type: 'client', pid: 'J1', amt: 4000, date: '2027-01-02', dueDate: '2027-02-01', status: 'sent' }],
  projectPayments: [{ pid: 'J1', date: '2026-12-29', amount: 1200 }, { pid: 'J1', date: '2027-01-02', amount: 800 }, { pid: 'J1', date: '2026-12-27', amount: 999 }] };
const sc = SC.build(scData, { expenses: [], payrollRuns: [], gc_sub_approvals: [], gc_approval_queue: [] }, '2027-01-04');
ok(sc.from === '2026-12-28' && sc.to === '2027-01-03', 'F4 the Monday Jan 4 scorecard covers Mon Dec 28 2026 → Sun Jan 3 2027 (one week, both years)', [sc.from, sc.to]);
ok(sc.collected === 2000, 'F5 … collected = Dec 29 + Jan 2 payments (2,000); Dec 27 is the week before', sc.collected);
ok(sc.ar.current === 4000 && sc.ar.d30 === 5000 && sc.ar.d90p === 1000 && sc.arTotal === 10000, 'F6 … A/R by age across the year: 2027 invoice not due, Dec 20 invoice 15 days late (1–30), Oct 1 invoice 95 days (90+)', sc.ar);
const TC = require(path.join(FN, '_lib/taxcal.js'));
const items = TC.merge({}, 'company').items, it = id => items.find(x => x.id === id);
const occ = (id, a, b) => TC.occurrences(it(id), a, b).map(o => o.label + '@' + o.due);
ok(occ('941q', '2027-01-01', '2027-03-31').join() === 'Q4 2026@2027-02-01', 'F7 Form 941 for Q4 2026 is due Mon Feb 1 2027 (Jan 31 is a Sunday), labeled Q4 2026', occ('941q', '2027-01-01', '2027-03-31'));
ok(occ('941dep', '2027-01-01', '2027-01-31').join() === 'Dec 2026@2027-01-15', 'F8 the December 2026 941 deposit is due Jan 15 2027', occ('941dep', '2027-01-01', '2027-01-31'));
ok(occ('w2', '2027-01-01', '2027-03-31').join() === '2026@2027-02-01' && occ('1099', '2027-01-01', '2027-03-31').join() === '2026@2027-02-01', 'F9 W-2s and 1099-NEC for tax year 2026 are due Feb 1 2027');
ok(TC.holidayName('2027-01-01') === 'New Year’s Day' && !TC.isBizDay('2027-01-01') && TC.isBizDay('2026-12-31'), 'F10 Jan 1 2027 (Friday) is a federal holiday; Dec 31 is a business day');
const PR = require(path.join(FN, '_lib/permit-records.js'));
ok(PR.isoWeek(RealDate.parse(T.d31)) === '2026-W53' && PR.isoWeek(RealDate.parse(T.j1)) === '2026-W53' && PR.isoWeek(RealDate.parse(T.j4)) === '2027-W01',
  'F11 ISO week keys: Dec 31 and Jan 1 are 2026-W53 (one week, not two), Jan 4 is 2027-W01', [PR.isoWeek(RealDate.parse(T.d31)), PR.isoWeek(RealDate.parse(T.j1)), PR.isoWeek(RealDate.parse(T.j4))]);
const MF = require(path.join(FN, 'mkt-feat.js'));
ok(MF._isoWeek('2026-12-28') === MF._isoWeek('2027-01-03') && MF._isoWeek('2027-01-04') !== MF._isoWeek('2027-01-03'), 'F12 the Monday marketing marker: Dec 28 – Jan 3 is one week', [MF._isoWeek('2026-12-28'), MF._isoWeek('2027-01-04')]);
const MC = require(path.join(FN, '_lib/mkt-content.js'));
ok(MC.weekKey(RealDate.parse(T.d31)) === '2026-12-28' && MC.weekKey(RealDate.parse(T.j1)) === '2026-12-28' && MC.weekKey(RealDate.parse(T.j4)) === '2027-01-04', 'F13 marketing week keys (Monday date) do not split at the new year');
ok(PR.lastMonth(RealDate.parse(T.j1 )).key === '2026-12' && PR.lastMonth(RealDate.parse(T.j15)).key === '2026-12', 'F14 "last month" on Jan 1 / Jan 15 2027 is December 2026', PR.lastMonth(RealDate.parse(T.j1)));
const AP = require(path.join(FN, '_lib/auto-pay.js'));
/* patch PAYREVIEW (owner 12/14): payroll is every 2 weeks. With the default first period, the Christmas Friday payday moves to Thu
   Dec 24 and Jan 1 is an off week; a company whose pay week falls on Jan 1 (first period one week later) is paid Thu Dec 31 */
/* patch PAYREL (owner 12/28): from Dec 31 on the paydays are the 1st and the 15th, or the business day before */
const SET1 = { payPaidThrough: '2026-12-23' };
ok(AP.isPayday('2026-12-24') && !AP.isPayday('2026-12-25') && AP.isPayday('2026-12-31', SET1) && !AP.isPayday('2027-01-01', SET1), 'F15 Friday Jan 1 2027 is a bank holiday → paid Thursday Dec 31 (owner 12/9, OWNANS; biweekly since PAYREVIEW — Christmas → Thu Dec 24 too)', { set1: SET1 });
const MI = require(path.join(FN, 'money-intake.js'))._test;
ok(MI.isoDay('2027-01-01T02:30:00Z') === '2026-12-31' && MI.isoDay('2027-01-01T07:00:00Z') === '2027-01-01' && MI.isoDay('2026-12-31') === '2026-12-31',
  'F16 money in at 8:30 PM Dec 31 Central (02:30 UTC Jan 1) is booked on 2026-12-31', [MI.isoDay('2027-01-01T02:30:00Z')]);
const BP = require(path.join(FN, '_lib/bidpo.js'));
{ const data = { projects: [], leads: [] }, seen = {}; let dup = 0; for (let i = 0; i < 300; i++) { const po = BP.nextPO(data, []); if (seen[po]) dup++; seen[po] = 1; data.projects.push({ id: 'P' + i, autoPO: po }); }
  ok(!dup && Object.keys(seen).every(p => /^[A-Z][A-Z]?\d{4}$/.test(p)), 'F17 PO numbers (letter + 4 digits since PO4, no year in them) stay unique across 300 jobs made over the turn'); }

/* ════════ B. the page ════════ */
console.log('B. the page on a moved clock');
const HN = process.env.GC_HARNESS_N || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HN).href);
const { computer, signIn, sleep, cset, resetCloud, waitFor } = H;
setNow(T.eve);
const INIT = `(function(){ var R = Date, K = '__yr_off', off = ${OFF};
  try { var v = sessionStorage.getItem(K); if (v != null && v !== '') off = +v; } catch (e) {}
  class F extends R { constructor(...a){ if (a.length) super(...a); else super(R.now() + off); } static now(){ return R.now() + off; } }
  F.parse = R.parse; F.UTC = R.UTC;
  window.Date = new Proxy(F, { apply: function(){ return new R(R.now() + off).toString(); } });
  window.__yrSetNow = function(ms){ off = ms - R.now(); try { sessionStorage.setItem(K, String(off)); } catch (e) {} };
})();`;
const old = '2026-11-01T12:00:00.000Z';
resetCloud();
cset('users', [{ id: 'u1', name: 'Yearroll Owner', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }]);
const P = (id, o) => Object.assign({ id, status: 'Active', type: 'Residential Reno', created: '2026-10-05', createdAt: old, updatedAt: old, savedAt: old, pm: 'Yearroll Owner', contractSigned: true }, o);
cset('projects', [P('J1', { name: 'Yearroll Demo Kitchen', client: 'Pat Yearroll', address: '101 Ledger Ln, Memphis, TN', contract: 30000, autoPO: 'Y101' }),
  P('J2', { name: 'Yearroll Demo Roof', client: 'Lee Yearroll', address: '202 Ledger Ln, Memphis, TN', contract: 6000, autoPO: 'Y202', status: 'completed' })]);
const INV = [
  { id: 'I1', type: 'client', pid: 'J1', po: 'Y101', client: 'Pat Yearroll', invNum: '3001', amt: 10000, date: '2026-11-20', sentDate: '2026-11-20', dueDate: '2026-12-20', due: '2026-12-20', status: 'paid', paid: true, paidDate: '2026-12-15', payments: [{ id: 'p1', date: '2026-12-15', amount: 10000 }], desc: 'Draw 1' },
  { id: 'I2', type: 'client', pid: 'J1', po: 'Y101', client: 'Pat Yearroll', invNum: '3002', amt: 8000, date: '2026-12-26', sentDate: '2026-12-26', dueDate: '2027-01-25', due: '2027-01-25', status: 'paid', paid: true, paidDate: '2027-01-05', payments: [{ id: 'p2', date: '2027-01-05', amount: 8000 }], desc: 'Draw 2 — sent Dec 26, paid in January' },
  { id: 'I3', type: 'client', pid: 'J1', po: 'Y101', client: 'Pat Yearroll', invNum: '3003', amt: 5000, date: '2026-12-01', sentDate: '2026-12-01', dueDate: '2026-12-20', due: '2026-12-20', status: 'sent', desc: 'Draw 3 — still owed' },
  { id: 'I4', type: 'client', pid: 'J2', po: 'Y202', client: 'Lee Yearroll', invNum: '3004', amt: 2000, date: '2026-12-10', sentDate: '2026-12-10', dueDate: '2027-01-09', due: '2027-01-09', status: 'paid', paid: true, paidDate: '2027-01-04', desc: 'Final — marked paid Jan 4, no payment lines' },
  { id: 'I5', type: 'client', pid: 'J1', po: 'Y101', client: 'Pat Yearroll', invNum: '3005', amt: 4000, date: '2027-01-02', sentDate: '2027-01-02', dueDate: '2027-02-01', due: '2027-02-01', status: 'sent', desc: 'Draw 4 — 2027' },
  { id: 'S1', type: 'sub', pid: 'J1', po: 'Y101', sub: 'Yearroll Demo Electric', invNum: '901', amt: 2500, date: '2026-12-28', recvDate: '2026-12-28', status: 'paid', paid: true, paidDate: '2027-01-06', desc: 'rough electric (bill Dec 28, paid Jan 6)' }
].map(x => Object.assign({ updatedAt: old, savedAt: old }, x));
cset('invs', INV); cset('invoices', INV);
cset('expenses', [
  { id: 'X1', pid: 'J1', vendor: 'Yearroll Lumber', desc: 'cabinets', amt: 1500, category: 'Materials', date: '2026-12-20', status: 'approved', updatedAt: old },
  { id: 'X2', pid: 'J1', vendor: 'Yearroll Lumber', desc: 'trim', amt: 700, category: 'Materials', date: '2027-01-03', status: 'approved', updatedAt: old },
  { id: 'X3', pid: '', vendor: 'Yearroll Shirts', desc: 'Office shirts', amt: 300, category: 'Office/Admin', overhead: true, date: '2026-12-31', status: 'approved', updatedAt: old }]);
cset('gcAcctRegister', []); cset('gc_tombstones', {}); cset('payrollRuns', []); cset('timesheets', []); cset('estimates', []); cset('leads', []); cset('schedule', []);
cset('payrollSettings', { payPaidThrough: '2026-12-26' });   /* patch PAYREL: needed before a payroll is figured */ cset('payrollProfiles', [{ id: 'PP1', name: 'Yearroll Office', payType: 'salary', annualSalary: 52000, period: 'weekly', filing: 'single', active: true }]);

const B = await computer('owner', { build: BUILD, init: [INIT] });
const pg = B.page();
const nowAt = async iso => { setNow(iso); await B.ev(ms => window.__yrSetNow(ms), RealDate.parse(iso)); };
ok(await signIn(B, 'wjohnson@grayco-cs.com', 30000), 'B0 the owner signs in at Dec 31 2026 7:00 PM Central (already Jan 1 in UTC)');
await waitFor(B, () => !!(window._crm && (window._crm.invoices || []).length >= 6 && window._gcAcctModel && window._gcPnL), null, 60000);
await sleep(4000);
const pageNow = await B.ev(() => ({ iso: new Date().toISOString(), local: new Date().toString() }));
ok(/^2027-01-01T01:/.test(pageNow.iso) && /Dec 31 2026 19:/.test(pageNow.local), 'B1 the page clock is Dec 31 7 PM Central = Jan 1 01:00 UTC', pageNow);

/* B2: the "today" the page writes on money records is the Central day */
await waitFor(B, () => !!window.__gcYearRoll, null, 30000);
const loc = await B.ev(() => { const t = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10), utc = new Date().toISOString().slice(0, 10);
  return { t, utc, yr: !!window.__gcYearRoll }; });
ok(loc.t === '2026-12-31' && loc.utc === '2027-01-01' && loc.yr, 'B2 at 7 PM Dec 31 the local day the patched pages write is 2026-12-31 (the UTC day would be 2027-01-01)', loc);
const src = await B.ev(async () => (await (await fetch('/index.html')).text()));
const left = (src.match(/function (?:today|todayISO)\s*\(\)\s*\{\s*return new Date\(\)\.toISOString\(\)\.slice\(0, ?10\)/g) || []).length
  + (src.match(/(?<![\w$])(?:recvDate|paidDate|paidOn|date|due|dueDate|invoiceDate|payDate)\s*(?::|=(?!=))\s*new Date\(\)\.toISOString\(\)\.slice\(0, ?10\)/g) || []).length;
ok(left === 0, 'B3 no "today" helper or money-record date in the page is taken from the UTC clock any more', left);

/* B4–B9: Accounting by year (cash basis = the owner's rule) */
const M = (from, to, basis) => B.ev(([from, to, basis]) => { const m = window._gcAcctModel({ range: { from, to }, basis }); const J = id => m.jobs.rows.find(r => r.pid === id) || null;
  return { rev: m.pnl.revenue, job: m.pnl.jobCosts, oh: m.pnl.overhead, net: m.pnl.net, ar: m.ar.totals, arRows: m.ar.rows.map(r => [r.id, r.balance, r.late]),
    j1: J('J1') && { billed: J('J1').billed, costs: J('J1').costs }, j2: J('J2') && { billed: J('J2').billed, costs: J('J2').costs } }; }, [from, to, basis]);
const Y26 = ['2026-01-01', '2026-12-31'], Y27 = ['2027-01-01', '2027-12-31'];
const results = {};
/* the page settles first (sub-bill cost rows arrive a moment after the invoices) */
{ let prev = '', n = 0; for (let i = 0; i < 20 && n < 2; i++) { const x = JSON.stringify(await M(...Y26, 'cash')); n = x === prev ? n + 1 : 0; prev = x; await sleep(2000); } }
for (const [k, iso] of [['d31', T.d31], ['j1', T.j1], ['j4', T.j4], ['j15', T.j15]]) {
  await nowAt(iso); await sleep(1500);
  const c26 = await M(...Y26, 'cash'), c27 = await M(...Y27, 'cash'), a26 = await M(...Y26, 'accrual'), a27 = await M(...Y27, 'accrual');
  results[k] = { c26, c27, a26, a27 };
}
const R = results.j4;
ok(R.c26.rev === 10000 && R.c27.rev === 10000, 'B4 cash: 2026 income = Draw 1 paid Dec 15 (10,000); 2027 income = Draw 2 (sent Dec 26, paid Jan 5) + the final marked paid Jan 4 (10,000)', { c26: R.c26.rev, c27: R.c27.rev });
ok(R.a26.rev === 25000 && R.a27.rev === 4000, 'B5 accrual (for comparison): 2026 invoiced 10,000 + 8,000 + 5,000 + 2,000; 2027 invoiced 4,000', { a26: R.a26.rev, a27: R.a27.rev });
ok(R.c26.job + R.c26.oh === 4300 && R.c27.job + R.c27.oh === 700, 'B6 costs by receipt date: 2026 = cabinets 1,500 + sub bill (Dec 28) 2,500 + shirts 300; 2027 = trim 700',
  { c26: [R.c26.job, R.c26.oh], c27: [R.c27.job, R.c27.oh], a26: [R.a26.job, R.a26.oh] });
ok(R.c26.j1 && R.c27.j1 && R.c26.j1.costs === 4000 && R.c27.j1.costs === 700, 'B7 job costing per year for the job spanning both years: 2026 costs 4,000, 2027 costs 700', { c26: R.c26.j1, c27: R.c27.j1 });
note('job costing "billed" per year (Accounting → Jobs, cash basis)', { y2026: R.c26.j1 && R.c26.j1.billed, y2027: R.c27.j1 && R.c27.j1.billed, accrual2026: R.a26.j1 && R.a26.j1.billed });
const same = ['d31', 'j1', 'j4', 'j15'].every(k => results[k].c26.rev === R.c26.rev && results[k].c27.rev === R.c27.rev && results[k].c26.job === R.c26.job);
ok(same, 'B8 the per-year totals are the same at 11:59 PM Dec 31, 12:01 AM Jan 1, Jan 4 and Jan 15 (the clock does not move money between years)',
  Object.fromEntries(Object.entries(results).map(([k, v]) => [k, [v.c26.rev, v.c27.rev, v.c26.job, v.c27.job]])));
const arOf = k => { const r = results[k].c27.arRows; const g = id => (r.find(x => x[0] === id) || [])[2]; return { I3: g('I3'), I5: g('I5'), all: results[k].c27.ar.all }; };   /* days late */
const a31 = arOf('d31'), a4 = arOf('j4'), a15 = arOf('j15');
ok(a4.all === 9000 && a15.all === 9000, 'B9 A/R across the turn: the 2026 invoice still owed (5,000) + the 2027 invoice (4,000) = 9,000 at Jan 4 and Jan 15', [a31, a4, a15]);
ok(a31.I3 === 11 && a4.I3 === 15 && a15.I3 === 26 && a4.I5 < 0 && a15.I5 < 0, 'B10 … the Dec 20-due 2026 invoice is 11 days late at 11:59 PM Dec 31, 15 on Jan 4, 26 on Jan 15 (aging counts on over the year); the 2027 invoice is not due', [a31, a4, a15]);

/* B11: the P&L engine (More tools → Classic P&L, cash basis) by year — an invoice marked paid with no payment lines counts on its paid date */
await nowAt(T.j15);
const pl = await B.ev(() => { const f = (a, b) => window._gcPnL({ basis: 'cash', from: a, to: b }).revenue; return { y26: f('2026-01-01', '2026-12-31'), y27: f('2027-01-01', '2027-12-31') }; });
ok(pl.y26 === 10000 && pl.y27 === 10000, 'B11 P&L engine, cash: 2026 = 10,000 (Draw 1); 2027 = 8,000 (Draw 2, paid Jan 5) + 2,000 (marked paid Jan 4 with no payment lines — before YEARROLL it counted on its Dec 10 invoice date)', pl);
note('📊 job P&L screen (More tools → P&L, _gcOpenPnL) is ALL-TIME per job — it has no year picker (invoice totals, not by year)');

/* B13: week labels */
const wk = {};
const isoSrc = (/function _gcISOWeek\(\)\{[\s\S]*?\n\}/.exec(src) || [''])[0];   /* the weekly close checklist's own function (inside a closure in the page) */
for (const [k, iso] of [['d31', T.d31], ['j1', T.j1], ['j4', T.j4]]) { await nowAt(iso); wk[k] = await B.ev(f => { try { return (0, eval)('(' + f + ')')(); } catch (e) { return String(e); } }, isoSrc); }
ok(wk.d31 === '2026-W53' && wk.j1 === '2026-W53' && wk.j4 === '2027-W01', 'B13 the weekly close checklist week: Dec 31 and Jan 1 are 2026-W53, Jan 4 is 2027-W01', wk);

await nowAt(T.j4);
/* B15: payroll — January checks on last year's settings are flagged */
await waitFor(B, () => !!(window._gcOpenPayrollTab && window.__GC_PAY && window.__GC_PAY.isAdmin()), null, 60000); await sleep(1500);
await B.ev(() => window._gcOpenPayrollTab('run')); await sleep(1500);
await waitFor(B, () => !!document.querySelector('#_pCalc'), null, 20000);
await B.ev(() => { const v = (s, x) => { const e = document.querySelector(s); if (e) e.value = x; }; v('#_pFrom', '2026-12-27'); v('#_pTo', '2027-01-09'); v('#_pPay', '2027-01-15'); const c = document.querySelector('#_pCalc'); if (c) c.click(); });
let warn = await waitFor(B, () => { const w = document.querySelector('[data-yearroll-warn]'); return w ? w.textContent : null; }, null, 20000);
if (!warn) warn = await B.ev(() => 'NO WARNING: ' + JSON.stringify({ pay: !!window.__GC_PAY, admin: !!(window.__GC_PAY && window.__GC_PAY.isAdmin && window.__GC_PAY.isAdmin()), calc: !!document.querySelector('#_pCalc'), out: !!document.querySelector('#_pOut'), outText: ((document.querySelector('#_pOut') || {}).innerText || '').slice(0, 300), tabs: [...document.querySelectorAll('button')].filter(b => /Run Payroll|Calculate/.test(b.textContent)).map(b => b.textContent).slice(0, 4) }));
ok(warn && /dated 2027/.test(warn) && /2026/.test(warn), 'B15 Run Payroll for checks dated Jan 15 2027 with settings still on 2026 shows the yellow "update Payroll → Settings for 2027" warning', warn);

/* B14: the backup reminder does not come back on Jan 1 after a backup on Mon Dec 28 */
await nowAt(T.j1);
await B.ev(() => { try { localStorage.setItem('gc_last_dl_backup', new Date(2026, 11, 28, 10).toISOString()); } catch (e) {} const n = document.getElementById('_gcBackupNag'); if (n) n.remove(); });
await pg.reload({ waitUntil: 'domcontentloaded', timeout: 120000 }); await waitFor(B, () => !!(window._crm && window._gcAcctModel), null, 60000); await sleep(6000);
const nag1 = await B.ev(() => !!document.getElementById('_gcBackupNag'));
ok(!nag1, 'B14 backed up Mon Dec 28 → no "weekly backup" banner on Fri Jan 1 (same ISO week)', nag1);
await nowAt(T.j4); await pg.reload({ waitUntil: 'domcontentloaded', timeout: 120000 }); await waitFor(B, () => !!(window._crm && window._gcAcctModel), null, 60000); await sleep(6000);
const nag4 = await B.ev(() => !!document.getElementById('_gcBackupNag'));
note('backup banner on Mon Jan 4 (a new week; shows only if the reminder runs on load): ' + nag4);

/* B16: invoice numbers */
const nums = await B.ev(() => { const I = (window._crm.invoices || []).filter(i => i && i.type !== 'sub'); return I.map(i => String(i.invNum || i.num || i.number || '')); });
ok(nums.length >= 5 && new Set(nums).size === nums.length, 'B16 client invoice numbers stay unique across 2026 and 2027 (no reset at the new year)', nums);
note('invoice numbers: the CRM does not number invoices by year — a number comes from QuickBooks / the paper (invNum). An invoice WITHOUT one shows "INV-<PO>", the same for every draw on that job, in 2026 and 2027 (owner / accountant decision)');

/* B17: dashboard (other branch owns the money tiles — report only) */
await B.ev(() => window._setView && window._setView('dashboard')); await sleep(3000);
const dash = await B.ev(() => { const m = document.querySelector('#root main') || document.body; return (m.innerText || '').replace(/\s+/g, ' ').match(/[^$]{0,40}\$[\d,]+[^$]{0,10}/g) || []; });
note('dashboard money at Jan 15 2027 (report only — the contotal branch changes these tiles)', dash.slice(0, 12));

const errs = (B.errs || []).filter(e => !/ResizeObserver/.test(e));
ok(!errs.length, 'B18 no page errors on the moved clock', errs.slice(0, 5));
globalThis.Date = RealDate;
try { await B.b.close(); } catch (e) {}
console.log((fail ? 'FAILED ' : 'OK ') + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
