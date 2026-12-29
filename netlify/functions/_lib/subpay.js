/* ============================================================================
   GrayCo — THE SUB PAY RULE (owner 12/28)      netlify/functions/_lib/subpay.js  =  /subpay-core.js (word for word)
   The one place that says which payday a sub's bill is paid. The CRM page, the sub portal, the bid site and the mail reader all ask here.

   patch PAYREL (owner 12/28): the paydays are the 1st and the 15th (the business day before a weekend or a bank holiday). In by the Wednesday before the
   payday and approved by the project manager by Thursday 2 PM Central (the time everything goes to ADP is 4 PM): paid that payday. When the payday is a
   Thursday, both by that Wednesday, 2 PM. Otherwise the next payday. The days and hours come from paydays.js (/paydays-core.js); nothing is counted here.
   · Two moments decide: when the bill came in and when it was approved. Give the time, not only the day: 2 PM decides on the last day.
   · A bill nobody approved yet stands on the first payday it can still make, then moves to the next one.
   · Payroll settings not read yet = no date is given (''), never a guess.
   Pure: no I/O, no clock of its own. Days are 'YYYY-MM-DD' (Central); a moment is an ISO time or milliseconds.
   ============================================================================ */
(function(root, make){
  if (typeof module !== 'undefined' && module.exports) module.exports = make(function(){ return require('./paydays.js'); });
  else root._gcSubPayCore = make(function(){ return root._gcPayDaysCore; });
})(typeof window !== 'undefined' ? window : this, function(PD){
'use strict';
var SENTENCE = PD() ? PD().SUB_SENTENCE : '';
var DN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function s(v){ return v == null ? '' : String(v).trim(); }
function d10(v){ var m = /^\d{4}-\d\d-\d\d/.exec(s(v)); return m ? m[0] : ''; }
function add(d, n){ var x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function dow(d){ return new Date(d + 'T12:00:00Z').getUTCDay(); }
function nice(d){ d = d10(d); return d ? DN[dow(d)] + ' ' + MN[+d.slice(5, 7) - 1] + ' ' + (+d.slice(8)) : ''; }   /* "Friday Jan 8" */
/* the calendar. Payroll settings not read → null (a page that has nothing yet gives no date) */
function cal(paySettings){ return !paySettings || typeof paySettings !== 'object' || Array.isArray(paySettings) || !PD() ? null : { v: 2 }; }
/* payday k: its date and the two cut-offs, with their hours */
function week(C, k){ return PD().subWeek(k); }
/* the first payday whose cut-off is on or after a day */
function weekOf(C, day){ var p = PD().subPayday({ recv: d10(day) }).payDate, w = PD().subWeek(0), n = 0; while (w.payDate < p && n++ < 2000) w = PD().subWeek(w.k + 1); while (w.payDate > p && n++ < 4000) w = PD().subWeek(w.k - 1); return w; }
/* where(calendar, { recv, approved, isApproved, now or today }) → the payday of one bill
     → { payDate, nominal, moved, cutoff, approveBy, inTime, waits, late, rule } — payDate '' when there is no calendar or no day */
function where(C, o){ return PD() ? PD().subPayday(C ? o : {}) : { payDate: '', nominal: '', moved: false, cutoff: '', approveBy: '', inTime: false, waits: false, late: false, rule: '' }; }
/* the moment that goes with a day: a time stamp of that same day when there is one, else the day alone */
function moment(day){ var d = s(day); for (var i = 1; i < arguments.length; i++) { var m = arguments[i]; if (m && (typeof m === 'number' || /T\d\d:/.test(s(m))) && (!d || PD().dayOf(m) === PD().dayOf(day))) return m; } return day || ''; }
/* the paydays around a day, soonest first (the check run's list) */
function paydays(C, day, back, fwd){
  day = d10(day); if (!C || !day) return []; var out = [], w = weekOf(C, day), k; while (PD().subWeek(w.k - 1).payDate >= day) w = PD().subWeek(w.k - 1); while (w.payDate < day) w = PD().subWeek(w.k + 1);
  for (k = w.k - (back || 0); k <= w.k + (fwd == null ? 2 : fwd); k++) out.push(PD().subWeek(k)); return out;
}
/* the payday whose last approval day is today (else null): the PM's one notice */
function approveDay(C, day){ return C ? PD().subNotice(d10(day)) : null; }
/* the few calendar fields an office computer leaves for people who may not open the payroll settings (no pay figures) */
function calOf(set){ set = set || {}; var o = {}; ['payAnchorStart', 'weekStartDay', 'payLagDays', 'hoursCutoffDay', 'payPaidThrough'].forEach(function(k){ if (set[k] != null && set[k] !== '') o[k] = set[k]; }); return o; }
return { moment: moment, SENTENCE: SENTENCE, cal: cal, calOf: calOf, week: week, weekOf: weekOf, where: where, paydays: paydays, approveDay: approveDay, nice: nice, d10: d10, addDays: add, dow: dow };
});
