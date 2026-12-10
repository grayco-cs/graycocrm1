/* patch DOCEDIT2 (owner 12/9): "Estimates, invoices and change orders (and pay apps) — BLOCK editing their PDFs entirely, even when
   the PDF is already on the job". Their numbers live in the CRM's own editors, so a hand-edited copy of their PDF would say something
   the records do not. This file says which job papers those are; the CRM page (tools/docedit.js) carries the same core word for word
   (tools/tests/test_DOCEDIT.mjs checks that), and the server uses it so a hand-edited copy is never sent or shown even if one was
   saved some other way:
     · _lib/jobshare.js — an edited copy of such a paper is refused (e-mail / text / closeout package).
     · portal.js — an edited copy of such a paper is never shown, and it never takes its original off the portal.
   Detection, most certain first: the record's own ids (estimateId, invoiceId, coId, payAppId …), its kind / type / source / generator
   / category, then the file name (Estimate, Proposal, Invoice, Change Order, CO #, Pay App, G702 / G703) as the fallback. */
'use strict';
/* MONEYPAPER-CORE ▼ (the same text in tools/docedit.js) */
var MP_WORD = function(re){ return new RegExp('(^|[^a-z0-9])(' + re + ')(?=[^a-z0-9]|$)', 'i'); };
var MP_KINDS = [
  { k: 'payapp', label: 'pay app', ids: ['payAppId', 'payappId', 'drawId', 'g702Id'], kind: /^(pay[ _-]?apps?|pay[ _-]?application|draws?|g70[23]|aia)$/i, name: MP_WORD('pay[\\s_-]*app(lication)?s?|(aia[\\s_-]*)?g70[23]') },
  { k: 'co', label: 'change order', ids: ['coId', 'changeOrderId'], kind: /^(co|cos|change[ _-]?orders?)$/i, name: MP_WORD('change[\\s_-]*orders?|co[\\s_]*(#|no\\.?)?[\\s_-]*\\d+') },
  { k: 'inv', label: 'invoice', ids: ['invoiceId', 'invId'], kind: /^(inv|invs|invoices?|invoicepdf|invoice[ _-]?pdf|bill|billing)$/i, name: MP_WORD('invoices?|inv[\\s_]*(#|no\\.?)[\\s_-]*\\d+') },
  { k: 'est', label: 'estimate', ids: ['estimateId', 'estId', 'proposalId'], kind: /^(est|ests|estimates?|proposals?|estimate[ _-]?builder|est[ _-]?pdf|estin)$/i, name: MP_WORD('estimates?|proposals?') }
];
var MP_FIELDS = ['kind', 'docKind', 'type', 'docType', 'source', 'src', 'from', 'gen', 'generator', 'madeBy', 'madeFrom', 'cat', 'category', 'portalSection'];
var MP_NAMES = ['name', 'fileName', 'title', 'editOfName', 'originalName'];
/* a job paper (a projectDocs record, or a list item { k, id, t, d }) → { k: 'est'|'inv'|'co'|'payapp', label, id } or null */
function moneyPaper(x){
  if (!x || typeof x !== 'object') return null;
  var str = function(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); };
  var d = x.d && typeof x.d === 'object' ? x.d : x, i, j, m;
  if (x.d || x.k) { for (i = 0; i < MP_KINDS.length; i++) if (MP_KINDS[i].k === str(x.k)) return { k: MP_KINDS[i].k, label: MP_KINDS[i].label, id: str(x.id) }; }
  for (i = 0; i < MP_KINDS.length; i++) { m = MP_KINDS[i];
    for (j = 0; j < m.ids.length; j++) if (str(d[m.ids[j]])) return { k: m.k, label: m.label, id: str(d[m.ids[j]]) }; }
  for (i = 0; i < MP_KINDS.length; i++) { m = MP_KINDS[i];
    for (j = 0; j < MP_FIELDS.length; j++) if (m.kind.test(str(d[MP_FIELDS[j]]))) return { k: m.k, label: m.label, id: '' }; }
  var names = MP_NAMES.map(function(f){ return str(d[f]); }).concat([str(x.t), str(x.name)]).filter(Boolean).join(' | ');
  for (i = 0; i < MP_KINDS.length; i++) { m = MP_KINDS[i]; if (m.name.test(names)) return { k: m.k, label: m.label, id: '' }; }
  return null;
}
/* an edited copy (✏️ Edit before sending) of one of those papers — never valid; with the job's records, along the whole chain of edits */
function blockedEdit(d, list){
  var seen = {}, cur = d, L = Array.isArray(list) ? list : [];
  if (!d || typeof d !== 'object' || !String(d.editOf || '').trim()) return false;
  while (cur && typeof cur === 'object' && !seen[String(cur.id)]) { seen[String(cur.id)] = 1; if (moneyPaper(cur)) return true;
    var eo = String(cur.editOf || '').trim(); if (!eo) return false; cur = L.filter(function(x){ return x && 'doc:' + String(x.id) === eo; })[0]; }
  return false;
}
/* MONEYPAPER-CORE ▲ */
function why(d){ var m = moneyPaper(d); return m ? 'an edited copy of ' + (/^[aeiou]/.test(m.label) ? 'an ' : 'a ') + m.label + '\'s PDF is never sent — change it in the ' + m.label + ' itself' : ''; }
module.exports = { moneyPaper: moneyPaper, blockedEdit: blockedEdit, why: why };
