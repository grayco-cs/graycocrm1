/* ============================================================================
   GrayCo — Send on an invoice is the send (patch INVRULE, owner 12/24)   /invsend.js   (the date and the rules: /acctans-core.js send)

   "If pm sends invoice send invoice if pm has an automatic invoice then approve until Feb 1 then we can go live."
   · The job's own PM, the office or an admin presses Send → the customer gets it at once, the way he always gets GrayCo messages (e-mail, text or
     portal). No approval card. An APM or a superintendent never sees invoice money, so they have no Send.
   · One small window: how much, to whom, Send. The server is asked first (nothing is changed when it cannot go) and sends it once — two presses,
     a slow phone or two computers still make one message.
   · An OK on "Invoice to sign off" is the same Send. The old "Send ALL" button is gone: invoices go one at a time.
   · From the one date on, a draft the CRM made that day or later is sent by itself: it is only marked here, the server sends one per run in
     customer hours. Drafts from before stay with a person.
   No repeating timer; the sweep runs inside the page's existing invoice check. Console: _gcInvSend.state()
   ========================================================================== */
(function (W, D) {
'use strict';
if (!W || !D || W._gcInvSend) return;
var R = W.GCAcctAns && W.GCAcctAns.send; if (!R) { try { console.warn('[GC INVRULE] acctans-core.js did not load'); } catch (e) {} return; }
var FN = '/.netlify/functions/portal', ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, BUSY = {}, LOG = [];
function later(f, ms){ return ST.call(W, f, ms || 0); }
function wait(ms){ return new Promise(function(r){ later(r, ms); }); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return '$' + (Math.round(num(n) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function crm(){ return W._crm || {}; }
function warn(e){ try { console.warn('[GC INVRULE]', e && e.message || e); } catch (x) {} }
function invOf(id){ return arr(crm().invoices).filter(function(x){ return s(x.id) === s(id); })[0] || null; }
function jobOf(iv){ var id = s(iv && (iv.pid || iv.projectId)); return id ? arr(crm().projects).filter(function(p){ return s(p.id) === id; })[0] || null : null; }
function numOf(iv){ return s(iv.invNum || iv.number || iv.invoiceNumber || iv.gcNo) || s(iv.id).slice(-6); }
function amtOf(iv){ return num(iv.amt != null ? iv.amt : iv.amount); }
function me(){ var e = ''; try { e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (x) {}
  var u = arr(crm().users).filter(function(x){ return e && low(x.email) === e; })[0]; return { email: e, name: s(u && u.name) || e, role: s(u && u.role), pay: low(u && u.payType) }; }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
/* may this person send this job's invoices? by role; the server decides again */
function may(iv){ var u = me(), p = jobOf(iv); if (!u.email) return false; if (isAdmin() || /^(admin|owner)$/i.test(u.role) || u.pay === 'owner' || /office/i.test(u.role)) return true;
  if (/\bapm\b|assistant p|superintendent|^super\b/i.test(u.role)) return false; return !!(p && ((s(p.pmEmail) && low(p.pmEmail) === u.email) || (u.name && low(p.pm || p.projectManager) === low(u.name)))); }
function toast(m, bad){ var t = D.getElementById('gc-is-toast'); if (t) t.remove(); t = D.createElement('div'); t.id = 'gc-is-toast'; t.setAttribute('role', 'status'); t.setAttribute('data-gc-keep', '1'); t.textContent = m;
  t.style.cssText = 'position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:2147483600;max-width:min(92vw,460px);box-sizing:border-box;padding:12px 16px;border-radius:12px;font:600 14px/1.4 Inter,Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.18);'
    + (bad ? 'background:#fff7ed;color:#9a3412;border:1px solid #fdba74' : 'background:#ecfdf5;color:#065f46;border:1px solid #6ee7b7');
  D.body.appendChild(t); later(function(){ t.remove(); }, bad ? 9000 : 5000); }
function post(body){ return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ action: 'approval' }, body)) })
  .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { error: '' }; } j.__status = r.status; return j; }); }, function(){ return { ok: false, offline: true, __status: 0 }; }); }
/* one invoice changed on this computer and saved (merged by id, stamped) */
function put(id, f){ var one = null, map = function(l){ return (Array.isArray(l) ? l : []).map(function(x){ if (!x || s(x.id) !== s(id)) return x; one = Object.assign({}, x, typeof f === 'function' ? f(x) : f); return one; }); };
  if (typeof W._setInvoices === 'function') W._setInvoices(map); else if (typeof W._gcApplySync === 'function') W._gcApplySync('invoices', map(arr(crm().invoices)));
  try { if (W._crm && Array.isArray(W._crm.invoices)) W._crm.invoices = map(W._crm.invoices); } catch (e) {}
  if (one) save();
  return one; }
/* patch OWNSAVE: refused because somebody changed it: this screen takes the cloud's copy, so "close it, open it again" shows what they made of it (nothing is saved here) */
async function refresh(id){ try { var l = typeof W._gcCloudGet === 'function' ? await W._gcCloudGet('invs') : null, n = arr(l).filter(function(x){ return s(x.id) === s(id); })[0]; if (!n) return;
  var map = function(l){ return (Array.isArray(l) ? l : []).map(function(x){ return x && s(x.id) === s(id) ? n : x; }); };
  if (typeof W._setInvoices === 'function') W._setInvoices(map); if (W._crm && Array.isArray(W._crm.invoices)) W._crm.invoices = map(W._crm.invoices); } catch (e) { warn(e); } }
/* the whole list, the CRM's own save (merged by id) */
function save(){ try { var l = W._crm && W._crm.invoices; if (Array.isArray(l) && l.length && typeof W._supaUpsert === 'function') W._supaUpsert('invs', l); } catch (e) { warn(e); } }
/* sendFailed: the reason as plain words (a list or object would not survive a late save of the older copy) */
var KEYS = ['status', 'sentDate', 'sentBy', 'sendPress', 'autoSentAt', 'sendFailed', 'sendWaits'];
function today(){ return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); }
/* the page's memory of what people decided (patch ACCTSTICK) keeps "sent" from the click but can miss the "draft again" a moment later, and would put "sent" back: both are said here */
function said(id, f){ var o = {}, n = 0; ['status', 'sentDate', 'sentBy', 'sendFailed', 'sendWaits'].forEach(function(k){ if (f[k] !== undefined && !(k === 'status' && /^paid/.test(low(f[k])))) { o[k] = s(f[k]); n++; } }); try { if (n && W._gcDecide) W._gcDecide('invs', id, o, { by: me().name }); } catch (e) { warn(e); } }
function stamp(id, press, auto){ var iv = invOf(id), was = {}, at = new Date().toISOString(); KEYS.forEach(function(k){ was[k] = iv[k] !== undefined ? iv[k] : /^(sent(Date|By)|send(Failed|Waits))$/.test(k) ? '' : null; });   /* a missing one is written as empty: a dropped key would come back from the cloud's copy (SENTFAIL) */
  var due = R.dueOn(iv, s(iv.sentDate) || today()); was.due = iv.due || ''; was.dueDate = iv.dueDate || '';
  put(id, Object.assign({ due: due, dueDate: due, status: /^paid/.test(low(iv.status)) ? iv.status : 'sent', sentDate: s(iv.sentDate) || today(), updatedAt: at, savedAt: at, sendFailed: '', sendWaits: '' }, press ? { sentBy: press.by, sendPress: press } : auto ? { autoSentAt: at } : {}));
  if (press) said(id, invOf(id) || {}); return was; }
function unstamp(id, was){ var at = new Date().toISOString(); put(id, function(x){ return Object.assign({}, was, { updatedAt: at, savedAt: at }); }); said(id, was); }
function whyOf(v){ return s(v).replace(/^not sent:?\s*/i, '').slice(0, 140); }
/* what followed a send before: the income line, and the old list on this computer */
function after(iv){
  try { if (W._gcAddToRegister && iv.pid && iv.type === 'client') W._gcAddToRegister({ srcInvId: iv.id, pid: iv.pid, type: 'income', category: 'Invoice', desc: iv.desc || ('Invoice ' + iv.id), amt: amtOf(iv), date: today(), status: 'invoiced' }); } catch (e) { warn(e); }
  try { var q = JSON.parse(localStorage.getItem('gc_invoice_approvals') || '[]'), ch = false; q.forEach(function(a){ if (a && s(a.invId) === s(iv.id) && a.status === 'pending') { a.status = 'sent'; ch = true; } }); if (ch) localStorage.setItem('gc_invoice_approvals', JSON.stringify(q)); } catch (e) {}
  try { if (W._gcApprHist && W._gcApprHist.log) W._gcApprHist.log({ key: 'inv:' + s(iv.id), src: 'inv', kind: 'Invoice sent', title: 'Invoice sent — ' + numOf(iv), pid: s(iv.pid), decision: 'approved' }); } catch (e) {}
  try { if (W._gcReconcileAccounting) later(W._gcReconcileAccounting, 500); } catch (e) {}
}
function redraw(){ try { D.dispatchEvent(new Event('gc:inv-sent')); } catch (e) {} try { if (D.querySelector('[data-inv-word]')) words(); else if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (e) {} try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {} try { if (W._gcAPX && W._gcAPX.draw) W._gcAPX.draw(); } catch (e) {} }
/* the papers a final invoice waits for (patch JOBREQ) → the labels */
function papers(iv){ var p = jobOf(iv); if (!p || !(iv.isFinal === true || /final/i.test(s(iv.drawType)))) return []; try { return arr(W._gcJobReq && W._gcJobReq.finalMissing(p)); } catch (e) { return []; } }
var NOTMINE = 'Only the job’s PM, the office or an admin sends this invoice.';
/* the send → { ok, say } | { ok:false, error } — the invoice is unchanged when it cannot go */
async function go(id, o){
  o = o || {}; id = s(id); var iv = invOf(id);
  if (!iv) return { ok: false, error: 'This invoice is not on this computer yet.' };
  if (BUSY[id]) return { ok: false, busy: true, error: 'It is being sent.' };
  if (!may(iv)) return { ok: false, notYours: true, error: NOTMINE };
  if (amtOf(iv) < 0) return { ok: false, noAmount: true, less: true, error: LESS };
  if (!(amtOf(iv) > 0) || iv.needsAmount === true) return { ok: false, noAmount: true, error: 'Type the amount on this invoice first.' };
  var miss = papers(iv); if (miss.length && !(o.noPapers && isAdmin())) return { ok: false, papers: true, error: 'The final invoice waits for: ' + miss.map(function(x){ return s(x.label); }).join(', ') + '. (Job → Paperwork)' };
  BUSY[id] = Date.now();
  try {
    var c = await post({ op: 'invsend', invoiceId: id, check: true, inv: iv });
    if (c.offline) return { ok: false, offline: true, error: 'No internet. Nothing was sent. Press Send again when you are back online.' };
    if (c.already) { if (!/sent|paid/.test(low(iv.status))) { stamp(id, null); after(iv); } return { ok: true, already: true, say: c.say || 'Already sent.' }; }
    if (c.changed) await refresh(id);
    if (!c.ok && !c.retry) return { ok: false, error: c.error || 'It could not be sent. Try again.' };
    var u = me(), press = { by: u.name, email: u.email, at: new Date().toISOString() }, base = c.ok && Date.parse(s(c.base)) > (Date.parse(s(iv.updatedAt)) || 0) ? s(c.base) : s(iv.updatedAt) /* patch OWNSAVE: his own save's time */, was = stamp(id, press), j = null, T = [1200, 4000];
    for (var i = 0; i <= T.length; i++) {   /* the invoice goes with the press (this computer's own save can take half a minute); a dropped line: twice more */
      if (i) await wait(T[i - 1]);
      j = await post({ op: 'invsend', invoiceId: id, inv: invOf(id), was: base });   /* base: the invoice's own time before the stamp */
      if (j.ok || !(j.retry || j.offline || j.__status >= 500)) break;
    }
    LOG.push({ id: id, at: press.at, n: i + 1, ok: !!j.ok, why: s(j.error) }); if (LOG.length > 30) LOG.shift();
    if (j.ok) { after(invOf(id) || iv); return { ok: true, say: j.say || 'Sent.' }; }
    if (j.retry || j.offline || j.__status >= 500) { after(invOf(id) || iv); return { ok: true, later: true, say: 'Saved. The connection is slow: it goes out by itself as soon as it is through. No need to press again.' }; }
    if (j.waits) { unstamp(id, Object.assign({}, was, { sendWaits: press.at })); return { ok: false, waits: true, error: j.say || 'Waits in Approvals.' }; }
    if (j.failed || j.card) { unstamp(id, Object.assign({}, was, { sendFailed: whyOf(j.why || j.error) || 'it did not go' })); return { ok: false, error: j.say || 'Not sent. The invoice is a draft again. Press Send to try again.' }; }   /* patch SENTFAIL: never "sent" on the page while nothing went */
    unstamp(id, j.changed || j.gone || j.paid || j.history || !j.error ? was : Object.assign({}, was, { sendFailed: whyOf(j.error) })); return { ok: false, error: j.error || 'It could not be sent. Nothing was changed.' };
  } finally { delete BUSY[id]; redraw(); }
}

/* ── the window ── */
var CSS = '#gc-is{position:fixed;inset:0;z-index:2147483000;background:rgba(17,24,39,.45);display:flex;align-items:center;justify-content:center;padding:14px;font-family:Inter,Arial,sans-serif}'
  + '#gc-is .b{background:#fff;color:#111827;border-radius:16px;width:100%;max-width:420px;max-height:92vh;overflow:auto;padding:20px;box-sizing:border-box;box-shadow:0 18px 50px rgba(0,0,0,.25)}'
  + '#gc-is h3{margin:0 0 2px;font-size:18px}#gc-is .a{font-size:26px;font-weight:800;margin:8px 0 2px}#gc-is .t{color:#4b5563;font-size:14px;line-height:1.45}'
  + '#gc-is button{display:block;width:100%;min-height:48px;border-radius:12px;font:700 15px Inter,Arial,sans-serif;cursor:pointer;margin-top:10px;border:1px solid #d1d5db;background:#fff;color:#111827}'
  + '#gc-is button.go{background:#15803d;border-color:#15803d;color:#fff;margin-top:16px}#gc-is button[disabled]{opacity:.55;cursor:default}#gc-is .two{display:flex;gap:10px}'
  + '#gc-is button.ln{border:0;min-height:44px;font-weight:600;font-size:13px;color:#4b5563;text-decoration:underline}#gc-is .m{margin-top:12px;padding:10px 12px;border-radius:10px;background:#fff7ed;color:#9a3412;font-size:14px;line-height:1.4}#gc-is .m.ok{background:#ecfdf5;color:#065f46}';
function css(){ if (D.getElementById('gc-is-css')) return; var c = D.createElement('style'); c.id = 'gc-is-css'; c.textContent = CSS; D.head.appendChild(c); }
function nice(d){ var x = new Date(s(d).slice(0, 10) + 'T12:00:00Z'); return isNaN(x) ? s(d) : x.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); }
/* the due date the customer gets with this Send; a date that had passed starts again from today (one a person typed stays) */
function dueSay(iv, done){ var have = s(iv.due || iv.dueDate).slice(0, 10), due = done && have ? have : R.dueOn(iv, s(iv.sentDate).slice(0, 10) || today());
  return '<b>Due ' + esc(nice(due)) + '</b>' + (have && have !== due ? ' (new: ' + esc(nice(have)) + ' has passed)' : due < today() ? ' (already passed)' : ''); }
function close(){ var o = D.getElementById('gc-is'); if (o) o.remove(); }
/* patch FINALLEFT: less work (a minus paper) is no bill. It lowers the next draw or the final invoice; only when everything is billed already it is given back */
var LESS = 'This is less work, not a bill. With an approved change order it comes off the next draw or the final invoice by itself. Nothing to send.';
function giveBack(iv){ try { var tb = W._gcMoneyStrip.toBill(jobOf(iv)); return tb.over > 0 && tb.over >= -amtOf(iv) - 0.01; } catch (e) { return false; } }
function ask(id){
  var iv = invOf(id); if (!iv) { toast('This invoice is not on this computer yet.', true); return; }
  if (!may(iv)) { toast(NOTMINE, true); return; }
  css(); close();
  var less = amtOf(iv) < 0, back = less && giveBack(iv), p = jobOf(iv), who = s(iv.client || iv.customer || (p && (p.client || p.customer))) || 'the customer', st = low(iv.status), done = /sent|paid/.test(st) && !/unsent|unpaid/.test(st), miss = papers(iv), o = D.createElement('div');
  o.id = 'gc-is'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Send invoice');
  o.innerHTML = '<div class="b"><h3>' + (less ? 'Less work' : 'Send invoice') + '</h3><div class="t"><b>Invoice #' + esc(numOf(iv)) + '</b> · ' + esc(s(p && p.name) || s(iv.project)) + '</div><div class="a">' + (less ? '−' : '') + esc(money(Math.abs(amtOf(iv)))) + '</div>'
    + (less ? '<div class="m">' + (done ? 'The customer has it: it comes off what they owe.' : back ? 'Everything on this job is billed already, so this amount goes back to the customer.' : LESS) + '</div>' : '<div class="t" data-is-due>' + dueSay(iv, done) + '</div>') + '<div class="t"' + (less ? ' hidden' : '') + '>' + (done ? 'Marked sent' + (s(iv.sentDate) ? ' on ' + esc(iv.sentDate) : '') + (s(iv.sentBy) ? ' by ' + esc(iv.sentBy) : '') + '.' : 'To ' + esc(who) + ', the way they get our messages (e-mail, text or portal).') + '</div>'
    + (miss.length ? '<div class="m">The final invoice waits for: ' + esc(miss.map(function(x){ return s(x.label); }).join(', ')) + '. (Job → Paperwork)</div>' : '')
    + '<div class="m" data-is-msg hidden></div>'
    + '<button type="button" class="go" data-is="send"' + (less ? ' hidden style="display:none"' : '') + (miss.length && !isAdmin() ? ' disabled' : '') + '>' + (miss.length && isAdmin() ? 'Send anyway' : 'Send to ' + esc(who.length > 28 ? 'the customer' : who)) + '</button>'
    + '<div class="two"><button type="button" data-is="pdf">Open PDF</button><button type="button" data-is="x">Cancel</button></div>'
    + (done || (less && !back) ? '' : '<button type="button" class="ln" data-is="hand">' + (less ? 'Take it off what they owe' : 'I already gave it to them another way') + '</button>') + '</div>';
  D.body.appendChild(o);
  var say = function(m, good){ var x = o.querySelector('[data-is-msg]'); if (x) { x.hidden = false; x.className = 'm' + (good ? ' ok' : ''); x.textContent = m; } }, b = o.querySelector('[data-is="send"]');
  o.addEventListener('click', function(e){
    if (e.target === o) return close();
    var t = e.target.closest && e.target.closest('[data-is]'), a = t && t.getAttribute('data-is'); if (!a) return;
    if (a === 'x') return close();
    if (a === 'pdf') { try { if (W._gcViewInvoicePDF) W._gcViewInvoicePDF(iv.id, iv.pid); } catch (x) { warn(x); } return; }
    if (a === 'hand') { hand(iv.id); close(); return; }
    if (b.disabled) return; b.disabled = true; var was = b.textContent; b.textContent = 'Sending…';
    go(iv.id, { noPapers: miss.length > 0 }).then(function(r){ if (r.ok) { close(); toast(r.say); return; } if (!o.isConnected) { if (!r.busy) toast(r.error, true); return; } b.disabled = false; b.textContent = was; say(r.error); }, function(x){ warn(x); b.disabled = false; b.textContent = was; say('It could not be sent. Try again.'); });
  });
  b.focus();
}
/* handed over or sent from his own phone: recorded with who and when; no "your invoice is ready" text for it (custtext3.js reads handedAt) */
function hand(id){ try { var iv = invOf(id); if (!iv || !may(iv)) return toast(NOTMINE, true); var less = amtOf(iv) < 0; if (less && !giveBack(iv)) return toast(LESS, true); if (W._gcMarkInvoiceSentFromField) W._gcMarkInvoiceSentFromField(id); var at = new Date().toISOString();
  put(id, function(x){ return { status: /^(|draft|pending|pm_review)$/.test(low(x.status)) ? 'sent' : x.status, sendFailed: '', sendWaits: '', coWorkDone: less ? { by: me().name, at: at, how: 'less work, given back' } : x.coWorkDone, handedAt: at, handedBy: me().name, sentHow: 'already had it', sentBy: s(x.sentBy) || me().name, sentDate: s(x.sentDate) || today(), updatedAt: at, savedAt: at }; });
  toast(less ? 'Noted: it comes off what they owe.' : 'Noted: they already have it. No “invoice is ready” text goes out.'); redraw(); } catch (e) { warn(e); } }

/* ── the Invoices page (patch INVPAGESEND) ── */
/* a customer invoice this person may send: not paid, not void, never a bill from a sub or a supplier */
function can(iv){ return !!iv && iv.type === 'client' && !!jobOf(iv) && !/^(paid|void|voided|cancelled|canceled|written off|denied)$/.test(low(iv.status)) && iv.deleted !== true && !iv.archived && may(iv); }
/* patch SENTFAIL: marked sent here (a person's Send, or by itself), but its card came back: nothing went → the reason, else '' */
function fell(iv, cards){
  if (!iv || !cards || iv.type !== 'client' || low(iv.status) !== 'sent' || !(R.press(iv) || iv.autoSentAt)) return '';
  var x = arr(cards).filter(function(y){ return s(y.id) === 'appr_inv_' + s(iv.id); })[0], at = Date.parse(s((R.press(iv) || {}).at || iv.autoSentAt));
  return x && low(x.status) === 'waiting' && x.autoFailed && Date.parse(s(x.autoFailed.at)) >= at - 6e4 ? whyOf(x.lastError || x.autoFailed.error) || 'it did not go' : ''; }
/* its own card on the approvals list */
function cardOf(iv, cards){ var id = s(iv && iv.id), l = arr(cards).filter(function(x){ return s(x.id) === 'appr_inv_' + id || (s((x.meta || {}).invoiceId) === id && /^(invoice|final_invoice)$/.test(low(x.kind))); }); return l.filter(function(x){ return s(x.id) === 'appr_inv_' + id; })[0] || l[0] || null; }
function waitsOn(iv, cards){ var x = cards && iv && iv.type === 'client' ? cardOf(iv, cards) : null; return !!(x && low(x.status) === 'scheduled' && Array.isArray(x.massHeld)); }
/* an invoice whose e-mail waits on the ✋ card is no "sent": draft with "Waits in Approvals"; when it went it is marked sent by itself, when it was refused the reason stands there */
function waited(r, l){
  var x = cardOf(r, l), at = new Date().toISOString(), f = null, st = low(r.status), cs = low(x && x.status); if (!x) return null;
  if (waitsOn(r, l)) { if (st === 'sent' && !arr(r.payments).length && !r.handedAt && (R.press(r) || r.autoSentAt)) f = { status: 'draft', sentDate: '', sentBy: '', sendPress: null, sendFailed: '', sendWaits: at }; }
  else if (st === 'draft' && s(r.sendWaits)) {
    if (cs === 'sent' && Date.parse(s(x.sentAt)) >= Date.parse(s(r.sendWaits)) - 6e5) { var day = new Date(x.sentAt).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), due = R.dueOn(r, day); f = { status: 'sent', sentDate: day, sentBy: s((x.byClick || {}).name) || s(x.sentBy), due: due, dueDate: due, sendWaits: '', sendFailed: '' }; }
    else if (/^(rejected|expired|recorded)$/.test(cs) || (cs === 'waiting' && (x.autoFailed || x.undone))) f = { sendWaits: '', sendFailed: cs === 'waiting' && x.undone ? 'taken back (Undo)' : whyOf(x.reason || x.lastError || x.note) || 'not approved in Approvals' }; }
  if (!f) return null; said(s(r.id), f);
  put(s(r.id), Object.assign(f, { updatedAt: at, savedAt: at })); if (f.status === 'sent') after(invOf(s(r.id)) || r); return f; }
/* the page was closed before the answer came: back to draft, with the reason (called by the page's own invoice check) */
function putBack(){ var l = cardList(), n = 0, k = 0; if (!l) return; arr(crm().invoices).forEach(function(r){ if (k < 40 && r.type === 'client' && !BUSY[s(r.id)] && r.deleted !== true && may(r) && waited(r, l)) k++; }); if (k) redraw(); arr(crm().invoices).forEach(function(r){ if (n >= 3 || BUSY[s(r.id)] || !may(r) || arr(r.payments).length) return; var w = fell(r, l); if (!w) return; n++;
  var at = new Date().toISOString(); put(s(r.id), { status: 'draft', sentDate: '', sentBy: '', sendPress: null, sendFailed: w, updatedAt: at, savedAt: at }); said(s(r.id), { status: 'draft', sentDate: '', sentBy: '', sendFailed: w }); }); }
/* what really happened, from the records alone; '' when it is not certain. cards = the approvals list (null: not loaded).
   Its card says how it really left (went: written by the server when the mail or text company took it; empty when a guard kept it back and on cards
   from before this). No card at all and only the mark, with who pressed it → "Marked sent by hand". */
function wordOf(iv, cards){
  if (iv && iv.type === 'client' && low(iv.status) === 'draft' && s(iv.sendFailed)) return 'Not sent: ' + s(iv.sendFailed).slice(0, 90);   /* patch SENTFAIL */
  if (iv && iv.type === 'client' && ((low(iv.status) === 'draft' && s(iv.sendWaits)) || (/^(|draft|pending|sent)$/.test(low(iv.status)) && waitsOn(iv, cards)))) return 'Waits in Approvals';
  var fx = fell(iv, cards); if (fx) return 'Not sent: ' + fx.slice(0, 90);
  if (!iv || !cards || iv.type !== 'client' || !/^(sent|overdue|partial|paid)$/.test(low(iv.status))) return '';
  var id = s(iv.id), mine = arr(cards).filter(function(x){ return s(x.id) === 'appr_inv_' + id || (s((x.meta || {}).invoiceId) === id && /^(invoice|final_invoice)$/.test(low(x.kind))); });
  if (mine.length) { var x = mine.filter(function(y){ return low(y.status) === 'sent' && s(y.went) && isFinite(Date.parse(s(y.sentAt))); }).sort(function(a, b){ return s(b.sentAt).localeCompare(s(a.sentAt)); })[0];
    return x ? ({ 'e-mail': 'E-mailed ', text: 'Texted ', portal: 'In their portal ' }[x.went] || 'Sent ') + new Date(x.sentAt).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', timeZone: 'America/Chicago' }) : ''; }
  var l = arr(iv.sendLog); return l.length && s(l[l.length - 1].by) && !R.press(iv) && !iv.autoSentAt && !s(iv.sentHow) && !s(iv.emailedAt) && iv._sentFromField !== true && !s(iv._approvedBy) ? 'Marked sent by hand' : ''; }
var ASKED = 0;
function cardList(){ var a = null; try { a = W._gcCustApprovals ? W._gcCustApprovals() : null; } catch (e) {} return a && a.loadedAt ? a.all : null; }
function word(n, iv){ if (iv) n._gcIv = iv; var l = cardList(), t = wordOf(n._gcIv, l); if (n.textContent !== t) n.textContent = t;
  n.style.cssText = t ? 'display:block;margin-top:3px;font-size:11px;' + (/^(Not sent|Waits in)/.test(t) ? 'color:#9a3412;max-width:190px;white-space:normal' : 'color:#4b5563;white-space:nowrap') : ''; if (!l && !ASKED) { ASKED = 1; later(words, 50); } }
/* the list is read again after a Send; when the card is not in it yet (a read that had already started), up to two more times, never on its own */
function words(again){ var k = again > 0 ? again : 0, f = function(){ var miss = false; D.querySelectorAll('[data-inv-word]').forEach(function(n){ word(n); var p = n._gcIv && !n.textContent && R.press(n._gcIv); if (p && Date.now() - Date.parse(p.at) < 6e5) miss = true; }); if (miss && k < 2) later(function(){ words(k + 1); }, 4000); };
  try { if (D.querySelector('[data-inv-word]') && W._gcApprovalsRefresh) Promise.resolve(W._gcApprovalsRefresh()).then(f, f); } catch (e) { warn(e); } }

/* ── from the one date on: the drafts the CRM made (called by the page's own invoice check) ── */
function sweep(now){
  now = now || Date.now(); try { putBack(); } catch (e) { warn(e); } if (!R.on(now)) return 0;
  try { if (W._gcStaleGate && W._gcStaleGate.holdSweeps()) return 0; } catch (e) {}
  var n = 0; arr(crm().invoices).forEach(function(r){
    if (n >= 3 || r.type !== 'client' || low(r.status) !== 'draft' || r.deleted === true || r.archived || r.coWait || r._pmDenied === true || r.needsReview === true || BUSY[s(r.id)]) return;
    if (r.autoSentAt || r.sendFailed || r.sendWaits || s(r.draftBy) || (W.GCSentProof && W.GCSentProof.ofRecord(r))) return;   /* it went out before and somebody put it back to draft: a person decides now */
    if (!R.goesAlone(r, now) || !jobOf(r) || !may(r) || papers(r).length) return;
    n++; stamp(s(r.id), null, true); });
  return n;
}
/* an approved "make this invoice" card (index.html srvApplyOne): the person's OK is the Send; made by itself after the date → sent by itself */
function made(inv, a){
  var p = arr(crm().projects).filter(function(x){ return s(x.id) === s(inv.pid); })[0], at = new Date().toISOString();
  if (!(amtOf(inv) > 0) || inv.needsAmount === true || low(inv.status) !== 'draft' || inv.coWait) return inv;
  if ((inv.isFinal === true || /final/i.test(s(inv.drawType))) && p && papers(inv).length) return inv;
  if (s(a && a.approvedEmail)) return Object.assign({}, inv, { status: 'sent', sentDate: today(), sentBy: s(a.approvedBy), sendPress: { by: s(a.approvedBy), email: low(a.approvedEmail), at: at } });
  if (a && a.approvedEmail === '' && R.goesAlone(inv)) return Object.assign({}, inv, { status: 'sent', sentDate: today(), autoSentAt: at });
  return inv;
}

/* ── every old way to send goes through it ── */
function keep(f, g){ try { Object.keys(f || {}).forEach(function(k){ g[k] = f[k]; }); } catch (e) {} g.__gcXr = true; g.__gcApprHist = true; g.__clears = true; g.__payall = true; g.__gcIS = true; return g; }
function quick(id){ return go(id).then(function(r){ if (!r.busy) toast(r.ok ? r.say : r.error, !r.ok); return r; }, function(e){ warn(e); return { ok: false }; }); }
var oldApprove = W._gcApproveInvoice;
W._gcSendInvoiceAsUser = keep(W._gcSendInvoiceAsUser, function(id){ ask(id); });
W._gcInvoiceSendMenu = keep(W._gcInvoiceSendMenu, function(id){ ask(id); });
W._gcSendInvoiceNow = keep(W._gcSendInvoiceNow, function(id){ quick(id); return true; });
W._gcSendAllInvoicesNow = function(){ toast('Invoices go out one at a time. Press Send on each one.', true); };
W._gcApproveInvoice = keep(oldApprove, function(id, who, adm){
  var iv = invOf(id); if (/^auto/i.test(s(who)) || !iv || iv.type !== 'client') return oldApprove ? oldApprove.apply(this, arguments) : { sent: false };
  return { sent: true, done: quick(id) }; });   /* done: the answer, for the old lists that draw themselves again */

W._gcInvSend = { ask: ask, go: go, may: may, can: can, word: word, wordOf: wordOf, sweep: sweep, made: made, hand: hand, state: function(){ return { from: R.FROM, on: R.on(), busy: Object.keys(BUSY), log: LOG.slice() }; } };
})(window, document);
