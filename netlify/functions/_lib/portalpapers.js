/* netlify/functions/_lib/portalpapers.js — patch PORTALREVIEW (owner 12/13, Review 4 decision 3): which portal papers show BY THEMSELVES.

   "Papers MADE BY THE CRM show by themselves; files people UPLOAD need PM approval (Approvals card)."
     · made by the CRM (no approval card, shown as soon as the portal's other rules allow it):
         – a proposal / estimate built in the CRM's estimate builder once its send was approved (status sent / signed / approved /
           accepted / won / contract) — never a Google Doc, an uploaded PDF / Word estimate or a draft that was never sent;
         – a paper the CRM generated and filed on the job: source 'generated' (the CRM's paper makers), 'estimate-sent' (the PDF of an
           estimate exactly as it was sent), 'portal-signature' (the copy the customer signed), 'sched-doc' (the schedule), or one
           tagged sentPdf / genKind by the CRM;
       invoices, change orders and papers the customer must sign, and the schedule were never held back (portal.js PORTALGATE) and
       stay that way.
     · everything else on the gate (a file someone uploaded and ticked for the customer, a Google Doc, a link) waits for the PM on
       ✅ Approvals (portal.js gateQueue — the ⚡ switch portal_gate_queue is ON by default now).
   A person's ✕ (rejected / record-only) on ✅ Approvals always wins, history / record-only records never go up, and every other portal
   rule (internal / sub / payroll papers never, prices only on customer papers that already carry them, hidden papers) runs BEFORE this
   (portal.js docShown / proposalShown), so nothing new is exposed here — this only decides "wait for the PM" vs "show". */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
const CRM_DOC_SOURCES = { generated: 1, 'estimate-sent': 1, 'portal-signature': 1, 'sched-doc': 1 };
const UPLOAD_EST_SOURCES = /^(pdf|estimate-upload|upload|gdoc|gdocs|google|estin|estin-source|zip-import|email|xactimate|esx)$/;
const SENT_RE = /sent|sign|approv|accept|won|contract/;
function recOff(rec){ return !rec || rec.deleted === true || rec.portalShare === false || rec.portalHide === true || rec.internal === true || rec.portalNever === true || rec.hideFromCustomer === true ||
  rec.importedHistory === true || rec.noSend === true || rec.historyOnly === true || rec.recordOnly === true; }
/* key: the gate key ('e:<estimate id>' | 'd:<doc id>' | 'l:…' | 'g:…'); rec: the estimate / document */
/* patch OFFERDRAFT: "Signed, deposit pending", "Sent, awaiting signature", "sent for signature": the first word says it went out */
function saidYes(st){ st = low(st); return /^(sent|signed|approved|accepted)\s*([,;:(\u2013-]|for (the )?(customer'?s? )?sign|to (the )?(customer|client|owner)\b|pending (?!approval|review|pm|sign))|^approval received/.test(st) && !/\bnot\b|declin|reject|draft|void/.test(st) && !/\b(pending|waiting|awaiting|needs?|for)\b.{0,20}\b(owner|pm|office|admin|review|approval)\b/.test(st.replace(/^approval received/, '')); }
function crmMade(key, rec){
  key = s(key); if (recOff(rec)) return false;
  if (key.slice(0, 2) === 'e:') {
    if (rec.gdocUrl || UPLOAD_EST_SOURCES.test(low(rec.source)) || s(rec.fileRef) || rec._isDraft === true) return false;
    return SENT_RE.test(low(rec.status)) && (saidYes(rec.status) || !/\b(not|un|needs?|waiting|awaiting|pending)[ _-]?(yet |to )?(be )?(sent|sign|approv|accept)|\bapproval\b|draft|disapprov/.test(low(rec.status)));   /* patch OFFERDRAFT: "not signed" is not signed */
  }
  if (key.slice(0, 2) === 'd:') {
    if (rec.needsReview === true || rec.estinWaiting === true) return false;
    return !!CRM_DOC_SOURCES[s(rec.source)] || rec.sentPdf === true || !!s(rec.genKind);
  }
  return false;
}
module.exports = { saidYes: saidYes, crmMade, CRM_DOC_SOURCES };
