/* ============================================================================
   GrayCo — THE PAYDAY RULE (owner 12/28)      netlify/functions/_lib/paydays.js  =  /paydays-core.js (word for word)
   "The 1st and 15 is when we do payrolls." "We have to send ADP our data on Thursday for Friday payrolls."

   1. PAYDAY: the 1st and the 15th, 24 a year. On a Saturday, Sunday or bank holiday: the business day before. First one: Thu Dec 31, 2026.
   2. WORK WEEK: Sunday to Saturday. Each week is approved the Wednesday after it (a bank holiday: the business day before).
   3. SEND TO ADP: the Thursday after that approval, by 4 PM Central, for the next payday after that Thursday. A Friday payday = the day before;
      a Monday, Tuesday or Wednesday payday = the Thursday of the week before. Only when the payday itself is a Thursday, or that Thursday is
      a bank holiday: approved and sent both on the Wednesday. Never sent on a Friday or a Tuesday.
   4. A CHECK pays every finished week not paid yet, up to the Saturday before its approval Wednesday: 2 weeks, now and then 3.
   5. The first check starts the day after the setting "Paid through" (payrollSettings.payPaidThrough). Empty = said, and no period is given.
      The last day of a check never depends on that setting, so correcting it moves only the start of the first check.
   6. SPLIT FIRST WEEK ("Paid through" is not a Saturday): overtime = the whole Sunday-Saturday week over 40, less what of it lies in the days
      already paid: overtime = max(0, paid + new - 40) - max(0, paid - 40). Only the new days are paid. Paid hours count only when that
      person's approved run covers every paid day of the week, or when a person typed them; else splitWeek answers ok:false, overtime null.
   7. SUB BILL: in by the payroll Wednesday 11:59 PM Central and approved by the sending Thursday 2:00 PM Central (2:00:00 still counts).
      When all is sent on the Wednesday: in AND approved by that Wednesday 2:00 PM. Else it waits for the next payday.
      COMMISSION: turned in by the approval Wednesday of the check, else the next payday.
   8. Runs already approved or paid keep their own dates and id. New ids are 'PR_<start>_<payday>', old ones were 'PR_<start>'.

   Same names and shapes as payreview.js (sched, periodAt, periodFor, periodContaining, workweekOf, draftDue). The old last argument `adjust`
   may still be passed; it is not used, the holidays are in here (the same list as paydate.js, checked by the test).
   Pure: no I/O, no clock and no time zone of the computer. Days are 'YYYY-MM-DD' in Central time.
   ============================================================================ */
(function(root, make){
  if (typeof module !== 'undefined' && module.exports) module.exports = make();
  else root._gcPayDaysCore = make();
})(typeof window !== 'undefined' ? window : this, function(){
'use strict';
var FREQ = 'semimonthly', PER_YEAR = 24, FIRST_YEAR = 2027, ADP_HOUR = 16, APPROVE_HOUR = 6, SUB_HOUR = 14, NOTICE_HOUR = 7, FIRST_MAX = 35, OT_AFTER = 40, LONG = 21;   /* check 0 = the one for Jan 1, 2027 */
var NEEDS = 'Tell the CRM the last day already paid.';
var SUB_SENTENCE = 'We pay on the 1st and the 15th (the business day before when that is a weekend or a bank holiday). In by the Wednesday before the payday and approved by your project manager by 2 PM the next day, Thursday: paid that payday. When the payday is a Thursday, both by 2 PM that Wednesday. Otherwise: the next payday.';
var DN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* ── days ─────────────────────────────────────────────────────────────────────────────────────────────── */
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function pad(n){ return (n < 10 ? '0' : '') + n; }
function iso(t){ var x = new Date(t); return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate()); }
function mk(y, m, d){ return iso(Date.UTC(y, m - 1, d, 12)); }
function ms(d){ return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), 12); }
/* a real day, else '' ("2026-02-31" is not one) */
function d10(v){ var t = s(v).slice(0, 10); return /^\d{4}-\d\d-\d\d$/.test(t) && iso(ms(t)) === t ? t : ''; }
function addDays(d, n){ return iso(ms(d) + n * 864e5); }
function dow(d){ return new Date(ms(d)).getUTCDay(); }
function between(a, b){ return Math.round((ms(b) - ms(a)) / 864e5); }
function r2(v){ return Math.round((v + 1e-9) * 100) / 100; }
function nice(d){ return d ? DN[dow(d)].slice(0, 3) + ' ' + MN[+d.slice(5, 7) - 1] + ' ' + (+d.slice(8)) : ''; }          /* "Thu Dec 31" */
function niceLong(d){ return d ? DN[dow(d)] + nice(d).slice(3) : ''; }                                                      /* "Thursday Dec 31" */
function nthWd(y, m, wd, n){ return mk(y, m, 1 + ((wd - dow(mk(y, m, 1)) + 7) % 7) + 7 * (n - 1)); }

/* ── Central time by the US rule (2nd Sunday of March 2 AM to 1st Sunday of November 2 AM), from an instant in ms ─────────── */
function isDst(t){ var y = new Date(t).getUTCFullYear(); return t >= ms(nthWd(y, 3, 0, 2)) - 4 * 36e5 && t < ms(nthWd(y, 11, 0, 1)) - 5 * 36e5; }   /* 08:00 and 07:00 UTC */
function central(t){ var x = new Date(+t - (isDst(+t) ? 5 : 6) * 36e5); return { ymd: iso(x.getTime()), hour: x.getUTCHours(), minute: x.getUTCMinutes() }; }
/* the instant of an hour in Memphis */
function centralAt(d, hour){ var t = ms(d) + (hour - 12 + 6) * 36e5; return new Date(isDst(t - 36e5) ? t - 36e5 : t).toISOString(); }
/* a stored value → the day in Memphis: a time stamp with its zone (or ms) is turned, a plain day stays as it is */
function dayOf(v){
  if (typeof v === 'number') return isFinite(v) ? central(v).ymd : '';
  var t = s(v); if (/T\d\d:\d\d.*(Z|[+-]\d\d:?\d\d)$/i.test(t)) { var n = Date.parse(t); return isFinite(n) ? central(n).ymd : ''; }
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t); if (m) return d10(m[3] + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2));   /* 01/04/2027, as an old screen saved it */
  return d10(t);
}

/* the time of day in Memphis of a time stamp, in ms after midnight; null for a plain day (no time known) */
function msOf(v){
  var n = typeof v === 'number' ? v : /T\d\d:\d\d.*(Z|[+-]\d\d:?\d\d)$/i.test(s(v)) ? Date.parse(s(v)) : NaN; if (!isFinite(n)) return null;
  var x = central(n); return (x.hour * 60 + x.minute) * 6e4 + (((n % 6e4) + 6e4) % 6e4);
}

/* ── bank holidays (the same list as paydate.js) ──────────────────────────────────────────────────────── */
var CACHE = {};
function sunToMon(v){ return dow(v) === 0 ? addDays(v, 1) : v; }
function holidays(y){
  if (CACHE[y]) return CACHE[y]; var h = {}, L = mk(y, 5, 31);
  h[sunToMon(mk(y, 1, 1))] = 'New Year’s Day'; h[nthWd(y, 1, 1, 3)] = 'Martin Luther King Jr. Day'; h[nthWd(y, 2, 1, 3)] = 'Washington’s Birthday';
  h[addDays(L, -((dow(L) + 6) % 7))] = 'Memorial Day'; if (y >= 2022) h[sunToMon(mk(y, 6, 19))] = 'Juneteenth'; h[sunToMon(mk(y, 7, 4))] = 'Independence Day';
  h[nthWd(y, 9, 1, 1)] = 'Labor Day'; h[nthWd(y, 10, 1, 2)] = 'Columbus Day'; h[sunToMon(mk(y, 11, 11))] = 'Veterans Day'; h[nthWd(y, 11, 4, 4)] = 'Thanksgiving Day'; h[sunToMon(mk(y, 12, 25))] = 'Christmas Day';
  return (CACHE[y] = h);
}
function holidayName(d){ return holidays(+d.slice(0, 4))[d] || ''; }
function isBizDay(d){ var w = dow(d); return w !== 0 && w !== 6 && !holidayName(d); }
function adjust(d){ while (!isBizDay(d)) d = addDays(d, -1); return d; }
function prevBizDay(d){ return adjust(addDays(d, -1)); }

/* ── the calendar: check number k (0 = for Jan 1, 2027; no payday of this rule before it) ─────────────── */
function nominalOf(k){ var m = Math.floor(k / 2); return mk(FIRST_YEAR + Math.floor(m / 12), ((m % 12) + 12) % 12 + 1, k % 2 ? 15 : 1); }
function paydayOf(k){ return adjust(nominalOf(k)); }
/* the first check whose payday is on or after a day */
function kOnOrAfter(d){ var k = Math.max(0, ((+d.slice(0, 4)) - FIRST_YEAR) * 24 + (+d.slice(5, 7) - 1) * 2); while (paydayOf(k) < d) k++; return k; }
function isPayday(d){ d = d10(d); return !!d && paydayOf(kOnOrAfter(d)) === d; }
/* the Sunday that starts the work week of a day (overtime is per work week) */
function sundayOf(d){ return addDays(d, -dow(d)); }
function workweekOf(sc, day){ return sundayOf(d10(day)); }
/* the approval morning of the work week holding a day: the Wednesday after it */
function weekApproval(day){ return adjust(addDays(sundayOf(d10(day)), 10)); }
/* check k: its payday, the day ADP gets it, the last day it pays and the morning it is approved (see 3 and 4 on top) */
function lastOf(k){
  var pay = paydayOf(k), w = dow(pay), thu = addDays(pay, -((w + 3) % 7 || 7)), sameDay = w === 4 || !isBizDay(thu);
  var wed = w === 4 ? addDays(pay, -1) : addDays(thu, -1), appr = adjust(wed);
  return { payday: pay, adpDay: sameDay ? appr : thu, end: addDays(wed, -4), approveDay: appr, sameDay: sameDay };
}

/* ── the schedule: sched(payrollSettings) ─────────────────────────────────────────────────────────────── */
function sched(set){
  var pt = d10(set && set.payPaidThrough);
  return { freq: FREQ, perYear: PER_YEAR, paidThrough: pt, needs: pt ? '' : NEEDS, anchor: pt ? addDays(pt, 1) : '', anchorSet: !!pt, confirmed: !!pt,
    weekStartDay: 0, endDay: 6, payLagDays: null, payDay: null, approveHour: APPROVE_HOUR, adpHour: ADP_HOUR,
    label: 'Paid on the 1st and the 15th (the business day before when that is a weekend or a bank holiday). Work weeks Sunday to Saturday, approved each Wednesday, sent to ADP that Thursday by 4 PM (the Wednesday itself when the payday is a Thursday).',
    note: pt ? '' : NEEDS };
}
function none(extra){ var o = { id: '', k: null, start: '', end: '', nominal: '', payday: '', frequency: FREQ, weeks: [], weekEnds: [], flags: [], draftDay: '', label: '', moved: false, needs: '', say: '' }; Object.keys(extra).forEach(function(x){ o[x] = extra[x]; }); return o; }
/* check k. payday, adpDay, approveDay, lastDay are always there; id / start / end / weeks are empty when "Paid through" is not filled in
   (needs) or when no finished week is left for that payday (empty: true) */
function periodAt(sc, k){
  sc = sc && sc.freq === FREQ ? sc : sched(sc); k = Math.max(0, k);
  var x = lastOf(k), nom = nominalOf(k), hol = holidayName(nom), p = none({ k: k, nominal: nom, payday: x.payday, moved: x.payday !== nom, why: x.payday === nom ? '' : hol || DN[dow(nom)],
    adpDay: x.adpDay, adpHour: ADP_HOUR, adpAt: centralAt(x.adpDay, ADP_HOUR), approveDay: x.approveDay, approveHour: APPROVE_HOUR, draftDay: x.approveDay, sameDay: x.sameDay, lastDay: x.end, taxYear: +x.payday.slice(0, 4), perYear: PER_YEAR, empty: false });
  if (sc.needs) { p.needs = p.say = sc.needs; p.empty = true; return p; }
  var start = addDays(sc.paidThrough, 1), prev = k ? addDays(lastOf(k - 1).end, 1) : ''; if (prev > start) start = prev;
  if (start > x.end) { p.empty = true; p.say = 'No finished work week is left to pay on ' + nice(x.payday) + ': paid through ' + nice(sc.paidThrough) + ', and the next week is not over in time. Salaries and commission of this payday need a person.'; return p; }
  if (!k && between(start, x.end) + 1 > FIRST_MAX) { p.empty = true; p.needs = p.say = '"Paid through" says ' + nice(sc.paidThrough) + ', ' + sc.paidThrough.slice(0, 4) + '. That is more than 5 weeks before this check. Correct it.'; return p; }
  p.start = start; p.end = x.end; p.id = 'PR_' + start + '_' + x.payday; p.label = start + ' → ' + x.end;
  for (var w = sundayOf(start); w <= x.end; w = addDays(w, 7)) { p.weeks.push(w); p.weekEnds.push(addDays(w, 6)); }
  if (dow(start) !== 0) p.flags.push({ code: 'splitWeek', text: nice(sundayOf(start)) + ' to ' + nice(addDays(start, -1)) + ' is already paid. ' + nice(start) + ' to ' + nice(addDays(sundayOf(start), 6)) + ' is paid here, and overtime looks at the whole week.' });
  if (between(start, x.end) + 1 > LONG) p.flags.push({ code: 'longCheck', text: 'This check pays ' + (between(start, x.end) + 1) + ' days. Look at "Paid through" (' + nice(sc.paidThrough) + ') before approving.' });
  return p;
}
/* all checks with a payday in a year (the year of the W-2) */
function paydays(year, sc){ var out = [], k = kOnOrAfter(mk(+year, 1, 1)), p; for (; (p = periodAt(sc, k)).taxYear <= +year; k++) if (p.taxYear === +year) out.push(p); return out; }
/* the check of the first payday on or after a day */
function periodFor(sc, day){ return periodAt(sc, kOnOrAfter(d10(day) || (sc && sc.anchor) || mk(FIRST_YEAR, 1, 1))); }
/* the check that pays a work day. Day already paid → alreadyPaid, no id */
function periodContaining(sc, day){
  sc = sc && sc.freq === FREQ ? sc : sched(sc); day = d10(day);
  if (!day) return none({}); if (sc.needs) return none({ needs: sc.needs, say: sc.needs });
  if (day <= sc.paidThrough) return none({ alreadyPaid: true, say: nice(day) + ' is already paid (paid through ' + nice(sc.paidThrough) + ').' });
  var k = kOnOrAfter(day); while (lastOf(k).end < day) k++; return periodAt(sc, k);
}
/* the server's draft: from the approval morning, 6 AM Central, until the payday → that check (else null). A missed morning, or "Paid through"
   filled in later that day, is caught up; the caller looks first whether that check has its draft or run already */
function draftDue(sc, today, hour){
  today = d10(today); if (!today) return null; var p = periodFor(sc, today);
  return !p.needs && !p.empty && (today > p.draftDay || (today === p.draftDay && hour >= APPROVE_HOUR)) ? p : null;
}
/* where the ADP hand-off stands: 'before' | 'today' | 'late' (4 PM Central on the ADP day is late) */
function adpState(p, today, hour){ return today < p.adpDay ? 'before' : today === p.adpDay && hour < p.adpHour ? 'today' : 'late'; }

/* ── runs that are already approved or paid keep their dates and id ───────────────────────────────────── */
function done(r){ return /^(approved|paid)$/i.test(s(r && r.status)); }
/* o.runs = the company's runs, or one person's runs. An approved run beats the calendar; a draft does not */
function checkFor(sc, day, o){
  day = d10(day); var r = arr(o && o.runs).filter(function(x){ return done(x) && d10(x.from) && d10(x.from) <= day && d10(x.to) >= day; })[0];
  if (day && r) return none({ id: s(r.periodId) || s(r.id), runId: s(r.id), start: d10(r.from), end: d10(r.to), payday: d10(r.payDate || r.payday), frequency: s(r.frequency) || 'biweekly', label: d10(r.from) + ' → ' + d10(r.to), fromRun: true, status: s(r.status) });
  var p = periodContaining(sc, day); if (p.alreadyPaid) p.say += ' That payroll is not in the CRM.'; return p;
}
/* the days of a check that are on an approved run already → [[from, to, run id]]; they are not paid again */
function paidIn(p, runs){ return arr(runs).filter(function(r){ return done(r) && p.start && d10(r.from) && d10(r.to) && d10(r.from) <= p.end && d10(r.to) >= p.start; })
  .map(function(r){ var a = d10(r.from), b = d10(r.to); return [a > p.start ? a : p.start, b < p.end ? b : p.end, s(r.id)]; }); }
/* checks a year of a run: its own word, else its length as before (7 days 52, 14 days 26). which = the run or its frequency */
function runPerYear(from, to, which){
  var f = s(which && typeof which === 'object' ? which.frequency : which).toLowerCase(), a = d10(from), b = d10(to); if (f === FREQ) return PER_YEAR;
  if (!a || !b || b < a) return 0; var n = between(a, b) + 1; return n >= 6 && n <= 8 ? 52 : n >= 13 && n <= 15 ? 26 : 0;
}

/* ── the split first week ─────────────────────────────────────────────────────────────────────────────── */
/* how payexact.js has to read the clock for a check: from the Sunday (clockFrom), with the days already paid: they only count toward
   40. from stays the first day of the check, so corrections of older runs and the saved run keep their dates. Needs patch_payexact_split.py */
function clockWindow(sc, p){ if (!p.start) return null; var sun = sundayOf(p.start); return { from: p.start, clockFrom: sun, to: p.end, weekStartDay: 0, paid: sun < p.start ? [[sun, addDays(p.start, -1)]] : [] }; }
/* one person's hours of that week. o: { hours: { day: hours on the clock }, runs: HIS approved runs, paidHours: typed by a person, otAfter }
   → null (no split week) | { ok, needs, week, weekEnd, paidFrom, paidTo, payFrom, payTo, paidHours, newHours, reg, ot } */
function splitWeek(sc, o){
  sc = sc && sc.freq === FREQ ? sc : sched(sc); o = o || {}; if (sc.needs || dow(sc.paidThrough) === 6) return null;
  var sun = sundayOf(sc.paidThrough), sat = addDays(sun, 6), from = addDays(sc.paidThrough, 1), H = o.hours || {}, d, onClock = 0, fresh = 0, covered = true, at = +o.otAfter > 0 ? +o.otAfter : OT_AFTER;
  var runs = arr(o.runs).filter(done), typed = o.paidHours == null || s(o.paidHours) === '' || !(+o.paidHours >= 0) ? null : +o.paidHours;
  for (d = sun; d <= sat; d = addDays(d, 1)) {
    if (d >= from) { fresh += +H[d] || 0; continue; }
    onClock += +H[d] || 0; if (!runs.some(function(r){ return d10(r.from) && d10(r.from) <= d && d10(r.to) >= d; })) covered = false;
  }
  var paid = typed != null ? typed : covered ? onClock : null;
  var out = { ok: paid != null, needs: '', week: sun, weekEnd: sat, paidFrom: sun, paidTo: sc.paidThrough, payFrom: from, payTo: sat, paidHours: paid == null ? null : r2(paid), clockHours: r2(onClock), newHours: r2(fresh), reg: null, ot: null };
  if (paid == null) { out.needs = 'The payroll for ' + nice(sun) + ' to ' + nice(sc.paidThrough) + ' is not in the CRM. Type the hours already paid for those days, so the overtime of that week is right.'; return out; }
  var ot = Math.max(0, paid + fresh - at) - Math.max(0, paid - at); out.ot = r2(ot); out.reg = r2(fresh - ot); return out;
}
/* the Admin's answer in the "Paid through" box, before it is saved → { ok, why, warn, say }. runs = the company's runs: days on an approved run
   are not paid again, and a gap after the last one is said */
function checkPaidThrough(v, today, runs){
  var d = d10(v), t = d10(today); function no(w){ return { ok: false, why: w, warn: '', say: '' }; }
  if (!d) return no(NEEDS); if (t && d >= t) return no(nice(d) + ' is not over yet.'); if (t && between(d, t) > 35) return no(nice(d) + ', ' + d.slice(0, 4) + ' is more than 5 weeks ago. Check the last payroll.');
  var sc = sched({ payPaidThrough: d }), p = periodFor(sc, t || addDays(d, 1));
  var last = arr(runs).filter(function(r){ return done(r) && !/^weekly$/i.test(s(r.frequency)); }).reduce(function(m, r){ var x = d10(r.to); return x > m ? x : m; }, '');
  if (last && last > d) return no('The CRM has an approved payroll up to ' + nice(last) + '. These days would be paid twice.');
  var gapText = last && last < d ? 'The last approved payroll in the CRM ends ' + nice(last) + '. ' + nice(addDays(last, 1)) + ' to ' + nice(d) + ' will not be paid by the CRM. ' : '';
  return { ok: true, why: '', warn: gapText + (dow(d) === 6 ? '' : nice(d) + ' is in the middle of a work week. Its overtime counts the whole week, the days already paid are not paid again.'),
    say: p.empty ? p.say : 'The check of ' + nice(p.payday) + ' pays ' + nice(p.start) + ' to ' + nice(p.end) + '.' };
}

/* ── sub bills and commission ─────────────────────────────────────────────────────────────────────────── */
/* the cut-offs of check k (the fields of subpay.js week): in by cutoff cutoffHour, approved by approveBy approveHour (24 = the end of the day).
   The project manager's one notice: noticeDay from noticeHour. The sub part goes out that day between approveHour and ADP_HOUR */
function subWeek(k){ var x = lastOf(k), nom = nominalOf(k); return { k: k, payDate: x.payday, nominal: nom, moved: x.payday !== nom, cutoff: x.approveDay, cutoffHour: x.sameDay ? SUB_HOUR : 24, approveBy: x.adpDay, approveHour: SUB_HOUR, noticeDay: x.adpDay, noticeHour: NOTICE_HOUR, sendByHour: ADP_HOUR }; }
/* the check whose notice day is today (else null) */
function subNotice(today){ today = d10(today); if (!today) return null; var w = subWeek(kOnOrAfter(today)); return w.noticeDay === today ? w : null; }
/* after a cut-off? t = ms after midnight, null = only the day is known (then that day still counts) */
function after(day, t, cut, hour){ return day > cut || (day === cut && t != null && t > hour * 36e5); }
/* { recv, approved, isApproved, now or today } → the payday of one bill (the fields of subpay.js where). Give time stamps, not only days: 2 PM decides.
   timeMissing: true = the approval has only a day and it is the cut-off day itself. No "Paid through" is needed for it */
function subPayday(o){
  o = o || {}; var recv = dayOf(o.recv); if (!recv) return { payDate: '', nominal: '', moved: false, cutoff: '', approveBy: '', first: '', inTime: false, waits: false, late: false, timeMissing: false, rule: '' };
  var k = kOnOrAfter(recv), w = subWeek(k), first, v = o.isApproved === true ? o.approved : o.now != null ? o.now : o.today, by = dayOf(v), rt = msOf(o.recv), bt = msOf(v);
  while (after(recv, rt, w.cutoff, w.cutoffHour)) w = subWeek(++k); first = w;
  if (by) while (after(by, bt, w.approveBy, w.approveHour)) w = subWeek(k = Math.max(k + 1, kOnOrAfter(by)));
  var waits = o.isApproved === false, late = w.k !== first.k, hol = w.moved ? ' (' + niceLong(w.nominal) + ' is ' + (holidayName(w.nominal) ? 'a bank holiday' : 'a weekend day') + ')' : '';
  return { payDate: w.payDate, nominal: w.nominal, moved: w.moved, cutoff: w.cutoff, approveBy: w.approveBy, first: first.payDate, inTime: !late, waits: waits, late: late, timeMissing: o.isApproved === true && bt == null && by === w.approveBy,
    rule: waits ? 'needs the PM\'s approval by ' + niceLong(w.approveBy) + ', 2 PM to be paid ' + niceLong(w.payDate) + hol
      : late ? 'approved after ' + niceLong(first.approveBy) + ', 2 PM: paid the next one, ' + niceLong(w.payDate) + hol
      : 'in by ' + niceLong(w.cutoff) + (w.cutoffHour === 24 ? '' : ', 2 PM') + ': paid ' + niceLong(w.payDate) + hol };
}
/* a commission turned in on a day → { payday, approveDay }. The approval day itself still counts; afterApproval = that payroll was approved already */
function commissionPayday(day, o){
  var d = dayOf(day); if (!d) return { payday: '', approveDay: '' }; var k = kOnOrAfter(d), x = lastOf(k);
  while (x.approveDay < d || (x.approveDay === d && o && o.afterApproval === true)) x = lastOf(++k);
  return { payday: x.payday, approveDay: x.approveDay };
}

return { FREQ: FREQ, PER_YEAR: PER_YEAR, NEEDS: NEEDS, SUB_SENTENCE: SUB_SENTENCE, sched: sched, periodAt: periodAt, periodFor: periodFor, periodContaining: periodContaining, workweekOf: workweekOf, draftDue: draftDue,
  paydays: paydays, isPayday: isPayday, weekApproval: weekApproval, adpState: adpState, checkFor: checkFor, paidIn: paidIn, runPerYear: runPerYear, clockWindow: clockWindow, splitWeek: splitWeek, checkPaidThrough: checkPaidThrough,
  subWeek: subWeek, subNotice: subNotice, subPayday: subPayday, commissionPayday: commissionPayday, central: central, dayOf: dayOf, nice: nice, addDays: addDays, dow: dow, between: between,
  holidays: holidays, holidayName: holidayName, isBizDay: isBizDay, adjust: adjust, prevBizDay: prevBizDay };
});
