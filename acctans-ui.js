/* ============================================================================
   GrayCo — four accounting answers on the page (patch ACCTANS, owner 12/24)   /acctans-ui.js   (rules: /acctans-core.js = GCAcctAns)

   A  an invoice still waiting for "Approve & send" says "Not shown to the customer until approved" (the job's Invoices folder, its approval card).
   B  "Refund due" on ✅ Approvals for the admins and the office: the customer paid more than was billed on a job. "Refund sent" writes it in the
      payment ledger (gcPaymentLedger.recordRefund); nothing is sent to a bank, a card company or the customer. "Keep as credit" (with a reason)
      keeps it away until the amount grows. It leaves by itself when the job is no longer overpaid.
   D  a customer payment no invoice has → its own invoice, already paid by it (GCAcctAns.payinv, one fixed id per payment): an online payment,
      a payment recorded on a job with no open invoice, a payment put on a job from 📥 Needs a job.
      When the contract is all billed it goes on the last paid invoice instead, so the extra shows as Refund due (payinv.plan decides).
   No repeating timer; nothing here reads the cloud. Console: _gcAcctAns.state()
   ========================================================================== */
(function (W, D) {
'use strict';
if (!W || !D || W._gcAcctAns) return;
var R = W.GCAcctAns, OS = W.GCOneSrc; if (!R || !OS) { try { console.warn('[GC ACCTANS] acctans-core.js did not load'); } catch (e) {} return; }
var I = OS.inv, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function r2(n){ return Math.round((+n || 0) * 100) / 100; }
function crm(){ return W._crm || {}; }
function invs(){ var a = arr(crm().invoices); return a.length ? a : arr(crm().invs); }
function proj(pid){ pid = s(pid); return pid ? arr(crm().projects).filter(function(p){ return s(p.id) === pid; })[0] || null : null; }
function warn(e){ try { console.warn('[GC ACCTANS]', e && e.message || e); } catch (x) {} }
function nowIso(){ return new Date().toISOString(); }
function meUser(){ var e = ''; try { e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (x) {} var u = arr(crm().users).filter(function(x){ return low(x.email) === e && e; })[0]; return { name: s(u && u.name) || e || 'CRM', role: low(u && u.role), active: !u || u.active !== false }; }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function books(){ if (isAdmin()) return true; try { if (W._gcApOfficeMe && W._gcApOfficeMe()) return true; } catch (e) {} var u = meUser(); return u.active && /office/.test(u.role); }   /* by role: admins and the office */
function toast(m){ try { if (typeof W.showToast === 'function') { W.showToast(m); return; } } catch (e) {}
  var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.textContent = m; t.style.cssText = 'position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:2147483600;background:#ecfdf5;color:#065f46;border:1px solid #6ee7b7;padding:10px 16px;border-radius:10px;font:600 13px system-ui,sans-serif;max-width:92vw';
  D.body.appendChild(t); later(function(){ t.remove(); }, 5000); }
/* one line in the job's history (the same list the job's updates read) */
function note(pid, text, more){
  var p = proj(pid); if (!p || typeof W._gcxPatchJob !== 'function') return Promise.resolve(false);
  var at = nowIso(), line = { id: 'act_' + OS._u.h32([pid, text, at].join('|')), type: 'money', text: text, by: meUser().name, at: at };
  return Promise.resolve(W._gcxPatchJob(s(pid), Object.assign({ activity: arr(p.activity).concat([line]).slice(-200) }, more || {}), text.slice(0, 80))).then(function(ok){ return ok !== false; }, function(e){ warn(e); return false; });
}
function redraw(){ try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {} try { if (W._gcAPX && W._gcAPX.draw) W._gcAPX.draw(); } catch (e) {} }

/* ── A. "Not shown to the customer until approved" ── */
function heldInv(r){
  if (!r) return '';
  var c = null; try { c = W._gcCustApprovals ? W._gcCustApprovals() : null; } catch (e) {}
  var seen = W._gcInvSeen; if (!Array.isArray(seen)) return /pending|ready_for_review/i.test(s(r.status)) && R.hold.why(r, {}) ? R.hold.SAY : '';   /* what the customer saw is not read yet */
  return R.hold.why(r, { cards: arr(c && c.all), seen: seen, wanted: function(v){ try { return !W._gcJA || W._gcJA.allows(v.pid || v.projectId, 'invoiceEmail'); } catch (e) { return true; } } }) ? R.hold.SAY : '';
}
var CHIP = '<span data-aa-held="1" style="display:inline-block;border-radius:6px;padding:1px 7px;font-size:11px;font-weight:700;background:#fef3c7;color:#92400e">🙈 ' + esc(R.hold.SAY) + '</span>';
function wrapChip(){
  var f = W._gcApprovalChip; if (typeof f !== 'function' || f.__gcAA) return false;
  var g = function(r){ var h = f.apply(this, arguments) || ''; try {
    if (r && /^(invoice|final_invoice)$/.test(s(r.kind)) && r.src === 'queue') { var c = W._gcCustApprovals ? W._gcCustApprovals() : null, x = arr(c && c.all).filter(function(y){ return s(y.id) === s(r.id); })[0], v = x && x.meta ? invs().filter(function(y){ return s(y.id) === s(x.meta.invoiceId); })[0] : null; if (v && heldInv(v)) h += '<div style="margin:0 0 4px">' + CHIP + '</div>'; }
  } catch (e) { warn(e); } return h; };
  try { Object.keys(f).forEach(function(k){ g[k] = f[k]; }); } catch (e) {} g.__gcAA = true; W._gcApprovalChip = g; return true;
}

/* ── B. refund due ── */
function cosL(){ return crm().changeOrders || crm().cos || null; }
var DUE = { a: null, b: null, at: 0, list: [] }, GONE = {};
function due(){
  if (!books()) return [];
  var a = crm().projects, b = crm().invoices;
  if (DUE.a !== a || DUE.b !== b || DUE.c !== cosL() || Date.now() - DUE.at > 20000) { try { DUE = { a: a, b: b, c: cosL(), at: Date.now(), list: R.refund.due(a, invs(), cosL()) }; } catch (e) { warn(e); } }
  return DUE.list.filter(function(x){ return !(GONE[x.pid] >= x.amount - 0.005); });
}
function fresh(){ DUE.at = 0; DUE.a = null; }
function rows(sc){
  if (!books() || (sc && sc.kind === 'pm')) return [];
  return due().map(function(x){ var p = proj(x.pid) || {};
    return { key: 'refund:' + x.pid, drop: 'td:refund:' + x.pid, id: x.pid, src: 'refund', group: 'other', kind: 'refund_due', kindL: 'Refund due', icon: '↩️', title: R.usd(x.amount) + ' back to ' + (s(p.client || p.customer) || 'the customer'),
      pid: x.pid, job: x.job, pm: s(p.pm), step: 'office', waits: 'the office or an admin', since: 0, clock: '', amount: 0, mine: true, escalated: false, chain: x.why + ' Nothing is sent from here.',
      approve: { l: '✅ Refund sent…', f: function(){ sheet(x, 'sent'); } }, coiDeny: { l: '💳 Keep as credit…', f: function(){ sheet(x, 'keep'); } }, open: null, doc: null };
  });
}
W._gcApxExtra = Array.isArray(W._gcApxExtra) ? W._gcApxExtra : []; W._gcApxExtra.push(rows);
function setAdd(r){
  try { if (!r || !r.groups) return r; var L = due(); if (!L.length) return r;
    var g = r.groups.other = arr(r.groups.other), have = {}, n = 0; g.forEach(function(x){ have[s(x.id)] = 1; });
    L.forEach(function(x){ var id = 'refund:' + x.pid; if (have[id]) return; n++; g.push({ id: id, title: '↩️ Refund due: ' + R.usd(x.amount) + ' — ' + x.job, sub: x.why, act: { l: '✅ Refund sent…', f: function(){ sheet(x, 'sent'); } } }); });
    if (n) { r.total = (r.total || 0) + n; r.tip = (s(r.tip) ? s(r.tip) + ' · ' : '') + n + ' refund' + (n === 1 ? '' : 's') + ' due'; }
  } catch (e) { warn(e); } return r;
}
function wrapSet(){
  var f = W._gcApprovalSet; if (typeof f !== 'function' || f.__gcAA) return;
  var w = function(){ return setAdd(f.apply(this, arguments)); }; try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  w.__gcAA = true; W._gcApprovalSet = w; try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {}
}
wrapSet(); wrapChip(); later(function(){ wrapSet(); wrapChip(); }, 4000);

/* the in-page sheet (no pop-ups) */
var INP = 'width:100%;box-sizing:border-box;padding:10px;border:1px solid #cbd5e1;border-radius:9px;font-size:15px;background:#fff;color:#0f172a', LAB = 'display:block;font-size:12px;font-weight:700;color:#334155;margin:10px 0 3px';
var BTN = 'flex:1;min-height:44px;border-radius:10px;border:none;font-weight:800;font-size:15px;cursor:pointer;';
function box(title, html){
  var o = D.querySelector('[data-aa-ov]'); if (o) o.remove();
  o = D.createElement('div'); o.setAttribute('data-aa-ov', '1'); o.setAttribute('data-gc-keep', '1');
  o.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.55);display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;padding:16px;box-sizing:border-box;font-family:Inter,-apple-system,system-ui,sans-serif';
  o.innerHTML = '<div role="dialog" aria-label="' + esc(title) + '" style="background:#fff;color:#0f172a;border-radius:14px;width:100%;max-width:520px;padding:18px;box-sizing:border-box;margin-top:8px"><div style="font-size:18px;font-weight:800">' + esc(title) + '</div>' + html + '<div data-aa="msg" style="font-size:13px;margin-top:8px;min-height:18px;color:#92400e"></div></div>';
  o.addEventListener('click', function(ev){ if (ev.target === o || (ev.target.getAttribute && ev.target.getAttribute('data-aa') === 'x')) o.remove(); }); D.body.appendChild(o); return o;
}
function fld(o, k){ var e = o.querySelector('[data-aa-f="' + k + '"]'); return e ? s(e.value) : ''; }
function methods(){ return ['Check', 'ACH / Transfer', 'Credit card', 'Cash', 'Other'].map(function(m){ return '<option>' + m + '</option>'; }).join(''); }
function sheet(x, how){
  if (!books()) return;
  var p = proj(x.pid); x = p && R.refund.of(p, invs(), cosL()) || x;
  var top = '<div style="font-size:13px;color:#475569;margin-top:2px">' + esc(x.job) + '</div><div style="font-size:14px;margin-top:8px">' + esc(x.why) + ' <b>' + esc(R.usd(x.amount)) + '</b> is due back.</div>', o;
  if (how === 'keep') {
    o = box('💳 Keep as credit', top + '<label style="' + LAB + '">Reason</label><input data-aa-f="why" placeholder="e.g. The customer wants it on the next job" style="' + INP + '"><div style="font-size:12.5px;color:#64748b;margin-top:6px">The card stays away unless the amount grows.</div>'
      + '<div style="display:flex;gap:8px;margin-top:14px"><button type="button" data-aa="x" style="' + BTN + 'background:#e2e8f0;color:#0f172a">Cancel</button><button type="button" data-aa="keep" style="' + BTN + 'background:#15803d;color:#fff">Keep as credit</button></div>');
    o.querySelector('[data-aa="keep"]').onclick = function(){ var why = fld(o, 'why'), msg = o.querySelector('[data-aa="msg"]'); if (why.length < 3) { msg.textContent = 'Type the reason first.'; return; } if (o.__busy) return; o.__busy = 1; msg.textContent = 'Saving…';
      keep(x, why).then(function(ok){ if (!ok) { o.__busy = 0; msg.textContent = 'Not saved — try again.'; return; } o.remove(); toast('💳 Kept as a credit: ' + R.usd(x.amount)); }); };
    return;
  }
  o = box('↩️ Refund sent', top + '<label style="' + LAB + '">How it was sent back</label><select data-aa-f="method" style="' + INP + '">' + methods() + '</select><label style="' + LAB + '">Date</label><input data-aa-f="date" type="date" value="' + esc(R.day()) + '" style="' + INP + '">'
    + '<label style="' + LAB + '">Note (check number …)</label><input data-aa-f="note" style="' + INP + '"><div style="font-size:12.5px;color:#64748b;margin-top:6px">This only records it — nothing is sent to a bank or to the customer.</div>'
    + '<div style="display:flex;gap:8px;margin-top:14px"><button type="button" data-aa="x" style="' + BTN + 'background:#e2e8f0;color:#0f172a">Cancel</button><button type="button" data-aa="sent" style="' + BTN + 'background:#15803d;color:#fff">Record the refund</button></div>');
  o.querySelector('[data-aa="sent"]').onclick = function(){ var msg = o.querySelector('[data-aa="msg"]'); if (o.__busy) return; var d = fld(o, 'date'); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { msg.textContent = 'Pick the date.'; return; } o.__busy = 1; msg.textContent = 'Saving…';
    sent(x.pid, { method: fld(o, 'method'), date: d, note: fld(o, 'note') }).then(function(z){ if (!z.ok) { o.__busy = 0; msg.textContent = z.why || 'Not saved — try again.'; return; } o.remove(); toast('↩️ Refund recorded: ' + R.usd(z.amount)); }); };
}
function keep(x, why){
  var u = meUser(); if (!books()) return Promise.resolve(false);
  return note(x.pid, '💳 ' + R.usd(x.amount) + ' the customer overpaid is kept as a credit — ' + why, { refundKeep: { amount: x.amount, reason: why.slice(0, 300), by: u.name, at: nowIso() } }).then(function(ok){ if (ok) { GONE[x.pid] = x.amount; fresh(); redraw(); } return ok; });
}
async function sent(pid, o){
  if (!books()) return { ok: false, why: 'The office or an admin records a refund.' };
  var p = proj(pid), L = invs(), x = p && R.refund.of(p, L); if (!x) return { ok: false, why: 'This job is no longer overpaid.' };
  var LG = W.gcPaymentLedger; if (!LG || !LG.recordRefund) return { ok: false, why: 'The payment ledger is still loading — try again.' };
  var sp = R.refund.split(p, L, x.amount), u = meUser(), done = 0; if (sp.left > 0.004 || !sp.parts.length) return { ok: false, why: 'The payments on this job do not add up to this refund — open 💵 Payments on the invoice.' };
  for (var i = 0; i < sp.parts.length; i++) {
    var q = sp.parts[i], v = L.filter(function(r){ return s(r.id) === q.id; })[0], n = arr(v && v.payments).filter(function(y){ return +y.amount < 0; }).length;
    var z = await LG.recordRefund(q.id, { id: 'RFND-' + OS._u.h32([pid, q.id, q.amount.toFixed(2), n].join('|')), amount: q.amount, method: o.method, date: o.date, note: ['Refund sent back to the customer', s(o.note)].filter(Boolean).join(' — ').slice(0, 300), by: u.name });
    if (!z || !z.ok) return { ok: false, why: done ? 'Only ' + R.usd(done) + ' was recorded — open 💵 Payments on the invoice.' : (z && z.why) || 'Not saved — try again.' }; done = r2(done + q.amount);
  }
  await note(pid, '↩️ Refund ' + R.usd(done) + ' sent back to the customer (' + s(o.method) + ', ' + s(o.date) + ')' + (s(o.note) ? ' — ' + s(o.note).slice(0, 160) : '')); fresh(); later(redraw, 300); return { ok: true, amount: done };
}

/* ── D. a payment → its own invoice ── */
var PP = { list: [], at: 0 };   /* the CRM's payment list as this computer has it */
function loadPP(){ return Promise.resolve(W.idbGet ? W.idbGet('projectPayments') : null).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } PP.list = arr(v); PP.at = Date.now(); return PP.list; }, function(){ return PP.list; }); }
function patchPP(id, f){
  return loadPP().then(function(L){ var hit = false, out = L.map(function(x){ if (s(x.id) !== s(id)) return x; hit = true; return Object.assign({}, x, f, { updatedAt: nowIso() }); }); if (!hit) return false;
    PP.list = out; try { if (Array.isArray(crm().projectPayments)) crm().projectPayments = out; } catch (e) {} return Promise.resolve(W.idbSet ? W.idbSet('projectPayments', out) : null).then(function(){ try { if (W._supaUpsert) W._supaUpsert('projectPayments', out); } catch (e) {} return true; }); });
}
function carried(id){ id = s(id); return invs().some(function(v){ return s(v.fromPayment) === id || arr(v.payments).concat(arr(v.voidedPayments)).some(function(x){ return s(x.id) === id || s(x.paymentId) === id; }); }); }
var DRAFT = /draft|pm_review|review/i, DEAD = /void|cancel|archiv|delet|declin|reject|written.?off/i;
function openInvs(pid){ var p = proj(pid); return p ? invs().filter(function(r){ return I.ofJob(r, p) && I.isCustomer(r) && !r.archived && !r.deleted && !DEAD.test(s(r.status)) && I.balance(r) > 0.005; }) : []; }
/* the open invoice a payment on this job is for: the one with that balance, else the only open one it fits in. 'ask' = more than one could be */
function fits(pid, amt){
  var L = openInvs(pid), live = L.filter(function(r){ return !DRAFT.test(s(r.status)); }), ex = live.filter(function(r){ return Math.abs(I.balance(r) - amt) < 0.005; }); if (ex.length === 1) return ex[0];
  if (live.length === 1 && I.balance(live[0]) > amt - 0.005) return live[0];
  if (ex.length > 1 || live.some(function(r){ return I.balance(r) > amt - 0.005; })) return 'ask';
  var d = L.filter(function(r){ return DRAFT.test(s(r.status)) && Math.abs(I.balance(r) - amt) < 0.005; }); return d.length === 1 ? d[0] : null;
}
function addInv(v){
  if (!v || typeof W._setInvoices !== 'function') return false; if (carried(v.fromPayment) || invs().some(function(x){ return s(x.id) === s(v.id); })) return true;
  W._setInvoices(function(l){ l = Array.isArray(l) ? l : []; return l.some(function(r){ return r && s(r.id) === s(v.id); }) ? l : l.concat([v]); });
  try { if (Array.isArray(crm().invoices) && !crm().invoices.some(function(x){ return x && s(x.id) === s(v.id); })) crm().invoices = crm().invoices.concat([v]); } catch (e) {} fresh(); return true;
}
function putOn(inv, row, more){
  var g = R.payinv.addTo(inv, row); if (!g) return true; g.updatedAt = nowIso(); if (typeof W._setInvoices !== 'function') return false;
  W._setInvoices(function(l){ return (Array.isArray(l) ? l : []).map(function(x){ return x && s(x.id) === s(inv.id) ? Object.assign({}, x, R.payinv.addTo(x, row) || {}, { updatedAt: g.updatedAt }, more ? more(x) : {}) : x; }); }); fresh(); return true;
}
/* a payment with no invoice: decided in one place (acctans-core.js payinv.plan), saved here. online = the portal payment's id */
function plan(pay, pid, o){ var p = proj(pid); return p ? R.payinv.plan(pay, p, invs(), cosL(), o) : null; }
function book(pay, pid, o, online){
  var pl = plan(pay, pid, o), ons = function(v){ return online ? { onlinePays: (Array.isArray(v.onlinePays) ? v.onlinePays : []).concat([online]) } : {}; }; if (!pl || pl.act === 'have') return pl;
  if (pl.act === 'put') return putOn(invs().filter(function(v){ return s(v.id) === pl.on; })[0], pl.row, ons) ? pl : null;
  return addInv(Object.assign(pl.invoice, ons(pl.invoice))) ? pl : null;
}
function full(pid){ var p = proj(pid), n = p ? R.payinv.room(p, invs(), cosL()) : null; return n != null && n <= 0.005; }
function settle(pay, pid, by){   /* → { inv, made, how } | { ask } | null */
  var p = proj(pid), amt = R.payinv.amount(pay); if (!p || !(amt > 0)) return null;
  var f = fits(pid, amt); if (f === 'ask') return { ask: true };
  if (f) return putOn(f, { id: s(pay.id), paymentId: s(pay.id), type: 'Payment', amount: amt, date: s(pay.date).slice(0, 10) || R.day(), method: s(pay.method), note: s(pay.note || pay.memo), by: by, at: nowIso() }) ? { inv: f } : null;
  var pl = book(pay, pid, { by: by }); return pl ? { inv: pl.invoice, made: true, how: R.payinv.said(pl) } : null;
}
function numOf(v){ return s(v.invNum || v.num || v.number) || (v.fromPayment ? '' : s(v.id)); }
/* an online payment (gc_portal_payments) that names no invoice, or one that is gone. → the ones finished here; one that fits an open invoice only gets its invId */
function online(list, done){
  var out = []; if (!invs().length && !arr(crm().projects).length) return out;
  arr(list).forEach(function(e){
    if (e.status !== 'paid' || !s(e.id) || !s(e.pid) || done[e.id] || !(+e.amount > 0) || !proj(e.pid)) return;
    var vo = s(e.invId) && invs().some(function(v){ return s(v.id) === s(e.invId) && I.isDead(v); });   /* patch INVVOID: it was voided meanwhile: the money goes to the open one, or gets its own */
    if (s(e.invId) && !vo && (invs().some(function(v){ return s(v.id) === s(e.invId); }) || !invs().length || Date.now() - (Date.parse(s(e.paidAt)) || Date.now()) < 864e5)) return;   /* it is there, or may still be on its way to this computer */
    if (invs().some(function(v){ return arr(v.payments).some(function(x){ return s(x.id) === 'PMT-' + s(e.id); }) || (Array.isArray(v.onlinePays) && v.onlinePays.map(String).indexOf(s(e.id)) >= 0); })) { done[e.id] = nowIso(); return; }
    var amt = r2(e.amount), f = fits(e.pid, amt); if (f === 'ask') f = openInvs(e.pid).filter(function(r){ return Math.abs(I.balance(r) - amt) < 0.005; }).sort(function(a, b){ return s(a.date).localeCompare(s(b.date)); })[0] || null;
    if (f) { e.invId = s(f.id); e.invNum = numOf(f); return; }
    var pl = book({ id: 'PMT-' + s(e.id), amount: amt, date: R.day(Date.parse(s(e.paidAt)) || Date.now()), method: e.method === 'ach' ? 'Bank / ACH (online)' : e.method === 'card' ? 'Card (online)' : s(e.method) || 'Online', note: 'Paid in the customer portal' }, e.pid, { by: 'Customer portal (online payment)' }, s(e.id));
    if (!pl) return; e.invId = s(pl.invoice.id); done[e.id] = nowIso(); out.push(e);
    note(e.pid, '💳 Paid online in the customer portal: ' + R.usd(amt) + ' — ' + R.payinv.said(pl) + '.');
  });
  return out;
}
/* 📥 Needs a job: customer payments with no job (never guessed) */
function needs(){
  if (!books()) return []; if (Date.now() - PP.at > 15000) { PP.at = Date.now(); loadPP(); }
  return PP.list.filter(function(x){ var t = Date.parse(s(x.createdAt || x.at || x.recordedAt)); return R.payinv.amount(x) > 0 && s(x.id) && !x.deleted && !x.void && !x.notOurs && !s(x.invId || x.invoiceId || x._linkedInv) && !/void|bounced|reversed|failed|returned|declined/i.test(s(x.status)) && !proj(x.pid || x.projectId || x.jobId) && !(isFinite(t) && Date.now() - t < 18e5) && !carried(x.id); })
    .map(function(x){ return { k: 'pay', id: s(x.id), at: s(x.date || x.createdAt), who: s(x.payer || x.customer || x.client || x.from || x.method) || 'payer unknown', amt: R.payinv.amount(x), what: 'Customer payment', why: 'no job on it — pick the job; with no open invoice there, a paid invoice is made for it', top: [], pay: x }; });
}
function place(it, pid){
  if (!pid || !proj(pid)) return ''; var x = settle(it.pay, pid, meUser().name); if (!x) return '';
  patchPP(it.id, Object.assign({ pid: s(pid), matchedBy: meUser().name, matchedAt: nowIso() }, x.inv ? { invId: s(x.inv.id) } : {})).catch(warn);
  note(pid, '💵 Payment ' + R.usd(it.amt) + ' put on this job by ' + meUser().name + (x.made ? ' — ' + x.how : x.inv ? ' — on invoice ' + numOf(x.inv) : ' — the office picks which invoice')); return 'ok';
}
function notOurs(id){ patchPP(id, { notOurs: true, notOursBy: meUser().name, notOursAt: nowIso() }).catch(warn); PP.list = PP.list.filter(function(x){ return s(x.id) !== s(id); }); }
/* 💵 Record a payment on a job with nothing open: the payment and its paid invoice */
function recordOn(pid){
  var p = proj(pid); if (!p) { box('💵 Record a customer payment', '<div style="font-size:14px;margin-top:8px">No customer invoice has money open. Open the job the payment is for and tap 💵 Record a payment there — the CRM makes the paid invoice for it.</div><div style="display:flex;margin-top:14px"><button type="button" data-aa="x" style="' + BTN + 'background:#15803d;color:#fff">OK</button></div>'); return; }
  var o = box('💵 Record a customer payment', '<div style="font-size:13px;color:#475569;margin-top:2px">' + esc(p.name) + '</div><div style="font-size:13px;margin-top:6px">No invoice is open on this job. ' + (full(pid) ? 'The contract is all billed, so the payment goes on the last paid invoice.' : 'Saving makes one for this payment, already paid.') + '</div><label style="' + LAB + '">Amount received</label><input data-aa-f="amt" type="number" inputmode="decimal" step="0.01" min="0" style="' + INP + '">'
    + '<label style="' + LAB + '">Date</label><input data-aa-f="date" type="date" value="' + esc(R.day()) + '" style="' + INP + '"><label style="' + LAB + '">Method</label><select data-aa-f="method" style="' + INP + '">' + methods() + '</select><label style="' + LAB + '">Check / ref #</label><input data-aa-f="ref" style="' + INP + '">'
    + '<div style="display:flex;gap:8px;margin-top:14px"><button type="button" data-aa="x" style="' + BTN + 'background:#e2e8f0;color:#0f172a">Cancel</button><button type="button" data-aa="rec" style="' + BTN + 'background:#15803d;color:#fff">Record payment</button></div>');
  var id = 'PAY-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  o.querySelector('[data-aa="rec"]').onclick = function(){ var a = r2(fld(o, 'amt')), msg = o.querySelector('[data-aa="msg"]'); if (!(a > 0)) { msg.textContent = 'Type the amount received.'; return; } if (o.__busy) return; o.__busy = 1;
    var ref = fld(o, 'ref'), pl = book({ id: id, amount: a, date: fld(o, 'date'), method: fld(o, 'method'), checkNo: ref, note: ref ? 'Ref ' + ref : '' }, pid, { by: meUser().name }); if (!pl) { o.__busy = 0; msg.textContent = 'Not saved — try again.'; return; }
    note(pid, '💵 Payment ' + R.usd(a) + (ref ? ' (' + fld(o, 'method') + ' #' + ref + ')' : '') + ' received — ' + R.payinv.said(pl) + '.'); o.remove(); toast('💵 Payment recorded: ' + R.usd(a)); };
}
/* 🧾 Record a check → money received on a job: on the open invoice it fits, else its own paid invoice; when more than one invoice could be it, it is kept on
   the payment list and the office is asked which one. → what was done, in words ('' = not saved) */
function received(pid, o){
  var p = proj(pid), a = r2(o && o.amount), by = meUser().name; if (!p || !(a > 0)) return '';
  var pay = { id: s(o.id) || 'PAY-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase(), pid: s(pid), amount: a, date: s(o.date) || R.day(), method: 'Check', note: s(o.ref), createdAt: nowIso(), recordedBy: by }, x = settle(pay, pid, by); if (!x) return '';
  if (x.ask) loadPP().then(function(L){ L = L.concat([pay]); PP.list = L; try { if (Array.isArray(crm().projectPayments)) crm().projectPayments = L; } catch (e) {} return Promise.resolve(W.idbSet ? W.idbSet('projectPayments', L) : null).then(function(){ if (W._supaUpsert) W._supaUpsert('projectPayments', L); }); }).catch(warn);
  var how = x.made ? x.how : x.ask ? 'more than one invoice is open — ✅ Approvals asks which one' : 'on invoice ' + numOf(x.inv);
  note(pid, '💵 Payment ' + R.usd(a) + (s(o.ref) ? ' (' + s(o.ref).slice(0, 60) + ')' : '') + ' received — ' + how + '.'); return how;
}
/* an approved server change (create_invoice) for a payment: the invoice made here when the server did not send one, the payment's own row told */
function serverMade(d){
  var pay = d.payment || {}, v = d.invoice, pid = s(v ? v.pid : d.pid || pay.pid), p = proj(pid); if (!p || (s(d.on) && !invs().some(function(x){ return s(x.id) === s(d.on); }))) return null;   /* waits until they are on this computer */
  var row = v ? arr(v.payments)[0] || {} : pay, pl = book(row, pid, { by: s(v ? row.by : d.by) || 'CRM', own: d.own === true }); if (!pl) return R.payinv.amount(row) > 0 ? null : { ok: false, note: 'no amount on the payment' };
  link({ id: pl.invoice.id, pid: pid, fromPayment: s(v ? v.fromPayment : R.payinv.payId(pay, pid)) }, pay); if (pl.act === 'have') return { ok: true, note: 'already there' };
  note(pid, '💵 Payment ' + R.usd(R.payinv.amount(row)) + ' had no invoice — ' + R.payinv.said(pl) + '.'); return { ok: true, note: 'payment recorded: ' + pl.act };
}
function link(v, pay){
  if (!pay.onJob) { patchPP(v.fromPayment, { invId: s(v.id), pid: s(v.pid) }).catch(warn); return; }
  var p = proj(v.pid); if (!p || typeof W._gcxPatchJob !== 'function') return; var f = {}, n = {};
  ['drawPayments', 'payments'].forEach(function(k){ if (!Array.isArray(p[k])) return; var hit = false, L = p[k].map(function(x){ if (!x || typeof x !== 'object' || s(x.invId)) return x; var key = [s(x.date || x.at).slice(0, 10), R.payinv.amount(x), s(x.method), s(x.note || x.memo)].join('|'); if (!s(x.id)) n[key] = (n[key] || 0) + 1; if (R.payinv.payId(x, s(p.id), n[key] || 1) !== s(v.fromPayment)) return x; hit = true; return Object.assign({}, x, { id: s(v.fromPayment), invId: s(v.id) }); }); if (hit) f[k] = L; });
  if (Object.keys(f).length) Promise.resolve(W._gcxPatchJob(s(p.id), f, 'payment on its invoice')).catch(warn);
}
later(loadPP, 3000); try { W.addEventListener('gc-sync-updated', function(){ PP.at = 0; fresh(); }); } catch (e) {}

W._gcAcctAns = { held: heldInv, due: due, sheet: sheet, sent: sent, say: toast, keep: keep, online: online, needs: needs, place: place, notOurs: notOurs, recordOn: recordOn, received: received, serverMade: serverMade, fits: fits, plan: plan, full: full, state: function(){ return { due: due(), needs: needs().length, holdOn: R.hold.on(), seen: Array.isArray(W._gcInvSeen) ? W._gcInvSeen.length : null }; } };
try { console.log('[GC] Accounting answers ready: refund due, payments become paid invoices, waiting invoices stay hidden from the customer (patch ACCTANS)'); } catch (e) {}
})(window, document);
