// test_PAYEXACT_fn.mjs [build-dir] — patch PAYEXACT (owner 12/28: "fix payroll it is too fluctuating … any hourly employee now clocks in through
// the crm"). The made-up company of lib/payexact_data.mjs (sums worked out by hand there) through the page's own payroll engine, the
// server's draft and the job labor: the same hours and dollars in all three, to the cent. Then a paid week that stays paid, the books that
// count a run once, and the official 2027 figures. No browser, no network.
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
import * as C from './lib/payexact_data.mjs';
const require = createRequire(import.meta.url), build = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
let n = 0, bad = 0; const ok = (t, c, i) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + t + (c || i === undefined ? '' : '   ' + JSON.stringify(i).slice(0, 700))); };
const near = (a, b) => Math.abs(Number(a) - b) < 0.0051, sum = l => Math.round(l.reduce((t, x) => t + Number(x), 0) * 100) / 100, tryIt = async (f, d) => { try { return await f(); } catch (e) { return d === undefined ? { error: String(e && e.message || e) } : d; } };
class Now extends Date { constructor(...a) { if (a.length) super(...a); else super(C.NOW); } static now() { return C.NOW; } }
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8'), scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const pick = k => { const s = scripts.find(x => x.includes(k)); if (!s) throw new Error('no script with ' + k); return s; };
const coreFile = path.join(build, 'payexact-core.js'), srvCore = path.join(build, 'netlify/functions/_lib/payexact.js');
/* one page: its own storage */
function page(DB) {
  const noop = () => 0, LS = {}, win = { Date: Now, addEventListener: noop, removeEventListener: noop, console: { log: noop, warn: noop, error: noop, info: noop },
    document: { addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => ({ style: {}, setAttribute: noop, appendChild: noop }), head: { appendChild: noop }, body: { appendChild: noop } },
    localStorage: { getItem: k => (k in LS ? LS[k] : null), setItem: (k, v) => { LS[k] = String(v); }, removeItem: k => { delete LS[k]; } },
    idbGet: async k => (DB[k] === undefined ? undefined : JSON.parse(JSON.stringify(DB[k]))), idbSet: async (k, v) => { DB[k] = v; }, _crm: { users: C.people() } };
  const ctx = vm.createContext(Object.assign(win, { window: win, setTimeout: noop, setInterval: noop, clearInterval: noop, clearTimeout: noop, MutationObserver: function () { this.observe = noop; } })); ctx.self = ctx;
  if (fs.existsSync(coreFile)) vm.runInContext(fs.readFileSync(coreFile, 'utf8'), ctx);
  vm.runInContext(pick('patch PAYWEEK: ONE company pay schedule'), ctx); vm.runInContext(pick('__GC_PAYROLL2__'), ctx); return ctx;
}
const tc = C.clock(), whole = tc.list.concat(tc.own.filter(e => !tc.list.some(x => x.id === e.id)));   /* what the shared list holds once Fay's phone list is in */
const calc = async (DB, profs, from, to, pay) => { const P = page(DB).__GC_PAY, set = Object.assign({}, P.SET_DEFAULT, C.settings()), out = {}; for (const pr of profs) { const L = await tryIt(() => P.computeLine(pr, from || C.FROM, to || C.TO, set, P.ytdFor(DB.payrollRuns || [], pr.userId, '2026', pay || C.PAY), null, { payDate: pay || C.PAY })); L.employer = sum([L.employerSS || 0, L.employerMed || 0, L.futa || 0, L.suta || 0]); out[pr.name] = L; } return out; };

console.log('1. the page: hours, gross and employer taxes, to the cent');
const DB = { timesheets: whole, payrollRuns: [], payrollSettings: C.settings(), payrollProfiles: C.profiles() }, L = await calc(DB, C.profiles());
for (const k of Object.keys(C.WANT)) ok(`${k}: ${C.WANT[k].toFixed(2)}`, near(L[k].gross, C.WANT[k]), [L[k].gross, L[k].hours, L[k].otHours, L[k].error]);
for (const k of Object.keys(C.HOURS)) ok(`${k}: ${C.HOURS[k][0]} hours + ${C.HOURS[k][1]} overtime`, near(L[k].hours, C.HOURS[k][0]) && near(L[k].otHours, C.HOURS[k][1]), [L[k].hours, L[k].otHours]);
ok('Ida has no clock-in: 0.00, whatever weekly hours are on her profile', L['Ida Idle'].gross === 0, [L['Ida Idle'].gross, L['Ida Idle'].hours]); ok('Hal is paid by the job: nothing this period', L['Hal Piece'].gross === 0, L['Hal Piece'].gross);
ok('the company: 11,196.40 gross + 1,226.00 employer taxes', near(sum(Object.values(L).map(x => x.gross)), C.GROSS) && near(sum(Object.values(L).map(x => x.employer)), C.EMPLOYER), [sum(Object.values(L).map(x => x.gross)), sum(Object.values(L).map(x => x.employer))]);
ok('Fay is on the clock now: shown apart, not in the hours', (L['Fay Night'].openNow || []).length === 1 && L['Fay Night'].openNow[0].mins === 420, L['Fay Night'].openNow); ok('Dee needs a clock-out for Fri 12/18', (L['Dee Drift'].needsOut || []).map(x => x.date).join() === '2026-12-18', L['Dee Drift'].needsOut);
ok('Eve’s two rates are two lines in the math', /20\.00/.test(JSON.stringify(L['Eve Early'].trace)) && /24\.00/.test(JSON.stringify(L['Eve Early'].trace)));
const again = await calc(JSON.parse(JSON.stringify(DB)), C.profiles()); ok('a second device gives the same lines', Object.keys(C.WANT).every(k => again[k].gross === L[k].gross && again[k].net === L[k].net && again[k].hours === L[k].hours));

console.log('2. a clock-out the CRM filled in is a question, not hours');
const auto = whole.map(e => e.id === 'T-Dee-2026-12-18' ? Object.assign({}, e, { clockOut: '17:00', autoOut: true, autoOutWhy: 'x' }) : e);
let D = (await calc(Object.assign({}, DB, { timesheets: auto }), C.profiles()))['Dee Drift']; ok('5:00 PM filled in by the CRM: still 1,152.00', near(D.gross, 1152), D.gross);
D = (await calc(Object.assign({}, DB, { timesheets: auto.map(e => e.autoOut ? Object.assign({}, e, { clockOut: '15:00', manual: true }) : e) }), C.profiles()))['Dee Drift']; ok('the office enters 15:00: 80 hours, 1,280.00, nothing to ask', near(D.gross, 1280) && !(D.needsOut || []).length, [D.gross, D.needsOut]);
D = (await calc(Object.assign({}, DB, { timesheets: auto.map(e => e.autoOut ? Object.assign({}, e, { outOk: true }) : e) }), C.profiles()))['Dee Drift']; ok('the office confirms 5:00 PM: 82 hours, week 2 has 42, so 2 overtime: 80 × 16.00 + 2 × 24.00 = 1,328.00', near(D.gross, 1328), D.gross);

console.log('3. the server’s draft gives the same');
const SRV = require(path.join(build, 'netlify/functions/_lib/payreview-srv.js')), load = { settings: C.settings(), profiles: C.profiles().filter(p => p.name !== 'Hal Piece'), runs: [], users: C.people(), lists: [{ key: 'timesheets', list: tc.list }, { key: tc.ownKey, list: tc.own }], paidLog: {}, data: { projects: C.jobs() }, pays: [], plans: {}, tba: {} };
const realNow = Date.now; Date.now = () => C.NOW; const DR = await tryIt(() => SRV.buildDraft(load, { id: 'p', start: C.FROM, end: C.TO, payday: C.PAY }, new Date(C.NOW).toISOString())); Date.now = realNow;
const byN = {}; (DR.lines || []).forEach(x => { byN[x.name] = x; }); for (const k of Object.keys(C.WANT)) ok(`server, ${k}: ${C.WANT[k].toFixed(2)}`, byN[k] && near(byN[k].gross, C.WANT[k]), byN[k] ? [byN[k].gross, byN[k].hours, byN[k].flags] : DR.error);
ok('server: the total is 11,196.40', DR.totals && near(DR.totals.gross, C.GROSS), DR.totals);

console.log('4. the wages on the right job');
const LAB = require(path.join(build, 'netlify/functions/_lib/costlabor.js')), J = LAB.compute({ timesheets: tc.list, ownLists: [tc.own], users: C.people(), payrollProfiles: C.profiles(), payrollSettings: C.settings(), usersPrivate: {}, costCodes: {}, projects: C.jobs(), today: '2026-12-23', nowMin: 840 }, {});
ok('Cal: 40 hours and 880.00 on each of the two jobs', J.jobs['JOB-A'] && near(J.jobs['JOB-A'].cost, 880) && near(J.jobs['JOB-B'].cost, 880) && near(J.jobs['JOB-A'].hours, 40), [J.jobs['JOB-A'] && J.jobs['JOB-A'].cost, J.jobs['JOB-B'] && J.jobs['JOB-B'].cost]);
const seg = (name, pid) => tc.list.concat(tc.own).map(e => e.user === name ? Object.assign({}, e, { jobSegs: [{ pid, at: e.clockIn }] }) : e), J2 = LAB.compute({ timesheets: seg('Fay Night', 'JOB-A'), ownLists: [], users: C.people(), payrollProfiles: C.profiles(), payrollSettings: C.settings(), usersPrivate: {}, costCodes: {}, projects: C.jobs(), today: '2026-12-23', nowMin: 840 }, {});
ok('Fay on one job, the night included: the job has her payroll, 1,339.50 (+ Cal’s 880.00)', near(J2.jobs['JOB-A'].cost, 1339.5 + 880), J2.jobs['JOB-A'].cost);
const J3 = LAB.compute({ timesheets: seg('Dee Drift', 'JOB-B').map(e => e.id === 'T-Dee-2026-12-18' ? Object.assign({}, e, { clockOut: '17:00', autoOut: true }) : e), ownLists: [], users: C.people(), payrollProfiles: C.profiles(), payrollSettings: C.settings(), usersPrivate: {}, costCodes: {}, projects: C.jobs(), today: '2026-12-23', nowMin: 840 }, {});
ok('a clock-out nobody confirmed is not on the job either: 1,152.00 (+ 880.00)', near(J3.jobs['JOB-B'].cost, 1152 + 880), J3.jobs['JOB-B'].cost);

console.log('5. a paid week stays paid');
const X = await tryIt(() => require(srvCore), {}); ok('the one payroll rule is there, the same file for the page and the server', !!X.person && fs.existsSync(coreFile) && fs.readFileSync(coreFile, 'utf8') === fs.readFileSync(srvCore, 'utf8'));
if (X.person) {
  const lines = Object.values(L).filter(x => x.gross > 0).map(x => Object.assign({}, x, { status: 'approved' })), run = { id: 'PR1', from: C.FROM, to: C.TO, payDate: C.PAY, status: 'approved', lines }, N1 = ['2026-12-24', '2027-01-06', '2027-01-08'];
  const later = ts => calc(Object.assign({}, DB, { payrollRuns: [run], timesheets: ts }), C.profiles().filter(p => p.payType === 'hourly'), ...N1), fixed = whole.map(e => e.id === 'T-Dee-2026-12-18' ? Object.assign({}, e, { clockOut: '15:00', manual: true, updatedAt: '2026-12-28T15:00:00.000Z' }) : e);
  let N = await later(whole); ok('nothing changed after approval: the next check has no correction', Object.values(N).every(x => x.gross === 0 && !(x.corrections || []).length), Object.values(N).map(x => [x.name, x.gross]));
  N = await later(fixed); ok('Dee’s clock-out comes in later: + 128.00 on the next check, with the week named', near(N['Dee Drift'].gross, 128) && /Correction 2026-12-10/.test(JSON.stringify(N['Dee Drift'].grossParts)), [N['Dee Drift'].gross, N['Dee Drift'].grossParts]); ok('nobody else moves', Object.values(N).filter(x => x.name !== 'Dee Drift').every(x => x.gross === 0));
  ok('and the paid run itself is as it was', near(run.lines.find(x => x.name === 'Dee Drift').gross, 1152));
  const less = whole.map(e => e.id === 'T-Ann-2026-12-22' ? Object.assign({}, e, { clockOut: '11:00', manual: true }) : e).concat([{ id: 'NEXT', user: 'Ann Able', date: '2026-12-28', clockIn: '07:00', clockOut: '15:00' }]);
  N = await calc(Object.assign({}, DB, { payrollRuns: [run], timesheets: less }), C.profiles(), ...N1); ok('paid 4 hours too much: 160.00 − 80.00 = 80.00 on the next check', near(N['Ann Able'].gross, 80), [N['Ann Able'].gross, N['Ann Able'].grossParts]);
  const run2 = { id: 'PR2', from: N1[0], to: N1[1], payDate: N1[2], status: 'approved', lines: [Object.assign({}, (await later(fixed))['Dee Drift'], { status: 'approved' })] };
  const N3 = await calc(Object.assign({}, DB, { payrollRuns: [run, run2], timesheets: fixed }), C.profiles().filter(p => p.name === 'Dee Drift'), '2027-01-07', '2027-01-20', '2027-01-22'); ok('a correction is paid once', N3['Dee Drift'].gross === 0, N3['Dee Drift'].grossParts);
  const same = await calc(Object.assign({}, DB, { payrollRuns: [run] }), C.profiles().filter(p => p.payType === 'hourly')); ok('the same weeks calculated again after they were paid: nobody is paid twice', Object.values(same).every(x => x.gross === 0), Object.values(same).map(x => [x.name, x.gross]));
  const raise = C.profiles().map(p => p.name === 'Ben Brick' ? Object.assign({}, p, { hourlyRate: 30, rateHistory: [{ field: 'hourlyRate', from: 18, to: 30, effective: '2026-12-24', at: '2026-12-28T10:00:00Z' }] }) : p), Nr = await calc(Object.assign({}, DB, { payrollRuns: [run] }), raise.filter(p => p.name === 'Ben Brick'), ...N1); ok('a raise from Dec 24 does not touch the paid weeks', Nr['Ben Brick'].gross === 0, Nr['Ben Brick'].grossParts);

  console.log('6. the books count a run once');
  const B = X.books(C.register(), [C.oldRun()]), pay = B.rows.filter(r => /^Payroll/.test(r.category)); ok('an old run saved twice: 1,750.00 + 191.63 = 1,941.63 (it was 3,446.60 + a 500.00 tax payment)', near(sum(pay.map(r => r.amount)), 1941.63) && pay.length === 2, pay.map(r => [r.srcInvId, r.amount]));
  ok('one line is left out, 1,504.97, named', B.extra.length === 1 && near(B.extraTotal, 1504.97), B.extra); ok('the tax payment is no second cost, and is not lost', near(B.taxPaidTotal, 500) && B.taxPaid.length === 1); ok('everything else stays', B.rows.some(r => r.srcInvId === 'EXP-FUEL' && r.amount === 60) && B.rows.length === 3, B.rows.length);
  const before = JSON.stringify(C.register()), reg = C.register(); X.books(reg, [C.oldRun()]); ok('nothing saved is changed', JSON.stringify(reg) === before);
  ok('the new run costs 12,422.40, whether its lines are on the register or not', near(sum(X.books([], [run]).rows.map(r => r.amount)), C.COST) && near(X.cost([run, C.oldRun(), { id: 'DR', status: 'draft', payDate: C.PAY, lines }], '2026-12-24', '2026-12-31').total, C.COST), [sum(X.books([], [run]).rows.map(r => r.amount)), X.cost([run], '2026-12-24', '2026-12-31')]);
  ok('a draft or a denied check is no cost', X.cost([{ id: 'D', status: 'draft', payDate: C.PAY, lines }, { id: 'E', status: 'denied', payDate: C.PAY, lines }]).total === 0 && X.books([], [{ id: 'D', status: 'draft', payDate: C.PAY, lines }]).rows.length === 0);

  console.log('7. 2027, from the official source');
  const W = page({}), t27 = W._gcPayrollTables('2027'), S = X.setFor(Object.assign({}, W.__GC_PAY.SET_DEFAULT), '2027-01-08'); ok('Social Security to 192,300.00 on checks from Jan 1, 2027; 184,500.00 on 2026 checks', S.ssWageBase === 192300 && String(S.taxYear) === '2027' && X.setFor(Object.assign({}, W.__GC_PAY.SET_DEFAULT), '2026-12-31').ssWageBase === 184500, [S.ssWageBase, S.taxYear]);
  ok('an Admin’s own 2027 figure wins', X.setFor(Object.assign({}, W.__GC_PAY.SET_DEFAULT, { byYear: { 2027: { ssWageBase: '193000', sutaRate: 0.02 } } }), '2027-02-05').ssWageBase === 193000);
  ok('what the state has not published is "Needs info", not a guess', X.OFFICIAL[2027].sutaRate === '' && X.OFFICIAL[2027].msSutaRate === '' && X.OFFICIAL[2027].sutaWageBase === '');
  /* by hand, Pub. 15-T (2027) worksheet 1A, single, step 2 not checked, every two weeks, 2,000.00: 2,000 × 26 = 52,000; − 8,600 = 43,400;
     over 20,800: 1,280 + 12 % × 22,600 = 1,280 + 2,712 = 3,992; ÷ 26 = 153.538 → 153.54.  2026 is another amount. */
  const set27 = Object.assign({}, W.__GC_PAY.SET_DEFAULT), G = C.profiles().find(p => p.name === 'Gil Fixed'), g27 = await W.__GC_PAY.computeLine(G, '2026-12-24', '2027-01-06', set27, { gross: 0, ssWages: 0, medWages: 0 }, null, { payDate: '2027-01-08' }), g26 = await W.__GC_PAY.computeLine(G, C.FROM, C.TO, set27, { gross: 0, ssWages: 0, medWages: 0 }, null, { payDate: C.PAY });
  ok('Gil, 2,000.00 on Jan 8, 2027: federal 153.54', near(g27.fed, 153.54) && String(g27.taxYear) === '2027', [g27.fed, g27.taxYear]); ok('and his December check is on the 2026 tables', String(g26.taxYear) === '2026' && g26.fed !== g27.fed, [g26.fed, g26.taxYear]); ok('the 2027 tables are in', !!t27);
}
console.log(`PAYEXACT_fn: ${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
