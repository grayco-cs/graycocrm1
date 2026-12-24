/* __GC_PATCH_DAYHERE__ — today's date on the clock in Memphis (America/Chicago), one function for the whole CRM.
   new Date().toISOString().slice(0, 10) is the day in London: after 6 PM here (7 PM in summer) it is tomorrow, and on the last day of a
   month or a year it is the next one.
     _gcDay()                  today, "2026-12-31"
     _gcDay(30)                30 days from today
     _gcDay(30, '2026-02-20')  30 days after that day (whole days on the calendar: daylight saving never moves it)
     _gcDay(0, stamp)          the day here of a Date, a number or a time stamp; a plain day stays that day; '' when it is no date */
(function(W){
if (W._gcDay) return;
var F = null; try { F = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }); } catch (e) {}
function p2(n){ return ('0' + n).slice(-2); }
W._gcDay = function(add, from){
  var m, d, k = { month: 0, day: 0, year: 0 }, t = from == null ? '' : String(from).trim();
  if (from != null && !t) return '';
  if (typeof from === 'string' && (m = /^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00(?::00(?:\.0+)?)?Z?$)/.exec(t))) k = { year: +m[1], month: +m[2], day: +m[3] };
  else { d = from == null ? new Date() : new Date(from); if (isNaN(d)) return ''; if (F && !(typeof from === 'string' && !/\d:\d\d/.test(t))) F.formatToParts(d).forEach(function(x){ if (x.type in k) k[x.type] = +x.value; }); else k = { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }; }
  d = new Date(Date.UTC(k.year, k.month - 1, k.day + (+add || 0))); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());
};
})(typeof window !== 'undefined' ? window : globalThis);
