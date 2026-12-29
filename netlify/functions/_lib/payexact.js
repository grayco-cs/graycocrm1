/* netlify/functions/_lib/payexact.js — patch PAYEXACT (owner 12/28): one payroll number per person and pay period.

   ONE file, two homes (like payreview.js): node require()s it (_lib/payreview-srv.js, _lib/costlabor.js, the tests); tools/patch_PAYEXACT.py
   copies the same text to /payexact-core.js, loaded by index.html → window._gcPayExactCore. Pure: no I/O, no timers, no clock (the caller
   passes "today" and "nowMin", Central time).

   THE RULES
   1. HOURS of an hourly person come only from the CRM time clock: closed punches and the office's corrections of them. Nothing typed,
      planned or assumed. A punch is one of: 'ok' (paid) · 'open' (on the clock now, shown apart, never in a total) · 'needsOut' (no
      clock-out, a clock-out the CRM filled in that nobody has confirmed, or times that do not fit: 0 hours until the office fixes it).
      A shift past midnight belongs to the day it started (out earlier than in = the next day, up to 16 hours). Two regular punches of
      one person that overlap (two devices) count the shared time once. A shift past midnight of more than 12 hours is asked about first
      (6:00 typed for 6 PM). Hours are real hours: the two nights a year the clock moves are one hour shorter or longer.
   2. PAY = minutes × the rate in effect on the day worked. Over 40 (the person's setting) in a 7-day work week: the overtime multiplier
      on that week's average rate. Emergency call-outs 1.5×, never stacked. Class hours at the class rate. Rounded once, here: the
      hours of each part to the hundredth, times the rate, to the cent (the hours and rate ADP gets make the same amount); the gross
      is the sum of the parts.
   3. A PAID WEEK IS FROZEN. The approved line keeps what the clock said and the rates and settings it was paid at (line.clock). A later
      punch or correction, or a raise dated back into that week, shows as a "Correction" on the next run: what the clock says now − what
      was paid for it − corrections already made. Any other change of a rate or a setting is for the weeks not paid yet. Days that are on an
      approved run are never paid again, also when the new run has other dates. A voided run pays nothing: its week can be paid on a new
      run, and that run takes into account what other checks already paid or took back for the same week.
   4. COUNTED ONCE. An approved or paid run is the cost, on its pay date: gross + the employer taxes on its lines. The register's payroll
      lines are copies of the run. Paying the taxes pays down what is owed; it is not a second cost. */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase().replace(/\s+/g, ' '); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function n2(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ var x = n2(v); return (x < 0 ? -1 : 1) * Math.round((Math.abs(x) + 1e-7) * 100) / 100 || 0; }
function d10(v){ var t = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : ''; }
function ms(d){ return Date.parse(d + 'T12:00:00Z'); }
function addDays(d, n){ return new Date(ms(d) + n * 864e5).toISOString().slice(0, 10); }
function between(a, b){ return Math.round((ms(b) - ms(a)) / 864e5); }
function mins(t){ var m = /^(\d{1,2}):(\d{2})/.exec(s(t)); return m ? (+m[1]) * 60 + (+m[2]) : NaN; }
function money(v){ var x = r2(v); return (x < 0 ? '-$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
var LONGEST = 16 * 60;   /* a shift past midnight, or one still open, longer than this is a missing clock-out */
var ASK = 12 * 60;       /* a shift past midnight longer than this waits until the office says the times are right */

/* ── the clock ─────────────────────────────────────────────────────────────────────────────────────────── */
/* two copies of one punch: what the office entered or confirmed wins, then what the person texted, then the newest copy. An entry the office
   changed while the person was still on the clock keeps the office's clock-in and takes the person's clock-out. */
function cleared(e, o){ return !s(e.clockOut) && !!s(o.clockOut) && (s(e.outCleared) ? s(e.outCleared) >= s(o.updatedAt) : e.manual === true && o.manual === true && s(e.updatedAt) > s(o.updatedAt)); }   /* the office took that clock-out away */
function rank(e){ return !s(e.clockOut) ? 0 : e.manual === true || e.outOk === true ? 2 : e.outByText === true ? 1 : 0; }
function newer(a, b){   /* the same age: b stays */
  if (cleared(a, b)) return a; if (cleared(b, a)) return b;
  var x = rank(a), y = rank(b), ua = s(a.updatedAt), ub = s(b.updatedAt), first = x !== y ? x > y : ua !== ub ? ua > ub : !ua && s(a.clockOut) > s(b.clockOut), w = first ? a : b, l = first ? b : a;
  var fix = l.officeIn || (l.manual === true && !s(l.clockOut) ? s(l.clockIn) : '');
  return fix && rank(w) < 2 && w.manual !== true && s(w.clockIn) !== fix ? Object.assign({}, w, { clockIn: fix, officeIn: fix }) : w;
}
/* every punch once: all lists together (newer decides which copy); deleted ones (and ids in gone) are out */
function punches(lists, gone){
  var by = {}, order = [];
  (lists || []).forEach(function(l){ arr(l).forEach(function(e){
    var k = s(e.id) || [low(e.user), s(e.date), s(e.clockIn)].join('|'), o = by[k];
    if (!o) { by[k] = e; order.push(k); } else by[k] = newer(e, o);
  }); });
  return order.filter(function(k){ return by[k].deleted !== true && !(gone && gone(k)); }).map(function(k){ return by[k]; });
}
/* whose punch: the clock stores the signed-in name (or the e-mail, or its first part when nobody has that name) */
function isMine(e, prof, user, names){
  var who = low(e.user); if (!who) return false;
  var mail = low((prof && prof.email) || (user && user.email));
  if (who === low(prof && prof.name) || (user && who === low(user.name)) || (mail && who === mail)) return true;
  return !!mail && who === mail.split('@')[0] && !(names && names[who]);
}
/* patch PAYFULL: hourly people whose profile was turned off: the hours they worked before that are still theirs. A second copy of somebody who is
   on the payroll (the same user, the same name) is not a person who left. */
function leavers(profs, skip){
  var l = arr(profs).filter(Boolean), nm = function(p){ return low(p.name).replace(/\s+/g, ' '); };
  return l.filter(function(p, i){ return p.active === false && low(p.payType) === 'hourly' && s(p.name) && !(skip && skip(p))
    && !l.some(function(q, j){ return j !== i && (q.active !== false || j < i) && ((s(p.userId) && s(q.userId) === s(p.userId)) || nm(q) === nm(p)); }); });
}
/* patch PAYFULL: clock entries of this period that belong to nobody on the payroll list → [{ name, days, mins }] (skip: 1099 people) */
function strangers(o){
  var by = {}, profs = arr(o.profs).filter(Boolean), us = arr(o.users).filter(Boolean), names = {}; us.forEach(function(u){ if (s(u.name)) names[low(u.name)] = 1; });
  arr(o.rows).forEach(function(e){
    var d = d10(e && e.date); if (!d || d < o.from || d > o.to || e.deleted === true || !low(e.user)) return;
    if (profs.some(function(p){ var u = us.filter(function(x){ return (p.userId && s(x.id) === s(p.userId)) || low(x.name) === low(p.name); })[0] || null; return isMine(e, p, u, names); })) return;
    var who = us.filter(function(u){ return low(u.name) === low(e.user) || low(u.email) === low(e.user) || (s(u.email) && low(u.email).split('@')[0] === low(e.user)); })[0], name = s(who && who.name) || s(e.user);
    if (o.skip && o.skip(who || { name: name })) return;
    var x = by[low(name)] = by[low(name)] || { name: name, days: 0, on: {} }; if (!x.on[d]) { x.on[d] = 1; x.days++; }
  });
  return Object.keys(by).sort().map(function(k){ return { name: by[k].name, days: by[k].days }; });
}
function confirmed(e){ return e.manual === true || e.outOk === true || e.outByText === true; }
/* the clock moves at 2 AM on the second Sunday of March and the first Sunday of November (Central time) */
var DST = {};
function summer(day, min){
  var y = +day.slice(0, 4), x = DST[y];
  if (!x) { var a = y + '-03-01', b = y + '-11-01'; x = DST[y] = [addDays(a, (7 - new Date(ms(a)).getUTCDay()) % 7 + 7), addDays(b, (7 - new Date(ms(b)).getUTCDay()) % 7)]; }
  if (day === x[0]) return min >= 120; if (day === x[1]) return min < 120; return day > x[0] && day < x[1];
}
/* a moment as minutes that can be subtracted: the wall clock without the summer hour */
function at(day, min){ if (min >= 1440) { day = addDays(day, 1); min -= 1440; } return between('2020-01-01', day) * 1440 + min - (summer(day, min) ? 60 : 0); }
/* one punch → { state: 'ok' | 'open' | 'needsOut' | 'skip', mins, why } */
function read(e, today, nowMin){
  var day = d10(e && e.date), a = mins(e && e.clockIn), b = mins(e && e.clockOut);
  if (!day || !isFinite(a) || e.payroll === false || e.deleted === true) return { state: 'skip', mins: 0 };
  if (!isFinite(b)) {
    var run = today ? at(today, isFinite(nowMin) ? nowMin : 0) - at(day, a) : LONGEST + 1;
    if (today && run <= LONGEST && run > -60) return { state: 'open', mins: 0, soFar: Math.max(0, run) };
    return { state: 'needsOut', mins: 0, why: 'no clock-out' };
  }
  if (e.autoOut === true && !confirmed(e)) return { state: 'needsOut', mins: 0, why: 'the clock-out was filled in by the CRM', guess: s(e.clockOut) };
  var m = at(day, b < a ? b + 1440 : b) - at(day, a);
  if (b < a && m > LONGEST) return { state: 'needsOut', mins: 0, why: 'the clock-out is before the clock-in' };
  if (b < a && m > ASK && !(e.outOk === true && s(e.outOkFor) === s(e.clockIn) + '-' + s(e.clockOut))) return { state: 'needsOut', mins: 0, why: 'a very long shift', guess: s(e.clockOut), long: m };
  m = Math.max(0, m);
  m -= Math.max(0, n2(e.breakMins));
  return { state: 'ok', mins: Math.max(0, m), over: b < a };
}
function weekStart(day, wsd){ var d = new Date(ms(day)).getUTCDay(); return addDays(day, -((d - wsd + 7) % 7)); }
function rateAsOf(prof, field, date){
  var cur = n2(prof && prof[field]), d = s(date).slice(0, 10);
  var later = arr(prof && prof.rateHistory).filter(function(e){ return e.field === field && s(e.effective).slice(0, 10) > d; })
    .sort(function(a, b){ return s(a.effective).localeCompare(s(b.effective)) || s(a.at).localeCompare(s(b.at)); });
  return later.length ? n2(later[0].from) : cur;
}
/* the rates a week is paid at, kept on the paid line: [[from which day ('' = always), rate], …] */
function rateSteps(prof, to){
  var by = {}, out = [['', rateAsOf(prof, 'hourlyRate', '0000-00-00')]];
  arr(prof && prof.rateHistory).forEach(function(e){ var d = s(e.effective).slice(0, 10); if (e.field === 'hourlyRate' && d && (!to || d <= to)) by[d] = 1; });
  Object.keys(by).sort().forEach(function(d){ out.push([d, rateAsOf(prof, 'hourlyRate', d)]); }); return out;
}
/* the rate of a day in a paid week: as it was paid, unless a raise dated on or before that day was entered after the approval */
function paidRate(steps, prof, since, day){
  var a = ['', 0]; arr(steps).forEach(function(x){ if (x[0] <= day && x[0] >= a[0]) a = x; });
  var late = arr(prof && prof.rateHistory).filter(function(e){ var d = s(e.effective).slice(0, 10); return e.field === 'hourlyRate' && s(e.at) > since && d && d <= day && d >= a[0]; })
    .sort(function(x, y){ return s(x.effective).localeCompare(s(y.effective)) || s(x.at).localeCompare(s(y.at)); }).pop();
  return n2(late ? late.to : a[1]);
}
/* the weekStartDay of the pay schedule: a number 0-6 (Sunday = 0); Thursday when nothing is set */
function wsdOf(o){ var w = parseInt(o && o.weekStartDay, 10); return w >= 0 && w <= 6 ? w : 4; }

function inside(list, day){ return arr(list).some(function(x){ return day >= x[0] && day <= x[1]; }); }
/* one person's clock in a period → { mins, reg, ot, em, cls (minutes), total … (hours), weeks, days, open: [], needs: [] } */
function hours(o){
  var from = d10(o.from), to = d10(o.to), wsd = wsdOf(o), otAt = (n2(o.otAfter) || 40) * 60, W = {}, prior = {}, days = [], open = [], needs = [], overlap = 0;
  var read0 = d10(o.clockFrom); if (!read0 || (from && read0 > from)) read0 = from;   /* patch PAYDAYS: the Sunday of a split first week */
  var rows = arr(o.rows).filter(function(e){ var d = d10(e.date); return d && (!read0 || d >= read0) && (!to || d <= to); })
    .sort(function(a, b){ return (s(a.date) + s(a.clockIn)).localeCompare(s(b.date) + s(b.clockIn)) || s(a.id).localeCompare(s(b.id)); });
  var last = -1;   /* the end of the regular time counted so far (at) */
  rows.forEach(function(e){
    var x = read(e, o.today, o.nowMin), day = d10(e.date);
    if (x.state === 'skip') return;
    if (x.state === 'open') { open.push({ id: s(e.id), date: day, clockIn: s(e.clockIn), mins: x.soFar }); return; }
    if (x.state === 'needsOut') { needs.push({ id: s(e.id), date: day, clockIn: s(e.clockIn), guess: x.guess || '', why: x.why, long: x.long || 0 }); return; }
    var m = x.mins, cls = e.code === 'reqclass' || e.code === 'training', em = !!e.emergency && !cls;
    if (!e.emergency) { var a0 = at(day, mins(e.clockIn)), end = a0 + x.mins; if (a0 < last) { var cut = Math.min(m, last - a0); m -= cut; overlap += cut; } if (end > last) last = end; }
    if (!(m > 0)) return;
    var k = weekStart(day, wsd); if (inside(o.paid, day) || (from && day < from)) { prior[k] = (prior[k] || 0) + m; return; }   /* on an approved run already: only counts toward that week's overtime line */
    var w = W[k] || (W[k] = { week: k, mins: 0, em: 0, cls: 0, straight: 0, emPay: 0, work: 0 }), rate = o.rateOn ? n2(o.rateOn(day)) : 0;
    w.mins += m;
    if (cls) w.cls += m; else if (em) { w.em += m; w.emPay += m * rate; } else { w.work += m; w.straight += m * rate; }
    days.push({ id: s(e.id), date: day, inT: s(e.clockIn), outT: s(e.clockOut), mins: m, hours: r2(m / 60), emergency: em, cls: cls, rate: rate, segs: e.jobSegs });
  });
  var t = { reg: 0, ot: 0, em: 0, cls: 0 }, weeks = Object.keys(W).sort().map(function(k){
    var w = W[k];
    if (o.emMins != null) {   /* the office's own figure for the emergency part (Run Payroll): taken week by week, at that week's rate */
      var all = w.work + w.em, pay = w.straight + w.emPay, e2 = Math.min(all, Math.max(0, o.emMins - (o._em || 0))); o._em = (o._em || 0) + e2;
      w.em = e2; w.work = all - e2; w.emPay = all ? pay * e2 / all : 0; w.straight = all ? pay * (all - e2) / all : 0;
    }
    var pr = prior[k] || 0, over = Math.max(0, pr + w.mins - otAt) - Math.max(0, pr - otAt), base = w.work + w.cls;
    w.ot = w.cls ? Math.max(0, over - w.em) : Math.min(base, over); w.reg = w.work - (w.cls ? 0 : w.ot);
    t.reg += w.cls ? w.work + w.cls - w.ot : w.reg; t.ot += w.ot; t.em += w.em; t.cls += w.cls;
    return w;
  });
  delete o._em;
  var H = function(m){ return r2(m / 60); };
  return { mins: t, total: r2(H(t.reg) + H(t.ot) + H(t.em)), reg: H(t.reg), ot: r2(H(t.ot) + H(t.em)), em: H(t.em), otOnly: H(t.ot), cls: H(t.cls), raw: W,
    weeks: weeks.map(function(w){ return { week: w.week, total: H(w.mins), reg: H(w.mins - w.ot - w.em), ot: H(w.ot + w.em), em: H(w.em), otOnly: H(w.ot), cls: H(w.cls) }; }),
    days: days, open: open, needs: needs, overlap: H(overlap) };
}
/* hours → pay. o: { prof, rows (this person's), from, to, weekStartDay, classRate, today, nowMin, emHours } */
function pay(o){
  /* o.rules = the rates and settings a week was paid at (corrections only); o.paid = the days that are on an approved run */
  var F = o.rules || null, prof = o.prof || {}, mult = n2(F ? F.mult : prof.otMultiplier) || 1.5, CR = Math.max(7.25, n2(F ? F.classRate : o.classRate)), R = {}, steps = F ? F.rates : rateSteps(prof, o.to);
  var h = hours({ rows: o.rows, from: o.from, clockFrom: o.clockFrom, to: o.to, weekStartDay: F ? F.weekStartDay : o.weekStartDay, otAfter: F ? F.otAfter : prof.otAfter, today: o.today, nowMin: o.nowMin, paid: o.paid,
    emMins: o.emHours != null && o.emHours !== '' ? Math.round(n2(o.emHours) * 60) : null, rateOn: function(d){ return d in R ? R[d] : (R[d] = F ? paidRate(steps, prof, s(o.since), d) : rateAsOf(prof, 'hourlyRate', d)); } });
  var reg = 0, ot = 0, em = 0, cls = 0, otAvg = [];
  Object.keys(h.raw).sort().forEach(function(k){
    var w = h.raw[k], avg = w.work ? w.straight / w.work : 0;
    em += w.emPay * 1.5; cls += w.cls * CR;
    if (w.cls) {   /* class hours are hours worked: the overtime premium is on the week's blended rate (29 CFR 778.115) */
      var bl = w.mins ? (w.straight + w.emPay + w.cls * CR) / w.mins : 0; reg += w.straight; ot += w.ot * bl * (mult - 1); if (w.ot) otAvg.push(bl * (mult - 1));
    } else { reg += w.straight - w.ot * avg; ot += w.ot * avg * mult; if (w.ot) otAvg.push(avg * mult); }
  });
  var rates = {}, parts = [], anyCls = h.mins.cls > 0;
  h.days.forEach(function(d){ if (!d.cls) rates[d.rate] = (rates[d.rate] || 0) + d.mins; });
  var RL = Object.keys(rates).map(Number).sort(function(a, b){ return a - b; }).map(function(x){ return { rate: x, hours: r2(rates[x] / 60) }; });
  function part(label, m, amt, rate, extra){ if (!(m > 0)) return null; var h2 = r2(m / 60), p = Object.assign({ label: label, amount: r2(h2 * (amt / m)), hours: h2, rate: r2(rate) }, extra || {}); parts.push(p); return p; }
  var regM = anyCls ? Object.keys(h.raw).reduce(function(t, k){ return t + h.raw[k].work - (h.raw[k].cls ? 0 : h.raw[k].ot); }, 0) : h.mins.reg;
  part('Regular hours', regM, reg, regM ? reg / regM : 0);
  var emP = part('Emergency call-out 1.5×', h.mins.em, em, h.mins.em ? em / h.mins.em : 0);
  if (anyCls) part('📘 Class — ' + h.cls + ' h × ' + money(CR), h.mins.cls, cls, CR);
  part('Overtime', h.mins.ot, ot, otAvg.length === 1 || otAvg.every(function(x){ return Math.abs(x - otAvg[0]) < 1e-6; }) ? otAvg[0] : (h.mins.ot ? ot / h.mins.ot : 0));
  var gross = r2(parts.reduce(function(t, p){ return t + p.amount; }, 0));
  return { hours: h, parts: parts, gross: gross, rates: RL, rate: RL.length === 1 ? RL[0].rate : rateAsOf(prof, 'hourlyRate', o.to), mult: mult, classRate: CR,
    emPay: emP ? emP.amount : 0, noRate: h.mins.reg + h.mins.ot + h.mins.em > 0 && !(gross > 0),
    clock: { reg: h.reg, ot: h.ot, em: h.em, total: h.total, pay: gross, needs: h.needs.length, emHours: o.emHours != null && o.emHours !== '' ? n2(o.emHours) : null, paid: arr(o.paid), clockFrom: d10(o.clockFrom),
      rules: { rates: steps, otAfter: n2(prof.otAfter) || 40, mult: mult, classRate: CR, weekStartDay: wsdOf(o) } } };
}

/* ── a paid week is frozen ─────────────────────────────────────────────────────────────────────────────── */
function isVoid(r){ return /^void(ed)?$/.test(low(r && r.status)); }
function done(r){ return /^(approved|paid)$/.test(low(r && r.status)); }
function lineOf(run, prof){ var id = s(prof.userId || prof.name), nm = low(prof.name); return arr(run && run.lines).filter(function(L){ return low(L.status) !== 'denied' && ((s(L.empId) && s(L.empId) === id) || (nm && low(L.name) === nm)); }); }
/* what the clock says now about weeks that were already paid → [{ runId, from, to, hours, amount, why }] */
function corrections(o){
  var prof = o.prof, out = [], used = {}, list = arr(o.runs), F = d10(o.from), T = d10(o.to), given = {};   /* given: what approved checks paid or took back, by the run it was for */
  list.forEach(function(r){ if (!done(r) && (low(r.status) !== 'pending' || (d10(r.from) === d10(o.from) && d10(r.to) === d10(o.to)))) return; if (o.skipRun && s(r.id) === s(o.skipRun)) return;
    lineOf(r, prof).forEach(function(L){ arr(L.corrections).forEach(function(c){
      if (done(r)) { var g = given[c.runId] || (given[c.runId] = { h: 0, a: 0, from: d10(c.from), to: d10(c.to), on: [] }); g.h += n2(c.hours); g.a += n2(c.amount); if (payDay(r)) g.on.push(payDay(r)); }
      var u = used[c.runId] || (used[c.runId] = { h: 0, a: 0 }); u.h += n2(c.hours); u.a += n2(c.amount); if (c.rules && !u.rules) { u.rules = c.rules; u.since = s(r.approvedAt) || s(r.updatedAt) || '9'; } }); }); });
  list.filter(function(r){ return done(r) && d10(r.to) && (d10(r.to) < d10(o.from) || (o.also || {})[s(r.id)]) && s(r.id) !== s(o.skipRun); }).sort(function(a, b){ return s(a.from).localeCompare(s(b.from)); }).forEach(function(r){
    var L = lineOf(r, prof).filter(function(x){ return x.clock; })[0]; if (!L || low(L.payType) !== 'hourly') return;
    var blank = n2(L.clock.total) > 0 && !(n2(L.clock.pay) > 0) && !(n2(L.gross) > 0);   /* patch PAYFULL: hours without a pay rate were never paid: the rate that is on file now pays them */
    var now = pay(Object.assign({}, o, { from: d10(r.from), clockFrom: d10(L.clock.clockFrom), to: d10(r.to), emHours: L.clock.emHours, rules: blank ? (used[r.id] || {}).rules || null : L.clock.rules, paid: L.clock.paid, since: blank ? (used[r.id] || {}).since || '' : s(r.approvedAt) || s(r.updatedAt) || s(r.createdAt) || '9' })), u = used[r.id] || { h: 0, a: 0 };
    var h = r2(now.hours.total - (blank ? 0 : n2(L.clock.total)) - u.h), a = r2(now.gross - n2(L.clock.pay) - u.a);
    if (Math.abs(a) < 0.005) return;
    out.push({ runId: s(r.id), from: d10(r.from), to: d10(r.to), payDate: d10(r.payDate), hours: h, amount: a,
      why: (blank ? 'No pay rate was on file then. ' : '') + 'The clock now says ' + now.hours.total.toFixed(2) + ' hours, ' + money(now.gross) + '. Paid: ' + n2(L.clock.total).toFixed(2) + ' hours, ' + money(L.clock.pay) + (u.a ? ', corrected before: ' + money(u.a) : '') + '.' });
    if (blank) out[out.length - 1].rules = now.clock.rules;
  });
  /* a run of the whole company this person had no check on (no clock-ins, or no clock-out, by then): hours that came in later. Days on
     another run of that person, approved or waiting, are that run's. */
  var mine = list.filter(function(r){ return (done(r) || low(r.status) === 'pending') && lineOf(r, prof).length; }).map(function(r){ return [d10(r.from), d10(r.to)]; });
  function spent(k){ return !!given[k] && Math.abs(given[k].a) >= 0.005; }
  list.filter(function(r){ return done(r) && r.clockRule && !r.splitFrom && !r.enteredManually && d10(r.from) && d10(r.to) && (d10(r.to) < F || (spent(s(r.id)) && d10(r.from) <= T)) && s(r.id) !== s(o.skipRun) && !lineOf({ lines: arr(r.lines).map(function(L){ return Object.assign({}, L, { status: '' }); }) }, prof).length; })
    .sort(function(a, b){ return s(a.from).localeCompare(s(b.from)); }).forEach(function(r){
    if (!spent(s(r.id)) && list.some(function(v){ return isVoid(v) && s(v.splitFrom) === s(r.id) && lineOf(v, prof).length; })) return;   /* that check was made apart and voided: paid again only on a run of its own week */
    if (d10(r.to) >= F) mine.push([F, T]);   /* this run pays those days itself */
    var u = used[r.id] || { h: 0, a: 0 }, now = pay(Object.assign({}, o, { from: d10(r.from), clockFrom: d10(r.clockFrom), to: d10(r.to), emHours: null, rules: u.rules || null, since: u.since || '', paid: mine.slice() })), a = r2(now.gross - u.a);
    mine.push([d10(r.from), d10(r.to)]); if (Math.abs(a) < 0.005) return;
    out.push({ runId: s(r.id), from: d10(r.from), to: d10(r.to), payDate: d10(r.payDate), hours: r2(now.hours.total - u.h), amount: a, rules: now.clock.rules,
      why: 'No check on that run. The clock now says ' + now.hours.total.toFixed(2) + ' hours, ' + money(now.gross) + (u.a ? ', paid since: ' + money(u.a) : '') + '.' });
  });
  /* what other checks paid or took back for a week whose own run does not count any more (voided, deleted, open for a change): when the week
     is paid again, in full from the clock, that amount is settled, once */
  Object.keys(given).forEach(function(k){
    var g = given[k], K = list.filter(function(r){ return s(r.id) === k; })[0], own = s(o.skipRun) === k; if (!spent(k) || !g.from || !g.to || (K && !own && !isVoid(K))) return;
    var here = g.from <= T && g.to >= F, before = !own && list.some(function(r){ return done(r) && s(r.id) !== s(o.skipRun) && d10(r.to) < F && lineOf(r, prof).some(function(L){ return !!L.clock; })
      && (K ? d10(r.from) <= g.to && d10(r.to) >= g.from && s(r.approvedAt) > s(K.voidedAt) : d10(r.from) <= g.from && d10(r.to) >= g.to); });
    if (!here && !before) return;
    out.push({ runId: k, from: g.from, to: g.to, payDate: '', hours: r2(-g.h), amount: r2(-g.a), settled: true,
      why: money(Math.abs(g.a)) + (g.a > 0 ? ' was already paid' : ' was already taken off') + ' for this week' + (g.on.length ? ' on the check of ' + g.on.join(', ') : '') + ', and the week is paid again in full from the time clock.' });
  });
  return out;
}
/* the days of this period that person was already paid for: approved runs with their hours, whatever dates those runs have → [[from, to, run id]] */
function paidDays(o){
  return arr(o.runs).filter(function(r){ return done(r) && d10(r.from) && d10(r.to) && d10(r.from) <= d10(o.to) && d10(r.to) >= d10(o.from) && s(r.id) !== s(o.skipRun)
    && lineOf(r, o.prof).some(function(L){ return low(L.payType) === 'hourly' && (L.clock || n2(L.hours) + n2(L.otHours) > 0); }); })
    .map(function(r){ return [d10(r.from) > d10(o.from) ? d10(r.from) : d10(o.from), d10(r.to) < d10(o.to) ? d10(r.to) : d10(o.to), s(r.id)]; }).sort(function(a, b){ return a[0].localeCompare(b[0]); });
}
/* THE payroll of one hourly person and period: pay from the clock + corrections of paid weeks. Days that person was already paid for
   (on an approved run) give no second pay, only their correction. */
function person(o){
  var done0 = paidDays(o), next = d10(o.from), also = {}; done0.forEach(function(x){ also[x[2]] = 1; if (x[0] <= next && x[1] >= next) next = addDays(x[1], 1); });
  var p = pay(Object.assign({}, o, { paid: done0.map(function(x){ return [x[0], x[1]]; }) }));
  if (done0.length) p.paidDays = done0.map(function(x){ return { from: x[0], to: x[1], runId: x[2] }; });
  if (done0.length && next > d10(o.to)) p = Object.assign({}, p, { frozen: { runId: done0[0][2], line: lineOf(arr(o.runs).filter(function(r){ return s(r.id) === done0[0][2]; })[0], o.prof)[0] }, clock: null });   /* every day of it */
  var fix = corrections(Object.assign({}, o, { also: also })), carry = p.gross;
  p.corrections = [];
  fix.forEach(function(c){ if (c.amount < 0 && carry + c.amount < 0) { c = Object.assign({}, c, { amount: r2(-carry), hours: 0, part: true }); } if (!c.amount) return; carry = r2(carry + c.amount); p.corrections.push(c);
    p.parts = p.parts.concat([{ label: 'Correction ' + c.from + ' → ' + c.to, amount: c.amount, hours: c.hours, correction: true }]); });
  p.gross = r2(carry);
  return p;
}

/* ── counted once ──────────────────────────────────────────────────────────────────────────────────────── */
/* what a run costs: gross + the employer taxes (denied lines never count). The taxes: on its lines; else what the CRM worked out when the
   run was approved (employerCost); else the run's own total; else 7.65 % of the W-2 wages (Social Security and Medicare are the law; est: true). */
function runCost(r){
  var all = arr(r && r.lines), L = all.filter(function(x){ return low(x.status) !== 'denied'; }), g = 0, t = 0, w = 0, est = false;
  L.forEach(function(x){ g += r2(x.gross); t += r2(x.employerSS) + r2(x.employerMed) + r2(x.futa) + r2(x.suta); if (low(x.taxType) !== '1099' && !/^(contractor_1099|owner_draw)$/.test(low(x.payType))) w += r2(x.gross); });
  if (!all.length) { g = w = n2(r && (r.totalGross || (r.totals && r.totals.gross) || r.total)); }
  if (!(t > 0) && w > 0) { t = n2(r.employerCost && r.employerCost.total) || (L.length === all.length ? n2(r.totals && r.totals.employerTotal) : 0); if (!(t > 0)) { t = r2(w * 0.0765); est = true; } }
  return { gross: r2(g), employerTax: r2(t), total: r2(g + t), people: L.length, est: est };
}
function payDay(r){ return d10(r && (r.payDate || r.payday || r.date)); }
/* a run that is in the books: approved or paid (also while it is opened again for a change), and not marked as booked elsewhere */
function outside(r){ return !!r.noBooks || s(r.source) === 'paystub-entry'; }
function counts(r){ return (done(r) || (low(r && r.status) === 'pending' && !!r.reopenedForEdit)) && !outside(r); }
/* the payroll cost of a time span: the runs in the books, on their pay date */
function cost(runs, from, to){
  var o = { gross: 0, employerTax: 0, total: 0, runs: 0, noTax: 0, estTax: 0, list: [] };
  arr(runs).forEach(function(r){ if (!counts(r)) return; var d = payDay(r); if ((from && d < from) || (to && d > to)) return; var c = runCost(r); o.gross += c.gross; o.employerTax += c.employerTax; o.runs++; if (c.est) { o.noTax++; o.estTax = r2(o.estTax + c.employerTax); } o.list.push(s(r.id)); });
  o.gross = r2(o.gross); o.employerTax = r2(o.employerTax); o.total = r2(o.gross + o.employerTax); return o;
}
function srcOf(r){ return s(r.srcInvId) || s(r._id) || s(r.id); }
/* which run (and line) a register row was made from: { run, line (index, -1 = the employer taxes) } or null */
function runRow(r, runs){
  var k = srcOf(r); if (k.indexOf('PAYROLL') !== 0) return null;
  for (var i = 0; i < runs.length; i++) {
    var R = runs[i], id = s(R.id), n; if (!id) continue;
    if (k === 'PAYROLLTAX:' + id || k === 'PAYROLL_' + id + '_ERTAX') return { run: R, line: -1 };
    if (k.indexOf('PAYROLL:' + id + '#') === 0) { n = parseInt(k.slice(('PAYROLL:' + id + '#').length), 10); return { run: R, line: isFinite(n) ? n : -2 }; }
    if (k.indexOf('PAYROLL_' + id + '_') === 0 && /_WAGES$/.test(k)) { var who = k.slice(('PAYROLL_' + id + '_').length, -6), L = arr(R.lines); for (n = 0; n < L.length; n++) if (s(L[n].empId || L[n].name) === who || s(L[n].name) === who) return { run: R, line: n }; return { run: R, line: -2 }; }
  }
  return null;
}
function isTaxPayment(r){ var k = srcOf(r); return k.indexOf('PAYROLLTAX_') === 0 || low(r.category) === 'payroll taxes paid'; }
/* wages typed by hand or read from the bank that are provably a run's own money: it says payroll, the day is around the pay date, and the amount
   is to the cent that person's gross or net, or the run's gross, net, taxes or both together. → fn(row) → { run, what } or null */
function sameMoney(runs){
  var F = []; arr(runs).filter(counts).forEach(function(r){
    var d = payDay(r), c = runCost(r), net = 0, held = 0; if (!d) return; var add = function(amt, what, who){ amt = r2(amt); if (amt > 0) F.push({ run: s(r.id), day: d, amt: amt, what: what, who: low(who) }); };
    arr(r.lines).forEach(function(L){ if (low(L.status) === 'denied') return; add(L.gross, 'the wages of ' + s(L.name), L.name); if (n2(L.net) > 0 && n2(L.net) !== n2(L.gross)) add(L.net, 'the check of ' + s(L.name), L.name); net += r2(L.net); held += r2(L.ss) + r2(L.med) + r2(L.addlMed) + r2(L.fed) + r2(L.state); });
    add(c.gross, 'the wages of the run'); if (r2(net) !== c.gross) add(net, 'the checks of the run'); if (!c.est) { add(c.total, 'the whole run'); if (held > 0) add(held + c.employerTax, 'the taxes of the run'); }
  });
  return function(r){
    if (!F.length || r.isIncome === true || low(r.direction) === 'in' || low(r.type) === 'income') return null;
    var txt = low([r.category, r.cat, r.desc, r.payee, r.vendor].join(' ')), a = n2(r.amount != null && r.amount !== '' ? r.amount : r.amt), d = d10(r.date), id = srcOf(r).replace(/^EXPENSE_/, '');
    if (!(a > 0) || !d || !/payroll|\bwages?\b|\bpay ?checks?\b|\badp\b|paychex|gusto|direct deposit/.test(txt)) return null;
    var x = F.filter(function(f){ if (f.used && f.used !== id) return false; var n = between(f.day, d); return Math.abs(f.amt - a) < 0.005 && n >= -3 && n <= 7 && (!f.who || txt.indexOf(f.who) >= 0); })[0];
    if (!x) return null; x.used = id; return x;
  };
}
/* a list of expenses without a run's own money typed or read from the bank again (and, unless copies stay, without the copies of register
   lines and the tax payments) */
function withoutPay(list, runs, copies){ var m = sameMoney(runs); return arr(list).filter(function(e){ return !!e && (isCopy(e) ? !!copies : !m(e)); }); }
/* the register as every total reads it: each run's wages (gross) and employer taxes once; tax payments out. Nothing saved is changed.
   → { rows, extra: [{ id, who, amount, date, why }], extraTotal, off: [lines of a run that is denied or not for the books], offTotal, taxPaid: [{ … }], taxPaidTotal,
       partial: take-home lines whose run is not on this page yet } */
function books(register, runs){
  var out = [], keep = {}, extra = [], off = [], taxPaid = [], free = {}, gross = [], partial = 0, twin = sameMoney(runs), all = arr(register), R = arr(runs);
  function amtOf(r){ return n2(r.amount != null && r.amount !== '' ? r.amount : r.amt); }
  function dead(r){ return r.deleted === true || /^(denied|void|voided|rejected|deleted)$/.test(low(r.status)); }
  var live = R.filter(counts);
  all.forEach(function(r){
    if (isTaxPayment(r)) { if (!dead(r)) taxPaid.push({ id: srcOf(r), who: s(r.payee || r.vendor), amount: r2(amtOf(r)), date: d10(r.date) }); return; }
    var m = runRow(r, R); if (r._dupOf || dead(r)) { out.push(r); return; }
    if (!m) { var tw = srcOf(r).indexOf('PAYROLL') === 0 ? null : twin(r); if (tw) { extra.push(brief(r, tw.what + ', on payroll run ' + tw.run)); return; } loose(r); return; }
    var key = s(m.run.id) + '#' + m.line, had = keep[key], isGross = /_WAGES$/.test(srcOf(r));
    if (live.indexOf(m.run) < 0 && low(r.status) !== 'pending' && (outside(m.run) || /denied|void|cancel|deleted/.test(low(m.run.status)))) { off.push(brief(r, outside(m.run) ? 'the run is marked as not for these books' : 'the run was denied or voided')); return; }
    if (live.indexOf(m.run) < 0) { if (had) return note(r, had.row); keep[key] = { row: r }; out.push(r); return; }
    if (!had) { keep[key] = { row: r, run: m.run, line: m.line }; return; }
    if (isGross && !/_WAGES$/.test(srcOf(had.row))) { note(had.row, r); had.row = r; } else note(r, had.row);
  });
  /* the run itself is not on this page (no access, or still loading): two copies of one run and person are still one pay */
  function loose(r){
    var k = srcOf(r), g = /^PAYROLL_(.+)_WAGES$/.exec(k), h = /^PAYROLL:(.+)#\d+$/.exec(k), x = /^PAYROLL_(.+)_ERTAX$/.exec(k) || /^PAYROLLTAX:(.+)$/.exec(k);
    if (!g && !h && !x) { out.push(r); return; }
    var who = low(r.payee || r.vendor), id = x ? x[1] + '#tax' : (h ? h[1] : '') + '#' + who, had = null;
    if (g) { Object.keys(free).some(function(q){ if (free[q].h && q.slice(-who.length - 1) === '#' + who && g[1].indexOf(q.slice(0, -who.length - 1) + '_') === 0) { had = free[q]; return true; } return false; }); id = 'g:' + k; }
    else if (h) had = free[id] || gross.filter(function(q){ return q.who === who && q.k.indexOf('PAYROLL_' + h[1] + '_') === 0; })[0];
    else had = free[id];
    if (had) { if (g) { out[had.at] = r; note(had.row, r); had.row = r; had.h = false; gross.push({ who: who, k: k, row: r, at: had.at }); } else note(r, had.row); return; }
    var o = { row: r, at: out.length, h: !!h, who: who, k: k }; free[id] = o; if (g) gross.push(o); if (h && s(r.source) === 'payroll') partial++; out.push(r);
  }
  function brief(r, why){ return { id: srcOf(r), who: s(r.payee || r.vendor || r.desc), amount: r2(amtOf(r)), date: d10(r.date), why: why }; }
  function note(r, first){ if (low(r.status) === 'pending' || low(first.status) === 'pending') return; extra.push(brief(r, 'the same pay as ' + srcOf(first))); }
  live.forEach(function(run){
    var day = payDay(run), er = runCost(run).employerTax;
    arr(run.lines).forEach(function(L, i){ var g = r2(L.gross); if (!(g > 0) || low(L.status) === 'denied') return; var k = keep[s(run.id) + '#' + i];
      out.push(row(k && k.row, 'PAYROLL_' + s(run.id) + '_' + s(L.empId || L.name) + '_WAGES', 'Payroll — Wages', s(L.name), 'Payroll ' + d10(run.from) + ' → ' + d10(run.to) + ' · gross wages', g, day)); });
    if (er > 0) { var t = keep[s(run.id) + '#-1']; out.push(row(t && t.row, 'PAYROLL_' + s(run.id) + '_ERTAX', 'Payroll — Employer Taxes', 'IRS / State', 'Employer payroll taxes for ' + d10(run.from) + ' → ' + d10(run.to), er, day)); }
  });
  function row(saved, id, cat, who, desc, amt, day){ var o = Object.assign({}, saved || { srcInvId: id, id: id + '_RUN', pid: '', type: 'expense' });   /* its own id: the cost rule takes a line whose id is its own source for a copy */
    o.srcInvId = id; o.category = cat; o.payee = who; o.vendor = who; if (!saved) o.desc = desc; o.amt = o.amount = amt; o.date = day; o.status = 'paid'; o.fromRun = true; return o; }
  function add(l){ return r2(l.reduce(function(t, x){ return t + x.amount; }, 0)); }
  return { rows: out, extra: extra, extraTotal: add(extra), off: off, offTotal: add(off), taxPaid: taxPaid, taxPaidTotal: add(taxPaid), partial: partial };
}
/* is this line (or, line -1, the employer taxes) of the run on the register already, whichever path wrote it */
function posted(register, run, line){ return arr(register).some(function(r){ var m = runRow(r, [run]); return !!m && m.line === line && r.deleted !== true; }); }
/* an expense that is only a copy of a run's register line or a payroll tax payment */
function isCopy(e){ return /^(EXPENSE_)?PAYROLL(_|:|TAX_|TAX:)/.test(srcOf(e)) || low(e && e.category) === 'payroll taxes paid'; }

/* ── the year's official figures ───────────────────────────────────────────────────────────────────────── */
/* From the official source, dated. What is not published is '' = "Needs info": the figure of the settings stays in use until an Admin
   enters the new one. An Admin's own entry (settings.byYear) always wins. */
var OFFICIAL = {
  2027: { ssRate: 0.062, ssWageBase: 192300, medRate: 0.0145, addlMedRate: 0.009, addlMedThreshold: 200000, futaRate: 0.006, futaWageBase: 7000, sutaRate: '', sutaWageBase: '', msRate: 0.0375, msSutaRate: '', msSutaBase: '' }
};
var SOURCE = { 2027: { looked: '2026-12-28',
  federal: 'IRS (irs.gov) Publication 15-T (2027), dated Dec 2, 2026', social: 'Social Security Administration (ssa.gov), 2027 contribution and benefit base; IRS Publication 15 (2027)',
  state: 'Tennessee: no tax on wages. Mississippi Department of Revenue, tax rates page: 3.75% over $10,000 for 2027 (its 2027 payroll tables were not out yet)',
  suta: 'Needs info: the state sends each company its own unemployment rate and wage base' } };
/* the settings a check of that pay date uses */
function setFor(set, payDate){
  var y = s(payDate).slice(0, 4), off = OFFICIAL[y]; set = set || {}; if (!off) return set;
  var mine = (set.byYear || {})[y] || {}, same = s(set.taxYear) === y, o = Object.assign({}, set, { taxYear: +y });
  Object.keys(off).forEach(function(k){
    var v = mine[k] != null && mine[k] !== '' ? n2(mine[k]) : off[k]; if (v === '') return;
    if (k === 'msRate') { var ms0 = (set.stateTax || {}).MS; if (ms0) { var r = Object.assign({}, ms0.rates); r[y] = v; o.stateTax = Object.assign({}, set.stateTax, { MS: Object.assign({}, ms0, { rates: r }) }); } return; }
    if (k === 'msSutaRate' || k === 'msSutaBase') { var su = Object.assign({}, (o.suta || {}).MS); su[k === 'msSutaRate' ? 'rate' : 'base'] = v; o.suta = Object.assign({}, o.suta, { MS: su }); return; }
    if (same && mine[k] == null && k !== 'ssWageBase' && set[k] != null && set[k] !== '') return;   /* an Admin who moved the settings to that year typed them */
    if (same && mine[k] == null && k === 'ssWageBase' && n2(set[k]) !== 184500) return;
    o[k] = v;
  });
  return o;
}

var API = { leavers: leavers, strangers: strangers, punches: punches, newer: newer, counts: counts, withoutPay: withoutPay, paidDays: paidDays, isMine: isMine, read: read, confirmed: confirmed, weekStart: weekStart, rateAsOf: rateAsOf, hours: hours, pay: pay, corrections: corrections, person: person,
  runCost: runCost, cost: cost, payDay: payDay, done: done, books: books, runRow: runRow, posted: posted, isCopy: isCopy, isTaxPayment: isTaxPayment, OFFICIAL: OFFICIAL, SOURCE: SOURCE, setFor: setFor, r2: r2, money: money, addDays: addDays, LONGEST: LONGEST };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (root) root._gcPayExactCore = API;
})(typeof window !== 'undefined' ? window : null);
