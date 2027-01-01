/* netlify/functions/_lib/mktmeet-core.js — patch MKTMEET: when the marketing meeting is (one rule for the server and the CRM page:
   tools/patch_MKTMEET.py puts this file into index.html word for word).
   Owner 12/28: on the 1st and the 15th of every month; on a weekend or a holiday it is the next work day; January 1, 2027 is left out
   (that meeting was held on December 28, 2026). Nothing is saved for a meeting: every date is worked out from the rule. Only what an Admin
   changed is kept: the general time (from a day on), a holiday the company works, one meeting moved or cancelled.
   A meeting's key is its normal day ('2027-02-15'), so it stays the same meeting wherever it is moved. All dates are plain days, all
   times are Central. */
(function(root){
'use strict';
var FIRST = '2027-01-15', HELD = '2026-12-28', LAST_YEAR = 2100, TITLE = 'Marketing meeting', PRE = 'MKTMEET_';
var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var HOL = function(){ return {}; }, HC = {};
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function p2(n){ return (n < 10 ? '0' : '') + n; }
function isYmd(d){ var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s(d)); if (!m) return false; var x = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return x.getUTCMonth() === +m[2] - 1 && x.getUTCDate() === +m[3]; }
function isTime(t){ return /^([01]\d|2[0-3]):[0-5]\d$/.test(s(t)); }
function utc(d){ return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)); }
function addDays(d, n){ return new Date(utc(d) + n * 864e5).toISOString().slice(0, 10); }
function dow(d){ return new Date(utc(d)).getUTCDay(); }
/* the CRM's own holiday list (the tax calendar: U.S. federal, observed days). The D.C. day is only a tax day. */
function use(fn){ HOL = fn; HC = {}; }
function nice(n){ return /Washington/.test(n) ? 'Presidents’ Day' : n; }
function slug(n){ return n.toLowerCase().replace(/[’'.]/g, '').replace(/[^a-z]+/g, '-').replace(/^-|-$/g, ''); }
function hol(y){
  if (HC[y]) return HC[y];
  var h = HOL(y) || {}, o = {}; Object.keys(h).forEach(function(d){ if (!/emancipation/i.test(h[d])) o[d] = nice(h[d]); });
  return HC[y] = o;
}
function holiday(d){ return hol(+d.slice(0, 4))[d] || ''; }
function holidayList(y){ var h = hol(y), seen = {}; return Object.keys(h).sort().filter(function(d){ if (seen[h[d]]) return false; seen[h[d]] = 1; return true; }).map(function(d){ return { id: slug(h[d]), name: h[d], date: d }; }); }

/* what an Admin changed, in a clean shape */
function norm(v){
  v = v && typeof v === 'object' ? v : {};
  var rules = arr(v.rules).filter(function(r){ return r && isTime(r.time); }).map(function(r){ var m = Math.round(+r.mins); return { from: isYmd(r.from) ? r.from : '', time: r.time, mins: m >= 15 && m <= 480 ? m : 60, work: arr(r.work).map(s).filter(Boolean) }; });
  if (!rules.length || rules.every(function(r){ return r.from; })) rules.unshift({ from: '', time: '09:00', mins: 60, work: [] });
  rules.sort(function(a, b){ return a.from < b.from ? -1 : a.from > b.from ? 1 : 0; });
  var moves = {}, m = v.moves && typeof v.moves === 'object' ? v.moves : {};
  Object.keys(m).forEach(function(k){ var x = m[k]; if (!isKey(k) || !x) return; if (x.cancelled === true) moves[k] = { cancelled: true }; else if (isYmd(x.date) && isTime(x.time)) moves[k] = { date: x.date, time: x.time, mins: +x.mins >= 15 && +x.mins <= 480 ? Math.round(+x.mins) : 60 }; });
  return { rules: rules, moves: moves, people: arr(v.people).map(function(e){ return s(e).toLowerCase(); }).filter(Boolean) };
}
function isKey(k){ return isYmd(k) && /-(01|15)$/.test(k) && k >= FIRST && +k.slice(0, 4) <= LAST_YEAR; }
function shift(key, work){
  var d = key, n = 0, why = [];
  while (n++ < 12) { var w = dow(d), h = holiday(d); if (w === 0 || w === 6) { if (!why.length) why.push(DAYS[w]); } else if (h && work.indexOf(slug(h)) < 0) why.push(h); else break; d = addDays(d, 1); }
  return { date: d, why: why };
}
/* one meeting. A new general time counts from its day on: meetings before that day keep the time they had. */
function item(cfg, key){
  if (!isKey(key)) return null;
  var c = cfg && cfg.__n ? cfg : clean(cfg), i, r, x;
  for (i = c.rules.length - 1; i >= 0; i--) { r = c.rules[i]; x = shift(key, r.work); if (!r.from || x.date >= r.from) break; }
  var o = { id: PRE + key, key: key, date: x.date, time: r.time, mins: r.mins, why: '', moved: false, cancelled: false }, mv = c.moves[key];
  if (x.date !== key) o.why = MONTHS[+key.slice(5, 7) - 1] + ' ' + (+key.slice(8)) + ' is ' + (x.why[0].slice(-3) === 'day' && DAYS.indexOf(x.why[0]) >= 0 ? 'a ' : '') + x.why[0] + (x.why[1] ? ' and ' + DAYS[dow(addDays(x.date, -1))] + ' is ' + x.why[1] : '') + ', so it is the next work day.';
  if (mv && mv.cancelled) o.cancelled = true;
  else if (mv) { o.why = 'Moved by an Admin from ' + long(o.date) + ' at ' + clock(o.time) + '.'; o.date = mv.date; o.time = mv.time; o.mins = mv.mins; o.moved = true; }
  return o;
}
function clean(cfg){ var c = norm(cfg); c.__n = true; return c; }
/* every meeting from one day to another, in order; all = also the cancelled ones */
function list(cfg, from, to, all){
  var c = clean(cfg), keys = {}, out = [];
  if (!isYmd(from) || !isYmd(to) || to < FIRST && !Object.keys(c.moves).length) return out;
  var y = Math.max(2027, +from.slice(0, 4)), m = y > +from.slice(0, 4) ? 1 : +from.slice(5, 7) - 1; if (m < 1) { m = 12; y--; }
  for (; y <= LAST_YEAR; m++) { if (m > 12) { m = 1; y++; } var a = y + '-' + p2(m) + '-01'; if (a > to) break; keys[a] = 1; keys[a.slice(0, 8) + '15'] = 1; }
  Object.keys(c.moves).forEach(function(k){ keys[k] = 1; });
  Object.keys(keys).forEach(function(k){ var x = item(c, k); if (x && x.date >= from && x.date <= to && (all || !x.cancelled)) out.push(x); });
  return out.sort(function(a, b){ return a.date + a.time < b.date + b.time ? -1 : a.date + a.time > b.date + b.time ? 1 : 0; });
}
/* Central time */
var FMT = null;
function central(ms){
  if (!FMT) FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  var o = {}; FMT.formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = p.value; });
  return { ymd: o.year + '-' + o.month + '-' + o.day, hm: o.hour + ':' + o.minute };
}
function msOf(d, t){ var want = d + ' ' + t, b = utc(d) + (+t.slice(0, 2) * 60 + +t.slice(3)) * 6e4, h; for (h = 5; h <= 6; h++) { var c = central(b + h * 36e5); if (c.ymd + ' ' + c.hm === want) return b + h * 36e5; } return b + 6 * 36e5; }
function startMs(x){ return msOf(x.date, x.time); }
/* the meeting before this one that was held (the first one: the meeting of December 28) */
function before(cfg, x){ var l = list(cfg, '2027-01-01', x.date).filter(function(y){ return y.key !== x.key && y.date + y.time < x.date + x.time; }); return l.length ? l[l.length - 1] : { id: '', key: '', date: HELD, time: '13:00', mins: 60 }; }
function next(cfg, ms){ var t = central(ms).ymd; return list(cfg, t, addDays(t, 200)).filter(function(x){ return startMs(x) + x.mins * 6e4 > ms; })[0] || null; }
/* words */
function clock(t){ var h = +t.slice(0, 2); return (h % 12 || 12) + ':' + t.slice(3) + ' ' + (h < 12 ? 'AM' : 'PM'); }
function endTime(x){ var m = Math.min(1439, +x.time.slice(0, 2) * 60 + +x.time.slice(3) + x.mins); return p2(Math.floor(m / 60)) + ':' + p2(m % 60); }
function long(d, yr){ return DAYS[dow(d)] + ', ' + MONTHS[+d.slice(5, 7) - 1] + ' ' + (+d.slice(8)) + (yr ? ', ' + d.slice(0, 4) : ''); }

/* who: by role only. 'admin' and 'mkt' always have it, 'ok' can be ticked by an Admin, '' never (field, PMs, estimators, sales, outside people) */
function gone(u){ return !u || u.active === false || s(u.active).toLowerCase() === 'false' || !!(u.departed || u.terminated || u.offboarded || u.deactivated || u.deleted || u.archived || u.tombstoned || u.disabled === true) || /^(inactive|deactivated|disabled|offboarded|terminated)$/i.test(s(u.status)); }
function seat(role){
  var r = s(role).toLowerCase(); if (!r) return '';
  if (/^(admin|administrator|owner)(\b|$)/.test(r)) return /assist|coordinat|secretar|clerk|\brep\b/.test(r) ? 'ok' : 'admin';   /* an "Admin Assistant" is the office, not an Admin */
  if (r === 'marketing manager') return 'mkt';
  return /paint|roofer|plumb|electric|hvac|drywall|framer|apprentice|worker|mechanic|super|foreman|field|crew|labor|tech|driver|clean|project|\ba?pm\b|assistant|estimat|sub|customer|vendor|supplier|sales|canvass|carpent|helper|install|mitig|insur|adjust/.test(r) ? '' : 'ok';
}
function isIn(cfg, u, role){ if (gone(u)) return false; var k = seat(role === undefined ? u.role : role); return k === 'admin' || k === 'mkt' || k === 'ok' && norm(cfg).people.indexOf(s(u.email).toLowerCase()) >= 0; }

var API = { FIRST: FIRST, HELD: HELD, TITLE: TITLE, PRE: PRE, use: use, norm: norm, isKey: isKey, isYmd: isYmd, isTime: isTime, addDays: addDays, dow: dow, holiday: holiday, holidayList: holidayList, item: item, list: list, central: central, msOf: msOf, startMs: startMs,
  before: before, next: next, clock: clock, endTime: endTime, long: long, seat: seat, gone: gone, isIn: isIn, MONTHS: MONTHS };
if (typeof module === 'object' && module.exports) module.exports = API; else root._gcMktMeetCore = API;
})(typeof window !== 'undefined' ? window : this);
