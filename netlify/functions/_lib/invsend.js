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
function NC(){ return require('./newcust.js'); }   /* patch NEWONLY */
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
/* The press stamped on the saved invoice ("the page closed right after Send") counts only when that person may send this job's invoices, for 3 days,
   AND the server itself saw it: his question before the press (send, check), or his OK on the "make this invoice" card. The saved list alone proves
   nothing: any signed-in computer can write it. Otherwise: a card, as for every other invoice. */
async function pressOf(r, p, data, D){
  const x = rule().press(r); if (!x || Date.now() - Date.parse(x.at) > 3 * 86400000 || Date.parse(x.at) - Date.now() > 3600e3) return null;
  if (!roleFor(data, p, x.email, D.pmOf)) return null;
  const id = s(r.id), l = await D.kvListRead(SENT); if (!l) return null;
  if (arr(l.list).some(function(e){ return s(e.id) === id && low(e.by) === x.email && Date.now() - ms(e.at) < 3 * 86400000; })) return x;
  const q = await D.kvListRead(D.AQ_KEY); if (!q) return null;
  return arr(q.list).some(function(c){ const a = ((c.meta || {}).apply || {}).data; return a && a.invoice && s(a.invoice.id) === id && arr(c.approvals).some(function(y){ return y.auto !== true && low(y.role) !== 'auto' && low(y.email) === x.email; }); }) ? x : null;
}
/* gc_inv_sent = what the server saw of a person's Send: { id, at, by, ask } his question, { id, at, by, base, inv } his press with the invoice as it
   is on his screen (the page's own save reaches the list up to half a minute later, and the customer must get the amount he pressed Send on). That
   copy is laid over the list where the portal reads it only while
     · the saved invoice is still the one the press was made on (base = its time then): any newer save, void or payment wins;
     · nobody deleted it (the delete mark);
     · the press is less than an hour old. A save that never came: the office is told (unsaved). */
const SENT = 'gc_inv_sent', LAY_MS = 3600e3;
const SR = require('../../../samerec-core.js');   /* what is a person's change, what is money */
function ms(v){ const t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function lay(data, rec){
  let hit = false; ['invs', 'invoices'].forEach(function(k){ if (!Array.isArray(data[k])) return; data[k] = data[k].map(function(r){ if (!r || s(r.id) !== s(rec.id)) return r; hit = true; return SR.over(r, rec); }); });
  if (!hit) data.invs = arr(data.invs).concat([SR.over(null, rec)]); return data;
}
/* deleted in the CRM: the shared delete mark, unless somebody brought it back later. "Not in the list" is never a delete. */
function deleted(data, id){
  const m = data && data.gc_tombstones, c = data && data.gc_tombstones_cleared, o = function(x){ return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }, t = function(v){ return typeof v === 'number' ? v : ms(v) || 1; };
  return ['invs:', 'invoices:'].some(function(k){ const d = o(m)[k + s(id)]; if (!d) return false; return !['invs:', 'invoices:'].some(function(q){ const b = o(c)[q + s(id)]; return b && t(b) >= t(d); }); });
}
/* a deleted invoice still lying in the cloud's list (an old computer put it back) is not the customer's: portal, card payment, reminders and past due
   all read this list. One with money on it stays: the customer keeps seeing what he paid. */
function dropDeleted(data){
  const OS = require('../../../onesource-core.js').inv;
  ['invs', 'invoices'].forEach(function(k){ if (Array.isArray(data[k])) data[k] = data[k].filter(function(r){ return !r || !s(r.id) || !deleted(data, r.id) || OS.paid(r) || OS.got(r) > 0 || arr(r.onlinePays).length > 0; }); });
  return data;
}
function savedOf(data, id){ return arr(data.invs).concat(arr(data.invoices)).find(function(x){ return s(x.id) === s(id); }) || null; }
function lies(e, data, now){ if (!e.inv || !s(e.id) || s(e.inv.id) !== s(e.id) || now - ms(e.at) > LAY_MS || deleted(data, e.id)) return false; const c = savedOf(data, e.id); return c ? ms(c.updatedAt) <= ms(e.base) : !s(e.base); }
/* a press whose own save never came: the list still has the invoice from before it, or none */
function notSaved(data, id){ const e = arr(data.gc_inv_sent).filter(function(x){ return s(x.id) === s(id) && x.inv; }).slice(-1)[0]; if (!e || deleted(data, id)) return false; const c = savedOf(data, id); return !c || (ms(c.updatedAt) <= ms(e.base) && s((c.sendPress || {}).at) !== s((e.inv.sendPress || {}).at)); }
function late(data, now){ now = now || Date.now(); arr(data.gc_inv_sent).forEach(function(e){ if (lies(e, data, now)) lay(data, e.inv); }); return data; }
/* pressed more than an hour ago and that computer's save never came → the office gets one To-Do (portal-reminders.js, with the other checks) */
async function unsaved(D, now){
  now = now || Date.now(); const rep = { told: 0 }, l = await D.kvListRead(SENT); if (!l) return rep;
  const L = arr(l.list).filter(function(e){ return e.inv && !e.told && now - ms(e.at) > LAY_MS && now - ms(e.at) < 7 * 86400000; }); if (!L.length) return rep;
  const data = await D.kvRead(['invs', 'invoices', 'gc_tombstones', 'gc_tombstones_cleared']), done = {};
  if (!arr(data.invs).length) return rep;   /* the list could not be read or is empty: nothing is concluded from that */
  for (const e of L) { const id = s(e.id), c = savedOf(data, id); done[id] = s(e.at);
    if (deleted(data, id) || (c && ms(c.updatedAt) > ms(e.base))) continue;
    const n = s(e.inv.invNum || e.inv.number || e.inv.invoiceNumber || e.inv.gcNo) || id.slice(-6);
    if (await D.todo('invunsaved_' + id, '🧾 Invoice #' + n + ' went to the customer but is not saved', { pid: s(e.inv.pid), by: 'CRM', note: 'Sent by ' + s(e.by) + ' for $' + D.amount(e.inv).toLocaleString('en-US', { minimumFractionDigits: 2 }) + '. That computer never saved it. Ask them to open the CRM there, or make the invoice again with the same number and amount.' })) rep.told++; else delete done[id]; }
  await D.kvListUpdate(SENT, function(x){ let ch = false; const y = arr(x).map(function(e){ if (done[s(e.id)] === s(e.at) && !e.told) { ch = true; return Object.assign({}, e, { told: true }); } return e; }); return ch ? { list: y, check: function(){ return true; } } : { list: null }; });
  return rep;
}
/* one entry written: the same invoice's older one goes, and what is older than 8 days; never another person's */
async function note(D, e){
  let other = null;
  const k = await D.kvListUpdate(SENT, function(l){ const now = Date.now();
    other = e.inv ? arr(l).find(function(x){ return s(x.id) === s(e.id) && x.inv && low(x.by) !== low(e.by) && now - ms(x.at) < 60000; }) || null : null; if (other) return { list: null };   /* two people at the same moment: the first press counts */
    return { list: arr(l).filter(function(x){ return !(s(x.id) === s(e.id) && (e.inv || !x.inv)) && now - ms(x.at) < 8 * 86400000; }).slice(-400).concat([e]), check: function(l2){ return arr(l2).some(function(x){ return s(x.id) === s(e.id) && s(x.at) === s(e.at) && s(x.by) === s(e.by); }); } }; });
  return other ? { other: s(other.by) } : !!(k && k.ok);
}
const NOT_YET = { retry: true, notSaved: true, error: 'The invoice is not saved in the cloud yet.' }, CHANGED = 'This invoice was changed on another computer. Close it, open it again, then press Send.';
/* the record that came with the press → { inv, base } | { error } | null (none came) */
function brought(body, data, D, who, em){
  const v = body && body.inv; if (v == null) return null;
  const old = D.listOf(data, ['invs', 'invoices']).find(function(x){ return s(x.id) === s(body.invoiceId); }) || null;
  if (deleted(data, body.invoiceId)) return { gone: true, error: 'This invoice was deleted.' };
  if (typeof v !== 'object' || Array.isArray(v) || s(v.id) !== s(body.invoiceId)) return NOT_YET;
  if (JSON.stringify(v).length > 300000 || v.type !== 'client' || !s(v.pid)) return old && s(old.pid || old.projectId) === s(v.pid) && Math.abs(D.amount(v) - D.amount(old)) < 0.005 ? null : NOT_YET;   /* too big to send along: the saved one only when it is the same money */
  if (old && /^(sub|supplier|vendor|bill)$/.test(low(old.type))) return NOT_YET;   /* a bill somebody sent us never becomes a customer invoice */
  const was = typeof body.was === 'string' ? body.was : v.updatedAt, mine = old && old.sendPress && v.sendPress && s(old.sendPress.at) === s(v.sendPress.at) && low(old.sendPress.email) === low(v.sendPress.email);
  if (!mine && SR.newerEdit(old, was, v)) return { changed: true, error: CHANGED };
  if (old && s(old.pid || old.projectId) && s(old.pid || old.projectId) !== s(v.pid)) { const p0 = D.invoiceAndJob(data, s(v.id)); if (p0 && !(D.admin || D.office || roleFor(data, p0.p, em, D.pmOf))) return { error: NOTMINE }; }
  const w = old && old.coWait && !v.coWaitReleasedAt ? { coWait: old.coWait } : {}, co = old && s(old.coId) && !s(v.coId) ? { coId: old.coId } : {};   /* the wait for unfinished work is never dropped by a press */
  const now = Date.now(), at = ms(v.updatedAt) > now ? { updatedAt: new Date(now).toISOString() } : {};   /* a computer whose clock is ahead */
  return { inv: Object.assign({}, v, w, co, at), base: old ? s(old.updatedAt) || new Date(0).toISOString() : '' };
}
const NOTMINE = 'Only the job’s PM, the office or an admin sends this invoice.';
/* why it cannot go now → { error, … } | null */
async function stop(D, data, p, r){
  const st = low(r.status), no = '#' + D.invNumber(r);
  if (/void|cancel|delet|denied/.test(st) || r.deleted === true || r.archived) return { gone: true, error: 'Invoice ' + no + ' is void.' };
  if (D.isHistoryInvoice(r)) return { history: true, error: 'Invoice ' + no + ' is an old record. It is not sent.' };
  if (D.amount(r) < 0) return { noAmount: true, error: 'This is less work, not a bill. With an approved change order it comes off the next draw or the final invoice by itself. Nothing to send.' };   /* patch FINALLEFT */
  if (!(D.amount(r) > 0) || r.needsAmount === true) return { noAmount: true, error: 'Type the amount on invoice ' + no + ' first.' };
  if (D.paid(r) || D.balance(r) <= 0) return { paid: true, error: 'Invoice ' + no + ' is already paid. Nothing to send.' };
  const cw = D.coWaitOf(data, r); if (cw || require('./invhold.js').workWait(data, r)) return { coWait: true, error: 'The change-order work is not marked done yet, so invoice ' + no + ' waits. Mark the work done, then press Send.' };
  { const tn = await require('./jobtrail-srv.js').finalStop(data, p, r, D.kvRead || require('../portal.js')._core.kvRead); if (tn) return tn; }   /* patch JOBTRAIL: a final invoice needs the job's papers and the expenses check */
  const hd = await D.holdForItem({ meta: { invoiceId: s(r.id) } }, data); if (hd && hd.active) return { held: true, error: D.holdSay(hd) };
  if (!D.jaAllows(data, p, 'invoiceEmail')) return { off: 'invoiceEmail', error: 'Invoice messages are turned off for this job (job → Automations). Turn them on, then press Send.' };
  let rr = null; try { const v = await D.buildView(data, p, { noGateQueue: true }); rr = await require('./custreach.js').routeFor(data, p, 'invoice', { email: s(v.customer.email), phone: s(v.customer.phone), hand: true }); } catch (e) { rr = null; }
  const to = require('./apmail.js').firstTo(data, p, '') || s(p.clientEmail || p.customerEmail || p.email), mail = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(to);
  const reach = rr && (rr.route === 'portal' || rr.active || (/text|both/.test(s(rr.route)) && s(rr.phone)) || (/email|both/.test(s(rr.route)) && s(rr.email)));
  if (!reach && !mail) return { noContact: true, error: 'No e-mail or cell phone for ' + (s(p.client || p.customer) || 'this customer') + '. Add one on the job, then press Send. The invoice is unchanged.' };
  if (!(rr && (rr.route === 'portal' || rr.active))) {   /* patch SENTTRUTH: every way to this customer is on the blocked subs list: said before anything is marked */
    try { const B = require('./subblock.js'), ix = await B.load(), rt = s(rr && rr.route), way = [];
      if (/text|both/.test(rt) && s(rr.phone)) way.push(!!B.phoneIn(ix, rr.phone)); if (!/^text$/.test(rt) && (mail || s(rr && rr.email))) way.push(!!B.hitIn(ix, mail ? to : rr.email));
      if (way.length && way.every(Boolean)) return { blocked: true, error: B.SAY_CUST }; } catch (e) {}
  }
  return null;
}
/* patch INVHELD: held before the start = nothing went and nothing will by itself: never "sent" on the page (it goes back to what it was, with the reason) */
function heldNo(o, id, cid, name){ return Object.assign({}, o, { ok: false, failed: true, id: cid, invoiceId: id, why: 'messages to customers start ' + NC().LABEL + '. Press Send again then', error: say(o, name), say: say(o, name) }); }
function say(o, name){
  const to = name || 'the customer';
  if (o.waits) return s(o.error) || 'Waits in Approvals.';   /* patch SENTFAIL */
  if (o.held) return NC().started() ? 'Saved. It goes to ' + to + ' when data-entry mode ends.' : 'Saved, not sent. Messages to customers start ' + NC().LABEL + ' and nothing from before goes out. Press Send again then.';
  if (o.scheduled) return 'Sent. ' + to + ' sees it in the portal now; the message goes at 9 AM.';
  if (o.sending) return 'It is on its way to ' + to + '.';
  if (o.failed) return 'Not sent: ' + (s(o.error).replace(/^not sent:?\s*/i, '').replace(/[\s.]+$/, '') || 'it did not go') + '. The invoice is a draft again. Press Send to try again.';   /* patch SENTFAIL */
  return 'Sent to ' + to + '.';
}
/* patch SENTFAIL: it did not go: the copy the press brought along is no longer laid over the saved invoice (the portal would show it as sent) */
async function dropCopy(D, id, em){ try { await D.kvListUpdate(SENT, function(l){ const y = arr(l).filter(function(x){ return !(s(x.id) === id && x.inv && low(x.by) === em); }); return y.length === arr(l).length ? { list: null } : { list: y, check: function(l2){ return !arr(l2).some(function(x){ return s(x.id) === id && x.inv && low(x.by) === em; }); } }; }); } catch (e) {} }
/* it waited on the ✋ card and went now: the customer's portal shows it at once; the CRM page that saves it as sent may come minutes later */
async function wentLate(D, id, card, at){
  const c = savedOf(D.data, id); if (!c || deleted(D.data, id) || !/^(|draft|pending|pm_review)$/.test(low(c.status))) return false;
  const day = new Date(at).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), due = rule().dueOn(c, day), b = card.byClick || {};
  return note(D, { id: id, at: new Date().toISOString(), by: low(b.email) || 'crm', base: s(c.updatedAt) || new Date(0).toISOString(), inv: Object.assign({}, c, { status: 'sent', sentDate: day, sentBy: s(b.name), due: due, dueDate: due, sendWaits: '', sendFailed: '' }) });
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
  /* a new job and invoice, not in the cloud yet: his press is remembered, so the page's "it goes out by itself" is true once both are there (pressOf checks his role then) */
  const keep = async function(){ const u = userOf(data, em); if (u && !/\bapm\b|assistant p|superintendent|^super\b/i.test(s(u.role))) { try { await note(D, { id: id, at: new Date().toISOString(), by: em, ask: true }); } catch (e) {} } };
  if (got && got.notSaved) await keep();
  if (got && got.error) return out(200, Object.assign({ ok: false, invoiceId: id }, got));
  if (got) lay(data, got.inv);
  const ij = D.invoiceAndJob(data, id);
  if (!ij) await keep();
  if (!ij) return out(404, { ok: false, retry: true, error: 'The invoice (or its job) is not saved in the cloud yet.' });
  const r = ij.r, p = ij.p, role = D.admin ? 'admin' : D.office ? 'office' : roleFor(data, p, em, D.pmOf), name = s(p.client || p.customer);
  if (!role) return out(403, { ok: false, notYours: true, error: NOTMINE });
  const mine = function(l){ return arr(l).filter(function(x){ return s(x.id) === 'appr_inv_' + id || (s((x.meta || {}).invoiceId) === id && /^(invoice|final_invoice)$/.test(s(x.kind))); }); };
  const cur = await D.kvListRead(D.AQ_KEY); if (!cur) return out(502, { ok: false, retry: true, error: 'Could not read the approvals list.' });
  const went = mine(cur.list).find(function(x){ return /^(sent|recorded|scheduled|sending)$/.test(s(x.status)) && !(x.status === 'scheduled' && NC().cardOld(x)); });   /* NEWONLY: held since before the start = it never went; this press sends it */
  if (went) { const o = await settle(D, s(went.id)); if (o.held && !NC().started()) { await dropCopy(D, id, em); return out(200, heldNo(o, id, s(went.id), name)); } if (o.waits) return out(200, Object.assign({}, o, { ok: false, id: s(went.id), invoiceId: id, say: say(o, name) })); return out(200, Object.assign({ ok: true, already: true, id: s(went.id), invoiceId: id, say: o.held || o.scheduled ? say(o, name) : 'Already sent to ' + (name || 'the customer') + '.' }, o)); }
  const no = await stop(D, data, p, r); if (no) return out(200, Object.assign({ ok: false, invoiceId: id }, no));
  if (body.check === true) { if (!(await note(D, { id: id, at: new Date().toISOString(), by: em, ask: true }))) return out(502, { ok: false, retry: true, error: 'Could not save it. Press Send again.' }); return out(200, { ok: true, ready: true, invoiceId: id, to: name, base: got ? got.base : '' }); }   /* patch OWNSAVE: base = the time of the saved copy his was just compared with */
  if (!D.isCustomerInvoice(r)) return out(200, { ok: false, retry: true, notSaved: true, error: 'The invoice is not saved in the cloud yet.' });
  if (got) {   /* kept before anything goes out: the portal shows it as soon as the message is there */
    const k = await note(D, { id: id, at: new Date().toISOString(), by: em, base: got.base, inv: got.inv });
    if (k && k.other) { const u2 = userOf(data, k.other); await new Promise(function(z){ setTimeout(z, 900); }); return out(200, Object.assign({ ok: true, already: true, invoiceId: id, say: (s(u2 && u2.name) || 'Somebody') + ' is sending it right now.' })); }
    if (!k) return out(502, { ok: false, retry: true, error: 'Could not save it. Press Send again.' });
  }
  const u = userOf(data, em), at = new Date().toISOString(), press = { by: s(u && u.name) || s(who.name) || em, email: em, at: at };
  const open = mine(cur.list)[0]; let cid = 'appr_inv_' + id;
  if (open) {   /* it already has a card (waiting, or sent back before): this person's Send is the decision on it */
    cid = s(open.id); const me = { step: s(open.step) || 'pm', by: press.by, email: em, role: role, at: at, click: true };
    /* the card's words are from the day it was made: they are made new from the invoice he sends now (words a person typed stay while the amount is the same) */
    let fr = null; const b0 = Number((open.meta || {}).balance); if (/^(invoice|final_invoice)$/.test(s(open.kind)) && (!s(open.editedBy) || !isFinite(b0) || Math.abs(D.balance(r) - b0) > 0.004)) fr = await D.freshCard(open, data, true);
    const w = await D.kvListUpdate(D.AQ_KEY, function(l){ const x = l.find(function(y){ return y && s(y.id) === cid; }); if (!x || (/^(sent|recorded|scheduled|sending)$/.test(s(x.status)) && !(x.status === 'scheduled' && NC().cardOld(x)))) return { list: null, result: x };
      ['pauseHeld', 'pauseHeld0', 'heldSay', 'releaseAt', 'startOff', 'expiredAt', 'cappedAt', 'massHeld', 'reason'].forEach(function(k){ delete x[k]; });
      if (fr) Object.keys(fr).forEach(function(k){ if (fr[k] === undefined) delete x[k]; else x[k] = fr[k]; });
      x.status = 'waiting'; delete x.autoFailed; x.byClick = { name: press.by, email: em, at: at }; x.meta = Object.assign({}, x.meta || {}, { sourceAt: at }); delete x.meta.goesAlone; x.updatedAt = at;
      if (Date.parse(s(x.createdAt)) < Date.parse(at)) { x.madeAt = x.madeAt || x.createdAt; x.createdAt = at; }   /* the message is this press, not the older card */
      return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && s(y.id) === cid; }); return !!(z && z.byClick && z.byClick.at === at); }, result: x }; });
    if (!w || !w.ok) return out(502, { ok: false, retry: true, error: 'Could not save it. Press Send again.' });
    await D.autoSendOne(cid, null, Date.now(), { ok: function(x){ return x.status === 'waiting' && !!(x.byClick && x.byClick.at === at); }, note: 'Sent by ' + press.by + ' (their own click — no approval needed)', rule: 'trust:click', me: me });
  } else {
    const q = await D.queueInvoiceMail(id, who, { data: data, press: press }); if (!q.out || !q.out.ok) return out(200, Object.assign({}, q.out, { ok: false, invoiceId: id }));
  }
  const o = await settle(D, cid);
  if (o.sent || o.scheduled) await NC().invDone(D.kvListUpdate, id, press.by);   /* NEWONLY: "was not sent, press Send again" */
  if (o.held && !NC().started()) { await dropCopy(D, id, em); return out(200, heldNo(o, id, cid, name)); }
  if (o.waits) { await dropCopy(D, id, em); return out(200, Object.assign({}, o, { ok: false, id: cid, invoiceId: id, say: say(o, name) })); }   /* kept back by the ✋ guard: not sent until that card is approved */
  if (o.failed || o.card || /^(expired|rejected)$/.test(s(o.status))) {   /* patch SENTFAIL: also a card that was closed instead of sent */
    let why = s(o.error); if (!why) { const l = await D.kvListRead(D.AQ_KEY), x = l && arr(l.list).find(function(y){ return s(y.id) === cid; }); why = s(x && (x.lastError || x.note)) || 'it waits for a decision in Approvals'; }
    await dropCopy(D, id, em); return out(200, Object.assign({}, o, { ok: false, failed: true, id: cid, invoiceId: id, why: why.slice(0, 200), say: say({ failed: true, error: why }, name) }));
  }
  return out(200, Object.assign({ ok: true, id: cid, invoiceId: id, say: say(o, name) }, o));
}
/* what an approval on a "make this invoice" card does (staff text on the card) */
function cardSay(amount){ return +amount > 0 ? 'Approve → the invoice is made and sent to the customer. One OK, no second card.' : 'Approve → the CRM makes the draft invoice. Type the amount on it, then press Send.'; }
module.exports = { notSaved: notSaved, late: late, dropDeleted: dropDeleted, deleted: deleted, unsaved: unsaved, SENT: SENT, rule: rule, wentLate: wentLate, cardSay: cardSay, roleFor: roleFor, pressOf: pressOf, send: send };
