// test_PAYEXACT_fn.mjs [build-dir] — patch PAYEXACT (owner 12/28: "fix payroll it is too fluctuating … any hourly employee now clocks in through
// the crm"). The made-up company of lib/payexact_data.mjs (sums worked out by hand there) through the page's own payroll engine, the
// server's draft and the job labor: the same hours and dollars in all three, to the cent. Then a paid week that stays paid, the books that
// count a run once, and the official 2027 figures. No browser, no network.
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
import * as C from './lib/payexact_data.mjs';
globalThis.fetch = async () => { throw new Error('no network in this test'); };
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
if (X.person) {
  /* every sum here by hand; "NN" = a person of this section only */
  const PR = (name, rate, x) => Object.assign({ id: 'P-' + name, userId: 'P-' + name, name, payType: 'hourly', hourlyRate: rate, otAfter: 40, otMultiplier: 1.5 }, x || {});
  const T = (name, date, a, b, x) => Object.assign({ id: name + date + a, user: name, date, clockIn: a, clockOut: b, updatedAt: date + 'T23:00:00.000Z' }, x || {});
  const go = o => X.person(Object.assign({ from: C.FROM, to: C.TO, weekStartDay: 4, classRate: 7.25, today: '2027-02-01', nowMin: 600, runs: [] }, o));
  const NEXT = { from: '2026-12-24', to: '2027-01-06' }, wk1 = ['2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16'], AP = '2026-12-24T15:00:00.000Z';
  const paid = (prof, rows, o) => { const r = go(Object.assign({ prof, rows }, o)); return { id: 'RUN' + (o && o.from || ''), from: o && o.from || C.FROM, to: o && o.to || C.TO, payDate: C.PAY, status: 'approved', approvedAt: AP, lines: [{ empId: prof.userId, name: prof.name, payType: 'hourly', gross: r.gross, hours: r.hours.reg, otHours: r.hours.ot, clock: r.clock, status: 'approved' }] }; };

  console.log('8. a new rate or setting is for the weeks not paid yet');
  const Nia = PR('Nia', 20), nr = wk1.map(d => T('Nia', d, '07:00', '16:00')).concat([T('Nia', '2026-12-17', '08:00', '10:00', { code: 'training' })]), nrun = paid(Nia, nr);   /* 45 h: 40 × 20 + 5 × 30 = 950.00, + 2 class hours at 7.25 = 14.50 */
  ok('Nia: 45 hours and 2 class hours are 964.50', near(nrun.lines[0].gross, 964.5), nrun.lines[0].gross);
  ok('a raise typed with the date left empty: no correction of the paid weeks', go({ ...NEXT, prof: PR('Nia', 25), rows: nr, runs: [nrun] }).gross === 0);
  ok('and the days not paid yet get the new rate: 8 × 25.00 = 200.00', near(go({ ...NEXT, prof: PR('Nia', 25), rows: nr.concat([T('Nia', '2026-12-28', '07:00', '15:00')]), runs: [nrun] }).gross, 200));
  ok('another class rate, overtime limit or first day of the week later: no correction', go({ ...NEXT, prof: Nia, rows: nr, runs: [nrun], classRate: 9 }).gross === 0 && go({ ...NEXT, prof: PR('Nia', 20, { otAfter: 44, otMultiplier: 2 }), rows: nr, runs: [nrun] }).gross === 0 && go({ ...NEXT, prof: Nia, rows: nr, runs: [nrun], weekStartDay: 0 }).gross === 0);
  const back = go({ ...NEXT, prof: PR('Nia', 22, { rateHistory: [{ field: 'hourlyRate', from: 20, to: 22, effective: '2026-12-14', at: '2026-12-29T15:00:00.000Z' }] }), rows: nr, runs: [nrun] });
  ok('a raise somebody dates back into the paid week is paid: 27 hours from 12/14 × 2.00 = 54.00, and the overtime half on the week’s average rate (954.00 ÷ 45 = 21.20) 5 × 0.60 = 3.00: 57.00', near(back.gross, 57), [back.gross, back.corrections]);
  const fixIn = go({ ...NEXT, prof: PR('Nia', 25), rows: nr.map(e => e.date === '2026-12-16' ? { ...e, clockOut: '15:00', manual: true } : e).concat([T('Nia', '2026-12-28', '07:00', '15:00')]), runs: [nrun] }); ok('a clock-out changed after a raise is corrected at the rate it was paid: 8 × 25.00 − 1 overtime hour of 30.00 = 170.00', near(fixIn.gross, 170), [fixIn.gross, fixIn.corrections]);

  console.log('9. two copies of one clock entry');
  const off = { ...T('Oz', '2026-12-10', '07:00', '15:00'), manual: true, updatedAt: '2026-12-11T09:00:00.000Z' }, ph = { ...off, manual: undefined, clockOut: '17:00', autoOut: true, updatedAt: '2026-12-11T12:00:00.000Z' }, Oz = PR('Oz', 17);
  for (const [w, l] of [['the office list first', [[off], [ph]]], ['the phone first', [[ph], [off]]]]) { const r = go({ prof: Oz, rows: X.punches(l) }); ok(`the office’s 15:00 stays, however new the phone’s own copy is (${w}): 8 hours, 136.00, nothing to ask`, near(r.gross, 136) && !r.hours.needs.length, [r.gross, r.hours.needs]); }
  const orun = paid(Oz, [off]); ok('also after the week is paid: nothing is taken back', go({ ...NEXT, prof: Oz, rows: X.punches([[off], [ph]]), runs: [orun] }).gross === 0);
  const mid = X.punches([[{ ...off, clockIn: '06:30', clockOut: '' }], [{ ...ph, autoOut: false, clockOut: '14:30' }]])[0]; ok('the office fixes the clock-in while he works, he clocks out himself: 06:30 to 14:30', mid.clockIn === '06:30' && mid.clockOut === '14:30', mid); ok('job labor reads the same copy', !/s\(e\.updatedAt\) > s\(o\.updatedAt\)/.test(fs.readFileSync(path.join(build, 'netlify/functions/_lib/costlabor.js'), 'utf8')));

  console.log('10. a very long shift is asked about; the night the clock moves');
  const slip = { date: '2026-12-10', clockIn: '18:00', clockOut: '07:30' }, r1 = X.read({ ...slip, manual: true }); ok('6 PM to 7:30 AM (13 h 30): a question first, also when it was typed by hand', r1.state === 'needsOut' && r1.long === 810 && r1.guess === '07:30', r1);
  ok('and the hours once the office says that very time is right', X.read({ ...slip, manual: true, outOk: true, outOkFor: '18:00-07:30' }).mins === 810 && X.read({ ...slip, clockOut: '09:00', manual: true, outOk: true, outOkFor: '18:00-07:30' }).state === 'needsOut'); ok('a 10-hour night is a night', X.read({ date: '2026-12-10', clockIn: '20:00', clockOut: '06:00' }).mins === 600);
  const night = d => X.read({ date: d, clockIn: '22:00', clockOut: '06:00' }).mins; ok('10 PM to 6 AM: 7 hours on 3/13/2027, 9 on 11/6/2027 and 10/31/2026, 8 on any other night', night('2027-03-13') === 420 && night('2027-11-06') === 540 && night('2026-10-31') === 540 && night('2027-03-14') === 480 && night('2026-12-10') === 480, [night('2027-03-13'), night('2027-11-06'), night('2026-10-31')]);

  console.log('11. days that are on an approved run are never paid again');
  const Uma = PR('Uma', 20), w2 = C.DAYS.slice(5).map(d => T('Uma', d, '07:00', '15:00')), ur = wk1.map(d => T('Uma', d, '07:00', '16:00')).concat(w2), one = paid(Uma, ur, { from: C.FROM, to: '2026-12-16' });   /* week 1 alone: 950.00; week 2: 800.00 */
  let q = go({ prof: Uma, rows: ur, runs: [one] }); ok('week 1 was paid on its own (950.00): the two-week check has week 2 only, 800.00', near(one.lines[0].gross, 950) && near(q.gross, 800) && !q.frozen, [one.lines[0].gross, q.gross]);
  q = go({ prof: Uma, rows: ur, runs: [one, paid(Uma, ur, { from: '2026-12-17', to: C.TO })] }); ok('both weeks paid one by one: nothing', q.gross === 0 && !!q.frozen, q.gross);
  const four = paid(Uma, ur, { from: C.FROM, to: '2026-12-15' }); q = go({ prof: Uma, rows: ur, runs: [four] }); ok('4 of the 5 days paid (36 h): the fifth is 4 regular + 5 overtime = 80.00 + 150.00, + week 2 = 1,030.00', near(q.gross, 1030), [q.gross, q.hours]);
  const q2 = go({ ...NEXT, prof: Uma, rows: ur, runs: [four, { ...four, id: 'REST', from: C.FROM, to: C.TO, lines: [{ empId: 'P-Uma', name: 'Uma', payType: 'hourly', gross: q.gross, hours: q.hours.reg, otHours: q.hours.ot, clock: q.clock, status: 'approved' }] }] }); ok('and the next check has no correction for any of it', q2.gross === 0 && !q2.corrections.length, q2.corrections);
  const sd = SRV.buildDraft({ settings: C.settings(), profiles: [Uma], runs: [one], users: [], lists: [{ key: 'timesheets', list: ur }], paidLog: {}, data: { projects: [] }, pays: [], plans: {}, tba: {} }, { id: 'p', start: C.FROM, end: C.TO, payday: C.PAY }, AP); ok('the server’s draft too: 800.00', near(sd.lines[0].gross, 800), sd.lines[0]);

  /* Vic's only shift of the period had no clock-out, so he had no check; Uma was paid on that run */
  const Vic = PR('Vic', 18), vo = [T('Vic', '2026-12-18', '07:00', '')], vi = [{ ...vo[0], clockOut: '15:00', manual: true }], vrun = { ...paid(Uma, ur), id: 'VR', clockRule: 1 }, vnext = o => go({ ...NEXT, prof: Vic, rows: vi, runs: [vrun], ...o });
  q = vnext({}); ok('somebody without a check on the approved run, the clock-out comes later: 8 × 18.00 = 144.00 on the next check, the week named', near(q.gross, 144) && q.corrections.length === 1 && q.corrections[0].runId === 'VR' && /No check/.test(q.corrections[0].why), [q.gross, q.corrections]); ok('still no clock-out: nothing', vnext({ rows: vo }).gross === 0);
  const v2 = { id: 'V2', ...NEXT, payDate: '2027-01-08', status: 'approved', approvedAt: '2027-01-07T15:00:00.000Z', lines: [{ empId: 'P-Vic', name: 'Vic', payType: 'hourly', gross: q.gross, hours: 0, otHours: 0, clock: q.clock, corrections: q.corrections, status: 'approved' }] };
  ok('and once only, also after a raise', go({ from: '2027-01-07', to: '2027-01-20', prof: PR('Vic', 21), rows: vi, runs: [vrun, v2] }).gross === 0); ok('not when he was paid alone, is on a run that waits, was denied there, or the run is from before the clock rule', ['approved', 'pending'].every(st => vnext({ runs: [vrun, { ...vrun, id: 'ALONE', splitFrom: 'VR', status: st, lines: [{ empId: 'P-Vic', name: 'Vic', payType: 'hourly', gross: 144, hours: 8, clock: go({ prof: Vic, rows: vi }).clock, status: st }] }] }).gross === 0) && vnext({ runs: [{ ...vrun, lines: vrun.lines.concat([{ empId: 'P-Vic', name: 'Vic', payType: 'hourly', gross: 144, status: 'denied' }]) }] }).gross === 0 && vnext({ runs: [{ ...vrun, clockRule: undefined }] }).gross === 0);

  console.log('12. the employer taxes and the books say one number');
  const base = { id: 'B1', from: C.FROM, to: C.TO, payDate: C.PAY, status: 'approved', lines: [{ empId: 'z', name: 'Zed Demo', gross: 2000, net: 1700, status: 'approved', ss: 124, med: 29, fed: 147 }] }, S = (r, reg) => X.books(reg || [], [r]).rows.reduce((t, x) => t + (/^Payroll/.test(x.category) ? x.amount : 0), 0), reg = (x) => ({ id: 'g1', srcInvId: 'PAYROLL_B1_z_WAGES', category: 'Payroll — Wages', payee: 'Zed Demo', amount: 2000, date: C.PAY, status: 'paid', ...x });
  for (const [say, r, want] of [['on its lines', { ...base, lines: [{ ...base.lines[0], employerSS: 124, employerMed: 29, futa: 12, suta: 54 }] }, 2219], ['only in its totals', { ...base, totals: { employerTotal: 219 } }, 2219], ['worked out when it was approved from the card', { ...base, employerCost: { total: 219 } }, 2219], ['nowhere: 7.65 %, 153.00, and it is said', base, 2153]]) ok(`employer taxes ${say}: ${want}.00 in the books and in the payroll cost`, near(S(r), want) && near(X.cost([r]).total, want), [S(r), X.cost([r])]);
  ok('the estimate is counted for the Admin’s line', X.cost([base]).noTax === 1 && near(X.cost([base]).estTax, 153) && X.cost([{ ...base, totals: { employerTotal: 219 } }]).noTax === 0); ok('a 1099 run has none', X.cost([{ ...base, lines: [{ ...base.lines[0], taxType: '1099' }] }]).total === 2000);
  for (const [say, x] of [['denied after it was in the books', { status: 'denied' }], ['voided', { status: 'void' }], ['marked as not for these books', { noBooks: true }]]) { const r = { ...base, ...x }, b = X.books([reg()], [r]); ok(`a run ${say}: 0.00 in both, its line is listed for the Admin`, S(r, [reg()]) === 0 && X.cost([r]).total === 0 && b.off.length === 1 && b.offTotal === 2000, [S(r, [reg()]), b.off]); }
  const re = { ...base, status: 'pending', reopenedForEdit: AP, totals: { employerTotal: 219 } }; ok('a paid run opened again for a change stays in both', near(S(re, [reg()]), 2219) && near(X.cost([re]).total, 2219));
  const full = { ...base, totals: { employerTotal: 219 } }, typed = x => ({ id: 'e1', srcInvId: 'EXPENSE_e1', category: 'Payroll', desc: 'Payroll', date: '2026-12-26', status: 'paid', ...x }), left = x => X.books([reg(), typed(x)], [full]);
  for (const [say, x] of [['the wages typed by hand', { payee: 'Zed Demo', amount: 2000 }], ['the check read from the bank', { vendor: 'ADP Payroll', amount: 1700 }], ['the taxes the payroll company took (300.00 held + 219.00)', { vendor: 'ADP Tax', desc: 'payroll tax', amount: 519 }]]) { const b = left(x); ok(`${say}: left out once, listed`, near(b.rows.reduce((t, r) => t + r.amount, 0), 2219) && b.extra.length === 1, b.extra); }
  for (const [say, x] of [['another amount', { payee: 'Zed Demo', amount: 1999 }], ['another month', { payee: 'Zed Demo', amount: 2000, date: '2027-01-20' }], ['a bill that does not say payroll', { category: 'Materials', desc: 'Lumber', payee: 'Sample Supply', amount: 2000 }], ['another person’s wages', { category: 'Wages', desc: 'cash labor', payee: 'Someone Else', amount: 1700.5 }]]) ok(`${say}: stays in the books`, left(x).extra.length === 0 && left(x).rows.length === 3);
  ok('two bank lines of the same amount: only one is this run', X.books([typed({ vendor: 'ADP Payroll', amount: 1700 }), { ...typed({ vendor: 'ADP Payroll', amount: 1700 }), id: 'e2', srcInvId: 'EXPENSE_e2' }], [full]).extra.length === 1);
  ok('the P&L’s expenses: the same rule', X.withoutPay([typed({ vendor: 'ADP Payroll', amount: 1700 }), { id: 'f', category: 'Fuel', amount: 60, date: C.PAY }], [full]).map(e => e.id).join() === 'f'); ok('take-home lines without their run here say so', X.books([reg({ srcInvId: 'PAYROLL:B1#0', source: 'payroll', amount: 1700 })], []).partial === 1);

  console.log('13. the draft card: the clock is read again when it is approved');
  const D = SRV.D, keep = { ...D }, AP2 = require(path.join(build, 'netlify/functions/_lib/srvapply.js')), upd = AP2.D.update, st = {}, card = { id: 'appr_pay_draft_x', title: 'old', html: 'old' }; let queued = 0, clocks = [{ key: 'gc_timeclock_oz', value: [] }], shared = [{ ...off, manual: undefined, clockOut: '17:00', autoOut: true }];
  const Oz2 = { ...Oz, email: '' }, SET13 = { ...C.settings(), payPaidThrough: '2026-12-09' }, per = require(path.join(build, 'netlify/functions/_lib/payreview.js')).periodFor(require(path.join(build, 'netlify/functions/_lib/payreview.js')).sched(SET13), '2026-12-31'), nowMs = Date.parse('2026-12-30T16:00:00Z');   /* patch PAYREL (owner 12/28): the Dec 31 payday, approved Wednesday Dec 30 */
  Object.assign(D, { now: () => nowMs, store: { get: async () => JSON.parse(JSON.stringify(st.v || {})), put: async (k, v) => { st.v = JSON.parse(JSON.stringify(v)); return true; } }, timeclocks: async () => { if (!clocks) throw new Error('no'); return clocks; }, recard: async (id, f) => f(card), cards: async () => [], payplan: () => ({}), core: () => ({ crmData: async () => ({ projects: [] }) }),
    kv: async () => ({ payrollSettings: SET13, payrollProfiles: [Oz2], payrollRuns: [], users: [], timesheets: shared, projects: [], projs: [] }) }); AP2.D.update = async () => { queued++; return { ok: true }; };
  try {
    const L0 = await SRV.load(), d0 = SRV.buildDraft(L0, per, new Date(nowMs).toISOString()); st.v = { drafts: { [per.id]: { id: d0.id, period: per, run: d0, card: card.id } } };
    const it = { id: card.id, kind: 'pay_draft', approvals: [{ by: 'Demo Office' }], meta: { apply: { op: 'create_payroll_run', target: d0.id, data: { draftId: d0.id, periodId: per.id } } } };
    ok('the 6 AM draft: 0.00 for the day nobody clocked out', d0.lines[0].gross === 0, d0.lines[0]); shared = [off]; let a = await SRV.onApproved(it); ok('the office types 15:00, then approves the old card: not approved, it says who and how many hours, no amount', a.ok === false && /Oz 0\.00 → 8\.00 hours/.test(a.error) && !/\$|136/.test(a.error) && queued === 0, a);
    ok('the draft is new: 136.00, and the card with it', near(st.v.drafts[per.id].run.lines[0].gross, 136) && card.html !== 'old' && st.v.drafts[per.id].run.id === d0.id, st.v.drafts[per.id].run.lines[0]); a = await SRV.onApproved(it); ok('approved again: it goes through, once', a.ok === true && queued === 1, a);
    clocks = null; a = await SRV.onApproved(it); ok('the time clock cannot be read: nothing is approved', a.ok === false && queued === 1, a); const rr = await tryIt(() => SRV.load()); ok('and no draft is made from half the hours', !!rr.error, rr);
    let conf = []; D.cards = async () => [{ kind: 'clockout_review', status: 'sent', approvals: [{ by: 'Demo Office' }], meta: { clockout: { id: 'T1', out: '17:00', date: '2026-12-18' } } }, { kind: 'clockout_review', status: 'waiting', meta: { clockout: { id: 'T2', out: '17:00', date: '2026-12-18' } } }]; D.clockOks = async l => { conf = l; return l.length; };
    await SRV.oldOks(new Date(nowMs).toISOString()); ok('a "5:00 PM is right" card approved before this change counts as the answer', conf.length === 1 && conf[0].id === 'T1' && conf[0].by === 'Demo Office', conf);
  } catch (e) { ok('the draft card', false, String(e && e.stack || e)); }
  Object.assign(D, keep); AP2.D.update = upd;

  console.log('14. a run approved from the card costs what Run Payroll says');
  if (DR.lines) {
    const DB2 = { timesheets: whole, payrollRuns: [], payrollSettings: C.settings(), payrollProfiles: C.profiles() }, W2 = page(DB2), P2 = W2.__GC_PAY; P2.canSee = P2.isAdmin = () => true; W2.localStorage.setItem('grayco_user', 'Demo Admin');
    Object.assign(W2.document, { documentElement: {}, readyState: 'complete' }); W2.document.body.classList = { add() {}, remove() {} }; W2.location = { href: 'http://x/', pathname: '/' }; W2.navigator = {}; W2.fetch = async (u, o) => { const b = o && o.body ? JSON.parse(o.body) : {}; return { ok: true, status: 200, json: async () => b.op === 'payDrafts' ? { ok: true, drafts: [{ id: DR.id, run: DR }] } : { ok: true } }; };
    for (const f of ['payreview-core.js', 'payreview-ui.js']) vm.runInContext(fs.readFileSync(path.join(build, f), 'utf8'), W2);
    const a = await tryIt(() => W2._gcPayReviewApply({ data: { draftId: DR.id }, card: 'c1' })), sv = (DB2.payrollRuns || [])[0], c = sv ? X.cost([sv]) : {};
    ok('11,196.40 gross + 1,226.00 employer taxes = 12,422.40, the same as Run Payroll', near(c.gross, C.GROSS) && near(c.employerTax, C.EMPLOYER) && near(c.total, C.COST) && c.noTax === 0, [a, c]); ok('the lines stay gross only (ADP does the taxes)', !!sv && sv.lines.every(l => !(Number(l.employerSS) > 0)), sv && sv.lines[0]);
  }
}
{
  console.log('17. a saved run: the newest change reaches the other computers');
  const o = Object.assign(C.oldRun(), { id: 'PRS', status: 'pending', updatedAt: '2026-12-23T19:30:00.000Z' }), DB4 = { payrollRuns: [o, C.oldRun()], payrollProfiles: [], timesheets: [] }, P4 = page(DB4).__GC_PAY, at = id => DB4.payrollRuns.find(r => r.id === id), save = async f => { const l = JSON.parse(JSON.stringify(await P4.runs())); f(l); await P4.saveRuns(l); };
  const old0 = at('PROLD').updatedAt; await save(l => { l.find(r => r.id === 'PRS').status = 'approved'; }); ok('approved: a newer stamp than the waiting copy; the other run keeps its own', at('PRS').status === 'approved' && at('PRS').updatedAt > o.updatedAt && at('PROLD').updatedAt === old0, [at('PRS').updatedAt, o.updatedAt]);
  const s1 = at('PRS').updatedAt; await save(() => 0); ok('nothing changed: the same stamp', at('PRS').updatedAt === s1); await save(l => { const r = l.find(x => x.id === 'PRS'); r.status = 'pending'; r.updatedAt = o.updatedAt; }); ok('an old waiting copy never undoes an approval', at('PRS').status === 'approved');
  await save(l => { const r = l.find(x => x.id === 'PRS'); r.status = 'pending'; r.reopenedForEdit = '2026-12-23T20:00:00.000Z'; }); ok('reopened for an edit: waiting again, stamped', at('PRS').status === 'pending' && at('PRS').updatedAt > s1);
}
{
  console.log('16. a run whose lines never reached the register is on the P&L too');
  const K = require(path.join(build, 'onesource-core.js')).cost, r = Object.assign(C.oldRun(), { id: 'PRNOT', payDate: '2026-11-27' }), list = X.books([], [r]).rows, k = K.rows({ expenses: [], register: list, invoices: [] }).rows;
  ok('1,750.00 wages and 191.63 taxes in the cost rows, each once', k.length === 2 && near(sum(k.map(x => x.amt)), 1941.63), k.map(x => x.amt)); ok('and once when the register already has them', near(sum(K.rows({ expenses: [], register: X.books(C.register(), [C.oldRun()]).rows, invoices: [] }).rows.map(x => x.amt)), 2001.63));
}
{
  console.log('15. the forecast stays the same while the pay period runs; a pay somebody typed stays');
  const CF = require(path.join(build, 'cashflow-core.js')), cf = (runs, today) => { const o = CF.collect({ payrollRuns: runs, payrollProfiles: [C.profiles()[0]], today }, { today: () => today, payAnchor: () => C.PAY }); return sum((Array.isArray(o) ? o : o.items).filter(i => /^payroll/.test(i.cat) && i.date <= '2026-12-26').map(i => i.amount)); };
  const run = (s, to) => ({ id: 'PRA', auto: true, status: s, from: C.FROM, to, payDate: C.PAY, lines: [{ name: 'Ann Able', gross: 300, status: 'draft' }] });
  const flat = cf([], '2026-12-23'); ok('no run yet: Ann’s usual 80 hours, 1,600.00 or with the employer’s share', flat >= 1600 && flat < 1800, flat);
  ok('a half-filled draft of a period that still runs changes nothing', near(cf([run('draft', C.TO)], '2026-12-23'), flat), cf([run('draft', C.TO)], '2026-12-23')); ok('the period is over: the calculated run', near(cf([run('draft', C.TO)], '2026-12-24'), 300), cf([run('draft', C.TO)], '2026-12-24')); ok('sent for approval: the run', near(cf([run('pending', C.TO)], '2026-12-23'), 300));
  const off = async x => { const DB3 = { payrollProfiles: [Object.assign({ id: 'pf-off', name: 'Office', active: true, updatedAt: '2026-12-01T12:00:00.000Z' }, x)], payrollRuns: [], timesheets: [] }, P3 = page(DB3).__GC_PAY, p = (await P3.profiles()).find(q => q.name === 'Office') || {}; return [p.payType, Number(p.hourlyRate) || 0, Number(p.annualSalary) || 0]; };
  const a = await tryIt(() => off({ payType: 'hourly', hourlyRate: 23 })), b = await tryIt(() => off({ payType: 'salary', annualSalary: 52000 })); ok('the office’s 23.00 an hour stays 23.00, a salary stays a salary', a[1] === 23 && b[0] === 'salary' && b[2] === 52000, [a, b]);
}
console.log(`PAYEXACT_fn: ${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
