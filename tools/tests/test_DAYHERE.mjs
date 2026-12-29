// test_DAYHERE.mjs [index.html or build folder] — after 6 PM in Memphis (7 PM in summer) an invoice, a payment, an expense, a payroll check or a
// schedule entry was dated tomorrow, and on Dec 31 next year: the day came from the UTC time stamp. The clock stands at 5 PM, 7 PM and 11:30 PM
// Central on a normal day, on Jan 31 and on Dec 31, and at 8 PM on a summer day; the page's own functions make the records. No browser, no
// cloud, made-up people. PART D is the release check: a new business date made the old way fails here (say why with a "day-ok" comment on the
// line, or use window._gcDay). ONLY=A|B|C|D
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
import { rules } from './lib/payexact_ctx.mjs';   // patch PAYEXACT: the page's payroll rule
let file = process.argv[2] || fileURLToPath(new URL('../../index.html', import.meta.url)); if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
const html = fs.readFileSync(file, 'utf8'), LINES = html.split('\n'), ONLY = process.env.ONLY || 'ABCD', FIXED = process.env.WHEN || '';
let bad = 0, n = 0; const ok = (w, c, g) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + w + (c || g === undefined ? '' : '  got ' + JSON.stringify(g).slice(0, 500))); };
/* Central time as UTC: winter +6 h, summer +5 h */
const TIMES = [['2026-03-03T23:00:00Z', '2026-03-03', '5 PM on Mar 3'], ['2026-03-04T01:00:00Z', '2026-03-03', '7 PM on Mar 3'], ['2026-03-04T05:30:00Z', '2026-03-03', '11:30 PM on Mar 3'], ['2027-01-31T23:00:00Z', '2027-01-31', '5 PM on Jan 31'], ['2027-02-01T01:00:00Z', '2027-01-31', '7 PM on Jan 31'], ['2027-02-01T05:30:00Z', '2027-01-31', '11:30 PM on Jan 31'],
  ['2026-12-31T23:00:00Z', '2026-12-31', '5 PM on Dec 31'], ['2027-01-01T01:00:00Z', '2026-12-31', '7 PM on Dec 31'], ['2027-01-01T05:30:00Z', '2026-12-31', '11:30 PM on Dec 31'], ['2026-07-01T01:00:00Z', '2026-06-30', '8 PM on Jun 30 (summer)']];
const noop = () => 0; let NOW = 0;
/* a page's worth of nothing, with a clock we set */
function world(extra){
  const w = Object.assign({ addEventListener: noop, removeEventListener: noop, document: { addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => ({ style: {}, setAttribute: noop, appendChild: noop }) }, localStorage: { getItem: () => null, setItem: noop }, _crm: { users: [], invoices: [], projects: [] }, console: { log: noop, warn: noop, error: noop, info: noop }, setTimeout: noop, setInterval: noop, clearInterval: noop, clearTimeout: noop, MutationObserver: function(){ this.observe = noop; } }, extra || {});
  w.window = w; w.self = w; vm.createContext(w); rules(w); w.__now = () => NOW; vm.runInContext('(function(){ var R = Date; function F(){ var a = arguments; if (!(this instanceof F)) return new R(__now()).toString(); return a.length ? new (Function.prototype.bind.apply(R, [null].concat([].slice.call(a))))() : new R(__now()); } F.prototype = R.prototype; F.now = function(){ return __now(); }; F.parse = R.parse; F.UTC = R.UTC; Date = F; })()', w);
  const day = (/<script id="gc-patch-dayhere">\n([\s\S]*?)<\/script>/.exec(html) || [])[1]; if (day) vm.runInContext(day, w); return w;
}
/* the text of one function or assignment, from its first line to the line that closes it (same indent) */
function cut(start, after){ let i = LINES.findIndex((l, k) => l.trimStart().startsWith(start) && k > (after || 0)); if (i < 0) throw new Error('not in the page: ' + start); const pad = /^\s*/.exec(LINES[i])[0]; if (/\}\s*;?\s*(\/\*.*)?$/.test(LINES[i]) && (LINES[i].match(/\{/g) || []).length === (LINES[i].match(/\}/g) || []).length) return LINES[i]; let j = i + 1; while (j < LINES.length && !new RegExp('^' + pad + '\\}').test(LINES[j])) j++; return LINES.slice(i, j + 1).join('\n'); }
const at = async (name, f, want) => { const wrong = []; for (const [u, d, say] of TIMES) { if (FIXED && !say.includes(FIXED)) continue; NOW = Date.parse(u); let g; try { g = await f(d); } catch (e) { g = String(e && e.message || e).slice(0, 160); } const w = want ? want(d) : d; if (JSON.stringify(g) !== JSON.stringify(w)) wrong.push([say, g, w]); } ok(name, !wrong.length, wrong.slice(0, 3)); };
const plus = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);

if (ONLY.includes('A')) {
  const w = world(), D = w._gcDay || (() => 'no _gcDay on this page');
  await at('A today in Memphis', () => D()); await at('A 30 days from today', () => D(30), d => plus(d, 30));
  const X = [[[30, '2026-02-20'], '2026-03-22'], [[1, '2026-10-31'], '2026-11-01'], [[2, '2026-10-31'], '2026-11-02'], [[-1, '2026-03-01'], '2026-02-28'], [[30, '2026-12-15'], '2027-01-14'], [[0, '2026-05-05'], '2026-05-05'], [[0, '2026-05-05T00:00:00.000Z'], '2026-05-05'], [[0, '2027-01-01T05:59:00Z'], '2026-12-31'], [[0, Date.parse('2027-01-01T06:01:00Z')], '2027-01-01'], [[0, ''], ''], [[0, 'soon'], '']];
  const w2 = X.filter(x => D(...x[0]) !== x[1]).map(x => [x[0], D(...x[0]), x[1]]); ok('A whole days across daylight saving, months and years; a plain day stays; no date gives nothing', !w2.length, w2);
}
if (ONLY.includes('B')) {
  /* invoices and payments */
  const inv = []; const w = world({ _gcClientInvoiced: () => 0, _gcDrawInvoiced: () => false, _setInvoices: f => { const l = f(inv.slice()); inv.length = 0; inv.push(...l); }, _gcMergeInvoices: null });
  if (!w._gcDrawMilestones) w._gcDrawMilestones = () => []; if (!w._gcDrawInvoiced) w._gcDrawInvoiced = () => false;
  { const f = path.join(path.dirname(file), 'moneystrip.js'), m = { exports: {} }; if (fs.existsSync(f)) { new Function('module', 'window', 'document', fs.readFileSync(f, 'utf8'))(m, undefined, undefined); const K = m.exports; if (K.toBill) w._gcMoneyStrip = { core: K, toBill: p => K.toBill(p, (w._crm && w._crm.invoices) || [], []) }; } }   /* the page loads moneystrip.js before anybody can press (patch FINALLEFT) */
  vm.runInContext(cut('window._gcLiveInvs = function') + '\n' + cut('window._gcCreateFinalInvoice = function') + '\n' + cut('window._gcCreateDrawInvoice = function') + '\n' + cut('window._gcMarkJobPaid = function'), w);
  const P = { id: 'P1', name: 'Mock Kitchen', contract: 1000 };
  await at('B the final invoice of a job', () => { const i = w._gcCreateFinalInvoice(P); return [i.date, i.created]; }, d => [d, d]); await at('B a draw invoice', () => w._gcCreateDrawInvoice(P, { n: 1, pctOfContract: .25, share: 25, at: 25 }).date);
  await at('B a job marked paid', () => { inv.length = 0; inv.push({ id: 'I1', pid: 'P1', type: 'client', status: 'sent' }); w._gcMarkJobPaid('P1'); return [inv[0].paidDate, inv[0].recvDate]; }, d => [d, d]);
  const mv = []; w.addMovement = m => mv.push(m); w.cfg = () => ({ payrollPct: 40 }); vm.runInContext(cut('window._gcRecordJobPayment = function'), w); await at('B a job payment split into payroll and cash', () => { mv.length = 0; w._gcRecordJobPayment(100, {}); return mv.map(m => m.date); }, d => [d, d]);
  /* due 30 days after a day: the same day on any clock, across daylight saving */
  const a = world(); vm.runInContext(cut('function addDays(dateStr, days) {'), a); await at('B a sub invoice is due 30 calendar days later', () => [a.addDays('2026-02-20', 30), a.addDays('2026-10-20', 30)], () => ['2026-03-22', '2026-11-19']);
  /* the little "today" functions of the forms */
  for (const [f, say] of [['window._ajToday=', 'an adjuster payment'], ['window._cjToday=', 'the completion of a job'], ['window._mcToday=', 'the next maintenance and call'], ['function _gcEToday()', 'the expense form'], ['function _gcCkToday()', 'a scanned check'], ['function _gcDAToday()', 'a deposit'], ['function _gcAlertToday()', 'the alerts'], ['function toDay()', 'a take-off and a lead on the phone']]) { const q = world(), t = LINES.find(l => l.trimStart().startsWith(f)); vm.runInContext(t, q); const k = /(_?\w+)(?=\(\)|=)/.exec(f.replace('window.', '').replace('function ', ''))[1]; await at('B ' + say + ' starts on today', () => q[k]()); }
}
if (ONLY.includes('C')) {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]), pick = k => { const s = scripts.find(x => x.includes(k)); if (!s) throw new Error('no script with ' + k); return s; };
  const w = world({ _gcCommissionForPM: async () => ({ total: 0, detail: [] }) }); vm.runInContext(pick('__GC_PAYROLL2__'), w); vm.runInContext(pick('__GC_MSTAX__'), w); vm.runInContext(pick('window._gcGrossForNet = async function'), w);
  const E = w.__GC_PAY, set = Object.assign({}, E.SET_DEFAULT, { taxYear: 2026 }), seen = []; E.settings = async () => set; E.runs = async () => []; const y0 = E.ytdFor; E.ytdFor = (r, nm, y, d) => { seen.push([y, d]); return y0(r, nm, y, d); };
  const PR = { name: 'Mock Worker', period: 'biweekly', state: 'TN', workState: 'TN', filing: 'single', payType: 'salary', otherDeductions: [], otherIncome: 0, deductions: 0, extra: 0, dependentsCredit: 0 };
  await at('C a check worked out from its net amount: the pay date is today and it counts in this year', async () => { seen.length = 0; const r = await w._gcGrossForNet(PR, 1000, {}); return r.ok ? seen[0] : r; }, d => [d.slice(0, 4), d]);
  /* the amounts for one fixed date are what they were (AMOUNTS=<another index.html> compares with that page) */
  NOW = Date.parse('2026-06-10T15:00:00Z'); const r = await w._gcGrossForNet(PR, 1000, { payDate: '2026-06-12' }), pays = ['gross', 'fed', 'ss', 'med', 'state', 'net', 'employerSS', 'employerMed', 'futa', 'suta'].map(k => r[k]); ok('C a fixed date: gross, taxes and net add up (' + pays.join(' ') + ')', r.ok && r.exact && Math.abs(r.gross - r.fed - r.ss - r.med - r.state - r.net) < 0.011, r);
  if (process.env.PAYS) ok('C a fixed date: the amounts are the ones from before', process.env.PAYS === pays.join(' '), pays.join(' ')); else console.log('PAYS=' + pays.join(' '));
  const st = []; const t = world({ n2: v => +v || 0, r2: v => Math.round(v * 100) / 100, DOR: {}, _gcStateName: x => x, get: async () => st, put: noop, set: noop }); vm.runInContext('var get = window.get; ' + cut('window._gcRecordStateTaxPayment = async function'), t); await at('C a state tax payment', async () => { st.length = 0; try { await t._gcRecordStateTaxPayment('TN', 50); } catch (e) {} return st[0] && st[0].date; });
  const pp = world(), src = scripts.find(x => x.includes('window._gcPayPeriodFor=function')); vm.runInContext(src, pp); NOW = Date.parse('2026-12-18T18:00:00Z'); const noon = pp._gcCurrentPayPeriod().payday; NOW = Date.parse('2026-12-19T02:00:00Z'); const eve = pp._gcCurrentPayPeriod().payday; ok('C on a payday the pay period is the same at noon and at 8 PM', noon === eve, [noon, eve]);
  /* the cut-off is Wednesday 11:59 PM: a job marked complete on Wednesday evening is in that week's pay, as at noon (it went to the week after) */
  const all = [...html.matchAll(/<script(?: id="[^"]*")?>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const jobDone = async utc => { NOW = Date.parse(utc); const c = world({ _crm: { projects: [{ id: 'P1', name: 'Mock Job', pm: 'Mock PM' }], users: [], invoices: [] }, fetch: async () => ({ ok: true, json: async () => [] }), idbSet: noop, idbGet: async () => null, __GC_LIVE: (k, v) => v, __GC_NE: v => v && v.length ? v : null }); vm.runInContext('var SB_URL = "", SB_KEY = "";', c);
    for (const k of ['window._gcPayDateAdjust = adjust', 'window._gcStaffCommissionPayDate = function', 'window._gcPayPeriodFor=function']) vm.runInContext(all.find(x => x.includes(k)), c); vm.runInContext(cut('window._cjToday='), c); c._crm.projects[0].endDate = c._cjToday(); const r = await c._gcAccrueCommission('P1', { amount: 100 }); return [r.closedOn, r.payday, r.amount]; };
  for (const [day, at] of [['2026-12-30', 'Wed Dec 30'], ['2027-01-13', 'Wed Jan 13'], ['2027-01-14', 'Thu Jan 14']]) { const a = await jobDone(day + 'T18:00:00Z'), b = await jobDone(plus(day, 1) + 'T01:00:00Z'); ok('C a job completed ' + at + ' at 7 PM: the commission has the pay day and the amount it has at noon (' + a.join(' ') + ')', JSON.stringify(a) === JSON.stringify(b) && a[0] === day, [a, b]); }
}
if (ONLY.includes('D')) {
  /* THE RELEASE CHECK: no new business date the old way */
  const OLD = /(?:\bnew Date\(\)\)?|\bnow(?:Iso)?\(\)|\bnowISO\(\))(?:\.toISOString\(\))?\.(?:slice\(0, ?10\)|substr(?:ing)?\(0, ?10\)|split\(["']T["']\)\[0\])/g, FALL = /catch ?\(\w+\) ?\{[^}]*$/, hits = [];
  const own = html.split('<script id="gc-patch-dayhere">')[0].split('\n').length + 12; LINES.forEach((l, i) => { if (i < own && i > own - 13 || /^\s*(\/\/|\*|\/\*)/.test(l) || /day-ok/.test(l)) return; for (const m of l.matchAll(OLD)) { const p = l.slice(Math.max(0, m.index - 90), m.index); if (FALL.test(p) || /_gcNowIso|getTimezoneOffset/.test(p)) continue; hits.push((i + 1) + ': ' + p.slice(-50).trim() + m[0]); } });
  ok('D no date of today is taken from the UTC time stamp in index.html (use window._gcDay())', !hits.length, hits.slice(0, 6)); if (hits.length) console.log('  ' + hits.length + ' places');
}
console.log('DAYHERE: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
