/* netlify/functions/_lib/memday.js — the day in Memphis (America/Chicago). A server clock runs on UTC, where the next day starts at 6 PM Central
   (7 PM in summer): new Date().toISOString().slice(0, 10) is tomorrow for a whole evening. Same idea as window._gcDay in the CRM page. No I/O.
     day()            today
     day(30)          30 calendar days from today (whole days, so a clock change never loses one)
     day(0, stamp)    the Memphis day of a time stamp or a number of ms; a plain "2026-12-31" stays that day; nothing or nonsense gives '' */
'use strict';
const F = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' });
function of(ms){ const o = {}; F.formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = p.value; }); return o.year + '-' + o.month + '-' + o.day; }
function plus(d, n){ return new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
function day(add, from){
  let d;
  if (from === undefined) d = of(new Date().getTime());
  else if (typeof from === 'number') { if (!isFinite(from)) return ''; d = of(from); }
  else {
    const t = from instanceof Date ? (isNaN(from) ? '' : from.toISOString()) : String(from == null ? '' : from).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(t) || /^\d{4}-\d{2}-\d{2}T00:00:00(\.000)?Z$/.test(t)) d = t.slice(0, 10);
    else { const m = Date.parse(t); if (!t || !isFinite(m)) return ''; d = of(m); }
  }
  return add ? plus(d, Number(add) || 0) : d;
}
module.exports = { day };
