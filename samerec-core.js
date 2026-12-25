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
var STAMPS = ['updatedAt', 'savedAt', 'sendPress', 'sentBy', 'sentDate', 'sendLog', 'status', 'autoSentAt', 'sendFailed', 'sendWaits'];
var MONEY = ['payments', 'onlinePays', 'paid', 'paidInFull', 'paidAt', 'paidDate', 'paidAmt', 'amtPaid', 'amountPaid', 'partialPaid', 'openBalance'];
function s(v){ return v == null ? '' : String(v).trim(); }
function ms(v){ var t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function val(o, k){ var y = o[k]; return y == null || y === '' || y === false || (Array.isArray(y) && !y.length) ? '' : JSON.stringify(y); }
/* patch OWNSAVE: a customer invoice without a due date gets one at its first save (30 days after its date, "Net 30"; index.html, the due-date stamp), and the
   screen it was made on keeps the bare copy: read both filled in, so his own save is not somebody else's change */
function filled(r){
  if (!r || r.type !== 'client') return r;
  var due = s(r.due) || s(r.dueDate), d = /^\d{4}-\d{2}-\d{2}/.exec(s(r.sentDate || r.sent || r.date || r.created || r.invoiceDate));
  if (!due && d) { d = new Date(d[0] + 'T12:00:00Z'); if (isFinite(d.getTime())) { d.setUTCDate(d.getUTCDate() + 30); due = d.toISOString().slice(0, 10); } }
  return Object.assign({}, r, { due: s(r.due) || due, dueDate: s(r.dueDate) || due, terms: s(r.terms) || 'Net 30', created: s(r.created) || s(r.date) });
}
function same(a, b){
  a = filled(a); b = filled(b);
  var k = {}; Object.keys(a || {}).concat(Object.keys(b || {})).forEach(function(x){ if (STAMPS.indexOf(x) < 0 && x.charAt(0) !== '_') k[x] = 1; });
  if (a && b && (s(a.sendFailed) || s(b.sendFailed) || s(a.sendWaits) || s(b.sendWaits)) && !a.dueTyped && !b.dueTyped) { delete k.due; delete k.dueDate; }   /* patch SENTFAIL: a Send that did not go had counted a due date, and its late save can put that date on the cloud's copy after this screen took it back; that is no person's change (one a person typed carries dueTyped) */
  return Object.keys(k).every(function(x){ return val(a, x) === val(b, x); }) && (s(a.status).toLowerCase() === s(b.status).toLowerCase() || /^(draft|pending|pm_review|sent|)$/.test(s(b.status).toLowerCase()));
}
function over(r, rec){ var o = Object.assign({}, r || {}, rec); MONEY.forEach(function(k){ if (r && r[k] !== undefined) o[k] = r[k]; else delete o[k]; }); return o; }
function newerEdit(saved, was, mine){ return !!saved && ms(saved.updatedAt) > ms(was) && !same(mine, saved); }
return { STAMPS: STAMPS, MONEY: MONEY, same: same, over: over, newerEdit: newerEdit };
});
