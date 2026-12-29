// test_BUDGETS.mjs <build-dir> [shot-dir] — Accounting → 💰 Budgets (patch BUDGETS, owner 12/16), in the real page (offline harness_N;
// made-up data only). The budget clock is fixed through window._gcBudgetsClock (the sign-in keeps the real clock).
//   A. the budget meeting date rule (Jan 15, or the Friday before): 2027 → Fri Jan 15 · 2028 → Fri Jan 14 · 2033 → Fri Jan 14.
//   B. (budget day 2027-01-14) an admin: the meeting goes on the personal schedules — 2027: 8 AM for each admin + 10 AM for the marketing
//      manager (by role); 2028: 8 AM only; no PM; a second run adds nothing; the To-Do / 🔔 says "Budget meeting tomorrow".
//   C. (budget day 2027-04-01) an admin sees the 💰 Budgets tab and the Home button; Start 2027 fills Insurance / Rent from the 2026 fixed
//      costs (recurring or on the fixed list; a one-off rent is not fixed), Utilities says "enter amount"; Marketing = 10% of gross
//      profit → the right $; mapped ads / manager / agency add up and split; over budget is red; ✏️ an override is kept in the history;
//      the Q2 review card + To-Do + 🔔 at the quarter start; a Q2 change keeps the earlier version; Copy last year starts 2028; the
//      📄 Budget plan's totals add up (fixed + % lines, profit left, marketing split).
//   D. a PM: no tab, no button, no notices, never asks gc_admin_kv.
import fs from 'fs'; import path from 'path';
const HN = process.env.GC_HARNESS_N || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(HN);
const { computer, signIn, sleep, cset, cget, aget, aset, resetCloud, ACCOUNTS, waitFor, reads } = H;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; let A = null, nErr = 0;
const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); if (A && A.errs.length > nErr) { console.log('   page error(s): ' + JSON.stringify(A.errs.slice(nErr)).slice(0, 600)); nErr = A.errs.length; } return !!c; };
const old = new Date(Date.now() - 20 * 864e5).toISOString();

resetCloud();
cset('users', [
  { id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Nick Gray', email: 'ngray@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u5', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u7', name: 'Demo Marketer', email: 'mkt@grayco-cs.com', role: 'Marketing Manager', active: true }]);
const P = (id, o) => Object.assign({ id, status: 'Active', type: 'Residential Reno', created: '2026-01-05', createdAt: old, updatedAt: old, savedAt: old, pm: 'Demo PM' }, o);
cset('projects', [P('B1', { name: 'Budget Demo Kitchen', client: 'Pat Budget', address: '1 Budget Ln, Memphis, TN', contract: 80000, contractSigned: true, autoPO: 'B101' })]);
const INV = [
  { id: 'BI1', type: 'client', pid: 'B1', po: 'B101', client: 'Pat Budget', invNum: '9001', amt: 50000, date: '2027-02-01', status: 'paid', paid: true, paidDate: '2027-02-10', desc: 'Draw 1' }
].map(x => Object.assign({ updatedAt: old, savedAt: old }, x));
cset('invs', INV); cset('invoices', INV);
const X = (id, o) => Object.assign({ id, status: 'approved', updatedAt: old, pid: '', overhead: true }, o);
cset('expenses', [
  /* 2026 — fixed (each month's rent has its own memo: the CRM's duplicate check folds same vendor + memo + amount): insurance (on the fixed list) and rent (recurring); a one-off rent repair is NOT fixed */
  X('E1', { vendor: 'Demo State Insurance', desc: 'GL policy', amt: 1200, category: 'Insurance', date: '2026-03-01' }),
  X('E2', { vendor: 'Demo State Insurance', desc: 'WC policy', amt: 1300, category: 'Insurance', date: '2026-09-01' }),
  X('E3', { vendor: 'Demo Landlord', desc: 'Office rent January', amt: 1500, category: 'Rent', date: '2026-01-01', recurring: true }),
  X('E4', { vendor: 'Demo Landlord', desc: 'Office rent February', amt: 1500, category: 'Rent', date: '2026-02-01', recurring: true }),
  X('E5', { vendor: 'Demo Landlord', desc: 'Office rent March', amt: 1500, category: 'Rent', date: '2026-03-01', recurring: true }),
  X('E6', { vendor: 'Demo Landlord', desc: 'Door repair', amt: 700, category: 'Rent', date: '2026-04-01' }),
  /* 2027 Q1 — a job cost (gross profit 50,000 − 20,000 = 30,000) and marketing */
  { id: 'J1', pid: 'B1', vendor: 'Demo Lumber', desc: 'cabinets', amt: 20000, category: 'Materials', date: '2027-02-05', status: 'approved', updatedAt: old },
  X('M1', { vendor: 'Google Ads', desc: 'search ads', amt: 1500, category: 'Advertising', date: '2027-01-20' }),
  X('M2', { vendor: 'Meta Ads Demo', desc: 'facebook ads', amt: 500, category: 'Advertising', date: '2027-02-20' }),
  X('M3', { vendor: 'Demo Agency LLC', desc: 'SEO retainer', amt: 800, category: 'Marketing services', date: '2027-03-01' }),
  X('M4', { vendor: 'Demo Marketer', desc: 'marketing manager pay', amt: 1000, category: 'Payroll', date: '2027-03-15' })]);
['schedule', 'payrollRuns', 'timesheets', 'estimates', 'leads', 'gcAcctRegister'].forEach(k => cset(k, []));
cset('gc_tombstones', {});
/* the admin's mapping and fixed list (what the owner would pick in 🔗 What counts / 📌 Fixed costs) */
aset('gc_budgets', { v: 1, years: {}, log: [],
  map: [{ id: 'r1', line: 'mkt', by: 'vendor', value: 'Google Ads', bucket: 'ads' }, { id: 'r2', line: 'mkt', by: 'vendor', value: 'Meta Ads', bucket: 'ads' },
    { id: 'r3', line: 'mkt', by: 'vendor', value: 'Demo Agency', bucket: 'agency' }, { id: 'r4', line: 'mkt', by: 'vendor', value: 'Demo Marketer', bucket: 'manager' },
    { id: 'r5', line: 'ins', by: 'category', value: 'Insurance' }, { id: 'r6', line: 'rent', by: 'category', value: 'Rent' }, { id: 'r7', line: 'util', by: 'category', value: 'Utilities' }],
  fixed: [{ id: 'f1', by: 'category', value: 'Insurance' }] });

const clock = d => `window._gcBudgetsClock = function(){ return ${JSON.stringify(d)}; };`;
const open = async () => { await A.ev(() => window._gcBudgets.open()); return waitFor(A, () => !!document.querySelector('#gbud-root .gbud-head'), null, 20000); };
const shot = async n => { if (SHOTS) await A.page().screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: false }).catch(() => {}); };

/* ── A: the date rule (pure) — and B on the day before the 2027 meeting ── */
A = await computer('desk:admin-jan', { build: BUILD, init: [clock('2027-01-14')] });
ok('0 the admin signs in', await signIn(A, 'wjohnson@grayco-cs.com', 30000));
await waitFor(A, () => !!(window._gcBudgets && window._crm && (window._crm.users || []).length >= 4 && window._setSchedule), null, 40000);
const dr = await A.ev(() => { const C = window._gcBudgetsCore; return [2027, 2028, 2033].map(y => C.meetingDate(y) + ' ' + C.nice(C.meetingDate(y))); });
ok('A1 2027 → Fri, Jan 15', dr[0] === '2027-01-15 Fri, Jan 15', dr);
ok('A2 2028 → Fri, Jan 14 (Jan 15, 2028 is a Saturday)', dr[1] === '2028-01-14 Fri, Jan 14', dr);
ok('A3 2033 → Fri, Jan 14 (Jan 15, 2033 is a Saturday)', dr[2] === '2033-01-14 Fri, Jan 14', dr);
await waitFor(A, () => window._gcBudgets.canSee(), null, 15000);
await A.ev(() => window._gcBudgets.load());
await waitFor(A, () => !!window.__gcPulledOkAt, null, 30000); await sleep(3000);   /* the cloud's lists are in (a schedule write before that is replaced by the pull) */
const n1 = await A.ev(() => window._gcBudgets.ensureMeetings());
await sleep(2500);
const sch = await A.ev(() => (window._crm.schedule || []).filter(x => x.kind === 'budget_meeting').map(x => ({ id: x.id, d: x.date, t: x.time, who: x.assignee, scope: x.scope, y: x.budgetYear })));
const of = (y, who) => sch.filter(x => x.y === y && x.who === who);
ok('B1 2027: 8:00 AM on each admin\'s personal schedule (Wesley, Nick), Fri Jan 15', of(2027, 'Wesley Johnson').some(x => x.t === '8:00 AM' && x.d === '2027-01-15' && x.scope === 'personal') && of(2027, 'Nick Gray').some(x => x.t === '8:00 AM'), sch);
ok('B2 2027: 10:00 AM on the marketing manager\'s schedule (by role)', of(2027, 'Demo Marketer').length === 1 && of(2027, 'Demo Marketer')[0].t === '10:00 AM', sch);
ok('B3 2028: the 8 AM meeting only (Fri Jan 14) — no marketing manager session', of(2028, 'Wesley Johnson').length === 1 && of(2028, 'Wesley Johnson')[0].d === '2028-01-14' && of(2028, 'Demo Marketer').length === 0, sch);
ok('B4 nothing for the PM', !sch.some(x => x.who === 'Demo PM'), sch);
const n2 = await A.ev(() => window._gcBudgets.ensureMeetings()); await sleep(800);
const cnt2 = await A.ev(() => (window._crm.schedule || []).filter(x => x.kind === 'budget_meeting').length);
ok('B5 a second run adds nothing (one entry per person per year)', n1 === 5 && n2 === 0 && cnt2 === 5, { n1, n2, cnt2 });
for (let i = 0; i < 90 && (cget('schedule') || []).filter(x => x.kind === 'budget_meeting').length < 5; i++) await sleep(1000);   /* a busy computer needs longer than 3 s */
ok('B6 … the entries reached the cloud schedule', (cget('schedule') || []).filter(x => x.kind === 'budget_meeting').length === 5, (cget('schedule') || []).length);
const nj = await A.ev(() => ({ td: [].concat(...window._gcTodoExt.map(f => { try { return f() || []; } catch (e) { return []; } })).filter(x => /^budget:/.test(x.key)).map(x => x.key + ' ' + x.title), bell: (window._gcFieldAlerts ? window._gcFieldAlerts() : []).filter(x => x.act === 'budgets').map(x => x.label) }));
ok('B7 the day before: To-Do + 🔔 "Budget meeting tomorrow — Fri, Jan 15 · 8:00 AM (marketing manager 10:00 AM)"', nj.td.some(t => /budget:meeting:2027 .*tomorrow.*Fri, Jan 15 · 8:00 AM \(marketing manager 10:00 AM\)/.test(t)) && nj.bell.some(t => /tomorrow/.test(t)), nj);
ok('B8 … and the January "Set the 2027 budget" To-Do', nj.td.some(t => /budget:setup:2027/.test(t)), nj);
await A.close();

/* ── C: the quarter start, 2027-04-01 ── */
A = await computer('desk:admin-apr', { build: BUILD, init: [clock('2027-04-01')] }); nErr = 0;
ok('C0 the admin signs in', await signIn(A, 'wjohnson@grayco-cs.com', 30000));
await waitFor(A, () => !!(window._gcBudgets && window._gcAcctPnL && window._crm && (window._crm.expenses || []).length >= 11 && window._gcSpendRows), null, 40000);
await waitFor(A, () => window._gcBudgets.canSee() && !!window._gcRA, null, 20000); await sleep(2500);
ok('C1 the admin\'s Home buttons have 💰 Budgets', await A.ev(() => window._gcRA.actions('admin', 'home').indexOf('budgets') >= 0));
await A.ev(() => window._setView('taxcenter'));
const tabOk = await waitFor(A, () => !!document.querySelector('#gck-tabs [data-tab="k_bud"], [data-acu-go="bud"]'), null, 20000);
ok('C2 Accounting has the 💰 Budgets tab', !!tabOk);
await A.ev(() => window._gcRA.run('budgets'));
ok('C3 the Home button opens Accounting → 💰 Budgets', !!(await waitFor(A, () => !!document.querySelector('#gbud-root .gbud-head'), null, 20000)));
await A.ev(() => window._gcBudgets._setYear(2027)); await sleep(400);
ok('C4 the meeting line on the tab (the next one is 2028)', /Next budget meeting: Fri, Jan 14 · 8:00 AM/.test(await A.ev(() => document.querySelector('[data-gcb-meeting]').textContent)));
await A.ev(() => document.querySelector('[data-gcb="start"]').click());
await waitFor(A, () => !!document.querySelector('[data-gcb-line="ins"]'), null, 15000); await sleep(500);
let bd = aget('gc_budgets'), v1 = bd && bd.years['2027'] && bd.years['2027'].versions[0];
const L1 = id => v1 && v1.lines.find(l => l.id === id);
ok('C5 Start 2027: Insurance = 2026 fixed insurance 1,200 + 1,300 = 2,500, "auto from 2026 fixed costs"', L1('ins') && L1('ins').amount === 2500 && L1('ins').basis === 'fixed' && L1('ins').auto.from === 2026, L1('ins'));
ok('C6 Rent = the recurring rent 3 × 1,500 = 4,500 (the one-off $700 repair is not a fixed cost)', L1('rent') && L1('rent').amount === 4500, L1('rent'));
const txt1 = await A.ev(() => document.getElementById('gbud-root').innerText);
ok('C7 the screen says it: "auto from 2026 fixed costs"; Utilities (no 2026 data) "no 2026 fixed costs found — enter amount"', /auto from 2026 fixed costs/.test(txt1) && /Utilities[\s\S]{0,200}no 2026 fixed costs found — enter amount/.test(txt1), txt1.slice(0, 900));
/* ✏️ Edit plan: Marketing 10% of gross profit, split, expected revenue / GP; Insurance overridden to 2,600 */
await A.ev(() => document.querySelector('[data-gcb="edit"]').click());
await waitFor(A, () => !!document.querySelector('[data-gcb-editor]'), null, 8000);
await A.ev(() => { const ov = document.querySelector('[data-gcb-editor]'); const set = (l, f, v) => { const el = ov.querySelector('[data-l="' + l + '"] [data-f="' + f + '"]'); el.value = v; };
  set('mkt', 'val', '10'); set('mkt', 'sm', '40'); set('mkt', 'sa', '40'); set('mkt', 'sg', '20'); set('ins', 'val', '2600');
  ov.querySelector('[data-x-f="revenue"]').value = '400000'; ov.querySelector('[data-x-f="gp"]').value = '150000'; ov.querySelector('[data-why]').value = 'Owner set marketing'; ov.querySelector('[data-save]').click(); });
await waitFor(A, () => !document.querySelector('[data-gcb-editor]'), null, 10000); await sleep(600);
const card = id => A.ev(id => { const b = document.querySelector('[data-gcb-line="' + id + '"]'); if (!b) return null; const g = k => (b.querySelector('[data-v="' + k + '"]') || {}).textContent || ''; return { status: b.getAttribute('data-status'), budget: g('budget'), spent: g('spent'), rem: g('remaining'), pct: g('pct'), bk: [...b.querySelectorAll('[data-bk]')].map(x => x.getAttribute('data-bk') + '=' + x.querySelector('b').textContent), text: b.innerText }; }, id);
const gp = await A.ev(() => document.querySelector('[data-gcb-gp]').textContent);
const mk = await card('mkt');
ok('C8 gross profit so far = 50,000 collected − 20,000 job costs = $30,000', gp === '$30,000', gp);
ok('C9 Marketing = 10% of gross profit → allowed so far $3,000', mk && mk.budget === '$3,000', mk);
ok('C10 mapped marketing spend adds up: ads 1,500 + 500, agency 800, manager 1,000 = $3,800', mk && mk.spent === '$3,800' && mk.bk.join() === 'manager=$1,000,ads=$2,000,agency=$800,other=$0', mk);
ok('C11 over budget is red (−$800, 126.7%)', mk && mk.status === 'red' && mk.rem === '−$800' && mk.pct === '126.7%', mk);
const ins = await card('ins'), ut = await card('util'), pay = await card('payoh');
ok('C12 ✏️ the Insurance override shows "edited (auto from 2026 fixed costs was $2,500)", year budget $2,600', ins && /edited \(auto from 2026 fixed costs was \$2,500\)/.test(ins.text) && ins.budget === '$2,600', ins);
ok('C13 a line with nothing mapped says "nothing mapped yet" (Payroll-overhead); Utilities is mapped (no spend, no amount)', pay && /nothing mapped yet/.test(pay.text) && ut && !/nothing mapped yet/.test(ut.text), { pay, ut });
bd = aget('gc_budgets'); let V = bd.years['2027'].versions;
ok('C14 the override is kept in the history: v1 setup Insurance 2,500 → v2 2,600 (override, who, reason)', V.length === 2 && V[0].lines.find(l => l.id === 'ins').amount === 2500 && V[1].lines.find(l => l.id === 'ins').amount === 2600 && V[1].lines.find(l => l.id === 'ins').override === true && V[1].by === 'Wesley Johnson' && V[1].reason === 'Owner set marketing', V.map(v => [v.kind, v.by, v.reason]));
await A.ev(() => document.querySelector('[data-gcb-line="mkt"]').click());
const dl = await waitFor(A, () => { const t = document.querySelector('[data-gcb-drill]'); return t && [...t.querySelectorAll('tbody tr')].map(r => r.innerText.replace(/\s+/g, ' ').trim()); }, null, 8000);
ok('C15 tapping Marketing lists the spend behind it (date, vendor, amount)', dl && dl.length === 5 && /2027-01-20 Google Ads .*\$1,500/.test(dl[0]) && /Total \$3,800/.test(dl[4]), dl);
await A.ev(() => document.querySelector('.gbud-ov [data-x]').click());
/* the quarter start: review card, To-Do, 🔔 */
const rv = await A.ev(() => ({ card: !!document.querySelector('[data-gcb-review]'), td: [].concat(...window._gcTodoExt.map(f => { try { return f() || []; } catch (e) { return []; } })).filter(x => /^budget:/.test(x.key)).map(x => x.key), bell: (window._gcFieldAlerts() || []).filter(x => x.act === 'budgets').map(x => x.label) }));
ok('C16 Apr 1 (fake clock): the "Quarterly budget review — Q2 2027" card, To-Do and 🔔 for the admin', rv.card && rv.td.indexOf('budget:review:2027:Q2') >= 0 && rv.bell.some(l => /Quarterly budget review — Q2 2027/.test(l)), rv);
await shot('budgets_desktop');
await A.ev(() => document.querySelector('[data-gcb="review"]').click());
await waitFor(A, () => !!document.querySelector('[data-gcb-editor]'), null, 8000);
await A.ev(() => { const ov = document.querySelector('[data-gcb-editor]'); ov.querySelector('[data-l="mkt"] [data-f="val"]').value = '12'; ov.querySelector('[data-why]').value = 'Q2 growth push'; ov.querySelector('[data-save]').click(); });
await waitFor(A, () => !document.querySelector('[data-gcb-editor]'), null, 10000); await sleep(600);
bd = aget('gc_budgets'); V = bd.years['2027'].versions;
const effs = await A.ev(() => { const C = window._gcBudgetsCore, Y = window._gcBudgets.data().years['2027']; return [1, 2, 3, 4].map(q => C.eff(Y, q).find(l => l.id === 'mkt').pct); });
ok('C17 the Q2 change is a new version from Q2 on; the 10% version stays (Q1 10%, Q2–Q4 12%)', V.length === 3 && V[2].from === 2 && V[2].kind === 'review' && V[1].lines.find(l => l.id === 'mkt').pct === 10 && effs.join() === '10,12,12,12' && bd.years['2027'].reviews.Q2, { effs, v: V.map(v => [v.kind, v.from]) });
ok('C18 … the review card and the To-Do are gone', await A.ev(() => !document.querySelector('[data-gcb-review]') && !window._gcBudgets.notices().some(n => /review/.test(n.key))));
await A.ev(() => document.querySelector('[data-gcb="hist"]').click());
const ht = await waitFor(A, () => { const t = document.querySelector('[data-gcb-ovr]'); return t && t.innerText; }, null, 8000);
ok('C19 📜 History: original plan vs revised (Marketing enter % → 12% of gross profit) and 3 versions', /Marketing\s+enter % of gross profit\s+12% of gross profit/.test(ht || '') && await A.ev(() => document.querySelectorAll('[data-gcb-ver]').length === 3), ht);
await A.ev(() => document.querySelector('.gbud-ov [data-x]').click());
/* 📄 the plan */
await A.ev(() => document.querySelector('[data-gcb="plan"]').click());
const pl = await waitFor(A, () => { const t = document.querySelector('[data-gcb-plan]'); if (!t) return null; const num = s => +String(s || '').replace(/[^0-9.\-−]/g, '').replace('−', '-') || 0;
  const rows = [...t.querySelectorAll('[data-gcb-prow]')].map(r => ({ id: r.getAttribute('data-gcb-prow'), y: r.querySelector('[data-v="year"]').innerText, q: [...r.querySelectorAll('td.n')].slice(0, 4).map(x => num(x.innerText)) }));
  const tot = k => num((t.querySelector('[data-gcb-ptot="' + k + '"] [data-v="year"]') || {}).innerText);
  const px = k => (document.querySelector('[data-gcb-px="' + k + '"]') || {}).textContent;
  return { rows, fixed: tot('fixed'), variable: tot('variable'), total: tot('total'), left: px('left'), mk: [...document.querySelectorAll('[data-gcb-mkplan] tbody tr')].map(r => r.innerText.replace(/\s+/g, ' ').trim()) }; }, null, 8000);
const yv = id => { const r = pl && pl.rows.find(x => x.id === id); return r ? +String(r.y).replace(/[^0-9.]/g, '') || 0 : null; };
ok('C20 📄 plan: Marketing = Q1 10% + Q2–Q4 12% of 150,000 ÷ 4 = 3,750 + 3 × 4,500 = $17,250', yv('mkt') === 17250 && pl.rows.find(x => x.id === 'mkt').q.join() === '3750,4500,4500,4500', pl);
ok('C21 📄 plan totals add up: fixed 4,500 + 2,600 = 7,100; % lines 17,250; overhead 24,350; profit left 150,000 − 24,350 = $125,650', pl && pl.fixed === 7100 && pl.variable === 17250 && pl.total === 24350 && pl.left === '$125,650' && pl.rows.reduce((a, r) => a + (+String(r.y).replace(/[^0-9.]/g, '') || 0), 0) === 24350, pl);
ok('C22 📄 the marketing split: manager 40% $6,900 · ads 40% $6,900 · services 20% $3,450', pl && pl.mk.join(' | ') === 'Marketing manager 40% $6,900 | Ads (Google, Meta …) 40% $6,900 | Services / agencies 20% $3,450 | Other / not split 0% $0 | Total 100% $17,250', pl && pl.mk);
ok('C23 📄 a line with no amount says so ("needs amount")', pl && /needs amount/.test(pl.rows.find(x => x.id === 'util').y), pl && pl.rows.find(x => x.id === 'util'));
await shot('budgets_plan_desktop');
await A.ev(() => document.querySelector('.gbud-ov [data-x]').click());
/* Copy last year → 2028 */
await A.ev(() => window._gcBudgets._setYear(2028)); await sleep(300);
await A.ev(() => document.querySelector('[data-gcb="copy"]').click());
await waitFor(A, () => !!document.querySelector('[data-gcb-line="mkt"]'), null, 15000);
bd = aget('gc_budgets'); const c8 = bd.years['2028'] && bd.years['2028'].versions;
const c8l = id => c8 && c8[0].lines.find(l => l.id === id);
ok('C24 📋 Copy last year: 2028 starts with 2027\'s plan (Marketing 12% of gross profit, Insurance $2,600 copied — no 2027 fixed costs found), and 2027 is untouched', c8 && c8.length === 1 && c8[0].kind === 'copy' && c8l('mkt').pct === 12 && c8l('mkt').basis === 'pct_gp' && c8l('ins').amount === 2600 && c8l('ins').copied && bd.years['2027'].versions.length === 3, c8 && c8[0].lines.map(l => [l.id, l.basis, l.pct, l.amount]));
ok('C25 nothing was purged: every version and the mapping are still on file', bd.years['2027'].versions.length === 3 && bd.map.length === 7 && bd.log.length >= 4, { v: bd.years['2027'].versions.length, m: bd.map.length, log: bd.log.length });
ok('C26 no pop-ups (alert / confirm / prompt)', A.dialogs.length === 0, A.dialogs);
await A.ev(() => window._gcBudgets._setYear(2027)); await sleep(300);
await A.close();
/* phone */
A = await computer('phone:admin', { build: BUILD, mobile: true, init: [clock('2027-04-01')] }); nErr = 0;
ok('P0 the admin on a phone', await signIn(A, 'wjohnson@grayco-cs.com', 30000));
await waitFor(A, () => !!(window._gcBudgets && window._gcBudgets.canSee() && window._gcAcctPnL && (window._crm.expenses || []).length >= 11), null, 40000); await sleep(2500);
await A.ev(() => { try { if (window._gcRA && window._gcRA.hide) window._gcRA.hide(); } catch (e) {} });
await open(); await A.ev(() => window._gcBudgets._setYear(2027)); await sleep(800);
const ph = await A.ev(() => { const r = document.getElementById('gbud-root'); const b = r.getBoundingClientRect(); return { w: document.documentElement.scrollWidth, vw: innerWidth, right: b.right, lines: r.querySelectorAll('.gbud-line').length }; });
ok('P1 phone width: Budgets fits (no sideways page scroll), the lines are there', ph.w <= ph.vw + 1 && ph.lines >= 9, ph);
await A.ev(() => { const m = document.querySelector('[data-gcb-line="mkt"]'); if (m) m.scrollIntoView({ block: 'center' }); });
await shot('budgets_phone');
await A.close();

/* ── D: a PM ── */
A = await computer('desk:pm', { build: BUILD, init: [clock('2027-04-01')] }); nErr = 0;
const r0 = reads.length;
ok('D0 the PM signs in', await signIn(A, 'pm@grayco-cs.com', 30000));
await waitFor(A, () => !!(window._gcBudgets && window._gcRA && window._crm), null, 40000); await sleep(3000);
const pm = await A.ev(() => ({ see: window._gcBudgets.canSee(), btn: window._gcRA.actions('admin', 'home').indexOf('budgets') >= 0, open: window._gcBudgets.open(), n: window._gcBudgets.notices().length }));
await A.ev(() => { try { window._setView('taxcenter'); } catch (e) {} }); await sleep(3500);
const pmTab = await A.ev(() => !!document.querySelector('#gck-tabs [data-tab="k_bud"], [data-acu-go="bud"], #gbud-root'));
ok('D1 a PM sees neither the tab nor the button; open() refuses; no notices', !pm.see && !pm.btn && pm.open === false && pm.n === 0 && !pmTab, { pm, pmTab });
ok('D2 the PM\'s computer never asked gc_admin_kv', !reads.slice(r0).some(x => x.table === 'gc_admin_kv'), reads.slice(r0).filter(x => x.table === 'gc_admin_kv'));
await A.close();

const pass = R.filter(Boolean).length;
console.log(`\n${pass}/${R.length} passed`);
process.exit(pass === R.length ? 0 : 1);
