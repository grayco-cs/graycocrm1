// test_DAYPAYROLL_fn.mjs [index.html or build folder] — patch DAYPAY changed only which day a payroll screen starts on. Ten made-up people paid by
// the page's own payroll engine (hours, overtime, commission, taxes, the pay period, the year's totals), at noon and 7 PM on a payday, noon and
// 7 PM the evening before the period ends, and noon and 7 PM on Dec 31. 1) dates typed: every amount to the cent as before the change (kept below;
// OLD=<the older index.html> asks that page itself). 2) nothing typed: 7 PM gives exactly what noon gives. No browser, no cloud. TZ=America/Chicago
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createHash } from 'crypto'; import { fileURLToPath } from 'url';
import { rules } from './lib/payexact_ctx.mjs';   // patch PAYEXACT: the page's payroll rule
const read = f => fs.readFileSync(fs.statSync(f).isDirectory() ? path.join(f, 'index.html') : f, 'utf8');
const NEW = read(process.argv[2] || fileURLToPath(new URL('../../index.html', import.meta.url))), OLD = process.env.OLD ? read(process.env.OLD) : null;
let bad = 0, n = 0; const ok = (w, c, g) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + w + (c || g === undefined ? '' : '  got ' + JSON.stringify(g).slice(0, 600))); };
if (new Date(1767225600000).getHours() !== 18) { console.log('FAIL run it with TZ=America/Chicago'); process.exit(1); }
const noop = () => 0; let NOW = 0;
const DAY = 864e5, plus = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * DAY).toISOString().slice(0, 10), low = v => String(v).toLowerCase();
/* ── the people ── */
const W2 = { period: 'biweekly', filing: 'single', otherDeductions: [], otherIncome: 0, deductions: 0, extra: 0, dependentsCredit: 0, multipleJobs: false, exemptFed: false }, TN = { state: 'TN', workState: 'TN' }, MS = { state: 'MS', workState: 'MS', msFiling: 'single', msExemption: 6000 };
const MEN = [
  ['hourly with overtime, Tennessee', Object.assign({ name: 'Hal Overtime', payType: 'hourly', hourlyRate: 21.35 }, W2, TN)],
  ['salary, Mississippi, married', Object.assign({ name: 'Sal Salary', payType: 'salary', annualSalary: 61250 }, W2, MS, { filing: 'married', msFiling: 'married', msExemption: 12000, dependentsCredit: 2200 })],
  ['commission only', Object.assign({ name: 'Cam Commission', payType: 'commission' }, W2, TN)],
  ['salary and commission, Mississippi', Object.assign({ name: 'Pat Both', payType: 'salary_commission', annualSalary: 39000 }, W2, MS)],
  ['hourly, started in the middle of the period', Object.assign({ name: 'Mia Midway', payType: 'hourly', hourlyRate: 18.75 }, W2, TN)],
  ['salary, a part of the period typed by hand (started in the middle)', Object.assign({ name: 'Moe Partway', payType: 'salary', annualSalary: 52000 }, W2, TN), 1134.62],
  ['hourly on a Davis-Bacon job (the wage rate with the fringe in cash, 10-hour days)', Object.assign({ name: 'Dov Prevailing', payType: 'hourly', hourlyRate: 34.18 }, W2, TN, { filing: 'married' })],
  ['hourly, Mississippi, an after-hours emergency, a raise in the middle', Object.assign({ name: 'Eve Emergency', payType: 'hourly', hourlyRate: 24 }, W2, MS)],
  ['high salary at the Social Security limit, money taken out before and after tax', Object.assign({ name: 'Max Limit', payType: 'salary', annualSalary: 208000 }, W2, TN, { otherDeductions: [{ label: 'Health', amount: 212.4, pretax: true }, { label: 'Tools', amount: 25, pretax: false }] })],
  ['day rate, 1099', Object.assign({ name: 'Dee Dayrate', payType: 'day_rate', dayRate: 185, dayTax: '1099' }, W2, TN)]];
/* clock-ins for every day of a year and a bit: the same on both pages */
const TS = []; const clock = (user, date, a, b, x) => TS.push(Object.assign({ id: user + date + a, user, date, clockIn: a, clockOut: b, breakMins: 30 }, x || {}));
function world(html){
  const LS = { gc_commission_paid: JSON.stringify(COMM) }, w = { addEventListener: noop, removeEventListener: noop, document: { addEventListener: noop, readyState: 'complete', querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => ({ style: {}, setAttribute: noop, appendChild: noop }) }, localStorage: { getItem: k => LS[k] === undefined ? null : LS[k], setItem: (k, v) => { LS[k] = String(v); }, removeItem: noop },
    _crm: { users: [], projects: [], invoices: [] }, console: { log: noop, warn: noop, error: noop, info: noop, table: noop }, setTimeout: noop, setInterval: noop, clearInterval: noop, clearTimeout: noop, MutationObserver: function(){ this.observe = noop; }, idbGet: async k => k === 'payrollRuns' ? RUNS : TS.length && /timesheet/i.test(k) ? TS : null, idbSet: noop };
  w.window = w; w.self = w; vm.createContext(w); rules(w); w.__now = () => NOW;
  vm.runInContext('(function(){ var R = Date; function F(){ var a = arguments; if (!(this instanceof F)) return new R(__now()).toString(); return a.length ? new (Function.prototype.bind.apply(R, [null].concat([].slice.call(a))))() : new R(__now()); } F.prototype = R.prototype; F.now = function(){ return __now(); }; F.parse = R.parse; F.UTC = R.UTC; Date = F; })()', w);
  const scripts = [...html.matchAll(/<script(?: id="[^"]*")?>([\s\S]*?)<\/script>/g)].map(m => m[1]), used = new Set(), miss = [];
  for (const k of ["W._gcDay", '__GC_PAYROLL2__', 'window._gcPayDateAdjust = adjust', 'window._gcPayPeriodFor=function', 'window._gcMSWithholding = function', '__GC_PAYTRUTH__', 'window._gcGrossForNet = async function']) { const i = scripts.findIndex(x => x.includes(k)); if (i < 0) { if (!/_gcDay/.test(k)) miss.push(k); continue; } used.add(i); }
  [...used].sort((a, b) => a - b).forEach(i => { try { vm.runInContext(scripts[i], w); } catch (e) { miss.push(String(e.message)); } });
  const a = html.indexOf('W._gcRunPPY = function'), b = html.indexOf('\n};', a); vm.runInContext('(function(W){ function s(v){ return v == null ? "" : String(v).trim(); }\n' + html.slice(a, b + 3) + '\n})(window)', w);
  w.miss = miss; return w;
}
let COMM = {}, RUNS = [];
const KEYS = ['gross', 'hours', 'otHours', 'fed', 'ss', 'med', 'addlMed', 'state', 'otherDed', 'net', 'employerSS', 'employerMed', 'futa', 'suta', 'taxable', 'ssWages'];
/* one payroll: the period (typed or the screen's own), every person's line, their year so far */
async function run(w, typed){
  const P = w.__GC_PAY, c = typed || w._gcCurrentPayPeriod(), from = typed ? typed.start : c.start, to = typed ? typed.end : c.end, pay = typed ? typed.payday : c.payday, set = Object.assign({}, P.SET_DEFAULT, { taxYear: 2026 }), out = {};
  for (const [say, p, hand] of MEN) { const y = P.ytdFor(RUNS, p.name, pay.slice(0, 4), pay), L = await P.computeLine(p, from, to, set, y, hand == null ? null : hand, null); out[p.name] = KEYS.map(k => L[k] == null ? '-' : +L[k]).concat([y.gross, y.checks]); }
  return { period: [from, to, pay], out };
}
/* ── the moments: found with the page's own rule at noon ── */
RUNS = []; const B0 = world(NEW), per = (w, d) => { NOW = Date.parse(d + 'T18:00:00Z'); const c = w._gcCurrentPayPeriod(); return { start: c.start, end: c.end, payday: c.payday }; };
const base = per(B0, '2026-11-18'), eve = plus(base.end, -1);
const WHEN = [['a payday, noon', base.payday, 18], ['a payday, 7 PM', base.payday, 25], ['the day before the period ends, noon', eve, 18], ['the day before the period ends, 7 PM', eve, 25], ['the last day of the period, 7 PM', base.end, 25], ['Dec 31, noon', '2026-12-31', 18], ['Dec 31, 7 PM', '2026-12-31', 25], ['Dec 31, 11:30 PM', '2026-12-31', 29.5]].map(([say, d, h]) => [say, Date.parse(d + 'T00:00:00Z') + h * 36e5, d]);
/* clock-ins, commissions and the year's earlier checks */
for (let i = 0; i < 100; i++) { const d = plus('2026-10-05', i), wd = new Date(d + 'T12:00:00Z').getUTCDay(); if (wd === 0) continue;
  if (wd < 6) { clock('Hal Overtime', d, '06:30', '16:15'); clock('Eve Emergency', d, '07:00', '15:30'); clock('Dee Dayrate', d, '07:00', '16:00'); if (wd < 5) clock('Dov Prevailing', d, '06:00', '16:30', { pid: 'DB1' }); } else clock('Hal Overtime', d, '08:00', '12:00');
  if (wd === 3) clock('Eve Emergency', d, '22:00', '01:30', { emergency: true, breakMins: 0 }); }
const EVE = MEN[7][1]; for (const x of [base, per(B0, '2026-12-31')]) { const m = plus(x.end, -2); for (let i = 0; i < 3; i++) if (new Date(plus(m, i) + 'T12:00:00Z').getUTCDay() % 6) clock('Mia Midway', plus(m, i), '08:00', '17:00'); }
EVE.rateHistory = [{ field: 'hourlyRate', from: 22.5, to: 24, effective: plus(base.end, 1), at: '2026-11-01T00:00:00Z' }];
for (let i = 0; i < 60; i++) { const d = plus('2026-10-30', i * 7 % 77); COMM['C' + i] = { pm: i % 2 ? 'Cam Commission' : 'Pat Both', amount: 310.55 + i * 41.07, payDate: d, job: 'Job ' + i }; }
RUNS = [['2026-10-02', 1], ['2026-10-16', 2], [plus(base.payday, -7), 3], [base.payday, 4], [plus(base.payday, 14), 5], ['2026-12-31', 6], ['2027-01-01', 7]].map(([payDate, k]) => ({ id: 'R' + k, status: 'paid', payDate, from: plus(payDate, -10), to: plus(payDate, -4), lines: MEN.map(([, p], i) => ({ name: p.name, gross: 900 + i * 150 + k, ssWages: i === 8 && k === 1 ? 183900 : 900 + i * 150 + k, medWages: i === 8 && k === 1 ? 199500 : 900 + i * 150 + k, taxable: 900 + i * 150 + k, net: 700, payType: p.payType })) }));
const A = world(NEW), O = OLD && world(OLD); ok('the payroll engine, the pay period, commissions and state tax are loaded', !A.miss.length && !(O && O.miss.length), [A.miss, O && O.miss]);
/* 1. dates typed */
const typed = {}; for (const [say, t, d] of WHEN) { NOW = Date.parse(d + 'T18:00:00Z'); const T = per(A, d); NOW = t; typed[say] = (await run(A, T)).out; if (O) { const o = (await run(O, T)).out, diff = MEN.filter(([, p]) => JSON.stringify(o[p.name]) !== JSON.stringify(typed[say][p.name])).map(([, p]) => [p.name, o[p.name], typed[say][p.name]]); ok('TYPED ' + say + ': every amount of all ' + MEN.length + ' people is the older page\'s, to the cent', !diff.length, diff); } }
const paid = typed['a payday, noon']; MEN.forEach(([say, p]) => { const v = paid[p.name]; ok('PEOPLE ' + say + ': gross ' + v[0] + ', net ' + v[9], v[0] > 0 && v[9] > 0 && v[9] <= v[0]); });
ok('PEOPLE overtime, emergency, state tax, the Social Security limit and the year so far are really in it', paid['Hal Overtime'][2] > 0 && paid['Eve Emergency'][2] > 0 && paid['Eve Emergency'][7] > 0 && paid['Sal Salary'][7] > 0 && paid['Max Limit'][4] < paid['Max Limit'][14] * .062 && paid['Max Limit'][16] > 0 && paid['Dov Prevailing'][0] >= 34.18 * 40 && paid['Mia Midway'][1] < 30, paid);
const sum = createHash('sha256').update(JSON.stringify(typed)).digest('hex').slice(0, 16), WAS = '2f572351fbd54a6a';   /* PAYEXACT 12/28: was b681909be8cb44b9; one person moved by one cent: the pay is now the sum of the lines on the stub, 821.25 + 118.13 + 118.13 = 1,057.51 (was 1,057.50) */
if (process.env.MAKE) { console.log('SUM=' + sum); } else ok('TYPED all ' + WHEN.length * MEN.length + ' checks are the ones from before the change', sum === WAS, sum);
/* 2. nothing typed */
const free = {}; for (const [say, t] of WHEN) { NOW = t; free[say] = await run(A); }
for (const [a, b] of [['a payday, noon', 'a payday, 7 PM'], ['the day before the period ends, noon', 'the day before the period ends, 7 PM'], ['Dec 31, noon', 'Dec 31, 7 PM'], ['Dec 31, noon', 'Dec 31, 11:30 PM']]) ok('NOT TYPED ' + b + ' is the same payroll as at noon: period, pay date and every amount', JSON.stringify(free[a]) === JSON.stringify(free[b]), [free[a].period, free[b].period]);
for (const [say, , d] of WHEN) ok('NOT TYPED ' + say + ': the amounts are those of the same dates typed (' + free[say].period.join(' ') + ')', JSON.stringify(free[say].out) === JSON.stringify(typed[say]), free[say].period);
if (O) for (const [say, t, d] of WHEN) { NOW = t; const o = await run(O), same = JSON.stringify(o.period) === JSON.stringify(free[say].period); if (same) ok('OLDER PAGE ' + say + ': same period, same amounts', JSON.stringify(o.out) === JSON.stringify(free[say].out)); else { NOW = t; const c = await run(A, { start: o.period[0], end: o.period[1], payday: o.period[2] }); ok('OLDER PAGE ' + say + ': it took another period (' + o.period.join(' ') + '); for that period the amounts are equal too', JSON.stringify(c.out) === JSON.stringify(o.out)); } }
/* 3. a check worked out from its net amount, on Dec 31 */
for (const h of [18, 25, 29.5]) { NOW = Date.parse('2026-12-31T00:00:00Z') + h * 36e5; const y = [], E = A.__GC_PAY, y0 = E.ytdFor; E.settings = async () => Object.assign({}, E.SET_DEFAULT, { taxYear: 2026 }); E.runs = async () => RUNS; E.ytdFor = (r, nm, yr, d) => { y.push(yr + ' ' + d); return y0(r, nm, yr, d); }; const g = await A._gcGrossForNet(MEN[0][1], 1500, {}); E.ytdFor = y0; ok('NET TO GROSS on Dec 31, ' + (h - 12 >= 13 ? h - 24 + 6 : h - 18 + 12) + ' h: this year\'s money', g.ok && y[0] === '2026 2026-12-31' && Math.abs(g.net - 1500) < .01, [y[0], g.net, g.error]); }
console.log('DAYPAYROLL: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
