/* SUBPAYHOL_fn — a sub sends a bill the week before New Year: the pay day he is told (portal, bid site) and the one the office sees must be the day the check
   run pays: Friday Jan 1 is a bank holiday, so Thursday Dec 31 (owner 12/9: a pay day on a weekend or holiday is the business day before).
   node tools/tests/test_SUBPAYHOL_fn.mjs [repo] — made-up dates, no network. */
import path from 'path'; import { page, world } from './lib/cutpage.mjs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), R = path.resolve(process.argv[2] || '.'), FN = R + '/netlify/functions/';
let n = 0, bad = 0; const ok = (t, c, i) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + t + (c ? '' : '   ' + JSON.stringify(i))); };
const SI = require(FN + '_lib/subinv.js'), PA = require(FN + 'portal-access.js')._subreview;
/* patch PAYREL (owner 12/28): the paydays are the 1st and the 15th; a Thursday payday: in by 2 PM that Wednesday */
const DATA = { payrollSettings: { payAnchorStart: '2026-12-10' }, gc_checkrun_settings: null }, CAL = SI.calOf(DATA);
const W = [['2026-12-16', '2026-12-31', 'Friday Jan 1 is a holiday'], ['2026-12-30', '2026-12-31', 'the Wednesday of New Year week'], ['2026-12-31', '2027-01-15', 'the payday itself: the next one'], ['2027-01-13', '2027-01-15', 'the Wednesday before'], ['2027-01-14', '2027-02-01', 'after the cut-off']];
for (const [d, want, why] of W) {
  const r = SI.payDateFor(d, {}, CAL); ok('bill in on ' + d + ' → pays ' + want + ' (' + why + '), office side', r.payDate === want && r.ruleDate === want, r);
  const p = PA.payDateFor(d, DATA); ok('… and the sub portal says the same', p === want, p);
}
ok('the reason names the bank holiday', /bank holiday/.test(SI.payDateFor('2026-12-23', {}, CAL).rule), SI.payDateFor('2026-12-23', {}, CAL).rule); ok('a normal week says nothing about it', !/bank holiday/.test(SI.payDateFor('2027-01-12', {}, CAL).rule));
ok('a pay date typed by hand still wins', SI.payDateFor('2026-12-23', { payDateOverride: '2026-12-29' }, CAL).payDate === '2026-12-29');
ok('a saved invoice dated Jan 1 by the old rule is read as Dec 31', SI.payDateOf({ payDate: '2027-01-01' }) === '2026-12-31', SI.payDateOf({ payDate: '2027-01-01' }));
/* the page: "This Friday" and "Pay ASAP", pressed in New Year week, and the check run of Thursday Dec 31 */
{ const P = page(R), w = world(P), PD = require(FN + '_lib/paydate.js'), grab = (t, end) => { const a = P.line(t); let b = a; while (P.L[b] !== end && b < a + 40) b++; return P.L.slice(a, b + 1).join('\n'); };
  w._gcPayDateAdjust = PD.adjust; w.run('var W = window; function ymd(d){ return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); } var iso = ymd;');
  const over = P.line('W._gcPayOver = {'); let a = over; while (!/^function (thisFriday|friPay)\(/.test(P.L[a])) a--; while (/^function (friPay|thisFriday)|^  /.test(P.L[a - 1])) a--; w.run(P.L.slice(a, a + 9).filter((l, i, L) => i < L.findIndex((x, j) => j > 1 && x === '')).join('\n')); w.run(P.L[P.line('function nextPayList(')]);
  const T = (f, d) => w.run(f + "(new Date('" + d + "T09:00:00'))"), t = ['2026-12-28', '2026-12-31', '2027-01-01', '2027-01-04'];
  ok('"This Friday" pressed Dec 28, Dec 31, Jan 1, Jan 4 → Dec 31, Dec 31, Jan 8, Jan 8', JSON.stringify(t.map(d => T('thisFriday', d))) === '["2026-12-31","2026-12-31","2027-01-08","2027-01-08"]', t.map(d => T('thisFriday', d)));
  ok('"Next Friday" → Jan 8, Jan 8, Jan 15, Jan 15', JSON.stringify(t.map(d => T('nextFriday', d))) === '["2027-01-08","2027-01-08","2027-01-15","2027-01-15"]', t.map(d => T('nextFriday', d)));
  ok('"Pay ASAP" → the same days', JSON.stringify(t.map(d => T('nextPayList', d))) === '["2026-12-31","2026-12-31","2027-01-08","2027-01-08"]', t.map(d => T('nextPayList', d)));
  const w2 = world(P); w2._gcPayDateAdjust = PD.adjust; w2._gcSubPay = { byRule: iv => !iv.payDateOverride, dateOf: iv => iv.payDateOverride, info: iv => require(FN + '_lib/subpay.js').where(CAL, { recv: iv.recvDate }), pmOf: () => '', waitText: () => '' }; const PR = require(FN + '_lib/payreview.js'); w2._gcPayReview = { adpSched() { const sc = PR.sched({}), p0 = PR.periodAt(sc, 0, null); return { freq: 'biweekly', anchorPayDate: p0.nominal, lagDays: sc.payLagDays }; } };
  let b = P.line('function weeklyPayDate(ds){'), c = b; while (!/^\(function/.test(P.L[b])) b--; while (!/^W\._gcAdp = \{ core: core \};/.test(P.L[c])) c++; w2.run(P.L.slice(b, c + 1).join('\n') + '\n})();');
  const C = w2._gcAdp.core, run = C.subRun('2026-12-31', [{ id: 'B1', type: 'sub', sub: 'Sample Tile', amt: 900, status: 'approved', recvDate: '2026-12-28', payDateOverride: T('thisFriday', '2026-12-29'), payDate: T('thisFriday', '2026-12-29') }], C.crsOf({}), C.cfgOf({}), '2026-12-30');
  ok('a bill marked "This Friday" on Dec 29 is on that week\'s check run (Dec 31), not a week later', run.lines.length === 1 && run.total === 900, run); }
console.log('SUBPAYHOL_fn ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
