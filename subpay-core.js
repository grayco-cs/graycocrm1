/* ============================================================================
   GrayCo — THE SUB PAY RULE (owner 12/28)      netlify/functions/_lib/subpay.js  =  /subpay-core.js (word for word)
   The one place that says which Friday a sub's bill is paid. The CRM page, the sub portal, the bid site and the mail reader all ask here.

   In by Wednesday of a payroll week and approved by your project manager by Thursday: paid that Friday. Otherwise: the next payroll Friday.

   · Payroll Fridays are the ones of the payroll calendar itself (payreview.js sched / periodAt with the SAVED payroll settings, moved off
     weekends and bank holidays by paydate.js) — there is no second calendar here.
   · Two days decide: the day the bill came in (cut-off: the Wednesday before that payday, 11:59 PM Central) and the day it was approved
     (the day before the payday, 11:59 PM Central; when a holiday moves the payday, the business day before the moved payday).
   · A bill nobody approved yet stands on the first Friday it can still make; when that Thursday passes it moves to the next payroll Friday.
   · No payroll calendar read yet = no date is given (''), never a guess.
   Pure: no I/O, no clock of its own. Days are 'YYYY-MM-DD' (Central).
   ============================================================================ */
(function(root, make){
  if (typeof module !== 'undefined' && module.exports) module.exports = make(function(){ return require('./payreview.js'); }, function(){ return require('./paydate.js'); });
  else root._gcSubPayCore = make(function(){ return root._gcPayReviewCore; }, function(){ return root._gcPayDay; });
})(typeof window !== 'undefined' ? window : this, function(PR, PD){
'use strict';
var SENTENCE = 'In by Wednesday of a payroll week and approved by your project manager by Thursday: paid that Friday. Otherwise: the next payroll Friday.';
var DN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function s(v){ return v == null ? '' : String(v).trim(); }
function d10(v){ var m = /^\d{4}-\d\d-\d\d/.exec(s(v)); return m ? m[0] : ''; }
function add(d, n){ var x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function dow(d){ return new Date(d + 'T12:00:00Z').getUTCDay(); }
function gap(a, b){ return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }
function nice(d){ d = d10(d); return d ? DN[dow(d)] + ' ' + MN[+d.slice(5, 7) - 1] + ' ' + (+d.slice(8)) : ''; }   /* "Friday Jan 8" */
/* the calendar: the saved payroll settings + the sub cut-off day (Wednesday unless the check run settings say another day). Settings not read → null */
function cal(paySettings, crs){
  if (!paySettings || typeof paySettings !== 'object' || Array.isArray(paySettings) || !PR() || !PD()) return null;
  var c = crs && crs.cutoffDay != null && crs.cutoffDay !== '' ? parseInt(crs.cutoffDay, 10) : 3;
  return { sc: PR().sched(paySettings), cutoffDay: c >= 0 && c <= 6 ? c : 3 };
}
/* payroll week k: its payday and the two cut-offs */
function week(C, k){
  var p = PR().periodAt(C.sc, k, PD().adjust), nom = p.nominal, moved = p.payday !== nom, wd = dow(nom);
  var cut = add(nom, -(((wd - C.cutoffDay) % 7 + 7) % 7 || 7)), appr = moved ? PD().prevBizDay(p.payday) : add(nom, -1), w = dow(appr);
  if (!moved && (w === 0 || w === 6)) appr = PD().prevBizDay(nom);
  return { k: k, payDate: p.payday, nominal: nom, moved: moved, cutoff: cut, approveBy: appr, from: p.start, to: p.end };
}
/* the first payroll week whose cut-off is on or after a day */
function weekOf(C, day){
  var k = Math.floor(gap(C.sc.anchor, day) / 14) - 2, w = week(C, k), n = 0;
  while (w.cutoff < day && n++ < 8) w = week(C, ++k);
  return w;
}
/* where(calendar, { recv, approved, isApproved, today }) → the payday of one bill
     recv        the day it came in (needed)
     isApproved  true = it is approved; approved = the day of that approval ('' when it is not known: then only the day it came in counts)
     today       for a bill that waits: the Friday it can still make
   → { payDate, nominal, moved, cutoff, approveBy, inTime, waits, late, rule } — payDate '' when there is no calendar or no day */
function where(C, o){
  o = o || {}; var recv = d10(o.recv), none = { payDate: '', nominal: '', moved: false, cutoff: '', approveBy: '', inTime: false, waits: false, late: false, rule: '' };
  if (!C || !recv) return none;
  var first = weekOf(C, recv), w = first, by = o.isApproved === true ? d10(o.approved) : d10(o.today), n = 0;
  if (by) while (w.approveBy < by && n++ < 400) w = week(C, w.k + 1);
  var waits = o.isApproved === false, late = w.k !== first.k, hol = w.moved ? ' (' + nice(w.nominal) + ' is a bank holiday)' : '';
  return { payDate: w.payDate, nominal: w.nominal, moved: w.moved, cutoff: w.cutoff, approveBy: w.approveBy, first: first.payDate, inTime: recv <= first.cutoff && gap(recv, first.cutoff) < 7, waits: waits, late: late,
    rule: waits ? 'needs the PM\'s approval by ' + nice(w.approveBy) + ' to be paid ' + nice(w.payDate) + hol
      : late ? 'approved after ' + nice(first.approveBy) + ': paid the next one, ' + nice(w.payDate) + hol
      : 'in by ' + nice(w.cutoff) + ': paid ' + nice(w.payDate) + hol };
}
/* the paydays around a day, soonest first (the check run's list) */
function paydays(C, day, back, fwd){
  if (!C || !d10(day)) return []; var out = [], w = weekOf(C, d10(day)), k; while (week(C, w.k - 1).payDate >= d10(day)) w = week(C, w.k - 1); while (w.payDate < d10(day)) w = week(C, w.k + 1);
  for (k = w.k - (back || 0); k <= w.k + (fwd == null ? 2 : fwd); k++) out.push(week(C, k)); return out;
}
/* the payroll week whose approval day is today (else null) — the PM's one notice */
function approveDay(C, day){ var l = paydays(C, day, 0, 1); for (var i = 0; i < l.length; i++) if (l[i].approveBy === d10(day)) return l[i]; return null; }
/* the few calendar fields an office computer leaves for people who may not open the payroll settings (no pay figures) */
function calOf(set){ set = set || {}; var o = {}; ['payAnchorStart', 'weekStartDay', 'payLagDays', 'hoursCutoffDay'].forEach(function(k){ if (set[k] != null && set[k] !== '') o[k] = set[k]; }); return o; }
return { SENTENCE: SENTENCE, cal: cal, calOf: calOf, week: week, weekOf: weekOf, where: where, paydays: paydays, approveDay: approveDay, nice: nice, d10: d10, addDays: add, dow: dow };
});
