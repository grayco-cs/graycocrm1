/* ============================================================================
   GrayCo — two copies of one record: did a person change it, and what may a press bring along?   /samerec-core.js   (patch INVRULE, 12/24)
   One rule, in one place (the invoice Send reads it; the joining of two people's edits is to read the same):
     STAMPS          what the CRM puts on by itself: a difference only there is no change by a person
     MONEY           what was paid: never from somebody's screen, always from the saved record
     same(a, b)      nothing a person typed is different (names starting with "_" are the CRM's own)
     over(r, press)  the pressed copy laid whole over the saved one, the saved payments kept; lines and amounts are never mixed
     newerEdit(saved, was, mine)   the saved record has a person's change made after the time (was) this screen's copy had
   Pure: no screen, no network.
   ========================================================================== */
(function (root, make) { var o = make(); if (typeof module === 'object' && module.exports) module.exports = o; else root.GCSameRec = o; })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
var STAMPS = ['updatedAt', 'savedAt', 'sendPress', 'sentBy', 'sentDate', 'sendLog', 'status', 'autoSentAt'];
var MONEY = ['payments', 'onlinePays', 'paid', 'paidInFull', 'paidAt', 'paidDate', 'paidAmt', 'amtPaid', 'amountPaid', 'partialPaid', 'openBalance'];
function s(v){ return v == null ? '' : String(v).trim(); }
function ms(v){ var t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function val(o, k){ var y = o[k]; return y == null || y === '' || y === false || (Array.isArray(y) && !y.length) ? '' : JSON.stringify(y); }
function same(a, b){
  var k = {}; Object.keys(a || {}).concat(Object.keys(b || {})).forEach(function(x){ if (STAMPS.indexOf(x) < 0 && x.charAt(0) !== '_') k[x] = 1; });
  return Object.keys(k).every(function(x){ return val(a, x) === val(b, x); }) && (s(a.status).toLowerCase() === s(b.status).toLowerCase() || /^(draft|pending|pm_review|sent|)$/.test(s(b.status).toLowerCase()));
}
function over(r, rec){ var o = Object.assign({}, r || {}, rec); MONEY.forEach(function(k){ if (r && r[k] !== undefined) o[k] = r[k]; else delete o[k]; }); return o; }
function newerEdit(saved, was, mine){ return !!saved && ms(saved.updatedAt) > ms(was) && !same(mine, saved); }
return { STAMPS: STAMPS, MONEY: MONEY, same: same, over: over, newerEdit: newerEdit };
});
