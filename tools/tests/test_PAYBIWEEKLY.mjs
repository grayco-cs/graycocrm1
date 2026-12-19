// test_PAYBIWEEKLY.mjs [build-dir] — patch PAYBIWEEKLY: payroll is every 2 weeks (owner 12/14) and W-2 employees are ALWAYS every 2 weeks;
// weekly pay is for 1099 contractors only (owner 12/18). Made-up people, rates and hours only; nothing leaves this computer.
//   A. the rule: a W-2 can't be weekly (core), an old weekly W-2 record reads as every 2 weeks, a 1099 may be weekly
//   B. overtime in a 14-day period is per work week (over 40 in a week), never over 80
//   C. contract salary: a contract saying "weekly" on a 14-day check pays 1/26 of the year (not 1/52 = half)
//   D. cash forecast: W-2 payroll estimates every 14 days (80 h); a weekly 1099 every 7 days
//   E. PM pay check: a 14-day run paying salary ÷ 26 is not flagged (the profile with no / an old weekly frequency)
//   F. job-cost overtime follows payroll's work week (Thursday–Wednesday by default), not Monday–Sunday
//   G. ADP: W-2 only, every 2 weeks — no weekly ADP setting, a 1099 (day-rate 1099 too) never on the server draft / ADP rows
//   H. the page part (payreview-ui.js in a sandbox): schedule words + cut-off from the biweekly schedule, the profile card offers weekly
//      only to a 1099, a save turns a W-2 weekly into every 2 weeks, the admins' one-time notice, the Pay structures screen
//   I. index.html: the patch is in (words, choices, copies in sync), idempotent
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import os from 'os';
import { execFileSync } from 'child_process';
import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..'));
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test' });
let pass = 0, fail = 0;
const out = (...a) => process.stdout.write(a.join(' ') + '\n');
const ok = (c, m, info) => { if (c) { pass++; out('  ✓ ' + m); } else { fail++; out('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 300) : '')); } };
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.01;
const tryIt = (f, d) => { try { return f(); } catch (e) { return d === undefined ? { error: String(e && e.message || e) } : d; } };

const PR = require(BUILD + '/netlify/functions/_lib/payreview.js');
const W2H = { name: 'Hal Hourly', payType: 'hourly', hourlyRate: 20, period: 'weekly' };          // an old weekly W-2 record
const W2S = { name: 'Sal Salary', payType: 'salary', annualSalary: 52000, period: 'weekly', periodExplicit: true };
const C1099 = { name: 'Cora Contract', payType: 'contractor_1099', period: 'weekly' };
const D1099 = { name: 'Dee Day', payType: 'day_rate', dayTax: '1099', dayRate: 200, period: 'weekly' };
const DW2 = { name: 'Dan DayW2', payType: 'day_rate', dayTax: 'w2', dayRate: 200, period: 'weekly' };

out('A. W-2 always every 2 weeks; weekly only for 1099');
ok(typeof PR.payFreqOf === 'function' && PR.payFreqOf(W2H) === 'biweekly' && PR.payFreqOf(W2S) === 'biweekly' && PR.payFreqOf(DW2) === 'biweekly', 'A1 an old weekly W-2 record (hourly, salary, day-rate W-2) is treated as every 2 weeks');
ok(typeof PR.payFreqOf === 'function' && PR.payFreqOf(C1099) === 'weekly' && PR.payFreqOf(D1099) === 'weekly' && PR.payFreqOf({ payType: 'contractor_1099', period: 'biweekly' }) === 'biweekly', 'A2 a 1099 contractor (and a day-rate 1099) can be weekly or every 2 weeks');
ok(typeof PR.allowedFreqs === 'function' && JSON.stringify(PR.allowedFreqs(W2H)) === '["biweekly"]' && PR.allowedFreqs(C1099).indexOf('weekly') >= 0, 'A3 the choices: a W-2 gets only "every 2 weeks", a 1099 gets weekly too');
const fx = tryIt(() => { const p = Object.assign({}, W2S); const ch = PR.fixFreq(p); const q = Object.assign({}, C1099); const ch2 = PR.fixFreq(q); return { ch, per: p.period, ch2, per2: q.period }; });
ok(fx.ch === true && fx.per === 'biweekly' && fx.ch2 === false && fx.per2 === 'weekly', 'A4 saving: a W-2 set to weekly (even "picked by hand") is stored as every 2 weeks; a 1099 keeps weekly', fx);
const nz = tryIt(() => PR.normalizeFreqs([W2H, W2S, C1099, { name: 'Bo Biweekly', payType: 'hourly', period: 'biweekly' }]));
ok(nz.fixed && nz.fixed.length === 2 && nz.list[0].period === 'biweekly' && nz.list[2].period === 'weekly' && W2H.period === 'weekly', 'A5 the list: 2 W-2 weekly records counted for the notice, copies fixed, the stored records untouched', nz.fixed);

out('B. overtime per work week inside a 14-day period');
const sc = PR.sched({});
const p0 = PR.periodContaining(sc, '2026-12-14');
const rows = []; const day = (d, h) => rows.push({ date: d, clockIn: '06:00', clockOut: String(6 + h).padStart(2, '0') + ':00' });
for (let i = 0; i < 5; i++) day(PR.addDays(p0.start, i), 10);          // week 1: 50 h
for (let i = 7; i < 10; i++) day(PR.addDays(p0.start, i), 10);         // week 2: 30 h  → 80 h in the period
const hh = PR.hours(sc, rows, p0.start, p0.end, 40);
ok(p0.end === PR.addDays(p0.start, 13) && hh.weeks.length === 2 && near(hh.otOnly, 10) && near(hh.reg, 70), 'B1 50 h + 30 h = 80 h in the period → 10 h overtime (week 1), not 0 h (over 80)', { start: p0.start, otOnly: hh.otOnly, reg: hh.reg });

out('C. contract salary on a 14-day check');
const PP = require(BUILD + '/netlify/functions/_lib/payplan.js');
const AT = '2026-11-01T00:00:00.000Z';
const Cc = (c) => Object.assign({ confirm: { by: 'Owner Demo', at: AT }, state: 'read', numbersOk: true }, c);
const Vv = (o) => Object.assign({ id: 'v' + (o.version || 1), version: 1, kind: 'replaces', status: 'active', questions: [] }, o);
const SALC = Cc({ id: 's', type: 'salary', quote: '$52,000 per year', params: { annual: 52000, exempt: true } });
const vers = [Vv({ version: 1, effective: '2026-01-01', components: [SALC, Cc({ id: 'ct', type: 'terms', quote: 'paid weekly', params: { worker_type: 'W-2', pay_frequency: 'weekly' } })] })];
const r14 = tryIt(() => PP.calc(vers, { from: p0.start, to: p0.end, payDate: p0.payday }, { frequency: 'biweekly' }));
const sal14 = (r14.lines || []).filter(l => l.type === 'salary').reduce((t, l) => t + l.amount, 0);
ok(near(sal14, 2000), 'C1 "paid weekly" contract, $52,000 a year, 14-day check → $2,000 (1/26), not $1,000 (1/52)', { sal14, lines: r14.lines, notes: r14.notes, error: r14.error });
const r7 = tryIt(() => PP.calc(vers, { from: '2026-12-10', to: '2026-12-16' }, {}));
ok(near((r7.lines || []).filter(l => l.type === 'salary').reduce((t, l) => t + l.amount, 0), 1000), 'C2 a 7-day check is still 1/52 (an old weekly run)');
const r14b = tryIt(() => PP.calc([Vv({ version: 1, effective: '2026-01-01', components: [SALC] })], { from: p0.start, to: p0.end }, { frequency: 'weekly' }));
ok(near((r14b.lines || []).filter(l => l.type === 'salary').reduce((t, l) => t + l.amount, 0), 2000), 'C3 an old profile frequency "weekly" on a 14-day check → 1/26');

out('D. cash forecast payroll estimates');
const CF = require(BUILD + '/cashflow-core.js');
const T0 = '2026-12-18';
const col = tryIt(() => CF.collect({ today: T0, payrollProfiles: [Object.assign({ id: 'h1' }, W2H), { id: 'n1', name: 'Nia NoFreq', payType: 'hourly', hourlyRate: 20 },
  { id: 'c1', name: 'Cora Contract', payType: 'contractor_1099', annualSalary: 52000, period: 'weekly' }] }, { payAnchor: () => T0 }));
const est = id => (col.items || []).filter(i => i.cat === 'payroll' && String(i.key).indexOf('payest:' + id + ':') === 0).map(i => ({ d: i.date, a: i.amount }));
const eh = est('h1'), en = est('n1'), ec = est('c1');
const gap = l => l.length > 1 ? Math.round((Date.parse(l[1].d) - Date.parse(l[0].d)) / 864e5) : 0;
ok(eh.length && gap(eh) === 14 && near(eh[0].a, 1600), 'D1 a W-2 hourly set to weekly: every 14 days, $20 × 80 h = $1,600 a check', eh.slice(0, 2));
ok(en.length && gap(en) === 14 && near(en[0].a, 1600), 'D2 a W-2 with no frequency on file: every 14 days (was weekly)', en.slice(0, 2));
ok(ec.length && gap(ec) === 7 && near(ec[0].a, 1000), 'D3 a 1099 contractor set to weekly: every 7 days, $52,000 ÷ 52', ec.slice(0, 2));

out('E. PM pay check (expected salary by the run length)');
const tail = fs.readFileSync(BUILD + '/tools/pmpaycheck_tail.js', 'utf8').replace(/^<script>/, '').replace(/<\/script>\s*$/, '');
const wPM = {}; tryIt(() => new Function('window', tail)(wPM), null);
const PMC = wPM._gcPmPayCheck;
const pmUsers = [{ id: 'U1', name: 'Pat PM', role: 'Project Manager', payType: 'salary_commission' }];
const mk = per => ({ users: pmUsers, profiles: [Object.assign({ name: 'Pat PM', userId: 'U1', payType: 'salary_commission', annualSalary: 52000 }, per ? { period: per } : {})],
  runs: [{ id: 'R1', payDate: '2026-12-18', from: '2026-12-03', to: '2026-12-16', status: 'paid', lines: [{ empId: 'U1', name: 'Pat PM', gross: 2000, commission: 0, grossParts: [] }] }],
  ledger: {}, projects: [], checks: [], checkQueue: [], today: '2026-12-19' });
const salFlags = o => tryIt(() => PMC.compute(o).flags.filter(f => f.kind === 'salary'), [{ error: 'compute failed' }]);
ok(PMC && salFlags(mk(null)).length === 0, 'E1 14-day run paid $2,000 (52,000 ÷ 26), no frequency on the profile → no "salary different" flag', salFlags(mk(null)));
ok(PMC && salFlags(mk('weekly')).length === 0, 'E2 the same with an old "weekly" profile → no false flag', salFlags(mk('weekly')));

out('F. job-cost overtime weeks');
const CL = require(BUILD + '/netlify/functions/_lib/costlabor.js');
const ts = []; ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'].forEach((d, i) => ts.push({ id: 'T' + i, user: 'Hal Hourly', date: d, clockIn: '06:00', clockOut: '16:00', jobSegs: [{ pid: 'P1', at: '06:00' }] }));
const clD = { users: [{ id: 'U9', name: 'Hal Hourly', payType: 'hourly' }], payrollProfiles: [{ name: 'Hal Hourly', userId: 'U9', payType: 'hourly', hourlyRate: 20 }], timesheets: ts, projects: [{ id: 'P1', name: 'Demo job' }], costCodes: {} };
const clPay = tryIt(() => CL.compute(Object.assign({}, clD, { payrollSettings: {} }), {}));
const clOld = tryIt(() => CL.compute(clD, {}));
ok(clPay.jobs && near(clPay.jobs.P1.otPremium, 0), 'F1 Mon–Fri 10 h a day (12/14–12/18) with payroll settings: Thu–Wed weeks hold 30 h + 20 h → no overtime premium', clPay.jobs && clPay.jobs.P1.otPremium);
ok(clOld.jobs && near(clOld.jobs.P1.otPremium, 100), 'F2 without payroll settings it stays Monday–Sunday (50 h → 10 h × $10 premium), as before', clOld.jobs && clOld.jobs.P1.otPremium);
ok(/payrollSettings/.test(fs.readFileSync(BUILD + '/netlify/functions/costcodes-labor.js', 'utf8')), 'F3 the labor-cost function reads the payroll settings (payroll\'s work week)');

out('G. ADP: W-2 only, every 2 weeks');
const A = require(BUILD + '/tools/adppay_block.js');
const cw = tryIt(() => A.cfgOf({ adp: { freq: 'weekly', anchorPayDate: '2026-12-18' } }));
ok(cw.freq === 'biweekly', 'G1 an old weekly ADP setting reads as every 2 weeks', cw.freq);
const perA = tryIt(() => A.periodFor(cw, '2026-12-18'));
ok(perA.start && Math.round((Date.parse(perA.end) - Date.parse(perA.start)) / 864e5) === 13, 'G2 the ADP period is 14 days', perA);
const snap = { runId: 'R1', rows: [{ key: 'h', name: 'Hal Hourly', payType: 'hourly', gross: 1600 }, { key: 'c', name: 'Cora Contract', payType: 'contractor_1099', gross: 900 }, { key: 'd', name: 'Dee Day', payType: 'day_rate', taxType: '1099', gross: 400 }] };
const ar = PR.adpRows(snap, {});
ok(ar.filter(r => r.include).map(r => r.key).join(',') === 'h', 'G3 the ADP rows: only the W-2 is on the file (a 1099 and a day-rate 1099 are left out, with the reason)', ar.map(r => [r.key, r.include]));
const SRV = require(BUILD + '/netlify/functions/_lib/payreview-srv.js');
const dr = tryIt(() => SRV.buildDraft({ settings: {}, profiles: [Object.assign({}, W2H), Object.assign({}, D1099), Object.assign({}, C1099)], runs: [], users: [], lists: [], data: { projects: [] }, pays: [], plans: {}, tba: {}, paidLog: {} }, p0, '2026-12-17T12:00:00Z'));
ok(dr.lines && !dr.lines.some(l => /Dee Day|Cora Contract/.test(l.name)) && dr.frequency === 'biweekly' && dr.from === p0.start && dr.to === p0.end, 'G4 the server\'s W-2 draft: no 1099 (no day-rate 1099 either), 14-day biweekly period', dr.lines ? dr.lines.map(l => l.name) : dr);

out('H. the page part (sandbox)');
function page(opts){
  const store = Object.assign({}, opts.ls || {}); let saved = null;
  const doc = { createElement: () => ({ style: {}, setAttribute(){}, appendChild(){} }), head: { appendChild(){} }, body: { classList: { add(){} } }, querySelector: () => null, getElementById: () => null };
  const W = { localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }, document: doc, console: { log(){}, warn(){} },
    setTimeout: () => 0, fetch: () => Promise.reject(new Error('no network')), Intl, Date, JSON, Math, Promise, Object, Array, String, Number };
  W.window = W;
  W.__GC_PAY = { canSee: () => true, isAdmin: () => !!opts.admin, profiles: async () => JSON.parse(JSON.stringify(opts.profiles || [])), saveProfiles: async l => { saved = JSON.parse(JSON.stringify(l)); return true; }, settings: async () => ({}) };
  let setCalls = [];
  W._gcPayFrequency = function(x){ const p = x && typeof x === 'object' ? x : null; const f = (p && p.frequency) || 'weekly'; return { frequency: f, periods: f === 'weekly' ? 52 : 26, words: f }; };
  W._gcSetPayFrequency = async function(n, f){ setCalls.push([n, f]); return true; };
  const ctx = vm.createContext(W);
  vm.runInContext(fs.readFileSync(BUILD + '/payreview-core.js', 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(BUILD + '/payreview-ui.js', 'utf8'), ctx);
  return { W, store, saved: () => saved, setCalls };
}
const pg = page({ admin: true, profiles: [Object.assign({}, W2H), Object.assign({}, W2S), Object.assign({}, C1099)] });
const R = pg.W._gcPayReview || {};
ok(/every 2 weeks/i.test(String(tryIt(() => pg.W._gcPaySchedule().label, ''))), 'H1 the Run Payroll schedule words say "Every 2 weeks" (was "Work week …, paid that Friday")', tryIt(() => pg.W._gcPaySchedule().label, ''));
ok(tryIt(() => pg.W._gcPayHoursCutoff(), -1) === PR.sched({ payAnchorStart: '2026-12-14' }).endDay || tryIt(() => pg.W._gcPayHoursCutoff(), -1) === sc.endDay, 'H2 the work-week cut-off (overtime weeks on the page) comes from the biweekly schedule');
const pgM = page({ admin: true, ls: { gc_pay_anchor: JSON.stringify({ payAnchorStart: '2026-12-14' }) } });
ok(tryIt(() => pgM.W._gcPayHoursCutoff(), -1) === 0, 'H3 a first period start on a Monday → work weeks Monday–Sunday (cut-off Sunday) on the page too, as on the server', tryIt(() => pgM.W._gcPayHoursCutoff(), -1));
const optW2 = String(tryIt(() => R.freqOptionsHtml(W2H), '')), opt99 = String(tryIt(() => R.freqOptionsHtml(C1099), ''));
ok(optW2 && !/value="weekly"/.test(optW2) && /value="biweekly"[^>]*selected/.test(optW2), 'H4 the profile card: a W-2 is offered only "Every 2 weeks" (an old weekly record shows every 2 weeks)', optW2);
ok(/value="weekly"[^>]*selected/.test(opt99), 'H5 the profile card: a 1099 contractor can be set weekly', opt99);
const fW2 = tryIt(() => pg.W._gcPayFrequency(Object.assign({}, W2H, { frequency: 'weekly' })), {}), f99 = tryIt(() => pg.W._gcPayFrequency(Object.assign({}, C1099, { frequency: 'weekly' })), {});
ok(fW2.frequency === 'biweekly' && fW2.w2 === true && f99.frequency === 'weekly', 'H6 Pay structures screen: a W-2 reads every 2 weeks, a 1099 keeps weekly', [fW2, f99]);
const setW2 = await tryIt(() => pg.W._gcSetPayFrequency('Hal Hourly', 'weekly'), Promise.resolve('err'));
const set99 = await tryIt(() => pg.W._gcSetPayFrequency('Cora Contract', 'weekly'), Promise.resolve('err'));
ok(setW2 === false && set99 === true && pg.setCalls.length === 1 && pg.setCalls[0][0] === 'Cora Contract', 'H7 Pay structures screen: setting a W-2 to weekly is refused; a 1099 to weekly goes through', [setW2, set99, pg.setCalls]);
await tryIt(() => pg.W.__GC_PAY.saveProfiles([Object.assign({}, W2H), Object.assign({}, W2S), Object.assign({}, C1099)]), Promise.resolve());
const sv = pg.saved() || [];
ok(sv.length === 3 && sv[0].period === 'biweekly' && sv[1].period === 'biweekly' && sv[2].period === 'weekly', 'H8 saving the payroll profiles never keeps a W-2 on weekly; the 1099 stays weekly', sv.map(p => p.period));
const nh = String(tryIt(() => R.w2NoticeHtml(), ''));
ok(/2 W-2 employees were set to weekly; payroll is biweekly for W-2\./.test(nh), 'H9 the admins get the notice: "2 W-2 employees were set to weekly; payroll is biweekly for W-2."', nh.slice(0, 200));
tryIt(() => R.w2NoticeDone(null), null);
ok(tryIt(() => R.w2NoticeHtml(), 'x') === '', 'H10 one time: after "Got it" it is not shown again');
const pgO = page({ admin: false, ls: { gc_pay_w2weekly_notice: JSON.stringify({ n: 3, shown: false }) } });
ok(tryIt(() => pgO.W._gcPayReview.w2NoticeHtml(), 'x') === '', 'H11 the notice is for admins only (by role)');
const pgR = page({ admin: true, profiles: [Object.assign({}, W2H)] });
const rl = await tryIt(() => pgR.W.__GC_PAY.profiles(), Promise.resolve([]));
ok(rl[0] && rl[0].period === 'weekly' && tryIt(() => pgR.W._gcPayReview.freqOf(rl[0]), '') === 'biweekly' && /every 2 weeks/i.test(String(tryIt(() => pgR.W._gcPayReview.freqLabel(rl[0]), ''))) && /1 W-2 employee was set to weekly/.test(String(tryIt(() => pgR.W._gcPayReview.w2NoticeHtml(), ''))), 'H12 reading an old weekly W-2 record: shown and figured as every 2 weeks, counted for the notice, not rewritten behind anyone\'s back', rl[0]);

out('I. index.html');
const html = fs.readFileSync(BUILD + '/index.html', 'utf8');
ok(html.includes('__GC_PAYBIWEEKLY__'), 'I1 the patch is in the page');
ok(!html.includes("<option value=\"weekly\"' + (cfg.freq === 'weekly' ? ' selected' : '') + '>Every week</option>") && html.includes("c.freq = 'biweekly';"), 'I2 ADP hand-off: no "Every week" choice; the setting is every 2 weeks');
ok(!html.includes('e.jsx("option",{value:"weekly",children:"Weekly"})'), 'I3 Team editor: "Weekly" is not a choice for anyone there (1099 weekly is set on the payroll profile)');
ok(html.includes('window._gcPayReview.freqOptionsHtml(p)') && html.includes('window._gcPayReview.wireFreq(body)') && html.includes('window._gcPayReview.fixFreq(p)'), 'I4 the profile card uses the W-2 / 1099 choices and the save rule');
ok(!html.includes('a week = 1/52') && !html.includes("= paid weekly</span>") && !html.includes('For a period that was run outside the CRM. Payroll is every week, paid Friday.') && !html.includes('Payroll runs <b>every week</b>'), 'I5 no "weekly" pay words left on Run Payroll, Enter by hand, the PM commission card, the handbook');
ok(html.includes("addDays(end,-13)"), 'I6 a saved run with no start date shows a 14-day period');
const lib = fs.readFileSync(BUILD + '/netlify/functions/_lib/payplan.js', 'utf8').replace(/\n+$/, '');
ok(html.includes('<script id="gc-patch-payplan">\n' + lib + '\n</script>'), 'I7 the page carries netlify/functions/_lib/payplan.js word for word');
ok(fs.readFileSync(BUILD + '/payreview-core.js', 'utf8') === fs.readFileSync(BUILD + '/netlify/functions/_lib/payreview.js', 'utf8'), 'I8 payreview-core.js = netlify/functions/_lib/payreview.js');
const pmLine = (tail.match(/^.*var _rp = 0;.*$/m) || [''])[0];
ok(pmLine && html.includes(pmLine), 'I9 the PM pay check change is the same in the page and tools/pmpaycheck_tail.js');
ok(!/a commission due on a Friday with no payroll/.test(html), 'I10 the sub / commission Friday rule is untouched (subs are weekly vendors and share it)');
ok(!/\b(alert|confirm|prompt)\s*\(/.test(fs.readFileSync(BUILD + '/payreview-ui.js', 'utf8')) && !/navy|#1e3a8a/i.test(fs.readFileSync(BUILD + '/payreview-ui.js', 'utf8')), 'I11 no alert / confirm / prompt, no navy in the page part');
const pf = BUILD + '/tools/patch_PAYBIWEEKLY.py';
if (fs.existsSync(pf)) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'paybiweekly-'));
  try {
    fs.mkdirSync(path.join(tmp, 'tools')); fs.mkdirSync(path.join(tmp, 'netlify/functions/_lib'), { recursive: true });
    fs.copyFileSync(pf, path.join(tmp, 'tools/patch_PAYBIWEEKLY.py'));
    ['pmpaycheck_tail.js', 'adppay_block.js'].forEach(f => fs.copyFileSync(BUILD + '/tools/' + f, path.join(tmp, 'tools', f)));
    fs.copyFileSync(BUILD + '/netlify/functions/_lib/payplan.js', path.join(tmp, 'netlify/functions/_lib/payplan.js'));
    fs.copyFileSync(BUILD + '/index.html', path.join(tmp, 'index.html'));
    const o = execFileSync('python3', [path.join(tmp, 'tools/patch_PAYBIWEEKLY.py'), path.join(tmp, 'index.html')]).toString().trim();
    ok(o === 'already patched' && fs.readFileSync(path.join(tmp, 'index.html'), 'utf8') === html, 'I12 a rerun says "already patched" and changes nothing', o);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
} else ok(false, 'I12 tools/patch_PAYBIWEEKLY.py exists');

out('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
