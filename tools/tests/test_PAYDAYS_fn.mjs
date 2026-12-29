/* test_PAYDAYS_fn.mjs — the payday rule of 12/28 (paydays.js). Written before the rule. No browser, no network, made-up people.
   Run: TZ=America/Chicago node test_PAYDAYS_fn.mjs   (it starts itself again under two other time zones)
   PAYDAYS_JS = the file to test, LIBDIR = netlify/functions/_lib to compare the holidays with (left out when not there). */
import { createRequire } from 'module';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import fs from 'fs';
import os from 'os';
import path from 'path';
import vm from 'vm';
const require = createRequire(import.meta.url), here = path.dirname(fileURLToPath(import.meta.url));
const FILE = process.env.PAYDAYS_JS || path.join(here, 'paydays.js'), R = require(FILE);
let ok = 0, bad = 0;
const t = (n, c, x) => { if (c) ok++; else { bad++; console.log('FAIL ' + n + (x !== undefined ? '   got ' + JSON.stringify(x) : '')); } };
const eq = (n, a, b) => t(n + ' = ' + JSON.stringify(b), JSON.stringify(a) === JSON.stringify(b), a);
const add = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const wd = d => new Date(d + 'T12:00:00Z').getUTCDay();
const S = pt => R.sched({ payPaidThrough: pt });

/* 1. the calendar, figured from the owner's words by a second program (check_paydays.py): [payday, for, ADP day, approval morning, last day paid, work weeks] */
const HAND = [
  ['2026-12-31', '2027-01-01', '2026-12-30', '2026-12-30', '2026-12-26', 1], ['2027-01-15', '2027-01-15', '2027-01-14', '2027-01-13', '2027-01-09', 2],
  ['2027-02-01', '2027-02-01', '2027-01-28', '2027-01-27', '2027-01-23', 2], ['2027-02-12', '2027-02-15', '2027-02-11', '2027-02-10', '2027-02-06', 2],
  ['2027-03-01', '2027-03-01', '2027-02-25', '2027-02-24', '2027-02-20', 2], ['2027-03-15', '2027-03-15', '2027-03-11', '2027-03-10', '2027-03-06', 2],
  ['2027-04-01', '2027-04-01', '2027-03-31', '2027-03-31', '2027-03-27', 3], ['2027-04-15', '2027-04-15', '2027-04-14', '2027-04-14', '2027-04-10', 2],
  ['2027-04-30', '2027-05-01', '2027-04-29', '2027-04-28', '2027-04-24', 2], ['2027-05-14', '2027-05-15', '2027-05-13', '2027-05-12', '2027-05-08', 2],
  ['2027-06-01', '2027-06-01', '2027-05-27', '2027-05-26', '2027-05-22', 2], ['2027-06-15', '2027-06-15', '2027-06-10', '2027-06-09', '2027-06-05', 2],
  ['2027-07-01', '2027-07-01', '2027-06-30', '2027-06-30', '2027-06-26', 3], ['2027-07-15', '2027-07-15', '2027-07-14', '2027-07-14', '2027-07-10', 2],
  ['2027-07-30', '2027-08-01', '2027-07-29', '2027-07-28', '2027-07-24', 2], ['2027-08-13', '2027-08-15', '2027-08-12', '2027-08-11', '2027-08-07', 2],
  ['2027-09-01', '2027-09-01', '2027-08-26', '2027-08-25', '2027-08-21', 2], ['2027-09-15', '2027-09-15', '2027-09-09', '2027-09-08', '2027-09-04', 2],
  ['2027-10-01', '2027-10-01', '2027-09-30', '2027-09-29', '2027-09-25', 3], ['2027-10-15', '2027-10-15', '2027-10-14', '2027-10-13', '2027-10-09', 2],
  ['2027-11-01', '2027-11-01', '2027-10-28', '2027-10-27', '2027-10-23', 2], ['2027-11-15', '2027-11-15', '2027-11-10', '2027-11-10', '2027-11-06', 2],
  ['2027-12-01', '2027-12-01', '2027-11-24', '2027-11-24', '2027-11-20', 2], ['2027-12-15', '2027-12-15', '2027-12-09', '2027-12-08', '2027-12-04', 2],
  ['2027-12-31', '2028-01-01', '2027-12-30', '2027-12-29', '2027-12-25', 3]];
{
  const sc = S('2026-12-19');
  HAND.forEach((h, k) => { const p = R.periodAt(sc, k); eq('check ' + h[0], [p.payday, p.nominal, p.adpDay, p.approveDay, p.end, p.weeks.length], h);
    eq('  it starts the day after the one before', p.start, k ? add(HAND[k - 1][4], 1) : '2026-12-20'); });
  eq('2026 has one payday of the new rule', R.paydays(2026).map(p => p.payday), ['2026-12-31']);
  eq('2027 paydays', R.paydays(2027).map(p => p.payday), HAND.slice(1).map(h => h[0]));
  t('2028 has 24', R.paydays(2028).length === 24, R.paydays(2028).length);
  eq('2028 starts Fri Jan 14 (the 15th is a Saturday) and ends Fri Dec 29 (Jan 1, 2029 is a Monday holiday)', [R.paydays(2028)[0].payday, R.paydays(2028)[23].payday], ['2028-01-14', '2028-12-29']);
  t('24 a year', sc.perYear === 24 && sc.freq === 'semimonthly' && sc.weekStartDay === 0 && sc.endDay === 6);
  t('ADP by 4 PM, approve from 6 AM', R.periodAt(sc, 0).adpHour === 16 && R.periodAt(sc, 0).approveHour === 6);
  t('moved, and why', R.periodAt(sc, 0).moved && /New Year/.test(R.periodAt(sc, 0).why) && !R.periodAt(sc, 1).moved);
  eq('the check of Dec 31, 2026 is 2026 pay; Dec 31, 2027 is 2027 pay', [R.periodAt(sc, 0).taxYear, R.periodAt(sc, 24).taxYear], [2026, 2027]);
  for (let y = 2027; y <= 2040; y++) for (const p of R.paydays(y, sc)) {
    const b = R.isBizDay(p.payday) && R.isBizDay(p.adpDay) && R.isBizDay(p.approveDay) && p.adpDay < p.payday && p.approveDay <= p.adpDay && p.end < p.approveDay && wd(p.end) === 6 && (wd(p.adpDay) === 4 ? !p.sameDay && wd(p.payday) !== 4 : p.sameDay && p.adpDay === p.approveDay) && [2, 3].includes(wd(p.approveDay));
    const w = (Date.parse(p.lastDay) - Date.parse(R.periodAt(null, p.k - 1).lastDay)) / 864e5 / 7;
    if (!b || !(p.k === 0 || w === 2 || w === 3)) t('order of the days ' + p.payday, false, [p.start, p.end, p.approveDay, p.adpDay, w]);
    for (const q of p.weekEnds || []) if (R.weekApproval(q) > p.approveDay) t('a week approved too late ' + q, false);
  }
  t('2027 to 2040: business days, right order, 2 or 3 weeks', true);
}
/* 2. every day from Dec 1, 2026 to Dec 31, 2028 is in exactly one check */
for (const pt of ['2026-11-30', '2026-12-09', '2026-12-16', '2026-12-19', '2026-12-12', '2026-12-15', '2026-12-23', '2026-12-24', '2026-12-26', '2026-12-27', '2026-12-31', '2027-01-06', '2027-01-09']) {
  const sc = S(pt), seen = {}, ids = {}; let wrong = [];
  for (let k = 0; k < 60; k++) { const p = R.periodAt(sc, k); if (p.empty) continue; if (ids[p.id]) wrong.push('id ' + p.id); ids[p.id] = 1; for (let d = p.start; d <= p.end; d = add(d, 1)) (seen[d] = seen[d] || []).push(p.id); }
  for (let d = '2026-12-01'; d <= '2028-12-31'; d = add(d, 1)) {
    const n = (seen[d] || []).length, c = R.periodContaining(sc, d);
    if (d <= pt) { if (n || !c.alreadyPaid || c.id) wrong.push(d + ' paid twice'); } else if (n !== 1 || c.id !== seen[d][0] || !(c.start <= d && d <= c.end)) wrong.push(d + ' x' + n);
  }
  t('paid through ' + pt + ': each later day in exactly one check, no earlier day in any', !wrong.length, wrong.slice(0, 5));
}
/* 3. "Paid through" empty: it says so and gives no period; paydays, sub bills and commissions still have their day */
for (const set of [{}, null, { payPaidThrough: '' }, { payPaidThrough: 'soon' }, { payPaidThrough: '2026-02-31' }]) {
  const sc = R.sched(set), p = R.periodFor(sc, '2026-12-29');
  t('nothing filled in ' + JSON.stringify(set), sc.needs === 'Tell the CRM the last day already paid.' && p.needs === sc.needs && p.id === '' && p.start === '' && p.end === '' && p.weeks.length === 0 && p.payday === '2026-12-31' && p.adpDay === '2026-12-30', p);
  t('  no draft, no check for a day', R.draftDue(sc, '2026-12-30', 6) === null && R.periodContaining(sc, '2026-12-28').id === '' && !!R.periodContaining(sc, '2026-12-28').needs);
}
/* 4. first weeks */
{
  let p = R.periodAt(S('2026-12-23'), 0);
  eq('paid through Wed Dec 23: the check of Dec 31', [p.start, p.end, p.weeks], ['2026-12-24', '2026-12-26', ['2026-12-20']]);
  t('  is flagged', p.flags.some(f => f.code === 'splitWeek') && /Sun Dec 20 to Wed Dec 23/.test(p.flags.map(f => f.text).join()), p.flags);
  eq('  the clock is read from the Sunday, the paid days only count toward 40', R.clockWindow(S('2026-12-23'), p), { from: '2026-12-24', clockFrom: '2026-12-20', to: '2026-12-26', weekStartDay: 0, paid: [['2026-12-20', '2026-12-23']] });
  p = R.periodAt(S('2026-12-23'), 1); t('  the next check is a normal one', p.start === '2026-12-27' && !p.flags.length && R.clockWindow(S('2026-12-23'), p).paid.length === 0);
  p = R.periodAt(S('2026-12-26'), 0); t('paid through Sat Dec 26: Dec 31 has no finished week to pay, said', p.empty === true && p.id === '' && p.payday === '2026-12-31' && /no finished work week/i.test(p.say) && R.draftDue(S('2026-12-26'), '2026-12-30', 7) === null, p);
  eq('  the next one starts Dec 27', R.periodAt(S('2026-12-26'), 1).start, '2026-12-27');
  p = R.periodAt(S('2026-12-30'), 1); eq('paid through Wed Dec 30: Jan 15 pays from Thu Dec 31', [p.start, p.end, p.weeks], ['2026-12-31', '2027-01-09', ['2026-12-27', '2027-01-03']]);
  p = R.periodAt(S('2026-11-30'), 0); t('a first check of more than 3 weeks is flagged', p.flags.some(f => f.code === 'longCheck'), p.flags);
  t('three weeks in the normal calendar are not', !R.periodAt(S('2026-12-19'), 6).flags.length);

  const hrs = { '2026-12-20': 4, '2026-12-21': 10, '2026-12-22': 10, '2026-12-23': 10, '2026-12-24': 8, '2026-12-26': 6 }, sc = S('2026-12-23');
  const run = [{ id: 'PRsrv_2026-12-24', from: '2026-12-10', to: '2026-12-23', payDate: '2026-12-24', status: 'approved' }];
  let w = R.splitWeek(sc, { hours: hrs, runs: run });   /* 34 paid + 14 new = 48: 8 over 40 */
  eq('overtime looks at the whole week, paid days are not paid again', [w.ok, w.paidHours, w.newHours, w.reg, w.ot], [true, 34, 14, 6, 8]);
  w = R.splitWeek(sc, { hours: { '2026-12-21': 22, '2026-12-23': 22, '2026-12-24': 5 }, runs: run }); eq('already over 40: all the new hours are overtime, the 4 paid ones are not paid again', [w.reg, w.ot], [0, 5]);
  w = R.splitWeek(sc, { hours: { '2026-12-21': 8, '2026-12-24': 8 }, runs: run }); eq('under 40: no overtime', [w.reg, w.ot], [8, 0]);
  w = R.splitWeek(sc, { hours: hrs, runs: [] }); t('the paid part is not in the CRM: a person has to say, no overtime guessed', w.ok === false && w.ot === null && w.reg === null && w.newHours === 14 && /hours/.test(w.needs), w);
  w = R.splitWeek(sc, { hours: hrs, runs: [{ from: '2026-12-22', to: '2026-12-23', status: 'approved' }] }); t('only a part of the paid days in the CRM: the same', w.ok === false && w.ot === null, w);
  w = R.splitWeek(sc, { hours: hrs, runs: [Object.assign({}, run[0], { status: 'draft' })] }); t('a draft is not a paid run', w.ok === false);
  w = R.splitWeek(sc, { hours: hrs, runs: [], paidHours: 40 }); eq('the hours typed by a person', [w.ok, w.reg, w.ot], [true, 0, 14]);
  w = R.splitWeek(sc, { hours: hrs, runs: [], paidHours: 0 }); eq('typed 0 (was not here) counts as an answer', [w.ok, w.reg, w.ot], [true, 14, 0]);
  t('no split week when paid through is a Saturday', R.splitWeek(S('2026-12-19'), { hours: hrs }) === null);

  const c = R.checkPaidThrough;
  t('the setting: a normal answer', c('2026-12-19', '2026-12-28').ok && !c('2026-12-19', '2026-12-28').warn);
  t('  middle of a week: told', c('2026-12-23', '2026-12-28').ok && /middle of a work week/.test(c('2026-12-23', '2026-12-28').warn));
  t('  a day that is not over, a typo, too long ago: refused', !c('2027-12-23', '2026-12-28').ok && !c('2026-12-28', '2026-12-28').ok && !c('12/23', '2026-12-28').ok && !c('2026-10-01', '2026-12-28').ok);
  const oldRun = { from: '2026-12-10', to: '2026-12-23', status: 'approved', frequency: 'biweekly' };
  t('  before the end of an approved payroll: refused (paid twice)', !c('2026-12-19', '2026-12-28', [oldRun]).ok && /twice/.test(c('2026-12-19', '2026-12-28', [oldRun]).why));
  t('  a gap after the last approved payroll: said (never paid)', /Thu Dec 24 to Sat Dec 26 will not be paid/.test(c('2026-12-26', '2026-12-28', [oldRun]).warn) && !/will not/.test(c('2026-12-23', '2026-12-28', [oldRun]).warn));
  t('  drafts and weekly 1099 runs do not count there', c('2026-12-19', '2026-12-28', [Object.assign({}, oldRun, { status: 'draft' }), Object.assign({}, oldRun, { frequency: 'weekly' })]).ok);
  for (const x of ['2025-12-23', '1990-01-01', '2026-11-20']) { const q = R.periodAt(S(x), 0); t('a silly old day ' + x + ' never becomes a giant check', q.empty && !q.id && !q.start && /5 weeks/.test(q.needs) && R.draftDue(S(x), '2026-12-30', 9) === null, q); }
  for (const x of [20261223, true, [], {}, 'Dec 23', '2026-13-01', '23/12/2026']) t('not a day ' + JSON.stringify(x) + ' = not filled in', !!S(x).needs && R.draftDue(S(x), '2026-12-30', 9) === null);
  t('a day far ahead: nothing is paid, said', R.periodAt(S('2030-01-01'), 0).empty && R.draftDue(S('2030-01-01'), '2027-01-13', 9) === null);
  t('  says what the first check pays', /Thu Dec 31/.test(c('2026-12-19', '2026-12-28').say) && /Sun Dec 20 to Sat Dec 26/.test(c('2026-12-19', '2026-12-28').say), c('2026-12-19', '2026-12-28'));
}
/* 5. which check pays a day; old runs keep their dates and id; ids never collide */
{
  const sc = S('2026-12-23'), old = [{ id: 'PRsrv_2026-12-24', periodId: 'PR_2026-12-10', from: '2026-12-10', to: '2026-12-23', payDate: '2026-12-24', status: 'paid', frequency: 'biweekly' }], keep = JSON.stringify(old);
  let c = R.checkFor(sc, '2026-12-22', { runs: old }); eq('a day on an old run', [c.id, c.start, c.end, c.payday, c.fromRun, c.frequency], ['PR_2026-12-10', '2026-12-10', '2026-12-23', '2026-12-24', true, 'biweekly']);
  c = R.checkFor(sc, '2026-12-22', { runs: [] }); t('a paid day whose run is not in the CRM: said, no guess', c.alreadyPaid && !c.id && !c.payday && /not in the CRM/.test(c.say), c);
  c = R.checkFor(sc, '2026-12-28', { runs: old }); eq('a new day', [c.payday, c.start], ['2027-01-15', '2026-12-27']);
  c = R.checkFor(sc, '2026-12-28', { runs: [{ id: 'x', from: '2026-12-24', to: '2027-01-06', payDate: '2027-01-08', status: 'approved' }] }); eq('an approved run beats the calendar', [c.id, c.payday], ['x', '2027-01-08']);
  c = R.checkFor(sc, '2026-12-28', { runs: [{ id: 'x', from: '2026-12-24', to: '2027-01-06', payDate: '2027-01-08', status: 'draft' }] }); eq('a draft does not', c.payday, '2027-01-15');
  eq('days of a new check that are on an approved run', R.paidIn(R.periodAt(sc, 1), [{ id: 'x', from: '2026-12-24', to: '2027-01-06', status: 'approved' }]), [['2026-12-27', '2027-01-06', 'x']]);
  t('the runs are not touched', JSON.stringify(old) === keep);
  let hit = 0; for (let i = 0; i < 40; i++) { const x = S(add('2026-11-30', i)); for (let k = 0; k < 50; k++) { const p = R.periodAt(x, k); if (p.id && (/^PR_\d{4}-\d\d-\d\d$/.test(p.id) || p.id.indexOf('PR_' + p.start + '_') !== 0)) hit++; } }
  t('no new id looks like an old one (PR_ + start)', hit === 0, hit);
  t('the same payday and start give the same id again', R.periodAt(S('2026-12-23'), 5).id === R.periodAt(S('2026-12-19'), 5).id);
  t('checks a year from a run', R.runPerYear('2026-12-10', '2026-12-23') === 26 && R.runPerYear('2026-12-17', '2026-12-23') === 52 && R.runPerYear('2027-03-07', '2027-03-27', 'semimonthly') === 24 && R.runPerYear('2026-12-27', '2027-01-09', { frequency: 'semimonthly' }) === 24);
}
/* 6. draft, approval, hand-off */
{
  const sc = S('2026-12-23');
  t('the draft of Dec 31 is made Wed Dec 30 at 6 AM, not before', R.draftDue(sc, '2026-12-30', 6).payday === '2026-12-31' && R.draftDue(sc, '2026-12-30', 5) === null && R.draftDue(sc, '2026-12-29', 12) === null);
  t('a missed morning is caught up until the payday, then the next check is not started early', R.draftDue(sc, '2026-12-30', 23).payday === '2026-12-31' && R.draftDue(sc, '2026-12-31', 1).payday === '2026-12-31' && R.draftDue(sc, '2027-01-01', 9) === null && R.draftDue(sc, '2027-01-14', 5).payday === '2027-01-15');
  t('payday on a Wednesday: approved the Wednesday of the week before', R.draftDue(sc, '2027-08-25', 6).payday === '2027-09-01' && R.draftDue(sc, '2027-08-24', 23) === null);
  let n = 0, l = []; for (let d = '2026-12-28'; d <= '2028-01-02'; d = add(d, 1)) { const p = R.draftDue(sc, d, 8); if (p && l[l.length - 1] !== p.payday) { n++; l.push(p.payday); } } eq('one draft for each payday', l, HAND.map(h => h[0]));
  const p = R.periodAt(sc, 0); eq('hand-off', [['2026-12-29', 10], ['2026-12-30', 15], ['2026-12-30', 16], ['2026-12-31', 8]].map(x => R.adpState(p, x[0], x[1])), ['before', 'today', 'late', 'late']);
  eq('4 PM Central in winter and summer', [p.adpAt, R.periodAt(sc, 12).adpAt], ['2026-12-30T22:00:00.000Z', '2027-06-30T21:00:00.000Z']);
  eq('4 PM on the Thursday before the clocks change (Mar 11) and after', [R.periodAt(sc, 5).adpAt, R.periodAt(sc, 6).adpAt], ['2027-03-11T22:00:00.000Z', '2027-03-31T21:00:00.000Z']);
  eq('work week: Sunday to Saturday', ['2026-12-26', '2026-12-27', '2027-01-02', '2027-03-14', '2027-11-07'].map(d => R.workweekOf(sc, d)), ['2026-12-20', '2026-12-27', '2026-12-27', '2027-03-14', '2027-11-07']);
  eq('weeks are approved on Wednesday, on Tuesday only when that Wednesday is a holiday', ['2026-12-20', '2027-01-03', '2027-08-22', '2027-09-05', '2029-06-24'].map(d => R.weekApproval(d)), ['2026-12-30', '2027-01-13', '2027-09-01' , '2027-09-15', '2029-07-03']);
  eq('periodFor: on the payday that one, the day after the next', ['2026-12-29', '2026-12-31', '2027-01-01', '2027-04-30', '2027-05-01'].map(d => R.periodFor(sc, d).payday), ['2026-12-31', '2026-12-31', '2027-01-15', '2027-04-30', '2027-05-14']);
}
/* 7. sub bills: in by the payroll Wednesday 11:59 PM, approved by the sending Thursday 2:00 PM; both by Wednesday 2:00 PM when all goes out on the Wednesday */
const CT = (d, h, m = 0, sec = 0, x = 0) => { for (const o of [5, 6]) { const n = Date.parse(d + 'T00:00:00Z') + ((h + o) * 3600 + m * 60 + sec) * 1000 + x; const q = R.central(n); if (q.ymd === d && q.hour === h) return new Date(n).toISOString(); } };
{
  const f = (recv, appr) => R.subPayday({ recv, approved: appr, isApproved: true }).payDate;
  eq('Fri Jan 15: in Wed 11:59 PM, approved Thu 2:00:00 PM', [f(CT('2027-01-13', 23, 59, 59), CT('2027-01-14', 14)), f(CT('2027-01-14', 0), CT('2027-01-14', 9)), f('2027-01-13', CT('2027-01-14', 14, 0, 1)), f('2027-01-13', CT('2027-01-14', 14, 0, 0, 1)), f('2027-01-13', CT('2027-01-14', 23))], ['2027-01-15', '2027-02-01', '2027-02-01', '2027-02-01', '2027-02-01']);
  eq('Thu Dec 31: in and approved by Wed Dec 30 2 PM', [f(CT('2026-12-30', 13, 50), CT('2026-12-30', 14)), f(CT('2026-12-30', 14, 0, 1), CT('2026-12-30', 14, 5)), f('2026-12-28', CT('2026-12-30', 14, 1)), f('2026-12-29', '2026-12-31')], ['2026-12-31', '2027-01-15', '2027-01-15', '2027-01-15']);
  eq('Mon Feb 1: Wed Jan 27 and Thu Jan 28', [f('2027-01-27', CT('2027-01-28', 14)), f('2027-01-28', CT('2027-01-28', 9)), f('2027-01-27', CT('2027-01-29', 9))], ['2027-02-01', '2027-02-12', '2027-02-12']);
  eq('Wed Dec 1: Thanksgiving Thursday, so both by Wed Nov 24 2 PM', [f('2027-11-23', CT('2027-11-24', 14)), f(CT('2027-11-24', 15), CT('2027-11-24', 15, 5)), f('2027-11-23', CT('2027-11-26', 9))], ['2027-12-01', '2027-12-15', '2027-12-15']);
  /* a bill on every weekday around each holiday, in and approved 9 AM the same day and the next day: the payday against the plain rule */
  let wrong = []; const PY = HAND.map(h => ({ pay: h[0], appr: h[3], send: h[2] }));
  for (const hol of ['2026-12-31', '2027-01-18', '2027-02-15', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-10-11', '2027-11-11', '2027-11-25']) for (let i = -6; i <= 6; i++) for (const lag of [0, 1, 2]) for (const [h, m] of [[9, 0], [14, 0], [14, 1], [23, 30]]) {
    const rd = add(hol, i), ad = add(rd, lag), key = (d, a, b) => d + ' ' + String(a).padStart(2, '0') + ':' + String(b).padStart(2, '0');
    const want = PY.filter(p => key(rd, h, m) <= p.appr + (p.appr === p.send ? ' 14:00' : ' 23:59') && key(ad, h, m) <= p.send + ' 14:00')[0].pay, got = f(CT(rd, h, m), CT(ad, h, m)); if (got !== want) wrong.push([rd, h, m, lag, got, want]); }
  t('a bill on every day around every holiday, four times of day, approved 0 to 2 days later (1,560 cases)', !wrong.length, wrong.slice(0, 4));
  let w = R.subPayday({ recv: '2026-12-28', isApproved: false, today: '2026-12-28' }); t('waits for the PM', w.waits && w.payDate === '2026-12-31' && w.approveBy === '2026-12-30' && w.cutoff === '2026-12-30' && /by Wednesday Dec 30, 2 PM/.test(w.rule), w);
  eq('still waiting on Thursday at 2 PM and a second later', [R.subPayday({ recv: '2027-01-12', isApproved: false, now: CT('2027-01-14', 14) }).payDate, R.subPayday({ recv: '2027-01-12', isApproved: false, now: CT('2027-01-14', 14, 0, 1) }).payDate], ['2027-01-15', '2027-02-01']);
  w = R.subPayday({ recv: '2026-12-28', isApproved: false, today: '2027-01-20' }); t('still waiting later: the first payday it can still make', w.payDate === '2027-02-01' && w.late && w.first === '2026-12-31', w);
  t('approved on the cut-off day with no time kept: said', R.subPayday({ recv: '2027-01-12', isApproved: true, approved: '2027-01-14' }).timeMissing === true && R.subPayday({ recv: '2027-01-12', isApproved: true, approved: CT('2027-01-14', 9) }).timeMissing === false);
  t('no day = no date', R.subPayday({ recv: '' }).payDate === '' && R.subPayday({}).payDate === '');
  const nd = []; for (let d = '2026-12-28'; d <= '2027-03-31'; d = add(d, 1)) { const n = R.subNotice(d); if (n) nd.push(d + ' ' + n.noticeHour); } eq('the PM notice: Thursday morning, Wednesday when all is sent on the Wednesday', nd, ['2026-12-30 7', '2027-01-14 7', '2027-01-28 7', '2027-02-11 7', '2027-02-25 7', '2027-03-11 7', '2027-03-31 7']);
  let miss = 0, last = ''; for (let d = '2026-12-01'; d <= '2028-12-31'; d = add(d, 1)) { const x = R.subPayday({ recv: d }); if (!(x.payDate >= d && x.cutoff >= d) || x.payDate < last) miss++; last = x.payDate; } t('every day has one payday, never earlier than the bill before', miss === 0, miss);
  /* 11 PM in Memphis is already the next day in London */
  const at11 = R.central(Date.parse(CT('2026-12-31', 23))); eq('somebody looks at 11 PM on the payday, Dec 31', [at11.ymd, at11.hour, R.periodFor(S('2026-12-23'), at11.ymd).payday, R.adpState(R.periodAt(S('2026-12-23'), 0), R.central(Date.parse(CT('2026-12-29', 23))).ymd, 23)], ['2026-12-31', 23, '2026-12-31', 'before']);
}
/* 8. commission */
{
  const f = (d, o) => R.commissionPayday(d, o).payday;
  eq('by the approval morning, else the next', [f('2026-12-28'), f('2026-12-30'), f('2026-12-30', { afterApproval: true }), f('2026-12-31'), f('2027-01-13'), f('2027-01-14'), f('2027-08-25'), f('2027-08-26')],
    ['2026-12-31', '2026-12-31', '2027-01-15', '2027-01-15', '2027-01-15', '2027-02-01', '2027-09-01', '2027-09-15']);
  t('no day = no payday', f('') === '');
}
/* 9. holidays and the clock change agree with the CRM and with the time zone tables */
{
  let P = null; try { P = require(path.join(process.env.LIBDIR || '/home/user/graycocrm1/.claude/worktrees/n28-payfull/netlify/functions/_lib', 'paydate.js')); } catch (e) { console.log('note: paydate.js not there, holidays not compared'); }
  let n = 0; if (P) for (let d = '2026-01-01'; d <= '2035-12-31'; d = add(d, 1)) if (P.adjust(d) !== R.adjust(d) || P.holidayName(d) !== R.holidayName(d) || P.prevBizDay(d) !== R.prevBizDay(d)) n++;
  t('same holidays as paydate.js, 2026 to 2035', n === 0, n);
  const F = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }); let m = 0;
  for (let x = Date.UTC(2026, 11, 1); x < Date.UTC(2029, 0, 3); x += 36e5) { const o = {}; F.formatToParts(new Date(x)).forEach(q => { o[q.type] = q.value; }); const c = R.central(x); if (c.ymd !== o.year + '-' + o.month + '-' + o.day || c.hour !== +o.hour) m++; }
  t('Memphis day and hour, every hour Dec 2026 to Jan 2029', m === 0, m);
}
/* 11. the split first week in the CRM's own clock reader (payexact.js) with patch_payexact_split.py, on a copy. Found by the check of 12/28: without it
   the overtime paid Dec 31 was taken back on Jan 15 (-$80), and days paid outside the CRM were paid again ($1,040 instead of $360) */
{
  const LIB = process.env.LIBDIR || '/home/user/graycocrm1/.claude/worktrees/n28-payfull/netlify/functions/_lib', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdx-')), copy = path.join(dir, 'payexact.js');
  if (!fs.existsSync(path.join(LIB, 'payexact.js'))) console.log('note: payexact.js not there'); else {
    fs.copyFileSync(path.join(LIB, 'payexact.js'), copy); const pt = spawnSync('python3', [path.join(here, 'patch_payexact_split.py'), copy], { encoding: 'utf8' }); t('the patch fits payexact.js', pt.status === 0, pt.stdout + pt.stderr);
    const X = require(copy), sc = S('2026-12-23'), prof = { userId: 'u1', name: 'Test Person', payType: 'hourly', hourlyRate: 20 };
    const rows = [['2026-12-21', '07:00', '17:00'], ['2026-12-22', '07:00', '17:00'], ['2026-12-23', '06:00', '20:00'], ['2026-12-24', '08:00', '16:00'], ['2026-12-26', '08:00', '14:00'], ['2026-12-28', '08:00', '16:00']].map((q, i) => ({ id: 'e' + i, date: q[0], clockIn: q[1], clockOut: q[2] }));
    const run = (id, w, p, who) => ({ id, from: w.from, to: w.to, clockFrom: w.clockFrom || '', status: 'approved', clockRule: 1, approvedAt: '2026-12-30T14:00:00Z', lines: [who ? { empId: 'u1', name: prof.name, payType: 'hourly', hours: p.hours.reg, otHours: p.hours.ot, gross: p.gross, clock: p.clock, corrections: p.corrections } : { empId: 'zz', name: 'Someone Else', payType: 'hourly', hours: 1, gross: 1 }] });
    const old = { from: '2026-12-10', to: '2026-12-23', weekStartDay: 4 }, o1 = X.person(Object.assign({ prof, rows, today: '2027-01-13', nowMin: 420, runs: [] }, old));
    for (const [name, runs, first] of [['his old run is in the CRM', [run('OLD', old, o1, true)], 360], ['he was left off the old run (it comes once, as a correction)', [run('OLD', old, o1, false)], 1040], ['the old run is not in the CRM', [], 360]]) {
      const w = R.clockWindow(sc, R.periodAt(sc, 0)), a = X.person(Object.assign({ prof, rows, today: '2026-12-30', nowMin: 420, runs }, w)), b = X.person(Object.assign({ prof, rows, today: '2027-01-13', nowMin: 420, runs: runs.concat([run('NEW', w, a, true)]) }, R.clockWindow(sc, R.periodAt(sc, 1))));
      eq('split week, ' + name + ': 6 regular + 8 overtime, then nothing taken back or paid again', [a.hours.reg, a.hours.ot, a.gross, b.gross, b.corrections.length], [6, 8, first, 160, 0]);
    }
    const all = X.person(Object.assign({ prof, rows, today: '2027-01-13', nowMin: 420, runs: [{ id: 'J8', from: '2026-12-24', to: '2027-01-06', status: 'approved', lines: [{ empId: 'u1', payType: 'hourly', hours: 22, gross: 440 }] }] }, R.clockWindow(sc, R.periodAt(sc, 1))));
    eq('an old run approved for Dec 24 to Jan 6: its days are not paid again on Jan 15', all.gross, 0);
  }
  fs.rmSync(dir, { recursive: true, force: true });
}
/* 10. in the page: same answers, one global, no require */
{
  const w = {}; w.window = w; vm.runInNewContext(fs.readFileSync(FILE, 'utf8'), w); const Q = w._gcPayDaysCore;
  t('runs in the page', !!Q && JSON.stringify(Q.periodAt(Q.sched({ payPaidThrough: '2026-12-23' }), 7)) === JSON.stringify(R.periodAt(S('2026-12-23'), 7)));
  const src = fs.readFileSync(FILE, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''); t('no computer clock or time zone in it', !/Date\.now|new Date\(\)|getHours|getDate\(|getDay\(|getMonth\(|getFullYear\(|require\(/.test(src));
}
if (!process.env.PD_CHILD) for (const z of ['UTC', 'Pacific/Auckland']) { const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env: Object.assign({}, process.env, { TZ: z, PD_CHILD: '1' }), encoding: 'utf8' }); t('same answers on a computer set to ' + z, r.status === 0, (r.stdout || '').slice(0, 400)); }
console.log(ok + ' ok, ' + bad + ' failed' + (process.env.PD_CHILD ? ' (' + process.env.TZ + ')' : ''));
process.exit(bad ? 1 : 0);
