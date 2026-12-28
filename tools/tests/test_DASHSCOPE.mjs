// test_DASHSCOPE.mjs <build-dir> — patch DASHSCOPE (owner 12/9): who sees company numbers on the Dashboard, by role and by job
// assignment. Made-up jobs, people and amounts only. The CRM in the harness:
//   · Owner: the company view (every job), Spent / Profit / Margin shown
//   · Office: the company view (every job) and, with officeSeesSpent on, Spent / Profit / Margin too
//   · PM: only the jobs where they are the PM — every tile, tab, list and total is exactly the sum over those jobs
//   · estimator who is the PM on another job: the union of the two; APM: the job they assist on
//   · no company number, no other person's job, no 🏆 GC scorecard, for anyone · no page errors, no popups
//   · screenshots (1440 wide, scale 2) → $SHOTS/dashscope_owner.png, dashscope_pm.png, dashscope_office.png
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots';
const build = path.resolve(process.argv[2] || '.');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, waitFor, onFn, ACCOUNTS } = H;
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
fs.mkdirSync(SHOTS, { recursive: true });
const Y = new Date().getFullYear();
ACCOUNTS['apm@grayco-cs.com'] = { id: 'u-apm', name: 'Demo APM', role: 'staff' };

const USERS = [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office Manager', active: true },
  { id: 'u4', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u5', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Estimator', active: true },
  { id: 'u6', name: 'Demo APM', email: 'apm@grayco-cs.com', role: 'Assistant PM', active: true },
  { id: 'u7', name: 'Other PM', email: 'otherpm@grayco-cs.com', role: 'Project Manager', active: true }];
const job = (id, name, pm, contract, extra) => Object.assign({ id, name, client: name + ' Client', status: 'active', pm, contract, contractSignedAt: Y + '-02-01', startDate: Y + '-02-10', created: Y + '-01-20', pct: 30 }, extra || {});
const PROJECTS = [
  job('J1', 'Alder PM Job', 'Demo PM', 100000),
  job('J2', 'Birch Estimated Job', 'Other PM', 200000, { estimator: 'Demo Estimator' }),
  job('J3', 'Cedar Estimator-as-PM Job', 'Demo Estimator', 50000),
  job('J4', 'Dogwood APM Job', 'Other PM', 80000, { apm: 'Demo APM' }),
  job('J5', 'Zeta Company Job', 'Other PM', 900000),
  { id: 'J6', name: 'Yew Company Bid', client: 'Yew Client', status: 'bidding', pm: 'Other PM', estValue: 555000, created: Y + '-10-01' },
  { id: 'J7', name: 'Elm PM Bid', client: 'Elm Client', status: 'bidding', pm: 'Demo PM', estValue: 70000, created: Y + '-10-01' }];
const inv = (id, pid, amt, paid, d) => Object.assign({ id, type: 'client', pid, invNum: id.slice(1), amt, date: Y + '-' + (d || '05-05'), status: paid ? 'paid' : 'sent' }, paid ? { paid: true, paidDate: Y + '-' + (d || '05-05').replace(/\d\d$/, '20') } : { dueDate: Y + '-12-30' });
const INVS = [inv('I1', 'J1', 30000, true), inv('I1b', 'J1', 10000, false, '11-05'), inv('I2', 'J2', 60000, true), inv('I3', 'J3', 20000, true),
  inv('I4', 'J4', 15000, true), inv('I5', 'J5', 400000, true), inv('I5b', 'J5', 123000, false, '11-05')];
const EXPENSES = [['E1', 'J1', 12000], ['E2', 'J2', 41000], ['E3', 'J3', 9000], ['E4', 'J4', 7000], ['E5', 'J5', 310000]].map(([id, pid, amt]) => ({ id, pid, amt, date: Y + '-05-03', vendor: 'Vendor ' + pid, status: 'approved' }));
const LEADS = [{ id: 'L1', name: 'Lead For Other', source: 'Referral', createdAt: Y + '-11-01T10:00:00Z', pm: 'Other PM', dueToCompany: 'Big GC Inc', bidStatus: 'Submitted', bidAmount: 99000 },
  { id: 'L2', name: 'Lead For PM', source: 'Website', createdAt: Y + '-11-02T10:00:00Z', pm: 'Demo PM', dueToCompany: 'Small GC LLC', bidStatus: 'Lost', bidAmount: 12000 }];
const SUM = (pids, rows, f) => rows.filter(r => pids.includes(r.pid)).reduce((t, r) => t + f(r), 0);
const paidOf = pids => SUM(pids, INVS, i => i.status === 'paid' ? i.amt : 0), billedOf = pids => SUM(pids, INVS, i => i.amt);
const contractOf = pids => PROJECTS.filter(p => pids.includes(p.id)).reduce((t, p) => t + (p.contract || 0), 0);
const ALL = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7'];
const money = n => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* the server's answer for the Owners' Friday update card: Owners only (owner-weekly.js) */
onFn('owner-weekly', ({ A }) => A && A.name === 'wjohnson@grayco-cs.com' ? { ok: true, owner: true, card: null } : { status: 403, body: { ok: false, owner: false } });
function seed(){ resetCloud(); cset('users', USERS); cset('projects', PROJECTS); cset('invs', INVS); cset('invoices', []); cset('expenses', EXPENSES); cset('leads', LEADS); cset('schedule', []); }
async function open(email){
  seed();
  const A = await computer(email, { build });
  ok(await signIn(A, email, 30000), email.split('@')[0] + ' signs in');
  ok(!!await waitFor(A, () => document.readyState === 'complete' && !!window._gcDashViews && !!window._gcDashMoney && !!(window._crm && window._crm.projects && window._crm.projects.length > 5), null, 240000), email.split('@')[0] + ': the page has loaded');
  await sleep(2500); await A.ev(() => window._setView('dashboard'));
  await waitFor(A, () => !!document.querySelector('#gc-dashviews [data-dv-tab]'), null, 30000); await sleep(3500);
  return A;
}
/* the money boxes above the tabs: label → number (or text) */
const tiles = A => A.ev(() => { const m = document.querySelector('#root main'), out = {};
  [...m.querySelectorAll('div')].forEach(d => { if (d.childElementCount || !d.nextElementSibling) return; const l0 = d.textContent.trim(), v = d.nextElementSibling.textContent.trim(), l = document.getElementById('gc-five') ? (/^Contracts signed/.test(l0) ? 'Contracted' : ({ 'Spent (job costs)': 'Job Costs', Profit: 'Gross Profit', Margin: 'Gross Margin' })[l0] || l0) : l0;   /* FIVENUM */
    if (/^(Active \d+ · Pipeline \d+|Collected \(cash in\)|Billed \(invoices sent\)|Contracted|Backlog \(unbilled\)|Job Costs|Gross Profit|Gross Margin|Pending Pay)$/.test(l) && !(l in out)) out[l] = /^[−-]?\$/.test(v) ? +v.replace(/[^0-9.]/g, '') * (/^[−-]/.test(v) ? -1 : 1) : v; });
  return out; });
const head = A => A.ev(() => { const h = document.querySelector('#root h1'); return { h1: h && h.textContent.trim(), sub: h && h.nextElementSibling ? h.nextElementSibling.textContent.trim() : '' }; });
const tabsOf = A => A.ev(() => [...document.querySelectorAll('#gc-dashviews [data-dv-tab]')].map(b => b.textContent.trim()));
const clickTab = async (A, label) => { await A.ev(l => { const b = [...document.querySelectorAll('#gc-dashviews [data-dv-tab]')].find(x => x.textContent.trim() === l); b && b.click(); }, label); await sleep(700); };
const cards = A => A.ev(() => [...document.querySelectorAll('#gc-dashviews [data-dv-card]')].map(b => ({ label: b.getAttribute('data-dv-card'), key: b.getAttribute('data-dv-list'), value: b.getAttribute('data-dv-value'), n: +b.getAttribute('data-dv-n') })));
const val = (C, re) => { const c = C.find(x => re.test(x.label)); return c ? +c.value : NaN; };
/* every job any number on the tab leads to (its table rows and every list behind every number) */
async function jobsOnTab(A){
  const keys = await A.ev(() => [...new Set([...document.querySelectorAll('#gc-dashviews [data-dv-list]')].map(b => b.getAttribute('data-dv-list')))]);
  const seen = new Set(await A.ev(() => [...document.querySelectorAll('#gc-dashviews [data-dv-pid], #gc-dashviews [data-dv-job]')].map(r => r.getAttribute('data-dv-pid') || r.getAttribute('data-dv-job'))));
  for (const k of keys) {
    (await A.ev(k => { const b = [...document.querySelectorAll('#gc-dashviews [data-dv-list]')].find(x => x.getAttribute('data-dv-list') === k); b && b.click(); return [...document.querySelectorAll('#gc-dashviews [data-dv-open] [data-dv-job]')].map(x => x.getAttribute('data-dv-job')); }, k)).forEach(x => seen.add(x));
    await A.ev(() => { const x = document.querySelector('#gc-dashviews [data-dv-close]'); x && x.click(); });
  }
  return [...seen];
}
async function shot(A, name){
  const cdp = await A.ctx.newCDPSession(A.page());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1200, deviceScaleFactor: 2, mobile: false });
  await sleep(1200); await A.ev(() => window.scrollTo(0, 0)); await sleep(300);
  await A.page().screenshot({ path: path.join(SHOTS, 'dashscope_' + name + '.png') });
  await cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
}
const noScorecard = async (A, who) => ok(await A.ev(() => !document.getElementById('gc-a8-gc') && !/GC scorecard/.test(document.querySelector('#root main').innerText)), who + ': no 🏆 GC scorecard on the Dashboard');
const mainText = A => A.ev(() => document.querySelector('#root main').innerText);

/* a staff member: every number is theirs */
async function staff(email, label, own, ownBids){
  console.log(label);
  const A = await open(email);
  const mine = own.concat(ownBids || []), others = ALL.filter(x => !mine.includes(x));
  ok(await A.ev(() => (window._gcDashScope && window._gcDashScope.kind()) === 'staff' && window._gcDashViews.role() === 'pm' && window._gcSeeSpent() === false), label + ': the sign-in says staff → own jobs, no Spent');
  const h = await head(A);
  ok(h.h1 === 'My dashboard' && / · My jobs$/.test(h.sub), label + ': the header reads "My dashboard · My jobs"', h);
  const T = await tiles(A);
  ok(T['Collected (cash in)'] === paidOf(own) && T['Billed (invoices sent)'] === billedOf(own) && T['Contracted'] === contractOf(own),
    label + ': Collected ' + money(paidOf(own)) + ' · Billed ' + money(billedOf(own)) + ' · Contracted ' + money(contractOf(own)) + ' = the sums over ' + own.join(' + '), T);
  ok(T['Backlog (unbilled)'] === contractOf(own) - billedOf(own), label + ': Backlog = their contracts − billed', T);
  ok(!('Job Costs' in T) && !('Gross Profit' in T) && !('Gross Margin' in T), label + ': no Job Costs / Gross Profit / Gross Margin boxes', T);
  const ap = Object.keys(T).find(k => /^Active \d+ · Pipeline \d+$/.test(k));
  ok(ap === 'Active ' + own.length + ' · Pipeline ' + (ownBids || []).length, label + ': "' + ap + '" counts only their jobs', T);
  const Tb = await tabsOf(A);
  ok(Tb.join('|') === 'My active jobs|Estimating|Finished|My year', label + ': their own tabs', Tb);
  const seen = new Set();
  for (const t of Tb) {
    await clickTab(A, t);
    const C = await cards(A);
    ok(!C.some(c => /^(Spent \(job costs\)|Profit|Margin)/.test(c.label)), label + ' · ' + t + ': no Spent (job costs) / Profit / Margin (the WIP-gap card on their own jobs stays)', C.map(c => c.label));
    if (t === 'My active jobs') ok(val(C, /^My active jobs/) === contractOf(own), label + ' · My active jobs = ' + money(contractOf(own)), C);
    if (t === 'Estimating') ok(val(C, /^Bidding/) === PROJECTS.filter(p => (ownBids || []).includes(p.id)).reduce((s, p) => s + p.estValue, 0), label + ' · Estimating: only their bids', C);
    if (t === 'My year') ok(val(C, new RegExp('^Collected \\(cash in\\) ' + Y)) === paidOf(own), label + ' · My year: collected ' + money(paidOf(own)), C);
    (await jobsOnTab(A)).forEach(x => seen.add(x));
  }
  const bad = [...seen].filter(x => !mine.includes(x));
  ok(seen.size > 0 && !bad.length, label + ': every row / list on every tab is one of their jobs (' + [...seen].sort().join(', ') + ')', { bad });
  const txt = await mainText(A);
  const leaks = PROJECTS.filter(p => others.includes(p.id)).map(p => p.name).filter(n => txt.includes(n))
    .concat([money(paidOf(ALL)), money(billedOf(ALL)), money(contractOf(ALL)), '$400,000', '$900,000', 'Big GC Inc'].filter(m => txt.includes(m)));
  ok(!leaks.length, label + ': no company number and no other job anywhere on the Dashboard', leaks);
  await noScorecard(A, label);
  ok(!A.errs.length && !A.dialogs.length, label + ': no page errors, no popups', { errs: A.errs, dialogs: A.dialogs });
  return A;
}

try {
  /* ── Owner ── */
  console.log('Owner');
  const O = await open('wjohnson@grayco-cs.com');
  ok(await O.ev(() => (window._gcDashScope && window._gcDashScope.kind()) === 'owner' && window._gcDashViews.role() === 'owner' && window._gcSeeSpent() === true), 'Owner: the company view, Spent shown');
  let h = await head(O); ok(h.h1 === 'Company Dashboard' && /Company-wide view$/.test(h.sub), 'Owner: "Company Dashboard · Company-wide view"', h);
  let T = await tiles(O);
  ok(T['Collected (cash in)'] === paidOf(ALL) && T['Billed (invoices sent)'] === billedOf(ALL) && T['Contracted'] === contractOf(ALL), 'Owner: company totals (collected ' + money(paidOf(ALL)) + ', billed ' + money(billedOf(ALL)) + ', contracted ' + money(contractOf(ALL)) + ')', T);
  ok('Job Costs' in T && 'Gross Profit' in T && 'Gross Margin' in T, 'Owner: Job Costs / Gross Profit / Gross Margin shown', T);
  let C = await cards(O);
  ok(val(C, /^Collected/) === paidOf(ALL) && C.some(c => /^Spent/.test(c.label)) && C.some(c => /^Profit/.test(c.label)), 'Owner · This year: company Collected, with Spent and Profit', C);
  ok((await tabsOf(O)).length === 11, 'Owner: all 11 tabs');
  await noScorecard(O, 'Owner');
  await shot(O, 'owner');
  ok(!O.errs.length && !O.dialogs.length, 'Owner: no page errors, no popups', { errs: O.errs, dialogs: O.dialogs });
  await O.close();

  /* ── Office ── */
  console.log('Office');
  const F = await open('office@grayco-cs.com');
  ok(await F.ev(() => (window._gcDashScope && window._gcDashScope.kind()) === 'office' && window._gcDashViews.role() === 'office' && (window._gcDashScope && window._gcDashScope.officeSeesSpent) === true && window._gcSeeSpent() === true), 'Office: the company view; officeSeesSpent on → Spent shown');
  h = await head(F); ok(h.h1 === 'Company Dashboard' && /Company-wide view$/.test(h.sub), 'Office: "Company Dashboard · Company-wide view"', h);
  ok(Math.abs(await F.ev(() => +document.querySelector('#gc-five [data-five="owed"] b').textContent.replace(/[^0-9.-]/g, '')) - (billedOf(ALL) - paidOf(ALL))) < 0.01, 'Office · Owed to us (first of the five): every open invoice (company)');
  await clickTab(F, 'This year');
  T = await tiles(F);
  ok(T['Collected (cash in)'] === paidOf(ALL) && T['Billed (invoices sent)'] === billedOf(ALL) && T['Contracted'] === contractOf(ALL), 'Office: company totals', T);
  ok('Job Costs' in T && 'Gross Profit' in T && 'Gross Margin' in T, 'Office: Job Costs / Gross Profit / Gross Margin shown (owner 12/9: "office can see spent and profit too")', T);
  ok((await tabsOf(F)).join('|') === 'Owed to us|Bills to pay|Costs to confirm|This year', 'Office: its tabs');
  await noScorecard(F, 'Office');
  await shot(F, 'office');
  ok(!F.errs.length && !F.dialogs.length, 'Office: no page errors, no popups', { errs: F.errs, dialogs: F.dialogs });
  await F.close();

  /* ── PM ── */
  const P = await staff('pm@grayco-cs.com', 'PM', ['J1'], ['J7']);
  await shot(P, 'pm'); await P.close();
  /* ── estimator who is the PM on another job: the union ── */
  const E = await staff('sbiffle@grayco-cs.com', 'Estimator (estimator on J2, PM on J3)', ['J2', 'J3']);
  await E.close();
  /* ── APM ── */
  const A = await staff('apm@grayco-cs.com', 'APM', ['J4']);
  await A.close();
} catch (e) { ok(false, 'threw: ' + String(e && e.stack || e).slice(0, 500)); }
console.log(`\nDASHSCOPE ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
