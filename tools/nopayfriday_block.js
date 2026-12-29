/* __GC_NOPAYFRIDAY__ — patch NOPAYFRIDAY (owner 12/18: "Remove that pay on Fridays").
   W-2 pay goes out every 2 weeks through ADP (patch PAYBIWEEKLY), so the old per-person "Always pay this Friday" choice on the
   Pay structures screen could never happen. It is gone:
     · the checkbox is off the Pay structures screen;
     · a staff member's commission pay date never reads the old setting (gc_always_this_friday is kept, never deleted — it is
       just not read for staff). Turned in by Wednesday counts for that Friday, and a W-2 person is paid on the payday (every
       2 weeks) on or after it — never on an off-week Friday. A 1099 contractor keeps the weekly Friday;
     · the 🔎 PM pay check reads a commission's stored date as the payday it lands on (old dates are not rewritten);
     · subs are not touched: their weekly Friday rule, their own "always this Friday" and their terms stay as they were.
   Admins (by role) see a one-time notice with the count of staff who had it on, until they tap "Got it".
   API: window._gcNoPayFri = { snap, forStaff, count, noticeText, noticeHtml, done } */
(function(W){
'use strict';
if (W.__GC_NOPAYFRIDAY__) return; W.__GC_NOPAYFRIDAY__ = true;
var NOTICE_KEY = 'gc_nopayfri_notice', OLD_KEY = 'gc_always_this_friday';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function lsGet(k){ try { return JSON.parse(W.localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function lsSet(k, v){ try { W.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function users(){ try { var u = W._crm && W._crm.users; return Array.isArray(u) ? u.filter(function(x){ return x && x.name; }) : []; } catch (e) { return []; } }
function staffUser(nm){ var k = low(nm); return k ? (users().filter(function(u){ return low(u.name) === k && !/\bsub|vendor|customer|client/i.test(s(u.role)); })[0] || null) : null; }
function is1099(p){ try { var C = W._gcPayReviewCore; return !!(C && p && C.is1099(p)); } catch (e) { return false; } }
function isAdmin(){ try { if (W.__GC_PAY && typeof W.__GC_PAY.isAdmin === 'function') return !!W.__GC_PAY.isAdmin(); } catch (e) {} try { return !!(W._gcPayrollIsAdmin && W._gcPayrollIsAdmin()); } catch (e2) { return false; } }
/* the payday (every 2 weeks) on or after a day; '' when the pay calendar is not loaded */
function paydayOn(d){ try { var p = W._gcPayPeriodFor ? W._gcPayPeriodFor(s(d).slice(0, 10)) : null; return p && p.payday ? s(p.payday).slice(0, 10) : ''; } catch (e) { return ''; } }
function dayName(d){ var x = new Date(s(d).slice(0, 10) + 'T12:00:00Z'); return isNaN(x) ? '' : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][x.getUTCDay()]; }
/* COMMPAYDAY (owner: "turn in by Wednesday paid next Friday if that falls on the same week and the following if it's the next week") */
function moved(res, pd){
  return Object.assign({}, res, { payDate: pd, weekFriday: res.payDate, biweekly: true,
    rule: 'Turned in ' + res.turnedIn + ' — ' + (res.madeCutoff ? 'made the Wednesday ' + res.cutoff + ' cut-off, so it\'s paid' : 'after the Wednesday cut-off, so it counts for the ' + res.cutoff + ' cut-off and is paid')
      + ' ' + dayName(pd) + ' ' + pd + ' — the next payday (W-2 pay goes out every 2 weeks).' });
}
/* a staff member's commission date (the weekly rule's Friday → the payday on or after it). No person = a sub's bill: unchanged. */
function snap(res, who){
  if (!res || !res.payDate || !s(who)) return res;
  var u = staffUser(who); if (u && is1099(u)) return res;   /* a 1099 contractor may be paid weekly */
  var pd = paydayOn(res.payDate);
  return pd ? moved(res, pd) : res;   /* COMMPAYDAY: the payday words also when that week's Friday is the payday */
}
/* the same for the Pay structures screen's "turned in today" sample (staff, every 2 weeks) */
function forStaff(res){ if (!res || !res.payDate) return res; var pd = paydayOn(res.payDate); return pd ? moved(res, pd) : res; }
/* how many staff had the old setting on (subs that share the stored list are not counted) */
function count(){
  var m = lsGet(OLD_KEY); if (!m || typeof m !== 'object') return 0;
  return Object.keys(m).filter(function(k){ return m[k] && staffUser(k); }).length;
}
function noticeText(n){ return '\u2018Pay this Friday\u2019 was removed \u2014 ' + n + ' PM' + (n === 1 ? ' is' : 's are') + ' now paid on the regular payday.'; }
/* the one-time notice: admins only (by role), shown until one taps "Got it" */
function noticeHtml(){
  if (!isAdmin()) return '';
  var o = lsGet(NOTICE_KEY); if (o && o.shown) return '';
  var n = count(); if (!(n > 0)) return '';
  return '<div data-nopayfri="' + n + '" style="background:#fffbeb;border:1px solid #fcd34d;color:#92400e;border-radius:10px;padding:10px 14px;font-size:12px;margin:0 0 12px;display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;">'
    + '<span>' + esc(noticeText(n)) + ' W-2 paydays are the 1st and the 15th.</span>'
    + '<button type="button" onclick="window._gcNoPayFri.done(this)" style="padding:5px 10px;border-radius:7px;border:1px solid #d1d5db;background:#fff;color:#111;font-size:12px;cursor:pointer;">Got it</button></div>';
}
function done(btn){
  lsSet(NOTICE_KEY, { shown: true, n: count(), at: new Date().toISOString() });
  try { var d = W.document; var all = d && d.querySelectorAll ? d.querySelectorAll('[data-nopayfri]') : []; for (var i = 0; i < all.length; i++) all[i].remove(); } catch (e) {}
  try { var b = btn && btn.closest && btn.closest('[data-nopayfri]'); if (b) b.remove(); } catch (e2) {}
}
W._gcNoPayFri = { snap: snap, forStaff: forStaff, paydayOn: paydayOn, count: count, noticeText: noticeText, noticeHtml: noticeHtml, done: done };
})(window);
