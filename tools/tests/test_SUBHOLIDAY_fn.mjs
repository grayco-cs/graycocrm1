// test_SUBHOLIDAY_fn.mjs <build-dir> — the sub check run is not dated on a bank holiday. Made-up data.
import path from 'path'; import { createRequire } from 'module'; import { page, world, tally } from './lib/cutpage.mjs';
const P = page(process.argv[2]), T = tally(), ok = T.ok, req = createRequire(import.meta.url), PD = req(path.join(P.dir, 'netlify/functions/_lib/paydate.js')), PR = req(path.join(P.dir, 'netlify/functions/_lib/payreview.js'));
const w = world(P), cs = P.line('function weeklyPayDate(ds, crs){'); w._gcPayDateAdjust = PD.adjust; w._gcPayReview = { adpSched() { const sc = PR.sched({}), p0 = PR.periodAt(sc, 0, null); return { freq: 'biweekly', anchorPayDate: p0.nominal, lagDays: sc.payLagDays }; } };
let a = cs; while (!/^\(function/.test(P.L[a])) a--; let b = cs; while (!/^W\._gcAdp = \{ core: core \};/.test(P.L[b])) b++;
w.run(P.L.slice(a, b + 1).join('\n') + '\n})();');
const C = w._gcAdp.core, cfg = C.cfgOf({}), crs = C.crsOf({}), opens = t => { const d = C.subRunDates(crs, cfg, t, 3); return (d.find(x => x.date >= t) || d[0]).date; };
ok(opens('2026-12-28') === '2026-12-31' && opens('2026-12-30') === '2026-12-31' && opens('2026-12-31') === '2026-12-31', '1 opened Dec 28, 30, 31: the run is Thursday Dec 31, not New Year\'s Day', [opens('2026-12-28'), opens('2026-12-30'), opens('2026-12-31')]);
ok(opens('2027-01-04') === '2027-01-08' && opens('2027-01-01') === '2027-01-08' && opens('2026-12-14') === '2026-12-18', '2 a normal week stays Friday', [opens('2027-01-04'), opens('2027-01-01'), opens('2026-12-14')]);
const I = (id, terms, day, more) => Object.assign({ id, type: 'sub', sub: 'Made Up ' + id, amt: 1500, status: 'approved', payTerms: terms, recvDate: day }, more);
const run = (d, l, t) => C.subRun(d, l, crs, cfg, t || '2026-12-22');
{ const r = run('2026-12-24', [I('Paint', 'nextpayroll', '2026-12-15'), I('Roofing', '', '2026-12-15')]); ok(r.lines.length === 2 && r.total === 3000 && r.lines.every(x => !x.late), '3 the Dec 24 run has the "same as payroll" sub and the weekly sub', r); }
{ const r = run('2026-12-31', [I('Paint', '', '2026-12-22')], '2026-12-30'); ok(r.lines.length === 1 && r.lines[0].runDate === '2026-12-31' && !r.lines[0].late, '4 a bill in by Dec 23 is on the Dec 31 run, not late', r); }
ok(run('2026-12-24', [I('Old', 'net30', '2026-11-25', { payDate: '2026-12-25' })]).lines.length === 1, '5 an old bill stamped Dec 25 is on the Dec 24 run');
ok(run('2026-12-24', [I('Hand', '', '2026-12-15', { payDateOverride: '2026-12-25' })]).lines.length === 0, '6 a date typed by hand is left alone');
ok(PD.adjust(C.subRunDates(crs, cfg, '2026-12-21', 3).map(x => x.date).find(x => x >= '2026-12-21')) === '2026-12-24' && C.subRunDates(crs, cfg, '2026-12-21', 3).every(x => PD.isBizDay(x.date)), '7 every date offered is a business day');
/* the bill's own pay date and Friday's list */
{ const v = world(P, { invoices: [I('Stamped', '', '2026-12-22', { payDate: '2027-01-01' }), I('Hand', '', '2026-12-22', { payDate: '2027-01-01', payDateOverride: '2027-01-01' })], projects: [] }); v._gcPayDateAdjust = PD.adjust;
  const pp = iv => ({ left: iv.amt, done: false }); Object.assign(pp, { line: () => '', approved: () => true, check: () => ({}) }); v._gcPartPaid = pp; v.idbGet = async () => null;
  v.run(P.block('window._gcPayDateFor = function(recvDate){')); const r = v._gcPayDateFor('2026-12-22'); ok(r.payDate === '2026-12-31' && /holiday/.test(r.rule) && v._gcPayDateFor('2026-12-08').payDate === '2026-12-18', '8 a bill received Dec 22 is stamped Dec 31, and says why', r);
  const d = await v._gcChecksDue('2026-12-31'); const ids = d.subs.concat(d.blocked).map(x => x.id).join(); ok(ids === 'Stamped', '9 Checks due on Dec 31 lists the bill stamped Jan 1; the hand-typed date waits', ids); }
T.end();
