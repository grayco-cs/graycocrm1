/* netlify/functions/_lib/papersigned.js — patch SIGNBOTH (owner 12/9: "PMs can use the portal for documents, as long as they do
   everything in the CRM app … If a PM gets hand-signed paperwork, he just has to post it in the job documents — the CRM reads it and
   it counts as a signed document. … both work").

   ONE answer on the server to "is this paper signed?" — the same rules as the CRM's window._gcPaperSigned(job, paperKey):
     paperSigned(job, key, { reqs, docs, cos }) → { signed: true, via: 'portal' | 'paper' | 'signed' | …, at, by, reqId?, docId? } | { signed: false }
   key: 'contract' (the job's base contract — a signed contract, proposal or estimate; 'gcb_contract' is the same), 'co:<change order id>',
        or a paper library id ('gcb_…').
   Both ways a customer signs end in the same place:
     A. the customer e-signs in the portal → gc_sign_requests status 'signed' (portal-sign.js sign);
     B. the PM posts the hand-signed copy in the job's documents → the CRM reads it, records job.paperSigned[key] and the paper copy
        (doc.signedVia 'paper', customerSigned), and portal-sign.js 'paper-signed' marks the open portal request signed by that copy
        (signed.via 'paper') so the portal never asks the customer to sign it again.
   isPaperCopy(doc): the hand-signed copy a PM posted — the customer's own signed paper: in their portal without waiting on ✅ Approvals
   (like the copy signed in the portal), never announced by e-mail (doc.noNotice), and "Hidden" (portalShare false) keeps it out. */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function keyOf(k){ k = s(k); if (!k || k === 'gcb_contract' || k === 'contract' || k === 'base') return 'contract'; return k; }
function pidOf(x){ return s(x && (x.pid != null && x.pid !== '' ? x.pid : (x.projectId || x.jobId))); }
/* which paper a portal request is */
function reqKey(r){
  if (!r) return '';
  if (r.kind === 'contract' || r.kind === 'estimate') return 'contract';
  if (r.kind === 'change_order') return 'co:' + s(r.refId);
  if (/^dl_/.test(s(r.refId))) return keyOf(s(r.refId).slice(3));
  return 'doc:' + s(r.refId);
}
function isPaperCopy(d){ return !!d && d.deleted !== true && d.archived !== true && s(d.signedVia) === 'paper' && d.customerSigned === true; }
/* ↩ Undo of a signed contract fill (job.contractSignUndoneAt / contractSignUndone): nothing signed at or before that moment counts again */
function undoneAt(p){ if (!p) return 0; const u = p.contractSignUndone; return Math.max(Date.parse(s(p.contractSignUndoneAt)) || 0, u && s(u.at) ? (Date.parse(u.at) || 0) : 0); }
function paperSigned(p, key, ctx){
  ctx = ctx || {}; key = keyOf(key);
  if (!p) return { signed: false };
  const pid = s(p.id), rec = (p.paperSigned && typeof p.paperSigned === 'object') ? p.paperSigned[key] : null, U = key === 'contract' ? undoneAt(p) : 0;
  const ok = function(at){ return !U || (Date.parse(s(at)) || 0) > U; };
  if (rec && s(rec.at) && !rec.undone && ok(rec.at)) return { signed: true, via: s(rec.via) || 'paper', at: s(rec.at), by: s(rec.by), docId: s(rec.docId) };
  const rq = arr(ctx.reqs).filter(function(r){ return pidOf(r) === pid && r.status === 'signed' && r.signed && reqKey(r) === key && ok(r.signed.at); })
    .sort(function(a, b){ return s(b.signed.at).localeCompare(s(a.signed.at)); })[0];
  if (rq) return { signed: true, via: s(rq.signed.via) === 'paper' ? 'paper' : 'portal', at: s(rq.signed.at), by: s(rq.signed.name), reqId: s(rq.id) };
  if (key === 'contract') {
    const o = p.contractOverride; if (o && s(o.state) === 'signed') return { signed: true, via: 'override', at: s(o.at) };
    const cs = p.contractSigned, at = s(p.contractSignedAt) || s(cs && cs.at);
    if ((/^(signed|executed)$/.test(low(p.contractStatus)) || s(p.contractSignedAt) || cs === true || (cs && typeof cs === 'object' && s(cs.at))) && ok(at))
      return { signed: true, via: s(p.contractSignedVia) || (p.esign && Object.keys(p.esign).length ? 'portal' : 'signed'), at: at, by: s(p.contractSignedBy) };
  }
  if (/^co:/.test(key)) {
    const co = arr(ctx.cos).filter(function(c){ return s(c.id) === key.slice(3); })[0];
    if (co && co.deleted !== true && (co.customerSigned === true || s(co.signedAt))) return { signed: true, via: s(co.signedVia) || (/customer portal/i.test(s(co.approvedBy)) ? 'portal' : 'signed'), at: s(co.signedAt), by: s(co.signedBy) };
  }
  const d = arr(ctx.docs).filter(function(x){ return pidOf(x) === pid && isPaperCopy(x) && keyOf(x.paperSignedKey) === key && ok(x.signedAt); })[0];
  if (d) return { signed: true, via: 'paper', at: s(d.signedAt), by: s(d.signedBy), docId: s(d.id) };
  return { signed: false };
}
module.exports = { paperSigned: paperSigned, isPaperCopy: isPaperCopy, reqKey: reqKey, keyOf: keyOf };
