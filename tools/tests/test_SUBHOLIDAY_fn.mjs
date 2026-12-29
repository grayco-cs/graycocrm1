// test_SUBHOLIDAY_fn.mjs <build-dir> — the sub check run is not dated on a bank holiday. Made-up data.
import path from 'path'; import { createRequire } from 'module'; import { page, world, tally } from './lib/cutpage.mjs'; import { nodeSubPay } from './lib/subpay_node.mjs';
const P = page(process.argv[2] || '.'), T = tally(), ok = T.ok, req = createRequire(import.meta.url), PD = req(path.join(P.dir, 'netlify/functions/_lib/paydate.js')), PR = req(path.join(P.dir, 'netlify/functions/_lib/payreview.js'));
/* patch PAYFULL (owner 12/28): subs are paid on payroll Fridays, every 2 weeks: Dec 24 (Dec 25 is a holiday), Jan 8, Jan 22 */
const w = world(P), cs = P.line('function weeklyPayDate(ds){'); w._gcPayDateAdjust = PD.adjust; w._gcPayReview = { adpSched() { const sc = PR.sched({}), p0 = PR.periodAt(sc, 0, null); return { freq: 'biweekly', anchorPayDate: p0.nominal, lagDays: sc.payLagDays }; } };
w._gcSubPay = nodeSubPay(P.dir); let a = cs; while (!/^\(function/.test(P.L[a])) a--; let b = cs; while (!/^W\._gcAdp = \{ core: core \};/.test(P.L[b])) b++;
w.run(P.L.slice(a, b + 1).join('\n') + '\n})();');
const C = w._gcAdp.core, cfg = C.cfgOf({}), crs = C.crsOf({}), opens = t => { const d = C.subRunDates(crs, cfg, t, 3); return (d.find(x => x.date >= t) || d[0]).date; };
ok(opens('2026-12-21') === '2026-12-24' && opens('2026-12-24') === '2026-12-24', '1 opened Dec 21 and 24: the run is Thursday Dec 24, not Christmas Day', [opens('2026-12-21'), opens('2026-12-24')]);
ok(opens('2026-12-28') === '2027-01-08' && opens('2027-01-01') === '2027-01-08' && opens('2027-01-11') === '2027-01-22', '2 other weeks: the next payroll Friday', [opens('2026-12-28'), opens('2027-01-01'), opens('2027-01-11')]);
const I = (id, terms, day, more) => Object.assign({ id, type: 'sub', sub: 'Made Up ' + id, amt: 1500, status: 'approved', payTerms: terms, recvDate: day }, more);
const run = (d, l, t) => C.subRun(d, l, crs, cfg, t || '2026-12-22', iv => iv.payTerms || 'friday');
{ const r = run('2026-12-24', [I('Paint', 'nextpayroll', '2026-12-15'), I('Roofing', '', '2026-12-15')]); ok(r.lines.length === 2 && r.total === 3000 && r.lines.every(x => !x.late), '3 the Dec 24 run has both subs', r); }
{ const l = [I('Paint', '', '2026-12-24')], r = run('2027-01-08', l, '2026-12-30'); ok(!run('2026-12-24', l).lines.length && r.lines.length === 1 && !r.lines[0].late, '4 a bill in on Thursday Dec 24 is on the Jan 8 run, not late', r); }
ok(run('2026-12-24', [I('Old', 'net30', '2026-11-25', { payDate: '2026-12-25' })]).lines.length === 1, '5 an old bill stamped Dec 25 is on the Dec 24 run');
ok(run('2026-12-24', [I('Hand', '', '2026-12-15', { payDateOverride: '2026-12-31' })]).lines.length === 0, '6 a later date typed by hand is left alone');
ok(C.subRunDates(crs, cfg, '2026-12-21', 3).every(x => PD.isBizDay(x.date)), '7 every date offered is a business day', C.subRunDates(crs, cfg, '2026-12-21', 3));
T.end();
