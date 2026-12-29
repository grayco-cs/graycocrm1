/* netlify/functions/_lib/startday.js — THE day messages to customers start by themselves (patch START8, owner 12/28: "lets move the jan 4 date to jan 8").
   One place: data-entry mode ends (pause.js), the go-live (golive.js), who counts as a new customer (newcust.js), the reminders, the design price To-Do and
   every sentence that names the day read it from here. To move it: change DAY, then the sentences of the pages (tools/patch_START8.py shows them). */
'use strict';
const DAY = '2027-01-08', HOUR = '09:00';                  /* Friday, 9:00 AM America/Chicago (CST, UTC-6) */
const at = hm => Date.parse(DAY + 'T' + hm + ':00-06:00'), say = o => new Date(at('12:00')).toLocaleDateString('en-US', Object.assign({ timeZone: 'America/Chicago' }, o));
module.exports = { DAY, HOUR, START: at(HOUR), MIDNIGHT: at('00:00'),
  SHORT: say({ month: 'short', day: 'numeric' }),          /* Jan 8 */
  LABEL: say({ month: 'long', day: 'numeric' }),           /* January 8 */
  FULL: say({ month: 'long', day: 'numeric', year: 'numeric' }), NUM: say({}) };   /* January 8, 2027 · 1/8/2027 */
