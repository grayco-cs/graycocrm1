// test_DAYRATE.mjs <build-dir> [main-build-dir] — patch DAYRATE in a real (headless) browser, offline harness, MADE-UP people only.
// The "Day rate" pay type: days worked counted from the records (time-clock punch, Site Book daily log, finished schedule entry —
// one day once), × the day rate; 1099 (default, nothing withheld, in the 📄 1099 report) or W-2 (taxed like wages); untick a day,
// add a day by hand with a reason (the office); a dated switch to hourly W-2 keeps the earlier check 1099; YTD by each check's
// tax type; the other pay types unchanged (compared with the main build when its folder is given); no page errors.
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2];
const mainBuild = process.argv[3] || process.env.MAIN_BUILD || '';
if (!build) { console.error('usage: node test_DAYRATE.mjs <dir with index.html> [main build dir]'); process.exit(2); }
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 220) : '')); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = H.sleep;

const OFFICE = 'office@grayco-cs.com', ADMIN = 'wjohnson@grayco-cs.com', WORKER = 'dee.demo@grayco-cs.com';
const FROM = '2026-11-26', TO = '2026-12-02', PAYDAY = '2026-12-04';            // Thursday → Wednesday week
const FROM2 = '2026-12-03', TO2 = '2026-12-09', PAYDAY2 = '2026-12-11';
const USERS = [
  { id: 'u1', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Office Demo', email: OFFICE, role: 'Office', active: true },
  { id: 'u7', name: 'Dee Demo', email: WORKER, role: 'Superintendent', employment: '1099', active: true },
  { id: 'u8', name: 'Zedd Demo', email: 'zedd.demo@grayco-cs.com', role: 'Crew', active: true },
  { id: 'u9', name: 'Pat Demo', email: 'pat.demo@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u10', name: 'Cole Demo', email: 'cole.demo@grayco-cs.com', role: 'Crew', active: true },
  { id: 'u11', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }];
/* the report's card: the overlay holding the year picker */
const REPORT = `(() => { const t = document.querySelector('#_t9year'); const card = t && t.parentElement && t.parentElement.parentElement; return { card, ov: card && card.parentElement }; })()`;
const prof = (id, u, x) => Object.assign({ id, userId: u.id, name: u.name, email: u.email, payType: 'hourly', annualSalary: 0, hourlyRate: 0, otAfter: 40, otMultiplier: 1.5,
  period: 'weekly', periodExplicit: true, filing: 'single', dependentsCredit: 0, otherIncome: 0, deductions: 0, extra: 0, state: 'TN', workState: 'TN', otherDeductions: [], active: true,
  updatedAt: '2026-12-01T10:00:00.000Z', editedAt: '2026-12-01T10:00:00.000Z' }, x);
const PROFILES = [
  prof('PP7', USERS[2], { payType: 'day_rate', dayRate: 250, dayTax: '1099' }),
  prof('PP8', USERS[3], { payType: 'hourly', hourlyRate: 20 }),
  prof('PP9', USERS[4], { payType: 'salary', annualSalary: 52000 }),
  prof('PP10', USERS[5], { payType: 'contractor_1099', annualSalary: 26000 })];
const ts = (id, user, date, i, o, x) => Object.assign({ id, user, date, clockIn: i, clockOut: o, manual: true, updatedAt: '2026-12-02T20:00:00.000Z' }, x || {});
const TIMESHEETS = [
  ts('T1', 'Dee Demo', '2026-11-27', '07:00', '16:00'),
  ts('T2', 'Dee Demo', '2026-11-30', '07:00', '15:30'),
  ts('T3', 'Dee Demo', '2026-12-01', '07:00', '10:00', { onsite: true, payroll: false, hoursKind: '1099 hours on site' }),   // a 1099 punch (3 h)
  ts('T4', 'Zedd Demo', '2026-11-27', '07:00', '15:00'), ts('T5', 'Zedd Demo', '2026-11-30', '07:00', '15:00'), ts('T6', 'Zedd Demo', '2026-12-01', '07:00', '15:00'),
  ts('T7', 'Dee Demo', '2026-12-03', '07:00', '15:00'), ts('T8', 'Dee Demo', '2026-12-04', '07:00', '15:00')];   // next week: hourly
const SITEBOOK = [{ id: 'P1', updatedAt: '2026-12-02T20:00:00.000Z', logs: [
  { id: 'LOGa', date: '2026-11-30', by: 'Dee Demo', work: 'Framing walk', updatedAt: '2026-11-30T20:00:00.000Z' },   // same day as a punch — counts once
  { id: 'LOGb', date: '2026-12-02', by: 'Dee Demo', work: 'Inspection prep', updatedAt: '2026-12-02T20:00:00.000Z' },  // daily-log-only day
  { id: 'LOGc', date: '2026-11-29', by: 'Pat Demo', work: 'Not the worker', updatedAt: '2026-11-29T20:00:00.000Z' },
  { id: 'LOGd', date: '2026-11-28', by: 'Dee Demo', work: 'deleted', deleted: true, updatedAt: '2026-11-28T20:00:00.000Z' }] }];
const SCHEDULE = [
  { id: 'SC1', pid: 'P1', date: '2026-11-30', title: 'Frame walls', assignee: 'Dee Demo', status: 'done' },
  { id: 'SC2', pid: 'P1', date: '2026-11-28', title: 'Not done', assignee: 'Dee Demo' },
  { id: 'SC3', pid: 'P1', date: '2026-11-27', title: 'Layout', assignee: 'Zedd Demo, Dee Demo', done: true }];
function seed(){
  H.resetCloud();
  H.cset('users', USERS);
  H.cset('payrollProfiles', PROFILES);
  H.cset('timesheets', TIMESHEETS);
  H.cset('payrollRuns', []); H.cset('gc_tombstones', {}); H.cset('payrollSettings', { companyName: 'Demo Co LLC', taxYear: 2026 });
  H.cset('projects', [{ id: 'P1', name: 'Demo Remodel', client: 'Demo Customer', address: '1 Demo St', pm: 'Pat Demo', superintendent: 'Dee Demo', status: 'active', updatedAt: '2026-12-01T10:00:00.000Z' }]);
  H.cset('schedule', SCHEDULE);
  H.cset('gc_sitebook', SITEBOOK);
}
/* ENVCOMP's medical-records function, answered as the server does for a person with no records (the employee profile asks it) */
H.onFn('envcomp', ({ body }) => (body && body.op === 'person') ? { ok: true, rec: { email: body.email, notices: [], opened: [], visits: [] } } : { ok: true });
const quiet = r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, items: [], settings: {}, notices: [], staff: [] }) });
async function openAs(name, email, dir){
  const A = await H.computer(name, { build: dir });
  if (process.env.DR_DEBUG) A.page().on('pageerror', e => console.log('STACK', String(e.stack).slice(0, 700)));
  await A.page().setViewportSize({ width: 1366, height: 900 });
  await A.ctx.route(u => /\/\.netlify\/functions\/(bid-inbox|texts|portal-access)/.test(u.href || u), quiet);
  await H.signIn(A, email, 15000);
  await H.waitFor(A, () => !!(window.__GC_PAY && window.__GC_PAY.canSee && window.__GC_PAY.canSee() && window._crm && (window._crm.schedule || []).length), null, 90000);
  await A.ev(sb => { const m = {}; sb.forEach(r => { m[r.id] = r; }); localStorage.setItem('gcRP_sitebook_v1', JSON.stringify(m)); }, SITEBOOK);
  return A;
}
/* the engine in the page: one line for a profile (by name), with optional overrides */
const lineIn = (A, a) => A.ev(async ({ name, from, to, over, extras, ytd }) => {
  const P = window.__GC_PAY, pr = (await P.profiles()).find(p => p.name === name); if (!pr) return null;
  const set = Object.assign({}, await P.settings(), { taxYear: 2026 });
  const L = await P.computeLine(Object.assign({}, pr, over || {}), from, to, set, ytd || { gross: 0, ssWages: 0, medWages: 0, sutaBy: {} }, null, extras || {});
  return L;
}, a);
const pick = L => L && ({ gross: L.gross, fed: L.fed, ss: L.ss, med: L.med, addlMed: L.addlMed, state: L.state, net: L.net, erSS: L.employerSS, erMed: L.employerMed, futa: L.futa, suta: L.suta, payType: L.payType, hours: L.hours, ot: L.otHours, trace: (L.trace || []).map(t => t.label + '|' + t.detail + '|' + t.amt).join('\n') });

seed();
const O = await openAs('OFFICE', OFFICE, build);
ok(await O.ev(() => window.__GC_PAY.isOffice() && !window.__GC_PAY.isAdmin()), 'signed in as the office (not an admin) — the office can see and edit pay');

/* ── 1. the days, from the records ── */
const days = await O.ev(async ({ f, t }) => { const P = window.__GC_PAY, pr = (await P.profiles()).find(p => p.name === 'Dee Demo'); return P.daysWorkedFor(pr, f, t); }, { f: FROM, t: TO });
ok(Array.isArray(days) && days.map(d => d.date).join() === '2026-11-27,2026-11-30,2026-12-01,2026-12-02', '4 days found: 3 clock days (one a 1099 on-site punch) + 1 daily-log-only day; not the unfinished schedule entry, another person\'s log or a deleted log', days);
const d30 = (days || []).find(d => d.date === '2026-11-30') || {};
ok(d30.src && d30.src.join() === 'clock,daily log,schedule', 'Mon 11/30 has a punch, a daily log and a finished schedule entry — listed once with all three sources', d30);
ok(((days || []).find(d => d.date === '2026-12-02') || {}).src.join() === 'daily log', 'Wed 12/2: the daily log only');

/* ── 2. day rate 1099: 4 days × $250, nothing withheld ── */
const L1 = await lineIn(O, { name: 'Dee Demo', from: FROM, to: TO });
ok(L1 && L1.payType === 'day_rate' && L1.taxType === '1099' && L1.dayCount === 4 && L1.gross === 1000, 'day rate 1099: 4 days × $250 = $1,000 gross', L1 && { pt: L1.payType, tax: L1.taxType, days: L1.dayCount, gross: L1.gross });
ok(L1 && L1.fed === 0 && L1.ss === 0 && L1.med === 0 && L1.addlMed === 0 && L1.state === 0 && L1.net === 1000 && L1.employerSS === 0 && L1.employerMed === 0 && L1.futa === 0 && L1.suta === 0,
  'day rate 1099: no withholding (federal, FICA, state) and no employer taxes — net $1,000', L1 && pick(L1));
const tr1 = (L1 && L1.trace || []).map(t => t.label + ': ' + t.detail).join('\n');
ok(/Day rate: 4 days × \$250\.00/.test(tr1) && /1099 contractor — GrayCo withholds no FICA/.test(tr1) && /1099 contractor — GrayCo withholds no federal income tax/.test(tr1), 'the math reads "4 days × $250" and uses the 1099 no-withholding path', tr1.split('\n').slice(0, 6));
ok(L1 && /^Days worked: 4 — Fri 11\/27 \(clock \+ schedule\), Mon 11\/30 \(clock \+ daily log \+ schedule\), Tue 12\/1 \(clock\), Wed 12\/2 \(daily log\)$/.test(L1.daysText), 'the day list: "Days worked: 4 — Fri 11/27 (clock + schedule), Mon 11/30 (…), Tue 12/1 (clock), Wed 12/2 (daily log)"', L1 && L1.daysText);

/* half day (optional setting) */
const Lh = await lineIn(O, { name: 'Dee Demo', from: FROM, to: TO, over: { dayHalfUnder: 4 } });
ok(Lh && Lh.dayCount === 3.5 && Lh.gross === 875 && /3\.5 days × \$250\.00 \(1 half day — under 4 h on the clock\)/.test((Lh.trace || []).map(t => t.detail).join('\n')), '"Half day under 4 hours": the 3-hour punch day is a half day — 3.5 × $250 = $875', Lh && { n: Lh.dayCount, g: Lh.gross });

/* ── 3. day rate W-2: taxed like wages ── */
const LW = await lineIn(O, { name: 'Dee Demo', from: FROM, to: TO, over: { dayTax: 'w2' } });
ok(LW && LW.taxType === 'w2' && LW.gross === 1000 && LW.ss === 62 && LW.med === 14.5 && LW.fed > 0 && LW.employerSS === 62 && LW.futa > 0 && LW.net < 1000, 'day rate W-2: $1,000 taxed like wages — Social Security $62, Medicare $14.50, federal withheld, employer taxes', LW && pick(LW));

/* ── 4. manual amount still wins ── */
const LM = await O.ev(async ({ f, t }) => { const P = window.__GC_PAY, pr = (await P.profiles()).find(p => p.name === 'Dee Demo'); return P.computeLine(pr, f, t, await P.settings(), { gross: 0, ssWages: 0, medWages: 0, sutaBy: {} }, 600, {}); }, { f: FROM, t: TO });
ok(LM && LM.gross === 600 && LM.grossParts.length === 1 && LM.grossParts[0].label === 'Manual amount' && LM.fed === 0 && LM.ss === 0 && LM.taxType === '1099', 'Manual amount override: $600 typed in → the check is $600, still 1099 (nothing withheld)', LM && { g: LM.gross, parts: LM.grossParts, tax: LM.taxType });

/* ── 5. the payroll run: the day list, untick a day, add a day by hand ── */
await O.ev(() => window._gcOpenPayrollTab('run')); await sleep(1500);
await O.ev(p => { const set = (s, v) => { const e = document.querySelector(s); e.value = v; }; set('#_pFrom', p.f); set('#_pTo', p.t); set('#_pPay', p.d); document.querySelector('#_pCalc').click(); }, { f: FROM, t: TO, d: PAYDAY });
await H.waitFor(O, () => !!document.querySelector('#_pOut [data-drbox]'), null, 30000);
const run1 = await O.ev(() => { const S = window.__GC_PAY.S, i = (S.lines || []).findIndex(l => l.name === 'Dee Demo'); const box = document.querySelector('[data-drbox="' + i + '"]');
  return { i, gross: S.lines[i] && S.lines[i].gross, text: box && box.innerText.replace(/\s+/g, ' '), boxes: box ? box.querySelectorAll('input[type=checkbox][data-drday]').length : 0, checked: box ? box.querySelectorAll('input[type=checkbox][data-drday]:checked').length : 0,
    row: [...document.querySelectorAll('#_pOut tbody tr')].map(t => t.innerText.replace(/\s+/g, ' ')).find(t => /Dee Demo/.test(t)) || '' }; });
ok(run1.i >= 0 && run1.gross === 1000 && run1.boxes === 4 && run1.checked === 4 && /Days worked: 4 — Fri 11\/27 \(clock \+ schedule\)/.test(run1.text) && /Day rate/.test(run1.row) && /4 days/.test(run1.row), 'Run Payroll: the Day rate line, "4 days", the day list with a checkbox per day', run1);
await O.ev(i => { const cb = document.querySelector('[data-drbox="' + i + '"] input[data-date="2026-12-02"]'); cb.checked = false; cb.dispatchEvent(new Event('change', { bubbles: true })); }, run1.i);
const run2 = await H.waitFor(O, i => { const L = window.__GC_PAY.S.lines[i]; return L && L.gross === 750 ? { gross: L.gross, n: L.dayCount, off: L.dayAdj && L.dayAdj.off, text: L.daysText } : null; }, run1.i, 15000);
ok(run2 && run2.gross === 750 && run2.n === 3 && run2.off.join() === '2026-12-02' && !/12\/2/.test(run2.text), 'unticking Wed 12/2 lowers the gross: 3 days × $250 = $750', run2);
/* add a day by hand: a reason is required */
await O.ev(i => { const b = document.querySelector('[data-drbox="' + i + '"]'); b.querySelector('[data-dradd-date]').value = '2026-11-28'; b.querySelector('[data-dradd]').click(); }, run1.i);
const msg = await O.ev(i => document.querySelector('[data-drbox="' + i + '"] [data-drmsg]').textContent, run1.i);
ok(/Say why/.test(msg) && await O.ev(i => window.__GC_PAY.S.lines[i].gross === 750, run1.i), 'adding a day with no reason: an inline note (no popup), nothing changes', msg);
await O.ev(i => { const b = document.querySelector('[data-drbox="' + i + '"]'); b.querySelector('[data-dradd-date]').value = '2026-11-28'; b.querySelector('[data-dradd-why]').value = 'Material pickup, forgot to clock in'; b.querySelector('[data-dradd]').click(); }, run1.i);
const run3 = await H.waitFor(O, i => { const L = window.__GC_PAY.S.lines[i]; return L && L.gross === 1000 ? { gross: L.gross, n: L.dayCount, add: L.dayAdj && L.dayAdj.add, text: L.daysText } : null; }, run1.i, 15000);
ok(run3 && run3.n === 4 && run3.add.length === 1 && run3.add[0].date === '2026-11-28' && run3.add[0].reason === 'Material pickup, forgot to clock in' && /office@grayco-cs\.com|Office Demo/i.test(run3.add[0].by)
  && /Sat 11\/28 \(added by hand: Material pickup, forgot to clock in\)/.test(run3.text), 'a day added by hand with its reason (who / when kept): back to 4 days = $1,000', run3);
const shown = await O.ev(i => document.querySelector('[data-drbox="' + i + '"]').innerText.replace(/\s+/g, ' '), run1.i);
ok(/Sat 11\/28 · added by hand — Material pickup/.test(shown), 'the payroll line shows the hand-added day and its reason', shown.slice(0, 300));
await O.page().screenshot({ path: path.join(process.env.TMPDIR || '/dev/shm', 'dayrate_run.png') }).catch(() => {});

/* approve the check (as the run would be) — stored with its tax type */
const saved1 = await O.ev(async ({ i, f, t, d }) => { const P = window.__GC_PAY, L = JSON.parse(JSON.stringify(P.S.lines[i])); L.status = 'approved';
  const l = await P.runs(); l.push({ id: 'RUNDR1', from: f, to: t, payDate: d, status: 'approved', lines: [L], createdAt: new Date().toISOString() }); await P.saveRuns(l);
  const all = await P.runs(); const r = all.find(x => x.id === 'RUNDR1'); return r && { tax: r.lines[0].taxType, gross: r.lines[0].gross, days: r.lines[0].days.length, adj: r.lines[0].dayAdj }; }, { i: run1.i, f: FROM, t: TO, d: PAYDAY });
ok(saved1 && saved1.tax === '1099' && saved1.gross === 1000 && saved1.days === 5 && saved1.adj && saved1.adj.add.length === 1, 'the saved check keeps its day list, the office\'s changes and its tax type (1099)', saved1);

/* ── 6. the 📄 1099 report lists day-rate 1099 pay ── */
await O.ev(() => window._gcOpen1099('out', 2026)); await sleep(1200);
const rep = await O.ev(R => { const { card } = eval(R); return { text: card ? card.innerText.replace(/\s+/g, ' ') : '', lines: window.__gcDR1099Lines }; }, REPORT);
ok(/Dee Demo/.test(rep.text) && /\$1,000\.00/.test(rep.text) && rep.lines.length === 1 && rep.lines[0].gross === 1000, '📄 1099 Reports (subs we pay, 2026): Dee Demo $1,000.00 from the day-rate 1099 check', rep);
ok(!/Cole Demo|Zedd Demo|Pat Demo/.test(rep.text), 'only the day-rate 1099 check is added (no W-2 pay)', rep.text.slice(0, 200));
await O.ev(R => { const { ov } = eval(R); if (ov) ov.remove(); }, REPORT);

/* ── 7. later: a normal pay change to hourly W-2 with an effective date (the profile's Pay setup) ── */
await O.ev(() => window._gcPayrollOpenEmp('u7', 'Dee Demo')); await sleep(1500);
const setup = await H.waitFor(O, () => { const s = document.querySelector('[data-p="payType"]'); return s ? { opts: [...s.options].map(o => o.value), val: s.value, tax: (document.querySelector('[data-p="dayTax"]') || {}).value, rate: (document.querySelector('[data-p="dayRate"]') || {}).value, eff: !!document.getElementById('_pPayEff') } : null; }, null, 20000);
ok(setup && setup.opts.includes('day_rate') && setup.opts.includes('contractor_1099') && setup.val === 'day_rate' && setup.tax === '1099' && setup.rate === '250' && setup.eff, 'Pay setup: "Day rate" pay type, the day rate, "Tax: 1099 contractor / W-2 employee", a date the change takes effect', setup);
await O.ev(() => { const v = (k, x) => { const e = document.querySelector('[data-p="' + k + '"]'); e.value = x; }; v('payType', 'hourly'); v('hourlyRate', '30'); document.getElementById('_pPayEff').value = '2026-12-03'; document.getElementById('_pSaveProf').click(); });
const hist = await H.waitFor(O, async () => { const p = (await window.__GC_PAY.profiles()).find(x => x.name === 'Dee Demo'); const h = (p.rateHistory || []).map(e => e.field + ':' + e.from + '→' + e.to + '@' + e.effective); return p.payType === 'hourly' && h.length ? { pt: p.payType, h } : null; }, null, 15000);
ok(hist && hist.h.includes('payType:day_rate→hourly@2026-12-03') && hist.h.includes('hourlyRate:0→30@2026-12-03') && hist.h.length === 2, 'saved with an effective date: the pay change is in the pay history (pay type day rate → hourly, $0 → $30/hr from 12/3)', hist);
const hrow = (await H.waitFor(O, () => { const l = [...document.querySelectorAll('[data-payem-hist] [data-dr-hist]')].map(e => e.innerText); return l.length ? l : null; }, null, 15000)) || [];
ok(hrow.some(t => /Pay type: Day rate → Hourly/.test(t)), 'the pay history on the profile says "Pay type: Day rate → Hourly"', hrow);
const Lb = await lineIn(O, { name: 'Dee Demo', from: FROM, to: TO });
ok(Lb && Lb.payType === 'day_rate' && Lb.taxType === '1099' && Lb.gross === 1000 && Lb.fed === 0, 'the week before the change is still day rate 1099 (re-figured: 4 days × $250, nothing withheld)', Lb && pick(Lb));
const La = await lineIn(O, { name: 'Dee Demo', from: FROM2, to: TO2 });
ok(La && La.payType === 'hourly' && La.taxType === 'w2' && La.hours === 16 && La.gross === 480 && La.ss === 29.76 && La.med === 6.96, 'the week after: hourly W-2, 16 h × $30 = $480 with Social Security and Medicare withheld', La && pick(La));
const ytd = await O.ev(async ({ L, d }) => { const P = window.__GC_PAY; L.status = 'approved'; const l = await P.runs(); l.push({ id: 'RUNDR2', from: L.from || '2026-12-03', to: '2026-12-09', payDate: d, status: 'approved', lines: [L] }); await P.saveRuns(l);
  const all = await P.runs(), y = P.ytdFor(all, 'u7', 2026), first = all.find(r => r.id === 'RUNDR1').lines[0];
  return { nec: y.nec1099, w2: y.w2Gross, gross: y.gross, ssWages: y.ssWages, firstTax: first.taxType, first1099: window._gcPayIsLine1099(first), second1099: window._gcPayIsLine1099(all.find(r => r.id === 'RUNDR2').lines[0]) }; }, { L: La, d: PAYDAY2 });
ok(ytd.nec === 1000 && ytd.w2 === 480 && ytd.gross === 1480 && ytd.ssWages === 480 && ytd.firstTax === '1099' && ytd.first1099 && !ytd.second1099,
  'YTD / year-end follow each check\'s tax type: $1,000 1099-NEC (the earlier check stays 1099) + $480 W-2 wages; Social Security wages only the W-2 $480', ytd);
await O.ev(() => window._gcOpen1099('out', 2026)); await sleep(1200);
const rep2 = await O.ev(R => { const { card, ov } = eval(R); const tx = card ? card.innerText.replace(/\s+/g, ' ') : ''; if (ov) ov.remove(); return tx; }, REPORT);
ok(/Dee Demo/.test(rep2) && /\$1,000\.00/.test(rep2) && !/\$1,480/.test(rep2), 'after the switch the 1099 report still shows only the $1,000 day-rate 1099 pay', rep2.slice(0, 200));

/* ── 8. the other pay types are unchanged ── */
const OTHER = [['Zedd Demo', 'hourly'], ['Pat Demo', 'salary'], ['Cole Demo', 'contractor_1099']];
const here = {};
for (const [n] of OTHER) here[n] = pick(await lineIn(O, { name: n, from: FROM, to: TO }));
ok(here['Zedd Demo'].gross === 480 && here['Pat Demo'].gross === 1000 && here['Cole Demo'].gross === 500 && here['Cole Demo'].fed === 0 && here['Cole Demo'].ss === 0, 'hourly 24 h × $20 = $480, salary $52,000/52 = $1,000, 1099 contractor $26,000/52 = $500 with nothing withheld', { z: here['Zedd Demo'].gross, p: here['Pat Demo'].gross, c: here['Cole Demo'].gross });
const errsO = O.errs.filter(e => !/ResizeObserver|Failed to load resource|net::ERR|AbortError|Load failed/i.test(e));

/* ── 9. access: pay is for the admin and the office only (a project manager signed in) ── */
await O.close();
const PM = await H.computer('PM', { build });
await PM.ctx.route(u => /\/\.netlify\/functions\/(bid-inbox|texts|portal-access)/.test(u.href || u), quiet);
await H.signIn(PM, 'pm@grayco-cs.com', 15000);
await H.waitFor(PM, () => !!(window.__GC_PAY && window._gcOpen1099 && window._crm && (window._crm.users || []).length > 3), null, 90000);
await sleep(3000);
const gate = await PM.ev(async R => { const P = window.__GC_PAY; const see = P.canSee(); await window._gcOpen1099('out', 2026); const lines = (window.__gcDR1099Lines || []).length;
  const { card, ov } = eval(R); const tx = card ? card.innerText : ''; if (ov) ov.remove(); return { see, lines, shows: /Dee Demo/.test(tx) }; }, REPORT);
ok(gate && gate.see === false && gate.lines === 0 && !gate.shows, 'a project manager: no pay access, and the 1099 report reads no payroll pay for them', gate);
const errsPM = PM.errs.filter(e => !/ResizeObserver|Failed to load resource|net::ERR|AbortError|Load failed/i.test(e));
await PM.close();


let mainErrs = null;
if (mainBuild && fs.existsSync(path.join(mainBuild, 'index.html'))) {
  seed();
  const M = await openAs('MAIN', OFFICE, mainBuild);
  for (const [n, t] of OTHER) {
    const m = pick(await lineIn(M, { name: n, from: FROM, to: TO }));
    ok(m && JSON.stringify(m) === JSON.stringify(here[n]), t + ': this build\'s check = main\'s check (gross, every tax, employer taxes, every math line)', JSON.stringify(m) === JSON.stringify(here[n]) ? { gross: m.gross, net: m.net } : { main: m, here: here[n] });
  }
  mainErrs = M.errs.slice();
  await M.close();
} else console.log('  (no main build given — skipping the side-by-side check)');

const mine = errsO.concat(errsPM).filter(e => !(mainErrs && mainErrs.includes(e)));
ok(!mine.length, 'no page errors' + (mainErrs ? ' (other than ones main shows on the same steps: ' + [...new Set(mainErrs)].length + ')' : ''), { new: mine.slice(0, 5), onMainToo: [...new Set(errsO.filter(e => mainErrs && mainErrs.includes(e)))].slice(0, 3) });
console.log((fail ? 'FAILED ' : 'OK ') + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
