// test_YEARMONEY.mjs <build-dir> — owner 12/9 "just make it consistent": ONE set of year rules (window._gcYearMoney) behind every screen
// that shows Contracted / Billed / Collected / Job costs / Backlog for a year. Made-up jobs and amounts only.
//   The same fixture, three years (2025 / 2026 / 2027 — a job signed in 2026 that runs into 2027, an old job paid in the new year),
//   and every screen must give the SAME numbers:
//     the helper · Dashboard tiles · Dashboard "This year" tab · Accounting (P&L cash + accrual, Job profit totals) ·
//     📊 P&L by job (year view) · the job's 📊 Job P&L line (year view) · Classic overview (this year) · dark Accounting overview + P&L tab
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const build = path.resolve(process.argv[2] || '.');
const INDEX = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

const PROJECTS = [
  { id: 'J1', name: 'Ridgeview School Addition', client: 'Ridgeview Client', status: 'active', contract: 100000, contractSignedAt: '2026-11-20T15:00:00.000Z', startDate: '2026-12-01', endDate: '2027-02-15', created: '2026-11-01', pm: 'Demo PM' },
  { id: 'J2', name: 'Maple Porch', client: 'Maple Client', status: 'completed', contract: '$50,000.00', startDate: '2025-06-01', completionDate: '2025-09-01', created: '2025-05-01', pm: 'Demo PM' },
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
const EXPENSES = [{ id: 'E1', pid: 'J1', amt: 12000, date: '2026-12-10', vendor: 'Ridgeview Lumber', category: 'Materials', status: 'approved' },
  { id: 'E2', pid: 'J1', amt: 8000, date: '2027-01-20', vendor: 'Ridgeview Concrete', category: 'Materials', status: 'approved' }];
const WANT = {
  2025: { contracted: 50000, billed: 50000, collected: 0, costs: 0, backlog: 0 },
  2026: { contracted: 100000, billed: 70000, collected: 80000, costs: 12000, backlog: 30000 },
  2027: { contracted: 10000, billed: 25000, collected: 40000, costs: 8000, backlog: 15000 } };
const J1 = { 2026: { contract: 100000, invoiced: 70000, paid: 30000, spent: 12000, profit: 18000 }, 2027: { contract: 10000, cos: 10000, invoiced: 25000, paid: 40000, spent: 8000, profit: 32000 } };
const KEYS = ['contracted', 'billed', 'collected', 'costs', 'backlog'];
const same = (got, want, keys) => (keys || KEYS).every(k => got[k] === want[k]);
const pickK = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k]]));

console.log('0. the page');
ok(INDEX.includes('W._gcYearMoney = W._gcDashMoney = {'), 'the shared year rules are in the page (window._gcYearMoney)');
ok(INDEX.includes('/* patch YEARMONEY */') && INDEX.includes('/* patch YEARMONEY2 */'), 'patches YEARMONEY and YEARMONEY2 are in');
ok(INDEX.includes(',We=(function(){/* 33.129'), 'the old Billed sum is left in place (patch PROJCLEAN looks for it)');

const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, waitFor } = H;
const money = t => { const m = /-?\$?-?[\d,]+(\.\d+)?/.exec(String(t || '')); return m ? +m[0].replace(/[$,]/g, '') : NaN; };
try {
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }]);
  cset('projects', PROJECTS); cset('invs', INVS); cset('invoices', []); cset('cos', COS); cset('expenses', EXPENSES);
  cset('schedule', []); cset('leads', []); cset('gcAcctRegister', []); cset('estimates', []);
  const A = await computer('wjohnson@grayco-cs.com', { build });
  const errs = []; A.page().on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  ok(await signIn(A, 'wjohnson@grayco-cs.com', 30000), 'the owner signs in');
  ok(!!await waitFor(A, () => document.readyState === 'complete' && !!window._gcYearMoney && !!window._gcAcctModel && !!window._gcDashViews && !!window._gcExp2 &&
    !!(window._crm && (window._crm.projects || []).length >= 3 && [].concat(window._crm.invoices || [], window._crm.invs || []).length >= 5 && (window._crm.expenses || []).length >= 2), null, 240000), 'the CRM has loaded');
  await sleep(4000);
  console.log('  · loaded', JSON.stringify(await A.ev(() => ({ p: (window._crm.projects || []).length, inv: (window._crm.invoices || []).length, invs: (window._crm.invs || []).length, x: (window._crm.expenses || []).length,
    st: [].concat(window._crm.invoices || [], window._crm.invs || []).filter(i => i.id === 'I5').map(i => i.status), exp2: !!window._gcExp2, dv: !!window._gcDashViews }))));

  /* 1. the helper itself */
  console.log('1. the helper');
  const api = y => A.ev(y => { const M = window._gcYearMoney; return { contracted: M.contracted(window._crm.projects, y), billed: M.billed(null, y), collected: M.collected(null, y), costs: M.costs(y), backlog: M.backlog(window._crm.projects, y, null) }; }, y);
  /* the page settles first (cost rows arrive a moment after the invoices) */
  { let prev = '', n = 0; for (let i = 0; i < 20 && n < 2; i++) { const x = JSON.stringify(await api(2026)); n = x === prev ? n + 1 : 0; prev = x; await sleep(2000); } }
  const HELP = {};
  for (const y of [2025, 2026, 2027]) { HELP[y] = await api(y); ok(same(HELP[y], WANT[y]), y + ': helper ' + KEYS.map(k => k + ' $' + WANT[y][k]).join(' · '), HELP[y]); }

  /* 2. Dashboard tiles */
  console.log('2. Dashboard tiles');
  await A.ev(() => window._setView('dashboard')); await sleep(4000);
  const tiles = () => A.ev(() => {
    const L = ['Collected (cash in)', 'Billed (invoices sent)', 'Contracted', 'Backlog (unbilled)', 'Job Costs'], out = {};
    const AL = { Contracted: /^Contracts signed/, 'Backlog (unbilled)': /^Backlog/, 'Job Costs': /^Spent \(job costs\)$/, 'Gross Profit': /^Profit$/, 'Gross Margin': /^Margin$/ };   /* FIVENUM: the company view shows these once, in the This year tab */
    const els = [...document.querySelectorAll('#root div')];
    L.forEach(l => { const is = t => t === l || !!(AL[l] && AL[l].test(t)), e = els.find(x => x.childElementCount === 0 && is(x.textContent.trim())); out[l] = e && e.nextElementSibling ? e.nextElementSibling.textContent.trim() : null; });
    return out;
  });
  const pick = y => A.ev(y => { const s = [...document.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === '2023')); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, String(y)); s.dispatchEvent(new Event('change', { bubbles: true })); }, y);
  for (const y of [2025, 2026, 2027]) {
    await pick(y); await sleep(2500);
    const t = await tiles(), g = { contracted: money(t['Contracted']), billed: money(t['Billed (invoices sent)']), collected: money(t['Collected (cash in)']), costs: money(t['Job Costs']), backlog: money(t['Backlog (unbilled)']) };
    ok(same(g, WANT[y]), y + ': Dashboard tiles = the helper', { got: g, want: WANT[y] });
  }

  /* 3. Dashboard "This year" tab (owner) */
  console.log('3. Dashboard "This year" tab');
  for (const y of [2025, 2026, 2027]) {
    const c = await A.ev(y => { const r = window._gcDashViews.compute('year', y, 'owner'), v = re => { const x = r.cards.find(c => re.test(c.label)); return x ? x.value : null; };
      return { contracted: v(/^Contracts signed/), billed: v(/^Billed/), collected: v(/^Collected/), costs: v(/^Spent/), backlog: v(/^Backlog/) }; }, y);
    ok(same(c, WANT[y]), y + ': "This year" tab = the helper', { got: c, want: WANT[y] });
  }

  /* 4. Accounting (P&L cash / accrual, Job profit) */
  console.log('4. Accounting');
  for (const y of [2025, 2026, 2027]) {
    const m = await A.ev(y => { const R = { from: y + '-01-01', to: y + '-12-31' }, c = window._gcAcctModel({ range: R, basis: 'cash' }), a = window._gcAcctModel({ range: R, basis: 'accrual' });
      return { collected: c.pnl.revenue, costs: c.pnl.jobCosts, billed: a.pnl.revenue, accCosts: a.pnl.jobCosts, jBilled: c.jobs.totals.billed, jCollected: c.jobs.totals.collected, jCosts: c.jobs.totals.costs, jProfit: c.jobs.totals.profit }; }, y);
    ok(m.collected === WANT[y].collected && m.costs === WANT[y].costs && m.billed === WANT[y].billed && m.accCosts === WANT[y].costs,
      y + ': Accounting P&L — cash revenue = Collected, accrual revenue = Billed, job costs = Job costs', m);
    ok(m.jBilled === WANT[y].billed && m.jCollected === WANT[y].collected && m.jCosts === WANT[y].costs && m.jProfit === WANT[y].collected - WANT[y].costs,
      y + ': Accounting → Job profit — Billed / Collected / Costs the same; Profit = collected − costs', m);
  }
  ok(/\{h:'Collected', n:1, v:function\(r\)\{ return r\.collected; \}/.test(INDEX), 'Accounting → Job profit has a Collected column');

  /* 5. 📊 P&L by job (year view) and the job's 📊 Job P&L line */
  console.log('5. 📊 P&L by job + the job\'s 📊 Job P&L');
  for (const y of [2025, 2026, 2027]) {
    const d = await A.ev(y => { const r = window._gcPnLYear(y); return r && r.totals; }, y);
    ok(d && d.contract === WANT[y].contracted && d.billed === WANT[y].billed && d.collected === WANT[y].collected && d.costs === WANT[y].costs && d.profit === WANT[y].collected - WANT[y].costs,
      y + ': P&L by job (year) totals = the helper; profit = collected − job costs', d);
  }
  for (const y of [2026, 2027]) {
    const p = await A.ev(y => window._gcExp2.jobPL('J1', y), y), w = J1[y];
    ok(p && Object.keys(w).every(k => p[k] === w[k]), y + ': the job\'s 📊 Job P&L (year view) for the job over the New Year', { got: p, want: w });
  }
  const allT = await A.ev(() => { const p = window._gcExp2.jobPL('J1'); return p && { contract: p.contract, invoiced: p.invoiced, paid: p.paid, spent: p.spent, year: p.year }; });
  ok(allT && allT.invoiced === 95000 && allT.paid === 70000 && allT.spent === 20000 && allT.year === undefined, 'the job\'s 📊 Job P&L "All time" (the default) is the old all-time line', allT);
  await A.ev(() => window._gcOpenPnL('')); await sleep(2500);
  const allView = await A.ev(() => { const s = document.getElementById('_pnlYear'); return { picker: !!s, value: s ? s.value : null, opts: s ? [...s.options].map(o => o.value) : [] }; });
  ok(allView.picker && allView.value === '' && allView.opts.includes(String(new Date().getFullYear())), 'P&L by job opens on "All time" with a year picker', allView);
  await A.ev(() => { const s = document.getElementById('_pnlYear'); s.value = '2027'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(1500);
  const yv = await A.ev(() => { const ov = document.getElementById('_pnlOv'), tr = ov && ov.querySelector('[data-pnl-total]'); return { year: ov && ov.getAttribute('data-pnl-year'), cells: tr ? [...tr.children].map(td => td.textContent.trim()) : null }; });
  const cells = (yv.cells || []).slice(1, 6).map(money);
  ok(yv.year === '2027' && cells.join() === [10000, 25000, 40000, 8000, 32000].join(), 'picking 2027 on the screen shows 2027: contracted / billed / collected / job costs / profit', yv);
  await A.ev(() => { const o = document.getElementById('_pnlOv'); if (o) o.remove(); });

  /* 6. Classic overview (this year) */
  console.log('6. Classic overview (this year)');
  const Y = new Date().getFullYear();
  if (WANT[Y]) {
    await A.ev(() => window._setView('taxcenter')); await sleep(3000);
    await A.ev(() => { const b = [...document.querySelectorAll('button,[data-act],a,div,span')].find(x => x.childElementCount === 0 && x.textContent.trim() === 'Classic overview'); if (b) b.click(); }); await sleep(3000);
    const co = await A.ev(Y => { const read = l => { const e = [...document.querySelectorAll('#root *')].find(x => x.childElementCount === 0 && x.textContent.trim() === l); if (!e) return null; let n = e.parentElement; for (let i = 0; i < 3 && n; i++, n = n.parentElement) { const t = n.textContent.replace(l, ''); if (/\$/.test(t)) return t; } return null; };
      return { contracted: read('Contracts signed ' + Y), billed: read('Billed ' + Y), collected: read('Collected ' + Y), costs: read('Job costs ' + Y) }; }, Y);
    const g = { contracted: money(co.contracted), billed: money(co.billed), collected: money(co.collected), costs: money(co.costs) };
    ok(same(g, WANT[Y], ['contracted', 'billed', 'collected', 'costs']), Y + ': Classic overview = the helper', { got: g, raw: co });
  } else ok(true, 'Classic overview: this year has no fixture numbers — skipped');

  /* 7. dark Accounting overview + P&L tab */
  console.log('7. dark Accounting overview + P&L tab');
  await A.ev(() => window.gcDarkAcct && window.gcDarkAcct.open()); await sleep(3000);
  const stats = () => A.ev(() => { const o = {}; document.querySelectorAll('.gc-da-statl').forEach(l => { const v = l.nextElementSibling; if (v) o[l.textContent.trim()] = v.textContent.trim(); }); o._n = document.querySelectorAll('.gc-da-statl').length; o._da = !!window.gcDarkAcct; return o; });
  for (const y of [2026, 2027]) {
    await A.ev(y => { const s = document.getElementById('gc-da-year'); if (s) { if (![...s.options].some(o => o.value === String(y))) s.add(new Option(String(y), String(y))); s.value = String(y); } const m = document.getElementById('gc-da-month'); if (m) m.value = ''; window.gcDarkAcct.onDateChange && window.gcDarkAcct.onDateChange(); }, y);
    await sleep(1500); await A.ev(() => window.gcDarkAcct.tab('overview')); await sleep(1500);
    const s1 = await stats();
    const g1 = { contracted: money(s1['Contract (' + y + ')']), billed: money(s1['Client Billed']), collected: money(s1['Collected']) };
    ok(same(g1, WANT[y], ['contracted', 'billed', 'collected']), y + ': dark overview Contract / Client Billed / Collected = the helper', { got: g1, raw: s1 });
    await A.ev(() => window.gcDarkAcct.tab('pnl')); await sleep(1500);
    const s2 = await stats();
    const g2 = { contracted: money(s2['Contract (' + y + ')']), billed: money(s2['Billed (' + y + ')']), collected: money(s2['Collected (' + y + ')']), costs: money(s2['Job costs (' + y + ')']) };
    ok(same(g2, WANT[y], ['contracted', 'billed', 'collected', 'costs']), y + ': dark P&L tab = the helper', { got: g2, raw: s2 });
  }
  ok(!errs.length, 'no page errors', errs);
} catch (e) { ok(false, 'threw: ' + String(e && e.stack || e).slice(0, 600)); }
console.log(`\nYEARMONEY ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
