/* netlify/functions/_lib/custstale.js — patch CUST95 (owner 12/23: customer messages 9 AM–5 PM, not too many).
   A customer message that waited (after hours, its turn, the daily limit) is looked at again right before it goes: what is not true any
   more is DROPPED, never sent late. why(item, nowMs) → '' (still true) or the reason in plain words. It throws when the CRM cannot be
   read — custquiet then keeps the item and sends nothing. Reads only.
     ctext_due:due|<invoice>|<days>    paid / void, or it is no longer that many days before the due date
     ctext_invoice:inv|<invoice>       paid / void
     ctext_sign7:sign7|<request>       signed / cancelled
     thank_you_queue:thanks|<job>      the job was opened again, or money is open
     appt… / welcome:<item>            the appointment was cancelled, moved (a new notice goes) or its time passed
     estimate_followup:<key>_<n>       signed meanwhile · final_reminder: the invoice is paid */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
const _D = {
  core: () => require('../portal.js')._core,
  data: () => _D.core().crmData(true),
  list: async k => { const r = await _D.core().kvListRead(k); if (!r) throw new Error('unreadable: ' + k); return arr(r.list); },
  welcome: () => require('./welcome.js')._state()
};
function day(ms){ const p = require('./custquiet.js').parts(ms); return Date.UTC(p.y, p.mo - 1, p.d) / 86400000; }
function invoiceOf(data, id){ return arr(data.invs).concat(arr(data.invoices)).find(x => s(x.id) === id) || null; }
function dead(r){ return !r || r.deleted || r._deleted || r.archived || /void|cancel|delet|archiv|reject/.test(low(r.status)); }
/* patch SENTFAIL: an invoice e-mail that waited on the ✋ "same e-mail to many people" card: is that invoice still what was sent? */
async function heldInvoice(item){
  if (!s(item && item.mass)) return ''; const l = await _D.list('gc_approval_queue'), has = (x, k) => Array.isArray(x[k]) && x[k].indexOf(s(item.id)) > -1, c = l.find(x => has(x, 'massHeld')), m = (c && c.meta) || {};
  if (c ? c.status !== 'scheduled' : l.some(x => has(x, 'massWas'))) return 'it was taken back'; if (!c || !s(m.invoiceId)) return '';   /* Undo, or its own card was decided another way */
  const C = _D.core(), data = await _D.data(), r = invoiceOf(data, s(m.invoiceId)); if (dead(r) || require('./invsend.js').deleted(data, s(m.invoiceId))) return 'the invoice was voided or removed';
  if (r.handedAt || r._sentFromField || (c.byClick && low(r.status) === 'sent' && !r.sendPress && !r.autoSentAt)) return 'marked as sent by hand';
  const b = C.invBalance(r); if (!(b > 0)) return 'the invoice is paid'; const b0 = Number(m.balance); return isFinite(b0) && Math.abs(b - b0) > 0.004 ? 'the invoice was changed while it waited' : '';
}
async function why(item, nowMs){
  { const w = await heldInvoice(item); if (w) return w; }
  if (item && item.meta && item.meta.vet) return require('./leadvet.js').stale(item);   /* patch LEADVET */
  const m = /^([a-z0-9_]+):(.*)$/i.exec(s(item && item.key)); if (!m) return '';
  const kind = m[1].replace(/^welcome_(?=.)/, ''), ref = m[2], p = ref.split('|');
  if (kind === 'ctext_due' || kind === 'ctext_invoice') {
    const C = _D.core(), data = await _D.data(), r = invoiceOf(data, s(p[1]));
    if (dead(r)) return 'the invoice was voided or removed';
    if (!(C.invBalance(r) > 0)) return 'the invoice is paid';
    { const ww = require('./invhold.js').workWait(data, r); if (ww) return ww; }   /* patch COLOCK2 */
    { const pf = await require('./custtext3.js').sentProof(data, r, await _D.list('gc_approval_queue')); if (pf.unread) throw new Error(pf.skip); if (pf.skip) return pf.skip; }   /* patch SENTPROOF: not readable = kept, the next run asks again */
    if (kind === 'ctext_due') { const pw = await require('./invhold.js').payWait(r); if (pw) return pw;   /* patch PAYJOIN */ const d = Date.parse(s(r.dueDate || r.due).slice(0, 10) + 'T00:00:00Z') / 86400000; if (!isFinite(d) || d - day(nowMs) !== +p[2]) return 'the reminder\'s day passed'; }
    return '';
  }
  if (kind === 'ctext_sign7') { const q = (await _D.list('gc_sign_requests')).find(x => s(x.id) === s(p[1])); return !q || low(q.status) !== 'pending' || q.archived || q.deleted || q.cancelled ? 'it is signed or no longer waiting for a signature' : ''; }
  if (kind === 'thank_you_queue') {
    const data = await _D.data(), j = arr(data.projects).find(x => s(x.id) === s(p[1])), PR = require('./payreview.js'); if (!j || j.deleted) return 'the job is gone';
    if (!s(j.closedOutAt || (j.pmCloseout && j.pmCloseout.at)) && !PR.isDone(j.status)) return 'the job was opened again';
    return PR.moneyOpen(j, arr(data.invs).concat(arr(data.invoices)), arr(data.cos).concat(arr(data.changeOrders))).ok ? '' : 'the job has money open again';
  }
  if (kind === 'friend_text') return require('./reftext.js').stale(ref);   /* patch REFTEXT */
  if (/^(welcome|appt|appt_update|appt_cancel|newproj|reminder)$/.test(kind)) {
    const st = await _D.welcome(), it = arr(st.items).find(x => s(x.id) === ref), a = it && it.apptId ? (st.appts || {})[it.apptId] : null; if (!a) return '';
    if (kind === 'appt_cancel') return a.startMs <= nowMs ? 'the appointment time passed' : '';
    if (a.status === 'cancelled') return 'the appointment was cancelled';
    if (a.startMs <= nowMs) return 'the appointment time passed';
    if (s(it.sentKey) && s(a.key) !== s(it.sentKey)) return 'the appointment was moved';
    if (require('./schedvis.js').heldIn((await _D.data() || {}).schedule)[s(it.apptId)]) throw new Error('the appointment is on hold with its job');   /* SCHEDHOLD: it keeps waiting */
    return '';
  }
  if (/^estimate_followup$/.test(kind)) { const id = ref.replace(/_\d+$/, ''), q = (await _D.list('gc_sign_requests')).find(x => s(x.id) === id || s(x.key) === id); return q && /signed|cancel/.test(low(q.status)) ? 'it was signed meanwhile' : ''; }
  if (/^final_reminder$/.test(kind)) { const C = _D.core(), d = await _D.data(), r = invoiceOf(d, ref); return dead(r) || !(C.invBalance(r) > 0) ? 'the invoice is paid' : require('./invhold.js').workWait(d, r) || await require('./invhold.js').payWait(r); }   /* patch PAYJOIN */
  return '';
}
module.exports = { why, _D };
