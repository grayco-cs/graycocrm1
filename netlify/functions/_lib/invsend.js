/* ============================================================================
   GrayCo — a person presses Send on an invoice: it goes to the customer, no approval card (patch INVRULE, owner 12/24)   _lib/invsend.js
   "If pm sends invoice send invoice if pm has an automatic invoice then approve until Feb 1 then we can go live."
   Who: the job's own PM, the office, an admin (by role). An APM or a superintendent never sees invoice money.
   How it goes: exactly as an approved invoice went before (portal.js queueInvoiceMail → queueApproval with the person's click → the same
   e-mail / text / portal way, data-entry mode and customer hours included). The card record is kept with who pressed and when.
   Once: the invoice has one card id; a second press, a slow phone or two people get "already sent". The date rule is acctans-core.js (send).
   Nothing is changed when it cannot go: the page asks first (check), so the invoice stays as it was and the reason is said in plain words.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function rule(){ return require('../../../acctans-core.js').send; }
function out(status, o){ return { status: status, out: o }; }
function userOf(data, em){ return arr(data.users).find(function(u){ return low(u.email) === low(em) && u.active !== false && u.deleted !== true && u.departed !== true; }) || null; }
/* may this person send this job's invoices? → 'admin' | 'office' | 'pm' | '' */
function roleFor(data, p, em, pmOf){
  const u = userOf(data, em); if (!u) return '';
  if (/^(admin|owner)$/i.test(s(u.role)) || low(u.payType) === 'owner') return 'admin';
  if (/office/i.test(s(u.role))) return 'office';
  if (/\bapm\b|assistant p|superintendent|^super\b/i.test(s(u.role))) return '';
  const pm = pmOf(data, p); return pm && ((pm.email && low(pm.email) === low(em)) || (pm.name && low(pm.name) === low(u.name))) ? 'pm' : '';
}
/* the press stamped on the invoice counts only when that person may send this job's invoices, for 3 days (an old stamp → a card) */
async function pressOf(r, p, data, D){
  const x = rule().press(r); if (!x || Date.now() - Date.parse(x.at) > 3 * 86400000 || Date.parse(x.at) - Date.now() > 3600e3) return null;
  return roleFor(data, p, x.email, D.pmOf) ? x : null;
}
/* The press brings the invoice as it is on his screen: the page's own save reaches the list up to half a minute later, and the customer must get
   the amount he pressed Send on. It is kept in gc_inv_sent ({ id, at, by, inv }) and laid over the list everywhere the portal reads it, until the
   saved one is as new. A record in the list that was voided, deleted, archived or paid meanwhile wins. */
const SENT = 'gc_inv_sent';
function ms(v){ const t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function newer(rec, r){ return !r || (ms(rec.updatedAt) > ms(r.updatedAt) && !(r.deleted === true || r.archived || r.paid === true || /void|cancel|delet|denied|paid/.test(low(r.status)))); }
function lay(data, rec){
  let hit = false; ['invs', 'invoices'].forEach(function(k){ if (!Array.isArray(data[k])) return; data[k] = data[k].map(function(r){ if (!r || s(r.id) !== s(rec.id)) return r; hit = true; return newer(rec, r) ? Object.assign({}, r, rec) : r; }); });
  if (!hit) data.invs = arr(data.invs).concat([rec]); return data;
}
function late(data){ const on = {}; arr(data.gc_inv_sent).forEach(function(e){ if (!e.inv || !s(e.id) || s(e.inv.id) !== s(e.id)) return;
  const c = arr(data.invs).concat(arr(data.invoices)).find(function(x){ return s(x.id) === s(e.id); }); if (newer(e.inv, c)) { on[s(e.id)] = 1; lay(data, e.inv); } });
  data.gc_inv_late = on; return data; }
/* the record that came with the press → { inv } | { error } — of a job this person may bill, not older than the saved one */
function brought(body, data, D, who, em){
  const v = body && body.inv; if (!v || typeof v !== 'object' || Array.isArray(v) || s(v.id) !== s(body.invoiceId)) return null;
  if (JSON.stringify(v).length > 300000 || v.type !== 'client' || !s(v.pid)) return null;
  const old = D.listOf(data, ['invs', 'invoices']).find(function(x){ return s(x.id) === s(v.id); });
  if (old && !newer(v, old)) return ms(v.updatedAt) < ms(old.updatedAt) && Math.abs(D.amount(v) - D.amount(old)) > 0.004 ? { error: 'This invoice was changed on another computer. Close it, open it again, then press Send.' } : null;
  if (old && s(old.pid || old.projectId) && s(old.pid || old.projectId) !== s(v.pid)) { const p0 = D.invoiceAndJob(data, s(v.id)); if (p0 && !(D.admin || D.office || roleFor(data, p0.p, em, D.pmOf))) return { error: 'Only the job’s PM, the office or an admin sends this invoice.' }; }
  const w = old && old.coWait && !v.coWaitReleasedAt ? { coWait: old.coWait } : {};   /* the wait for unfinished work is never dropped by a press */
  return { inv: Object.assign({}, v, w) };
}
/* why it cannot go now → { error, … } | null */
async function stop(D, data, p, r){
  const st = low(r.status), no = '#' + D.invNumber(r);
  if (/void|cancel|delet|denied/.test(st) || r.deleted === true || r.archived) return { gone: true, error: 'Invoice ' + no + ' is void.' };
  if (D.isHistoryInvoice(r)) return { history: true, error: 'Invoice ' + no + ' is an old record. It is not sent.' };
  if (!(D.amount(r) > 0) || r.needsAmount === true) return { noAmount: true, error: 'Type the amount on invoice ' + no + ' first.' };
  if (D.paid(r) || D.balance(r) <= 0) return { paid: true, error: 'Invoice ' + no + ' is already paid. Nothing to send.' };
  const cw = D.coWaitOf(data, r); if (cw || require('./invhold.js').workWait(data, r)) return { coWait: true, error: 'The change-order work is not marked done yet, so invoice ' + no + ' waits. Mark the work done, then press Send.' };
  const hd = await D.holdForItem({ meta: { invoiceId: s(r.id) } }, data); if (hd && hd.active) return { held: true, error: D.holdSay(hd) };
  if (!D.jaAllows(data, p, 'invoiceEmail')) return { off: 'invoiceEmail', error: 'Invoice messages are turned off for this job (job → Automations). Turn them on, then press Send.' };
  let rr = null; try { const v = await D.buildView(data, p, { noGateQueue: true }); rr = await require('./custreach.js').routeFor(data, p, 'invoice', { email: s(v.customer.email), phone: s(v.customer.phone) }); } catch (e) { rr = null; }
  const mail = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(require('./apmail.js').firstTo(data, p, '') || s(p.clientEmail || p.customerEmail || p.email));
  const reach = rr && (rr.route === 'portal' || rr.active || (/text|both/.test(s(rr.route)) && s(rr.phone)) || (/email|both/.test(s(rr.route)) && s(rr.email)));
  if (!reach && !mail) return { noContact: true, error: 'No e-mail or cell phone for ' + (s(p.client || p.customer) || 'this customer') + '. Add one on the job, then press Send. The invoice is unchanged.' };
  return null;
}
function say(o, name){
  const to = name || 'the customer';
  if (o.held) return 'Saved. It goes to ' + to + ' on Jan 1, when data-entry mode ends.';
  if (o.scheduled) return 'Sent. ' + to + ' sees it in the portal now; the message goes at 9 AM.';
  if (o.sending) return 'It is on its way to ' + to + '.';
  if (o.failed) return 'Could not send it: ' + s(o.error) + '. It waits in Approvals.';
  return 'Sent to ' + to + '.';
}
/* another press (or the other computer) may be sending this same card right now: look again for a moment before saying anything */
async function settle(D, cid){
  for (let i = 0; ; i++) {
    const cur = await D.kvListRead(D.AQ_KEY), x = cur && arr(cur.list).find(function(y){ return s(y.id) === cid; });
    const busy = x && (x.status === 'sending' || (x.status === 'waiting' && x.byClick && !s(x.lastError) && !x.autoFailed));
    if (!busy) return D.aqOutcome(cid);
    if (i >= 6) return { sending: true, status: s(x.status) };
    await new Promise(function(r){ setTimeout(r, i ? 700 : 250); });
  }
}
async function send(body, who, D){
  const id = s(body && body.invoiceId), em = low(who && who.email); if (!id || !em) return out(400, { ok: false, error: 'Which invoice?' });
  const data = await D.crmData(true), got = brought(body, data, D, who, em);
  if (got && got.error) return out(200, { ok: false, invoiceId: id, changed: true, error: got.error });
  if (got) lay(data, got.inv);
  const ij = D.invoiceAndJob(data, id);
  if (!ij) return out(404, { ok: false, retry: true, error: 'The invoice (or its job) is not saved in the cloud yet.' });
  const r = ij.r, p = ij.p, role = D.admin ? 'admin' : D.office ? 'office' : roleFor(data, p, em, D.pmOf), name = s(p.client || p.customer);
  if (!role) return out(403, { ok: false, notYours: true, error: 'Only the job’s PM, the office or an admin sends this invoice.' });
  const mine = function(l){ return arr(l).filter(function(x){ return s(x.id) === 'appr_inv_' + id || (s((x.meta || {}).invoiceId) === id && /^(invoice|final_invoice)$/.test(s(x.kind))); }); };
  const cur = await D.kvListRead(D.AQ_KEY); if (!cur) return out(502, { ok: false, retry: true, error: 'Could not read the approvals list.' });
  const went = mine(cur.list).find(function(x){ return /^(sent|recorded|scheduled|sending)$/.test(s(x.status)); });
  if (went) { const o = await settle(D, s(went.id)); return out(200, Object.assign({ ok: true, already: true, id: s(went.id), invoiceId: id, say: o.held || o.scheduled ? say(o, name) : 'Already sent to ' + (name || 'the customer') + '.' }, o)); }
  const no = await stop(D, data, p, r); if (no) return out(200, Object.assign({ ok: false, invoiceId: id }, no));
  if (body.check === true) return out(200, { ok: true, ready: true, invoiceId: id, to: name });
  if (!D.isCustomerInvoice(r)) return out(200, { ok: false, retry: true, notSaved: true, error: 'The invoice is not saved in the cloud yet.' });
  if (got) {   /* kept before anything goes out: the portal shows it as soon as the message is there */
    const k = await D.kvListUpdate(SENT, function(l){ return { list: arr(l).filter(function(e){ return s(e.id) !== id && (data.gc_inv_late || {})[s(e.id)]; }).slice(-300).concat([{ id: id, at: new Date().toISOString(), by: em, inv: got.inv }]), check: function(l2){ return arr(l2).some(function(e){ return s(e.id) === id && e.inv && s(e.inv.updatedAt) === s(got.inv.updatedAt); }); } }; });
    if (!k || !k.ok) return out(502, { ok: false, retry: true, error: 'Could not save it. Press Send again.' });
  }
  const u = userOf(data, em), at = new Date().toISOString(), press = { by: s(u && u.name) || s(who.name) || em, email: em, at: at };
  const open = mine(cur.list)[0]; let cid = 'appr_inv_' + id;
  if (open) {   /* it already has a card (waiting, or sent back before): this person's Send is the decision on it */
    cid = s(open.id); const me = { step: s(open.step) || 'pm', by: press.by, email: em, role: role, at: at, click: true };
    const w = await D.kvListUpdate(D.AQ_KEY, function(l){ const x = l.find(function(y){ return y && s(y.id) === cid; }); if (!x || /^(sent|recorded|scheduled|sending)$/.test(s(x.status))) return { list: null, result: x };
      x.status = 'waiting'; delete x.autoFailed; x.byClick = { name: press.by, email: em, at: at }; x.meta = Object.assign({}, x.meta || {}, { sourceAt: at }); delete x.meta.goesAlone; x.updatedAt = at;
      if (Date.parse(s(x.createdAt)) < Date.parse(at)) { x.madeAt = x.madeAt || x.createdAt; x.createdAt = at; }   /* the message is this press, not the older card */
      return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && s(y.id) === cid; }); return !!(z && z.byClick && z.byClick.at === at); }, result: x }; });
    if (!w || !w.ok) return out(502, { ok: false, retry: true, error: 'Could not save it. Press Send again.' });
    await D.autoSendOne(cid, null, Date.now(), { ok: function(x){ return x.status === 'waiting' && !!(x.byClick && x.byClick.at === at); }, note: 'Sent by ' + press.by + ' (their own click — no approval needed)', rule: 'trust:click', me: me });
  } else {
    const q = await D.queueInvoiceMail(id, who, { data: data, press: press }); if (!q.out || !q.out.ok) return out(200, Object.assign({}, q.out, { ok: false, invoiceId: id }));
  }
  const o = await settle(D, cid);
  return out(200, Object.assign({ ok: !(o.failed || o.card), id: cid, invoiceId: id, say: say(o.card ? { failed: true, error: 'it needs a decision' } : o, name) }, o));
}
/* what an approval on a "make this invoice" card does (staff text on the card) */
function cardSay(amount){ return +amount > 0 ? 'Approve → the invoice is made and sent to the customer. One OK, no second card.' : 'Approve → the CRM makes the draft invoice. Type the amount on it, then press Send.'; }
module.exports = { late: late, rule: rule, cardSay: cardSay, roleFor: roleFor, pressOf: pressOf, send: send };
