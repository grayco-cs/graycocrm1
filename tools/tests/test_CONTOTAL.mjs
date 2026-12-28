// test_CONTOTAL.mjs <build-dir> — patch CONTOTAL (owner 12/9: CONTRACTED did not go up after ~$500k of new jobs; then: the Dashboard is
// CASH BASIS and by year — money in the year it happened, a job running over two years shows in each year with only that year's money).
// Made-up jobs and amounts only.
//   A  the rule (node, the page's own script): Collected = payments received in the year; Contracted = signed in the year + change
//      orders by approval date; Backlog = unbilled contract left on open jobs at the year end; bids / QuickBooks customer rows never
//      count; "$1,234.50" text amounts read; window._gcCountsAsContract wins when the page has it
//   B  the CRM in the harness, owner on the desk computer: the Dashboard tiles for 2025 / 2026 / 2027 — a job with invoices, payments,
//      a change order and costs in 2026 AND 2027 shows in both years with each year's own amounts; the year picker starts on this year
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const build = path.resolve(process.argv[2] || '.');
const INDEX = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

/* ── the data: one job over the New Year (J1), an old job paid in the new year (J2), a bid (J3), a QuickBooks customer row ── */
const PROJECTS = [
  { id: 'J1', name: 'Ridgeview School Addition', client: 'Ridgeview Client', status: 'active', contract: 100000, contractSignedAt: '2026-11-20T15:00:00.000Z', startDate: '2026-12-01', endDate: '2027-02-15', created: '2026-11-01' },
  { id: 'J2', name: 'Maple Porch', client: 'Maple Client', status: 'completed', contract: '$50,000.00', startDate: '2025-06-01', completionDate: '2025-09-01', created: '2025-05-01' },
  { id: 'J3', name: 'Harbor Bid', client: 'Harbor Client', status: 'bidding', contract: 999999, created: '2026-10-01' },
  { id: 'QB_1', name: 'Some QuickBooks Customer', status: 'Active', source: 'QuickBooks', contract: 0, created: '2026-10-01' }];
const INVS = [
  { id: 'I1', type: 'client', pid: 'J1', amt: 30000, date: '2026-12-05', status: 'paid', paid: true, paidDate: '2026-12-20' },
  { id: 'I2', type: 'client', pid: 'J1', amt: 40000, date: '2026-12-28', status: 'paid', paid: true, paidDate: '2027-01-12' },
  { id: 'I3', type: 'client', pid: 'J1', amt: 25000, date: '2027-02-10', status: 'sent' },
  { id: 'I4', type: 'client', pid: 'J2', amt: 50000, date: '2025-08-01', status: 'paid', paid: true, paidDate: '2026-01-15' },
  { id: 'I5', type: 'client', pid: 'J1', amt: 7777, date: '2026-12-01', status: 'void' }];
const COS = [{ id: 'CO1', pid: 'J1', status: 'approved', amount: 10000, approvedAt: '2027-01-05T10:00:00.000Z', desc: 'Extra classroom' },
  { id: 'CO2', pid: 'J1', status: 'pending', amount: 5555, created: '2026-12-02' }];
const EXPENSES = [{ id: 'E1', pid: 'J1', amt: 12000, date: '2026-12-10', vendor: 'Ridgeview Lumber', status: 'approved' },
  { id: 'E2', pid: 'J1', amt: 8000, date: '2027-01-20', vendor: 'Ridgeview Concrete', status: 'approved' }];
const WANT = {
  2025: { collected: 0, billed: 50000, contracted: 50000, backlog: 0, costs: 0 },
  2026: { collected: 80000, billed: 70000, contracted: 100000, backlog: 30000, costs: 12000 },
  2027: { collected: 40000, billed: 25000, contracted: 10000, backlog: 15000, costs: 8000 } };

/* ── A. the rule ── */
console.log('A. the rule');
const a = INDEX.indexOf('<script id="gc-patch-contotal">');
ok(a >= 0, 'the CONTOTAL script is in the page');
const core = a < 0 ? '' : INDEX.slice(a + 31, INDEX.indexOf('</script>', a));
const mk = extra => { const w = Object.assign({ _crm: { cos: COS } }, extra || {}); w.window = w; new Function('window', core)(w); return w; };
const w = mk(), M = w._gcDashMoney;
ok(!!M && typeof M.contracted === 'function' && typeof M.backlog === 'function' && typeof M.collected === 'function', 'window._gcDashMoney is there');
for (const y of [2025, 2026, 2027]) {
  const g = { collected: M.collected(INVS, y, null), contracted: M.contracted(PROJECTS, y), backlog: M.backlog(PROJECTS, y, INVS) };
  ok(g.collected === WANT[y].collected && g.contracted === WANT[y].contracted && g.backlog === WANT[y].backlog,
    y + ': collected $' + g.collected + ' · contracted $' + g.contracted + ' · backlog $' + g.backlog, { got: g, want: WANT[y] });
}
ok(M.contracted(PROJECTS.slice(2), 2026) === 0, 'a bid ($999,999) and a QuickBooks customer row never count as contracted');
ok(M.collected(INVS, 2026, [PROJECTS[0]]) === 30000, 'a person\'s view: only the payments on their jobs (J1: $30,000 in 2026)');
ok(M.signedOn({ created: 1787069662272 }).date === '2026-08-18', 'a job entered with a number date (ms) still has a year');
ok(M.contracted([{ id: 'X', status: 'Active', contract: '$1,234.50', contractSignedAt: '2026-03-01' }], 2026) === 1234.5, '"Active" (capital A) and "$1,234.50" are read');
ok(M.collected([{ id: 'P', type: 'client', pid: 'J1', amt: 9000, status: 'overdue', amountPaid: 4000, paidDate: '2026-06-01' }], 2026, null) === 4000, 'a part-paid invoice counts what came in');
ok(M.collected([{ id: 'Q', type: 'client', pid: 'J1', amt: 9000, status: 'paid', date: '2026-02-01', payments: [{ amount: 3000, date: '2026-12-30' }, { amount: 6000, date: '2027-01-03' }] }], 2027, null) === 6000, 'payment rows: each in the year it came in');
const w2 = mk({ _gcCountsAsContract: p => p.id === 'J2' });
ok(w2._gcDashMoney.contracted(PROJECTS, 2026) === 0 && w2._gcDashMoney.contracted(PROJECTS, 2025) === 50000, 'window._gcCountsAsContract (active AND signed), when the page has it, decides which jobs count');
ok(/_contracted=window\._gcDashMoney\?window\._gcDashMoney\.contracted\(_allMyJobs,_yr\)/.test(INDEX), 'the Contracted tile uses the jobs in view, not cut by the job\'s year');

/* ── B. the CRM ── */
console.log('B. the Dashboard, owner, desk computer');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, waitFor } = H;
const money = t => { const m = /-?\$?-?[\d,]+(\.\d+)?/.exec(String(t || '')); return m ? +m[0].replace(/[$,]/g, '') : NaN; };
try {
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }]);
  cset('projects', PROJECTS); cset('invs', INVS); cset('invoices', []); cset('cos', COS); cset('expenses', EXPENSES);
  cset('schedule', []); cset('leads', []);
  const A = await computer('wjohnson@grayco-cs.com', { build });
  const errs = []; A.page().on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await signIn(A, 'wjohnson@grayco-cs.com', 30000);
  await waitFor(A, () => document.readyState === 'complete' && !!window._gcYearMoney && !!(window._crm && (window._crm.projects || []).length >= 3 && (window._crm.expenses || []).length >= 2), null, 240000); await sleep(4000);
  await A.ev(() => window._setView('dashboard')); await sleep(4000);
  const yearSel = () => A.ev(() => { const s = [...document.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === '2023')); return s ? s.value : null; });
  ok(await yearSel() === String(new Date().getFullYear()), 'the year picker starts on this year', await yearSel());
  const tiles = () => A.ev(() => {
    const L = ['Collected (cash in)', 'Billed (invoices sent)', 'Contracted', 'Backlog (unbilled)', 'Job Costs', 'Gross Profit', 'Gross Margin'], out = {};
    const AL = { Contracted: /^Contracts signed/, 'Backlog (unbilled)': /^Backlog/, 'Job Costs': /^Spent \(job costs\)$/, 'Gross Profit': /^Profit$/, 'Gross Margin': /^Margin$/ };   /* FIVENUM: the company view shows these once, in the This year tab */
    const els = [...document.querySelectorAll('#root div')];
    L.forEach(l => { const is = t => t === l || !!(AL[l] && AL[l].test(t)), e = els.find(x => x.childElementCount === 0 && is(x.textContent.trim())); out[l] = e && e.nextElementSibling ? e.nextElementSibling.textContent.trim() : null; });
    return out;
  });
  const pick = y => A.ev(y => { const s = [...document.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === '2023')); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, String(y)); s.dispatchEvent(new Event('change', { bubbles: true })); }, y);
  for (const y of [2026, 2027, 2025]) {
    await pick(y); await sleep(2500);
    const t = await tiles(), W = WANT[y];
    const got = { collected: money(t['Collected (cash in)']), billed: money(t['Billed (invoices sent)']), contracted: money(t['Contracted']), backlog: money(t['Backlog (unbilled)']), costs: money(t['Job Costs']), profit: money(t['Gross Profit']) };
    ok(got.collected === W.collected, y + ': Collected (cash in) = $' + W.collected + ' (payments received in ' + y + ')', t);
    ok(got.billed === W.billed, y + ': Billed (invoices sent) = $' + W.billed + ' (invoices dated ' + y + ', not the void one)', t);
    ok(got.contracted === W.contracted, y + ': Contracted = $' + W.contracted + (y === 2027 ? ' (the change order approved in 2027)' : y === 2026 ? ' (signed 11/2026 though it ends in 2027)' : ''), t);
    ok(got.backlog === W.backlog, y + ': Backlog (unbilled) = $' + W.backlog, t);
    ok(got.costs === W.costs, y + ': Job Costs = $' + W.costs + ' (by receipt date)', t);
    ok(got.profit === W.collected - W.costs, y + ': Gross Profit = collected − costs = $' + (W.collected - W.costs), t);
  }
  ok(!errs.length, 'no page errors', errs);
} catch (e) { ok(false, 'threw: ' + String(e && e.stack || e).slice(0, 400)); }
console.log(`\nCONTOTAL ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
