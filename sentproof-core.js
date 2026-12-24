/* ============================================================================
   GrayCo — was this customer invoice really sent?   /sentproof-core.js   (patch SENTPROOF, 12/24)
   One rule, in one place. A status "Sent" or a sent date alone is no proof: a clean-up pass of the page gave both to invoices nobody had sent, and the
   customer got the automatic "your invoice is ready" text. The proof is what the CRM writes when somebody does it:
     on the invoice: who marked it sent and the send log · sent from the phone · a person's approval · its e-mail went out · sent with Gmail ·
                     "they already had it" · made from a pay application that was sent ·
                     a person showed it to the customer (Data check)
     on ✅ Approvals: its card, approved by a person, and it went out
   A rule, a timer or a clean-up is not a person.
     proof(r, cards)  → { how, by, at } or null      the automatic texts (_lib/custtext3.js, custstale.js)
     unsent(r)        → a draft / pending / in review that nobody sent: it never becomes Sent or Overdue by itself      the page's two passes, the portal
     sentBy(r, name)  → the record as a person marks it sent
   Pure: no screen, no network.
   ========================================================================== */
(function (root, make) { var o = make(); if (typeof module === 'object' && module.exports) module.exports = o; else root.GCSentProof = o; })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function isPerson(v){ v = s(v); return !!v && !/^(auto|automatic|automation|system|server|crm|cron|robot|the crm|grayco|schedule|approved card)\b/i.test(v); }
/* may(name): optional, may this person send invoices? (the texts ask it: not an APM or a superintendent) */
function ofRecord(r, may){
  if (!r) return null; var person = function(v){ return isPerson(v) && (!may || may(s(v))); };
  var l = arr(r.sendLog).filter(function(x){ return person(x.by); }).pop(); if (l) return { how: 'marked sent', by: s(l.by), at: s(l.at) };
  if (person(r.sentBy)) return { how: 'marked sent', by: s(r.sentBy), at: s(r.sentAt || r.sentDate) };
  if (r._sentFromField === true && person(r._sentBy)) return { how: 'sent from the phone', by: s(r._sentBy), at: s(r.sentDate) };
  if (person(r._approvedBy) && s(r._approvedAt)) return { how: r._sentNow === true ? 'sent now' : 'approved', by: s(r._approvedBy), at: s(r._approvedAt) };
  if (r.apprNoSend && typeof r.apprNoSend === 'object' && person(r.apprNoSend.by)) return { how: 'approved without sending', by: s(r.apprNoSend.by), at: s(r.apprNoSend.at) };
  if (s(r.shownAt) && person(r.shownBy)) return { how: 'shown to the customer', by: s(r.shownBy), at: s(r.shownAt) };
  if (s(r.emailedAt)) return { how: 'its e-mail went out', by: '', at: s(r.emailedAt) };
  if (/^(gmail|already had it)$/i.test(s(r.sentHow))) return { how: s(r.sentHow), by: '', at: s(r.sentAt || r.sentDate) };
  if (s(r.source) === 'pay-app' && s(r.payAppId) && s(r.sentAt)) return { how: 'its pay application was sent', by: '', at: s(r.sentAt) };
  return null;
}
function ofCards(r, cards){
  var id = s(r && r.id), hit = null; if (!id) return null;
  arr(cards).forEach(function(x){
    if (hit || !(s(x.id) === 'appr_inv_' + id || (s((x.meta || {}).invoiceId) === id && /^(invoice|final_invoice)$/.test(low(x.kind)))) || !/^(sent|recorded)$/.test(low(x.status))) return;
    var a = arr(x.approvals).filter(function(y){ return y.auto !== true && low(y.role) !== 'auto' && (s(y.email) || isPerson(y.by)); }).pop(); if (a || (x.meta || {}).goesAlone === true) hit = { how: a ? 'approved on Approvals' : 'sent by the Feb 1 rule', by: a ? s(a.by || a.email) : '', at: s(x.sentAt || (a && a.at)) };
  });
  return hit;
}
function proof(r, cards, may){ return ofRecord(r, may) || ofCards(r, cards); }
/* from the old books, or money came in on it: not a draft nobody sent */
function known(r){
  return r.importedHistory === true || r.historyOnly === true || !!r.qbId || !!s(r.qbKey) || /quickbooks|^qb/i.test(s(r.source)) || r.paid === true || arr(r.payments).length > 0 || ['paidAmt', 'amtPaid', 'amountPaid', 'partialPaid'].some(function(k){ return parseFloat(r[k]) > 0; });
}
function unsent(r){
  if (!r || !/^(draft|pending|pm_review)$/.test(low(r.status)) || known(r)) return false;
  if (low(r.status) === 'draft' && !(s(r.sentDate) || s(r.sentOn) || s(r.dateSent) || s(r.sent))) return true;   /* a person put it back to draft: the older send does not count any more */
  return !ofRecord(r);
}
function sentBy(r, name, at){
  at = at || new Date().toISOString(); name = s(name) || 'Staff';
  return Object.assign({}, r, { sentBy: name, sendLog: arr(r && r.sendLog).concat([{ by: name, at: at }]).slice(-20) });
}
return { known: known, proof: proof, ofRecord: ofRecord, ofCards: ofCards, unsent: unsent, sentBy: sentBy };
});
