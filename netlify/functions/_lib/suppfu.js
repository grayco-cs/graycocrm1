/* ============================================================================
   GrayCo — SUPPLEMENTS THAT WAIT FOR AN ANSWER (patch INSEND).   netlify/functions/_lib/suppfu.js

   Owner (12/24): "we also have to make sure we do supplements don't forget them remind us when an adjuster hasn't answered the
   supplements after 14 days". Rules only, nothing is read, saved or sent here:
     · open(claim, …)   the supplements that went out and have no answer, with the days since. An answer = somebody marked it
                        (approved, partial, denied, answered), the claim is approved or closed since, or an e-mail came in on the claim
                        since that is not from GrayCo, not from the customer and no automatic reply;
     · due(claim, …)    those of 14 days and more, with which reminder it is (1 at 14 days, 2 at 28 …);
     · cardId           one Approvals card per supplement and turn: the same one is never made twice.
   field-auto.js puts the card in the PM's Approvals with the mail ready; plan.js has the line in the morning list.
   ========================================================================== */
'use strict';
const EVERY = 14, SENIOR = 28, ANSWERED = /approv|partial|paid|den(y|ied)|reject|answer|cancel|withdrawn/i;
function s(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function answered(sp){ return ANSWERED.test(s(sp && sp.status)); }
/* an automatic mail (out of office, "we have received your message", not delivered) is no answer: by how it was kept, its subject, or its first words */
const AUTO_SUBJ = /^\s*(re:\s*|fwd?:\s*)*(automatic reply|auto(matic|mated)?[- ]?(reply|response)|out[- ]of[- ](the[- ])?office|away from (the |my )?office|on vacation|undeliver|delivery status|delivery (has )?failed|mail delivery|returned mail|read:|not read:)/i;
const AUTO_TEXT = /\b(this is an? (auto(matic|mated)|auto-generated)|automated (response|reply|message)|(i am|i'm|i’m|i will be|we are) (currently )?(out of (the )?office|away from (the |my )?(office|desk)|on (vacation|leave|pto))|do not reply to this (e-?mail|message))/i;
function automatic(x){ return x.status === 'auto' || x.auto === true || AUTO_SUBJ.test(s(x.subject)) || AUTO_TEXT.test(s(x.text).slice(0, 160)); }
/* mail on this claim since then, from somebody outside who is not the customer */
function reply(inbox, c, p, since){
  const cust = [c.email, c.insuredEmail, p && p.email, p && p.clientEmail].map(low).filter(Boolean);
  return arr(inbox).some(function(x){ const f = low(x && x.from && x.from.email); return !!x && !!x.match && s(x.match.claimId) === s(c.id) && x.status !== 'ignored' && !automatic(x) && Date.parse(s(x.at)) > Date.parse(since) && !!f && !/@grayco-cs\.com$/.test(f) && cust.indexOf(f) < 0; });
}
function open(c, p, outbox, inbox, now){
  if (!c || c.deleted === true || c.phase === 'Closed') return [];
  const co = (c.closeout || {}).supp || {};
  return arr(c.supplements).filter(function(x){ return x && x.deleted !== true && !answered(x); }).map(function(x){
    const mine = s(co.suppId) === s(x.id); if (mine && /^(approved|denied)$/.test(s(co.state))) return null;
    const out = arr(outbox).filter(function(y){ return y && s(y.claimId) === s(c.id) && s(y.refId) === s(x.docId) && s(x.docId) && y.status === 'sent'; }).map(function(y){ return s(y.sentAt); }).filter(Boolean).sort()[0];
    const at = out || s(x.sentAt) || (mine ? s(co.sentAt) : ''); if (!at || !(Date.parse(at) <= now)) return null;
    if (arr(c.phaseHistory).some(function(h){ return h && /^(Approved|Closed)$/.test(s(h.phase)) && Date.parse(s(h.at)) > Date.parse(at); })) return null;
    if (reply(inbox, c, p, at)) return null;
    return { id: s(x.id), docId: s(x.docId), sentAt: at, total: x.total, items: arr(x.items).length, days: Math.floor((now - Date.parse(at)) / 864e5) };
  }).filter(Boolean);
}
function due(c, p, outbox, inbox, now){ return open(c, p, outbox, inbox, now).filter(function(x){ return x.days >= EVERY; }).map(function(x){ return Object.assign(x, { n: Math.floor(x.days / EVERY), senior: x.days >= SENIOR }); }); }
function cardId(id, n){ return 'appr_suppfu_' + s(id) + '_' + n; }
module.exports = { EVERY, SENIOR, open, due, cardId, answered, reply, automatic };
