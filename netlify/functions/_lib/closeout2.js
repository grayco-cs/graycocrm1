/* ============================================================================
   GrayCo — patch CLOSEOUT2 (owner 12/17): the decisions on the two server cards this patch makes, in one place.
   netlify/functions/_lib/closeout2.js — a generic ✅ Approvals card's handler (apprinbox.js act → onInboxDecision).

     photo_new_job   "📸 New PM job from photos — confirm it is <PM>'s own job": approve → own lead confirmed; not approved → a
                     GrayCo lead. Applied by the CRM page through its own save path (srvapply op own_lead_decide).
     payment_match   "💵 Which invoice is this payment for?": approve → the payment is recorded on the FIRST choice (the best
                     match); the 3 choices are also on the page sheet (#paymatch=<payment>) where the office can pick another or
                     "None of these". Applied by the page (srvapply op apply_payment). Not approved → nothing is recorded.
   Every change has a fixed id: deciding twice is one change.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
const D = { sa: function(){ return require('./srvapply.js'); }, ib: function(){ return require('./apprinbox.js'); } };

function paymentRec(meta, choice, by){
  const p = meta.payment || {};
  return { id: 'apply_paymatch_' + s(p.id), op: 'apply_payment', target: s(choice.invoiceId), pid: s(choice.pid),
    data: { invoiceId: s(choice.invoiceId), paymentId: s(p.id), amount: +p.amount || 0, paidDate: s(p.date).slice(0, 10), how: 'picked by ' + s(by) + ' (Which invoice is this payment for?)' },
    why: 'payment match picked by ' + s(by) };
}
async function onInboxDecision(card, dec, who){
  const meta = (card && card.meta) || {}, by = s(who && (who.name || who.email)) || 'a person';
  if (card.kind === 'photo_new_job') {
    if (dec !== 'approved' && dec !== 'rejected') return { ok: true, note: 'nothing to do' };
    return D.sa().queueAuto({ id: 'apply_ownlead_' + s(meta.pid), op: 'own_lead_decide', target: s(meta.pid), pid: s(meta.pid),
      data: { pid: s(meta.pid), pm: s(meta.pm), decision: dec === 'approved' ? 'confirm' : 'reject', by: by }, why: (dec === 'approved' ? 'own lead confirmed by ' : 'not their own lead — ') + by });
  }
  if (card.kind === 'payment_match') {
    if (dec !== 'approved') return { ok: true, note: 'not recorded — the office records it by hand' };
    const c = (meta.choices || [])[0]; if (!c) return { ok: false, error: 'no choice on the card' };
    return D.sa().queueAuto(paymentRec(meta, c, by));
  }
  return { ok: true, note: 'not ours' };
}
/* the page sheet (#paymatch=<payment>): pick one of the card's choices, or 'none' */
async function pick(payId, invoiceId, who){
  const IB = D.ib(), key = 'card:paymatch_' + s(payId).replace(/[^A-Za-z0-9_.:|@-]/g, '');
  const cur = await IB.D.kvListRead(IB.CARDS), card = cur && cur.list.find(function(c){ return c && c.key === key; });
  if (!card) return { ok: false, error: 'That payment question is gone.' };
  if (card.status !== 'waiting') return { ok: true, already: true, status: card.status };
  const by = s(who && (who.name || who.email)) || 'a person';
  const mp = (card.meta && card.meta.payment) || {};
  if (s(invoiceId) === 'none' && s(mp.pid) && s(mp.id) && +mp.amount > 0) {   /* patch ACCTANS (owner 12/24): it is on this job and none of these → its own invoice, already paid by it (the CRM page makes it, one fixed id) */
    const id = require('../../../acctans-core.js').payinv.id(mp.id);
    const q = await D.sa().queueAuto({ id: 'apply_payinv_' + id, op: 'create_invoice', target: id, pid: s(mp.pid), data: { pid: s(mp.pid), payment: Object.assign({}, mp, { note: s(mp.memo) }), by: by, own: true }, why: 'none of the open invoices — picked by ' + by });
    if (q && q.ok) await IB.resolveCard(key, 'done', 'None of these — recorded on the job', by);
    return Object.assign({ ok: !!(q && q.ok), made: !!(q && q.ok) }, q || {});
  }
  if (s(invoiceId) === 'none') { await IB.resolveCard(key, 'done', 'None of these — recorded by hand', by); return { ok: true, none: true }; }
  const c = ((card.meta && card.meta.choices) || []).find(function(x){ return s(x.invoiceId) === s(invoiceId); });
  if (!c) return { ok: false, error: 'That invoice is not one of the choices.' };
  const r = await D.sa().queueAuto(paymentRec(card.meta, c, by));
  if (r && r.ok) await IB.resolveCard(key, 'done', 'Payment recorded on ' + s(c.label), by);
  return Object.assign({ ok: !!(r && r.ok) }, r || {});
}
async function get(payId){
  const IB = D.ib(), key = 'card:paymatch_' + s(payId).replace(/[^A-Za-z0-9_.:|@-]/g, '');
  const cur = await IB.D.kvListRead(IB.CARDS), card = cur && cur.list.find(function(c){ return c && c.key === key; });
  if (!card) return { ok: false, error: 'That payment question is gone.' };
  return { ok: true, card: { key: card.key, title: card.title, status: card.status, payment: (card.meta || {}).payment || {}, choices: (card.meta || {}).choices || [], why: (card.meta || {}).why || '' } };
}
module.exports = { onInboxDecision, pick, get, paymentRec, D };
