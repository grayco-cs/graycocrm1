/* netlify/functions/_lib/paydate.js — patch OWNANS (owner 12/9): "if a payday falls on a weekend or holiday, pay on the last
   business day BEFORE it" (Fri Jan 1 2027 → Thu Dec 31 2026; Fri Dec 25 2026 → Thu Dec 24 2026). The approve / draft step is the
   business day before that pay date, so it moves a day earlier too (Thursday → Wednesday).
   Holidays = the bank (Federal Reserve) holidays, the days a direct deposit cannot land: New Year's Day, Martin Luther King Jr. Day,
   Washington's Birthday, Memorial Day, Juneteenth, Independence Day, Labor Day, Columbus Day, Veterans Day, Thanksgiving, Christmas.
   A holiday on a Sunday is kept the Monday after; one on a Saturday is not moved (banks are open that Friday).
   The CRM page has the same rules (index.html, patch OWNANS: window._gcPayDay); tools/tests/test_OWNANS.mjs checks the two agree.
   Pure, no I/O. Dates are 'YYYY-MM-DD'. */
'use strict';
function pad(n){ return (n < 10 ? '0' : '') + n; }
function mk(y, m, d){ const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate()); }
function parts(v){ const p = String(v || '').slice(0, 10).split('-'); return { y: +p[0], m: +p[1], d: +p[2] }; }
function dow(v){ const p = parts(v); return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(); }
function addDays(v, n){ const p = parts(v); return mk(p.y, p.m, p.d + n); }
function nthWd(y, m, wd, n){ const first = dow(mk(y, m, 1)); return mk(y, m, 1 + ((wd - first + 7) % 7) + 7 * (n - 1)); }
function lastWd(y, m, wd){ const L = new Date(Date.UTC(y, m, 0)).getUTCDate(), ld = dow(mk(y, m, L)); return mk(y, m, L - ((ld - wd + 7) % 7)); }
function sunToMon(v){ return dow(v) === 0 ? addDays(v, 1) : v; }
const CACHE = {};
function holidays(y){
  if (CACHE[y]) return CACHE[y];
  const h = {};
  h[sunToMon(mk(y, 1, 1))] = 'New Year’s Day';
  h[nthWd(y, 1, 1, 3)] = 'Martin Luther King Jr. Day';
  h[nthWd(y, 2, 1, 3)] = 'Washington’s Birthday';
  h[lastWd(y, 5, 1)] = 'Memorial Day';
  if (y >= 2022) h[sunToMon(mk(y, 6, 19))] = 'Juneteenth';
  h[sunToMon(mk(y, 7, 4))] = 'Independence Day';
  h[nthWd(y, 9, 1, 1)] = 'Labor Day';
  h[nthWd(y, 10, 1, 2)] = 'Columbus Day';
  h[sunToMon(mk(y, 11, 11))] = 'Veterans Day';
  h[nthWd(y, 11, 4, 4)] = 'Thanksgiving Day';
  h[sunToMon(mk(y, 12, 25))] = 'Christmas Day';
  CACHE[y] = h; return h;
}
function holidayName(v){ const p = parts(v); return (p.y ? holidays(p.y)[String(v).slice(0, 10)] : '') || ''; }
function isBizDay(v){ const w = dow(v); return w !== 0 && w !== 6 && !holidayName(v); }
/* the pay date for a scheduled payday: the day itself, or the last business day before it */
function adjust(v){ let d = String(v || '').slice(0, 10), n = 0; if (!/^\d{4}-\d\d-\d\d$/.test(d)) return d; while (!isBizDay(d) && n++ < 10) d = addDays(d, -1); return d; }
function prevBizDay(v){ let d = addDays(v, -1), n = 0; while (!isBizDay(d) && n++ < 10) d = addDays(d, -1); return d; }
/* the approve / draft day for a pay date: the business day before it */
function approveDay(pay){ return prevBizDay(adjust(pay)); }
/* why a payday moved ('' when it did not) */
function why(v){ const d = String(v || '').slice(0, 10), w = dow(d); return holidayName(d) || (w === 6 ? 'Saturday' : w === 0 ? 'Sunday' : ''); }
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function wdName(v){ return WD[dow(v)]; }
/* the scheduled (nominal) payday on or after a day, for a weekly payday on weekday payDow (5 = Friday) */
function nominalOnOrAfter(day, payDow){ payDow = payDow == null ? 5 : +payDow; return addDays(day, (payDow - dow(day) + 7) % 7); }
/* today's job, for a weekly payday: { payday, nominal, approve, moved, why, isApproveDay } — the run whose approve day is today
   (when there is one) — else the next pay date */
function forDay(day, payDow){
  let nom = nominalOnOrAfter(day, payDow);
  if (adjust(nom) < day) nom = addDays(nom, 7);   /* today is past this week's (moved) pay date */
  const pay = adjust(nom);
  return { payday: pay, nominal: nom, approve: prevBizDay(pay), moved: pay !== nom, why: pay !== nom ? why(nom) : '', isApproveDay: prevBizDay(pay) === day, isPayDay: pay === day };
}
module.exports = { holidays, holidayName, isBizDay, adjust, prevBizDay, approveDay, why, wdName, nominalOnOrAfter, forDay, addDays, dow };
