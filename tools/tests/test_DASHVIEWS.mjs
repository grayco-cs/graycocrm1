// test_DASHVIEWS.mjs <build-dir> — patch DASHVIEWS (owner 12/9): the Dashboard's views as tabs, by role, cash basis by year.
// Made-up jobs, people and amounts only. The CRM in the harness:
//   · Owner (desk): 11 tabs (5 + the 6 Owner-only); every number opens its list and the list's count / total are the number's
//   · a job with invoices, payments and costs in 2026 AND 2027 shows in both years with each year's own money
//   · executive: the 5 Owner tabs, never the Owner-only ones (the code refuses them too); office: its 4 tabs (FIVENUM: + This year); PM: 4 tabs, own jobs only
//   · phone: one compact tab · no page errors, no dialogs · screenshots (deviceScaleFactor 2) to $SHOTS/dash_*.png
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots';
const build = path.resolve(process.argv[2] || '.');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, waitFor } = H;
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
fs.mkdirSync(SHOTS, { recursive: true });
const Y = new Date().getFullYear(), Y1 = Y + 1, iso = d => d.toISOString().slice(0, 10), plus = n => iso(new Date(Date.now() + n * 864e5));

const USERS = [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Nick Gray', email: 'ngray@grayco-cs.com', role: 'Admin', adminTier: 'executive', active: true },
  { id: 'u3', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office Manager', active: true },
  { id: 'u4', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u5', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Project Manager', active: true }];
const PROJECTS = [
  { id: 'J1', name: 'Ridgeview School Addition', client: 'Ridgeview Client', status: 'active', pm: 'Demo PM', contract: 100000, contractSignedAt: Y + '-11-20T15:00:00.000Z', startDate: Y + '-12-01', endDate: Y1 + '-02-15', created: Y + '-11-01', pct: 40, drawSchedule: '25/25/50', leadSource: 'Website (grayco-cs.com)' },
  { id: 'J4', name: 'Lakeside Clinic Remodel', client: 'Lakeside Client', status: 'active', pm: 'Demo Estimator', contract: 40000, contractSignedAt: Y + '-03-01', startDate: Y + '-03-10', created: Y + '-02-20', pct: 96, isCommercial: true, leadSource: 'Referral' },
  { id: 'J3', name: 'Harbor Bid', client: 'Harbor Client', status: 'bidding', pm: 'Demo PM', estValue: 250000, bidDue: plus(5), created: Y + '-10-01' },
  { id: 'J5', name: 'Pine Street Bid', client: 'Pine Client', status: 'lost', pm: 'Demo PM', estValue: 60000, statusChangedAt: Y + '-06-01T10:00:00.000Z', created: Y + '-04-01' },
  { id: 'J6', name: 'Oak Kitchen', client: 'Oak Client', status: 'completed', pm: 'Demo PM', contract: 30000, contractSignedAt: Y + '-01-10', startDate: Y + '-01-20', completionDate: Y + '-04-30', created: Y + '-01-05', isInsurance: true, leadSource: 'Google LSA' }];
const INVS = [
  { id: 'I1', type: 'client', pid: 'J1', invNum: '1001', amt: 30000, date: Y + '-12-05', status: 'paid', paid: true, paidDate: Y + '-12-08' },
  { id: 'I2', type: 'client', pid: 'J1', invNum: '1002', amt: 40000, date: Y + '-12-08', dueDate: plus(20), status: 'sent' },
  { id: 'I2b', type: 'client', pid: 'J1', invNum: '1003', amt: 25000, date: Y1 + '-02-10', status: 'paid', paid: true, paidDate: Y1 + '-02-20' },
  { id: 'I4', type: 'client', pid: 'J4', invNum: '1004', amt: 36000, date: Y + '-06-01', dueDate: Y + '-07-01', status: 'sent', retainage: 3600 },
  { id: 'I6', type: 'client', pid: 'J6', invNum: '1006', amt: 30000, date: Y + '-04-30', status: 'paid', paid: true, paidDate: Y + '-05-10' },
  { id: 'B1', type: 'sub', pid: 'J4', vendor: 'Lakeside Electric', amt: 4500, recvDate: Y + '-12-01', dueDate: plus(3), status: 'received' }];
const EXPENSES = [{ id: 'E1', pid: 'J1', amt: 12000, date: Y + '-12-03', vendor: 'Ridgeview Lumber', status: 'approved' },
  { id: 'E2', pid: 'J1', amt: 8000, date: Y1 + '-01-20', vendor: 'Ridgeview Concrete', status: 'approved' },
  { id: 'E4', pid: 'J4', amt: 36000, date: Y + '-05-01', vendor: 'Lakeside Supply', status: 'approved' },
  { id: 'E6', pid: 'J6', amt: 26000, date: Y + '-03-01', vendor: 'Oak Cabinets', status: 'approved' }];
const COS = [{ id: 'CO1', pid: 'J1', status: 'pending', amount: 7500, desc: 'Extra classroom' }];
const SCHED = [{ id: 'S1', pid: 'J1', date: plus(2), title: 'Pour footings', assignee: 'Demo PM' }, { id: 'S2', pid: 'J4', date: plus(4), title: 'Final walkthrough', assignee: 'Demo Estimator' }];
const LEADS = [{ id: 'L1', name: 'Some Lead', source: 'Website (grayco-cs.com)', createdAt: Y + '-11-01T10:00:00Z' }, { id: 'L2', name: 'Other Lead', source: 'Referral', createdAt: Y + '-09-01T10:00:00Z' }];

function seed(){
  resetCloud(); cset('users', USERS); cset('projects', PROJECTS); cset('invs', INVS); cset('invoices', []); cset('expenses', EXPENSES); cset('cos', COS);
  cset('schedule', SCHED); cset('leads', LEADS);
}
async function open(email, opt){
  seed();
  const A = await computer(email, Object.assign({ build, init: ['try{localStorage.setItem("gc_exec_emails", JSON.stringify(["ngray@grayco-cs.com"]))}catch(e){}'] }, opt || {}));
  ok(await signIn(A, email, 30000), email.split('@')[0] + ' signs in');
  ok(!!await waitFor(A, () => document.readyState === 'complete' && !!window._gcDashViews && !!window._gcDashViews.role() && !!window._gcDashMoney && !!(window._crm && window._crm.projects && window._crm.projects.length), null, 240000), email.split('@')[0] + ': the page has loaded');
  await sleep(3000); await A.ev(() => window._setView('dashboard'));
  await waitFor(A, () => !!document.querySelector('#gc-dashviews [data-dv-tab]'), null, 30000); await sleep(1500);
  return A;
}
const tabsOf = A => A.ev(() => [...document.querySelectorAll('#gc-dashviews [data-dv-tab]')].map(b => b.textContent.trim()));
const clickTab = async (A, label) => { await A.ev(l => { const b = [...document.querySelectorAll('#gc-dashviews [data-dv-tab]')].find(x => x.textContent.trim() === l); b && b.click(); }, label); await sleep(700); };
const setYear = async (A, y) => { await A.ev(y => { const s = document.querySelector('#root main select[data-dv-year]'); s.value = String(y); s.dispatchEvent(new Event('change', { bubbles: true })); }, y); await sleep(700); };
const cards = A => A.ev(() => [...document.querySelectorAll('#gc-dashviews [data-dv-card]')].map(b => ({ label: b.getAttribute('data-dv-card'), key: b.getAttribute('data-dv-list'), value: b.getAttribute('data-dv-value'), n: +b.getAttribute('data-dv-n') })));
const openList = async (A, key) => { await A.ev(k => { const b = [...document.querySelectorAll('#gc-dashviews [data-dv-list]')].find(x => x.getAttribute('data-dv-list') === k); b && b.click(); }, key); await sleep(400);
  return A.ev(() => { const l = document.querySelector('#gc-dashviews [data-dv-open]'); if (!l) return null; const rows = [...l.querySelectorAll('[data-dv-row]')]; return { key: l.getAttribute('data-dv-open'), count: +l.querySelector('[data-dv-count]').textContent, rows: rows.length, sum: Math.round(rows.reduce((t, r) => t + +r.querySelector('[data-dv-amt]').getAttribute('data-dv-amt'), 0) * 100) / 100, text: l.innerText.slice(0, 400) }; }); };
const closeList = A => A.ev(() => { const x = document.querySelector('#gc-dashviews [data-dv-close]'); x && x.click(); });
async function shot(A, name, w, h){
  const cdp = await A.ctx.newCDPSession(A.page());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w || 1440, height: h || 1000, deviceScaleFactor: 2, mobile: (w || 1440) <= 640 });
  await sleep(900);
  await A.ev(() => { const b = document.getElementById('gc-dashviews'); b && b.scrollIntoView({ block: 'start' }); });
  await sleep(300);
  await A.page().screenshot({ path: path.join(SHOTS, 'dash_' + name + '.png') });
  await cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
}
/* every card on the tab: its list has the card's count and total */
async function cardsMatch(A, tab, none){
  const C = await cards(A), bad = [];
  for (const c of C) {
    const l = await openList(A, c.key);
    if (!l || l.count !== c.n || l.rows !== c.n) bad.push({ c, l });
    else if (!/%|Win rate|Margin/.test(c.label) && c.value !== '' && Math.abs(l.sum - +c.value) > 0.01) bad.push({ c, l });
    await closeList(A); await sleep(150);
  }
  ok((none || C.length > 0) && !bad.length, tab + ': ' + C.length + ' number(s), each opens its list with the same count and total', bad);
  return C;
}
const val = (C, re) => { const c = C.find(x => re.test(x.label)); return c ? +c.value : NaN; };

try {
  /* ── Owner ── */
  console.log('Owner (desk)');
  const A = await open('wjohnson@grayco-cs.com');
  const T = await tabsOf(A);
  ok(T.join('|') === 'This year|Year vs year|Active jobs|Pipeline|Finished|Cash coming in|Insurance|Change orders|Retainage|Lead sources|Crew load', 'Owner: the 5 tabs + the 6 Owner-only tabs', T);
  ok(await A.ev(() => document.querySelector('#root main select[data-dv-year]').value) === String(Y), 'the year picker (top right of the page) starts on this year');
  let C = await cardsMatch(A, 'This year ' + Y);
  ok(val(C, /^Collected/) === 30000 + 30000 && val(C, /^Spent/) === 12000 + 36000 + 26000 && val(C, /^Profit/) === 60000 - 74000, Y + ': Collected $60,000 (cash received in ' + Y + ') · Spent $74,000 (receipt dates) · Profit = collected − spent', C);
  ok(val(C, /^Billed/) === 30000 + 40000 + 36000 + 30000, Y + ': Billed = invoices dated ' + Y, C);
  ok(val(C, /^Contracts signed/) === 170000 && val(C, /^Backlog/) === 30000 + 4000, Y + ': contracts signed $170,000 · backlog $34,000 (J1 $30,000 + J4 $4,000)', C);
  await shot(A, 'owner_thisyear');
  let l = await openList(A, C.find(c => /^Collected/.test(c.label)).key); await shot(A, 'owner_thisyear_list'); await closeList(A);
  await setYear(A, Y1); C = await cards(A);
  ok(val(C, /^Collected/) === 25000 && val(C, /^Spent/) === 8000 && val(C, /^Billed/) === 25000, Y1 + ': the same job (J1) with only ' + Y1 + '\'s money — collected $25,000, spent $8,000, billed $25,000', C);
  await setYear(A, Y);
  for (const [tab, name] of [['Year vs year', 'yoy'], ['Active jobs', 'active'], ['Pipeline', 'pipeline'], ['Finished', 'finished'], ['Cash coming in', 'cash'], ['Insurance', 'insurance'], ['Change orders', 'changeorders'], ['Retainage', 'retainage'], ['Lead sources', 'leadsources'], ['Crew load', 'crew']]) {
    await clickTab(A, tab);
    ok(await A.ev(() => document.querySelector('#root main select[data-dv-year]').value) === String(Y), tab + ': the year on top is this year');
    C = await cardsMatch(A, tab, /Year vs year|Lead sources|Crew load/.test(tab)).catch(() => []);
    if (tab === 'Year vs year') {
      const yy = await A.ev(() => ({ cells: document.querySelectorAll('#gc-dashviews table [data-dv-list]').length, bars: document.querySelectorAll('#gc-dashviews [data-dv-chart] .dv-bar').length }));
      ok(yy.cells === 18 && yy.bars === 36, 'Year vs year: 6 numbers × 3 years, each opens its list; a month-by-month chart (12 × 3 bars)', yy);
      const l2 = await openList(A, 'yy:collected:' + Y); ok(l2 && l2.count === 2 && l2.sum === 60000, 'Year vs year: Collected ' + Y + ' opens its 2 payments ($60,000)', l2); await closeList(A);
    }
    if (tab === 'Active jobs') {
      const t = await A.ev(() => [...document.querySelectorAll('#gc-dashviews [data-dv-pid]')].map(r => ({ id: r.getAttribute('data-dv-pid'), low: r.classList.contains('low') })));
      ok(t.length === 2 && t.find(x => x.id === 'J4').low && !t.find(x => x.id === 'J1').low, 'Active jobs: J1 and J4; J4 (spent $36,000 of $40,000) flagged under the 20% line', t);
    }
    if (tab === 'Pipeline') ok(val(C, /^Bidding/) === 250000 && /Win rate/.test(C.map(c => c.label).join()) && val(C, /^Win rate/) === 75, 'Pipeline: bidding $250,000 (an estimate, not a contract) · win rate ' + Y + ' 75% (3 won, 1 lost)', C);
    if (tab === 'Finished') ok(val(C, /^Finished/) === 30000, 'Finished: Oak Kitchen (final margin 13.3% vs 30% insurance line)', C);
    if (tab === 'Cash coming in') ok(val(C, /^Overdue/) === 36000 && val(C, /^Next 30/) === 40000 && val(C, /^Draws/) === 5000, 'Cash coming in: overdue $36,000 · next 30 days $40,000 (by due date) · draws not billed $5,000 (capped by what is left to bill on the contract)', C);
    if (tab === 'Insurance') ok(val(C, /no claim/) === 30000, 'Insurance: the insurance job with no claim record is listed (the gap)', C);
    if (tab === 'Change orders') ok(val(C, /^Not signed/) === 7500, 'Change orders: $7,500 not signed yet', C);
    if (tab === 'Retainage') ok(val(C, /^Retainage held/) === 3600 && val(C, /^Due back now/) === 3600, 'Retainage: $3,600 held on the commercial job, due back now (96% done)', C);
    if (tab === 'Lead sources') { const n = await A.ev(() => document.querySelectorAll('#gc-dashviews table tbody tr').length); ok(n >= 3, 'Lead sources: one row per source (leads, won, collected, marketing spend)', n); }
    if (tab === 'Crew load') { const n = await A.ev(() => [...document.querySelectorAll('#gc-dashviews table tbody tr')].map(r => r.innerText.replace(/\s+/g, ' '))); ok(n.length === 2 && n.some(x => /Demo PM 1 1/.test(x)), 'Crew load: active jobs per PM + booked next 2 weeks', n); }
    await shot(A, 'owner_' + name);
  }
  ok(!A.errs.length && !A.dialogs.length, 'Owner: no page errors, no popups', { errs: A.errs, dialogs: A.dialogs });
  await A.close();

  /* ── Owner on a phone ── */
  console.log('Owner (phone)');
  const Pp = await open('wjohnson@grayco-cs.com', { mobile: true });
  const Tp = await tabsOf(Pp);
  ok(Tp.length === 1 && Tp[0] === 'This year', 'phone: one compact tab (This year)', Tp);
  ok(await Pp.ev(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'phone: no sideways scroll');
  await Pp.page().screenshot({ path: path.join(SHOTS, 'dash_owner_phone.png') }).catch(() => {});
  await Pp.ev(() => { const b = document.getElementById('gc-dashviews'); b && b.scrollIntoView({ block: 'start' }); }); await sleep(300);
  await Pp.page().screenshot({ path: path.join(SHOTS, 'dash_owner_phone.png') });
  await Pp.close();

  /* ── executive ── */
  console.log('Executive');
  const E = await open('ngray@grayco-cs.com');
  const Te = await tabsOf(E);
  ok(Te.join('|') === 'This year|Year vs year|Active jobs|Pipeline|Finished', 'executive: the 5 Owner tabs, none of the Owner-only ones', Te);
  ok(await E.ev(() => window._gcDashViews.compute('cash', new Date().getFullYear(), window._gcDashViews.role()).denied === true && window._gcDashViews.role() === 'exec'), 'executive: the code refuses the Owner-only numbers too');
  C = await cards(E);   /* patch OWNANS (owner 12/9): the company "Spent" is for Owners only — an executive does not see it (nor Profit = Collected − Spent) */
  ok(!C.some(c => /^(Spent|Profit|Margin)/.test(c.label)) && C.some(c => /^Collected/.test(c.label)) && await E.ev(() => window._gcSeeSpent() === false), 'executive: no Spent / Profit on This year (Owners only, OWNANS)', C);
  ok(await E.ev(() => { const R = window._gcDashViews.compute('yoy', new Date().getFullYear(), 'exec'); return !R.table.some(t => /^(Spent|Profit)/.test(t.label)) && R.noSpent === true && !Object.keys(R.lists).some(k => /spent/.test(k)); }), 'executive: Year vs year without the Spent / Profit rows or their lists');
  await shot(E, 'exec_thisyear'); await E.close();

  /* ── office ── */
  console.log('Office');
  const O = await open('office@grayco-cs.com');
  const To = await tabsOf(O);
  ok(To.join('|') === 'Owed to us|Bills to pay|Costs to confirm|This year', 'office: Owed to us · Bills to pay · Costs to confirm · This year', To);
  ok(await O.ev(() => window._gcDashViews.compute('cash', 2026, window._gcDashViews.role()).denied === true), 'office: the Owner-only numbers are refused');
  C = await cardsMatch(O, 'Owed to us');
  ok(await O.ev(() => document.querySelector('#gc-five [data-five="owed"] b').textContent) === '$76,000.00' && val(C, /^Over 90/) === 36000, 'Owed to us $76,000; the June invoice is over 90 days old', C);
  await shot(O, 'office_owed');
  await clickTab(O, 'Bills to pay'); C = await cardsMatch(O, 'Bills to pay'); ok(val(C, /^Bills to pay/) === 4500, 'Bills to pay: the open sub bill (what is due this week stands in the five numbers)', C); await shot(O, 'office_bills');
  await clickTab(O, 'Costs to confirm'); await cardsMatch(O, 'Costs to confirm'); await shot(O, 'office_confirm');
  await O.close();

  /* ── PM ── */
  console.log('PM');
  const P = await open('pm@grayco-cs.com');
  const Tm = await tabsOf(P);
  ok(Tm.join('|') === 'My active jobs|Estimating|Finished|My year', 'PM: My active jobs · Estimating · Finished · My year', Tm);
  ok(await P.ev(() => window._gcDashViews.compute('year', 2026, 'pm').denied === true && window._gcDashViews.compute('cash', 2026, 'pm').denied === true), 'PM: the Owner tabs are refused');
  C = await cardsMatch(P, 'My active jobs');
  const pj = await P.ev(() => [...document.querySelectorAll('#gc-dashviews [data-dv-pid]')].map(r => r.getAttribute('data-dv-pid') + ' ' + r.innerText.replace(/\s+/g, ' ')));
  ok(pj.length === 1 && /^J1 /.test(pj[0]) && /Pour footings/.test(pj[0]), 'PM: only their own job (J1, not J4), with its next step', pj);
  await shot(P, 'pm_active');
  await clickTab(P, 'Estimating'); C = await cardsMatch(P, 'Estimating'); ok(val(C, /^Bidding/) === 250000 && val(C, /^Bids due/) === 250000, 'PM Estimating: their bid and its due date', C); await shot(P, 'pm_estimating');
  await clickTab(P, 'Finished'); C = await cardsMatch(P, 'PM Finished'); ok(val(C, /^Finished/) === 30000 && val(C, /^Lost/) === 60000, 'PM Finished: Oak Kitchen finished, Pine Street lost', C); await shot(P, 'pm_finished');
  await clickTab(P, 'My year'); C = await cardsMatch(P, 'My year');
  ok(val(C, new RegExp('^Collected \\(cash in\\) ' + Y)) === 60000 && !C.some(c => /^(Spent|Profit|Margin)/.test(c.label)), 'PM My year: collected $60,000 on their jobs (J4 is not theirs); no Spent / Profit (Owners only, OWNANS)', C); await shot(P, 'pm_myyear');
  ok(await P.ev(() => window._gcSeeSpent() === false && ![...document.querySelectorAll('#gc-dashviews .dv-bar.s')].length), 'PM: no Spent bars either');
  await setYear(P, Y1); C = await cards(P); ok(val(C, new RegExp('^Collected \\(cash in\\) ' + Y1)) === 25000 && val(C, new RegExp('^Collected \\(cash in\\) ' + Y)) === 60000, 'PM My year ' + Y1 + ': J1 again, with ' + Y1 + '\'s $25,000 (and ' + Y + ' beside it)', C);
  ok(!P.errs.length && !P.dialogs.length, 'PM: no page errors, no popups', { errs: P.errs, dialogs: P.dialogs });
  await P.close();
} catch (e) { ok(false, 'threw: ' + String(e && e.stack || e).slice(0, 500)); }
console.log(`\nDASHVIEWS ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
