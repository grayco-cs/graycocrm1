/* ============================================================================
   GrayCo — Edit and Void on an invoice, and no doubles   (patch INVVOID, owner 12/28)   /invvoid.js

   "Need an edit void or delete when we accidentally do 2 invoices we just did an accidental one."
   · Every customer invoice on the job page and in the phone's money sheet has Edit and Void. Admins and the office on every invoice; a PM on his own
     jobs' invoices that are not paid. Superintendents, assistant PMs, field people and the marketing manager get nothing.
   · Void asks why in the page. The invoice stays in the list, crossed out, with who, when and why, and "Put it back" restores what was there.
     It is never deleted. Its paper in the documents and its accounting line go with it and come back with it.
   · Money on it is never dropped: a real payment is moved to another invoice of the job (the person chooses) or the void stops. When both copies carry
     the same payment the person says if it is the same money. An online payment stays where the customer paid it.
   · A second invoice for the same job, amount and type or number is asked about in the page. Pressing Save twice makes one.
   Nothing is sent to anyone. No timer. API: window._gcInvVoid
   ========================================================================== */
(function (W, D) {
'use strict';
if (!W || !D || W._gcInvVoid) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, BUSY = {}, P = null, Q = null;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(n){ return Math.round(num(n) * 100) / 100; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return '$' + r2(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function day(v){ v = s(v); if (!v) return ''; var d = new Date(v.length === 10 ? v + 'T12:00:00' : v); return isNaN(d) ? v : d.toLocaleDateString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', year: 'numeric' }); }
function today(){ return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); }
function warn(e){ try { console.warn('[GC INVVOID]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function M(){ return W.GCOneSrc && W.GCOneSrc.inv; }
function live(){ return arr(crm().invoices); }
function invOf(id){ return live().filter(function(x){ return s(x.id) === s(id); })[0] || null; }
function jobOf(iv){ var id = s(iv && (iv.pid || iv.projectId)); return id ? arr(crm().projects).filter(function(p){ return s(p.id) === id; })[0] || null : null; }
function amtOf(iv){ return num(iv.amt != null && iv.amt !== '' ? iv.amt : iv.amount); }
function isOff(iv){ return W._gcInvOff ? W._gcInvOff(iv) : !!(iv && (iv.deleted === true || iv.archived === true || /void|deleted|declined|denied|cancel|rejected/.test(low(iv.status)))); }
function isPaid(iv){ var m = M(); return m ? m.paid(iv) : /^paid/.test(low(iv && iv.status)); }
function kind(iv){ return s(iv.drawType) || s(iv.desc) || 'Invoice'; }
function isClient(iv){ return !!iv && (iv.type === 'client' || (!iv.type && !iv.sub && !iv.subId)); }
function me(){ var e = ''; try { e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (x) {}
  var u = arr(crm().users).filter(function(x){ return e && low(x.email) === e; })[0]; return { email: e, name: s(u && u.name) || e || 'staff', role: s(u && u.role), pay: low(u && u.payType) }; }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
/* who may change an invoice: by role */
function books(){ var u = me(); if (!u.email) return false; try { if (W._gcNoCustMoney && W._gcNoCustMoney()) return false; } catch (e) {} return isAdmin() || /^(admin|owner)$/i.test(u.role) || u.pay === 'owner' || /office|bookkeep|account/i.test(u.role); }
function ownPm(iv){ var u = me(), p = jobOf(iv); if (!u.email || !p) return false; try { if (W._gcNoCustMoney && W._gcNoCustMoney()) return false; } catch (e) {}
  if (/\bapm\b|assistant p|superintendent|supervisor|^super\b|marketing|field|labor|crew|technician/i.test(u.role)) return false;
  return (!!s(p.pmEmail) && low(p.pmEmail) === u.email) || (!s(p.pmEmail) && !!u.name && low(p.pm || p.projectManager) === low(u.name)) || (!!u.name && low(p.pm || p.projectManager) === low(u.name)); }
function may(iv){ if (!isClient(iv)) return false; if (books()) return true; if (!ownPm(iv)) return false;
  if (isOff(iv)) return !(iv.voidWas && isPaid(Object.assign({}, iv, { archived: false }, iv.voidWas)));   /* he puts back what was not paid */
  return !isPaid(iv); }
function mayNew(pid){ return books() || ownPm({ pid: pid }); }

/* ── the look ── */
function css(){ if (D.getElementById('gc-iv-css')) return; var t = D.createElement('style'); t.id = 'gc-iv-css';
  t.textContent = '#gc-iv{position:fixed;inset:0;z-index:2147483200;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box}'
    + '#gc-iv .b{background:#fff;color:#0f172a;border-radius:14px;width:min(480px,100%);max-height:92vh;overflow:auto;padding:18px;box-sizing:border-box;font:400 15px/1.45 Inter,Arial,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.3)}'
    + '#gc-iv h3{margin:0 0 4px;font-size:18px;color:#0f172a}#gc-iv p{margin:8px 0;color:#334155}#gc-iv .who{color:#475569;font-size:14px;overflow-wrap:anywhere}'
    + '#gc-iv .n{background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:9px 11px;margin:10px 0;color:#78350f;overflow-wrap:anywhere}#gc-iv .n b{color:#78350f}#gc-iv .n.i{background:#f8fafc;border-color:#e2e8f0;color:#334155}#gc-iv .n.i b{color:#0f172a}'
    + '#gc-iv .q{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 8px}#gc-iv button{min-height:44px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font:600 15px Inter,Arial,sans-serif;padding:8px 14px;cursor:pointer}'
    + '#gc-iv .q button.on{background:#ecfdf5;border-color:#15803d;color:#14532d;box-shadow:inset 0 0 0 1px #15803d}#gc-iv button.go{background:#b91c1c;border-color:#b91c1c;color:#fff}#gc-iv button.ok{background:#15803d;border-color:#15803d;color:#fff}#gc-iv button:disabled{opacity:.6;cursor:default}'
    + '#gc-iv input[type=text]{width:100%;min-height:44px;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:10px;padding:8px 12px;font:400 16px Inter,Arial,sans-serif;color:#0f172a;background:#fff}'
    + '#gc-iv label{display:flex;gap:9px;align-items:flex-start;min-height:40px;padding:9px 11px;border:1px solid #e2e8f0;border-radius:10px;margin:6px 0;cursor:pointer;background:#fff;color:#0f172a;box-sizing:border-box}#gc-iv label.on{border-color:#15803d;background:#ecfdf5}#gc-iv label input{margin:3px 0 0;width:18px;height:18px;flex:none}'
    + '#gc-iv .f{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}#gc-iv .f button{flex:1 1 150px}#gc-iv .e{color:#b91c1c;font-weight:600;min-height:20px;margin:8px 0 0}'
    + '.gc-iv-b{background:#fff;border:1px solid #94a3b8;color:#334155;border-radius:4px;padding:3px 8px;cursor:pointer;font:600 10px Inter,Arial,sans-serif;white-space:nowrap}.gc-iv-b.v{border-color:#fca5a5;color:#b91c1c}.gc-iv-b.k{border-color:#86efac;color:#15803d}'
    + 'tr.gc-iv-off .gc-pd-btn{display:none!important}tr.gc-iv-off td{color:#64748b!important}tr.gc-iv-off td.x,tr.gc-iv-off td.x *{color:#64748b!important;text-decoration:line-through!important}tr[data-iv-note] td{color:#64748b!important;font-size:12px;padding-top:0!important}tr[data-iv-note] .w{overflow-wrap:anywhere}'
    + '.gc-iv-l{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:flex-end;margin:-2px 0 8px}.gc-iv-l .gc-iv-b{min-height:40px;font-size:14px;padding:6px 16px;border-radius:9px}.gc-iv-l .w{flex:1 1 170px;font-size:12.5px;color:#64748b;overflow-wrap:anywhere}.gcfp-line.gc-iv-off span,.gcfp-line.gc-iv-off b{text-decoration:line-through;color:#64748b!important}'
    + '@media (max-width:640px){#gc-iv{align-items:flex-end;padding:0}#gc-iv .b{width:100%;border-radius:16px 16px 0 0;padding-bottom:22px}}';
  (D.head || D.documentElement).appendChild(t); }
function toast(m, bad){ css(); var t = D.getElementById('gc-iv-toast'); if (t) t.remove(); t = D.createElement('div'); t.id = 'gc-iv-toast'; t.setAttribute('role', 'status'); t.setAttribute('data-gc-keep', '1'); t.textContent = m;
  t.style.cssText = 'position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:2147483600;max-width:min(92vw,460px);box-sizing:border-box;padding:12px 16px;border-radius:12px;font:600 14px/1.4 Inter,Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.18);'
    + (bad ? 'background:#fff7ed;color:#9a3412;border:1px solid #fdba74' : 'background:#ecfdf5;color:#065f46;border:1px solid #6ee7b7');
  D.body.appendChild(t); ST.call(W, function(){ t.remove(); }, bad ? 9000 : 5000); }
function shell(html, on){ css(); close(); var o = D.createElement('div'); o.id = 'gc-iv'; o.setAttribute('data-gc-keep', '1'); o.innerHTML = '<div class="b" role="dialog" aria-modal="true">' + html + '</div>';
  o.addEventListener('click', function(e){ if (e.target === o) { if (!(P && P.busy)) on('stop'); return; } var b = e.target.closest && e.target.closest('[data-iv]'); if (b && b.tagName === 'BUTTON') { e.preventDefault(); on(b.getAttribute('data-iv'), b); } });
  o.addEventListener('keydown', function(e){ if (e.key === 'Escape' && !(P && P.busy)) { e.stopPropagation(); on('stop'); } });
  D.body.appendChild(o); return o; }
function close(){ var o = D.getElementById('gc-iv'); if (o) o.remove(); }

/* ── the buttons on a row ── */
function b1(k, id, l, c){ return '<button type="button" class="gc-iv-b ' + (c || '') + '" data-iv="' + k + ':' + esc(id) + '">' + l + '</button>'; }
function buttons(iv){ css(); if (!iv || isOff(iv) || !may(iv)) return ''; return b1('edit', iv.id, 'Edit') + b1('void', iv.id, 'Void', 'v'); }
function said(iv){ var by = s(iv.voidedBy || iv.archivedBy), at = s(iv.voidedAt || iv.archivedAt), why = s(iv.voidWhy || iv.archivedWhy); return 'Voided' + (by ? ' by ' + by : '') + (at ? ' on ' + day(at) : '') + (why ? ': ' + why : ''); }
/* under a voided one: who, when, why, Put it back */
function late(iv){ var m = M(), l = m && m.voidMoney ? m.voidMoney(iv) : [], t = r2(l.reduce(function(a, x){ return a + pay(x); }, 0)); return l.length ? money(t) + ' came in on it after it was voided and is in no total. Put it back to count it.' : ''; }
function note(iv){ css(); if (!isOff(iv)) return ''; var x = late(iv), b = may(iv) ? ' ' + b1('back', iv.id, 'Put it back', 'k') : ''; return '<span class="w">' + esc(said(iv)) + (x ? '<b style="display:block;color:#b45309">' + esc(x) + '</b>' : '') + '</span>' + b; }
/* the Invoices page: a voided row, and Void in the place of the bin (an invoice is never deleted) */
function pageVoid(iv){ css(); return iv && !isOff(iv) && may(iv) ? b1('void', iv.id, 'Void', 'v') : ''; }
function noteRow(iv, cols){ var h = note(iv); return h ? '<tr data-iv-note="' + esc(iv.id) + '"><td colspan="' + (cols || 7) + '">' + h + '</td></tr>' : ''; }
function phone(iv){ var h = isOff(iv) ? note(iv) : buttons(iv); return h ? '<div class="gc-iv-l">' + h + '</div>' : ''; }
D.addEventListener('click', function(e){ var b = e.target && e.target.closest ? e.target.closest('.gc-iv-b[data-iv]') : null; if (!b) return; e.preventDefault(); e.stopPropagation(); var v = b.getAttribute('data-iv'), i = v.indexOf(':'), k = v.slice(0, i), id = v.slice(i + 1);
  if (k === 'edit') { shut(b); if (W._gcInvoiceEditor) W._gcInvoiceEditor(id); } else if (k === 'void') ask(id); else if (k === 'back') back(id); }, true);
function shut(b){ var sh = b.closest('.gcfp-sheet,[data-gcfp-sheet]'); if (sh) sh.remove(); }

/* ── reading: the list and the payments ── */
async function ledger(){ var v = null; try { v = W.idbGet ? await W.idbGet('invoicePayments') : null; if (typeof v === 'string') v = JSON.parse(v); } catch (e) { v = null; } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
async function all(){ var v = null; try { v = W.idbGet ? await W.idbGet('invs') : null; } catch (e) {} var m = M(); return m && m.mergeLive ? m.mergeLive(live(), arr(v)) : live().length ? live() : arr(v); }
function pay(x){ return r2(x.amount != null && x.amount !== '' ? x.amount : x.amt); }
function gone(x){ return x.deleted === true || x.voided === true || /void|bounced|reversed|failed|returned|declined/.test(low(x.status)); }
/* the real payments on one invoice: its own rows, the payment list's, and one that is only written in its fields (check no., Payment details, a part paid total).
   Only marked "paid" with nothing behind it = no real payment. */
function real(iv, led){
  var m = M(), L = arr(led[iv.id]).filter(function(x){ return !gone(x) && Math.abs(pay(x)) > 0.004; }), y = m && m.withLedger ? m.withLedger(iv, L) : iv, R = (m ? m.rows(y) : arr(y.payments)).filter(function(x){ return Math.abs(pay(x)) > 0.004; }).slice();
  L.forEach(function(x){ if (!R.some(function(z){ return (s(z.id) && s(z.id) === s(x.id)) || (Math.abs(pay(z) - pay(x)) < 0.005 && Math.abs(gap(z, x)) <= 1 && !(m && m.otherCheck(z, x))); })) R.push(x); });
  if (!R.length) { var i = iv.payInfo && typeof iv.payInfo === 'object' && !iv.payInfo.none ? iv.payInfo : {}, no = s(iv.checkNo || iv.paidCheckNo || i.ref), way = s(i.method || iv.payMethod), got = m ? m.got(iv) : isPaid(iv) ? amtOf(iv) : num(iv.amountPaid || iv.partialPaid), on = m && m.onlineIds ? m.onlineIds(iv).length > 0 : arr(iv.onlinePays).length > 0;
    if (got > 0.004 && (!isPaid(iv) || no || way || on || s(iv.paymentId) || Object.keys(i).length)) R.push({ id: 'F-' + s(iv.id), type: 'Payment', amount: got, date: s(iv.paidDate || iv.lastPaidDate || i.date || iv.date).slice(0, 10), method: way || (on ? 'Online' : no ? 'Check' : ''), checkNo: no, note: s(i.note), field: true, portalPay: on ? 'field' : '' }); }
  return R; }
function gap(a, b){ var x = Date.parse(s(a.date || a.at).slice(0, 10)), y = Date.parse(s(b.date || b.at).slice(0, 10)); return isNaN(x) || isNaN(y) ? 0 : (x - y) / 864e5; }
function online(x){ return !!s(x.portalPay) || /^PMT-/.test(s(x.id)) || /online|stripe/i.test(s(x.method)); }
function how(x){ var n = s(x.checkNo || x.ref), t = [s(x.method), n && !/check/i.test(s(x.method)) ? n : n ? '#' + n.replace(/^#/, '') : '', s(x.note)].filter(Boolean).join(', '); return money(pay(x)) + (t ? ' · ' + t : '') + (s(x.date || x.at) ? ' · ' + day(s(x.date || x.at).slice(0, 10)) : ''); }
function word(iv){ return kind(iv) + ' for ' + money(amtOf(iv)) + (s(iv.date) ? ' from ' + day(iv.date) : ''); }
function out(iv){ return !/^(draft|pending|pm_review|)$/.test(low(iv.status)) || !!s(iv.sentDate); }

/* ── saving: the changed invoices in one write, on the screen, the disk and the cloud ── */
function after(x){ var t = Date.now(), u = Math.max(Date.parse(s(x && x.updatedAt)) || 0, Date.parse(s(x && x.savedAt)) || 0); return new Date(u >= t ? u + 1 : t).toISOString(); }
async function save(ch, led, what){
  var ids = Object.keys(ch), by = me().name, l = (await all()).map(function(x){ return ch[x.id] ? Object.assign({}, x, ch[x.id]) : x; });
  W.__GC_MANUAL_SAVE__ = true; try { if (W._gcManualNow) W._gcManualNow(what || 'an invoice'); } catch (e) {} try { if (W._gcHerOwnNow) W._gcHerOwnNow(); } catch (e) {}
  try {
    if (led) { try { if (W.idbSet) await W.idbSet('invoicePayments', led); if (W._supaUpsert) W._supaUpsert('invoicePayments', led); } catch (e) { warn(e); } }
    if (W.idbSet) await W.idbSet('invs', l);
    var map = function(p){ return arr(p).map(function(x){ return ch[x.id] ? Object.assign({}, x, ch[x.id]) : x; }); };
    if (typeof W._setInvoices === 'function') W._setInvoices(map); try { if (W._crm && Array.isArray(W._crm.invoices)) W._crm.invoices = map(W._crm.invoices); } catch (e) {}
    ids.forEach(function(id){ var f = Object.assign({}, ch[id]); delete f.payments; delete f.voidedPayments; try { if (W._gcDecide) W._gcDecide('invs', id, f, { by: by, what: what, at: ch[id].updatedAt, nullIsClear: false }); } catch (e) { warn(e); } });
    if (W._supaUpsert) W._supaUpsert('invs', l);
    try { if (W._gcTabChangeSync) W._gcTabChangeSync('an invoice was saved'); } catch (e) {}   /* up now, not at the next tab change: the customer's page and the other computers follow */
  } finally { ST.call(W, function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500); }
}
async function docs(fn){ try { var v = W.idbGet ? await W.idbGet('projectDocs') : null, l = arr(v), have = {}; l.forEach(function(d){ have[s(d.id)] = 1; }); arr(crm().projectDocs).forEach(function(d){ if (s(d.id) && !have[s(d.id)]) l.push(d); });
  var ch = fn(l) || {}, n = Object.keys(ch).length; if (!n) return; var map = function(p){ return arr(p).map(function(d){ return ch[d.id] || d; }); }, next = map(l);
  if (W.idbSet) await W.idbSet('projectDocs', next); if (typeof W._setProjectDocs === 'function') W._setProjectDocs(function(p){ var q = map(p), h = {}; q.forEach(function(d){ h[s(d.id)] = 1; }); Object.keys(ch).forEach(function(k){ if (!h[k]) q.push(ch[k]); }); return q; });
  try { if (W._crm && Array.isArray(W._crm.projectDocs)) W._crm.projectDocs = map(W._crm.projectDocs); } catch (e) {} if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) { warn(e); } }
/* the paper it was filed as: by its number, or (older ones, filed without it) the one with the same job, amount and words */
function papers(l, iv){ var a = l.filter(function(d){ return s(d.invId || d.invoiceId) === s(iv.id) && s(d.source) !== 'portal-payment'; }); if (a.length) return a;
  return l.filter(function(d){ return s(d.pid) === s(iv.pid) && !s(d.invId || d.invoiceId) && s(d.type) === 'invoice' && s(d.by) === 'Invoices' && d.docArchived !== true && d.deleted !== true && Math.abs(num(d.amount) - amtOf(iv)) < 0.005 && s(d.note) === s(iv.desc); }).slice(0, 1); }
function hide(iv, by, at, why){ return docs(function(l){ var o = {}, S = W.GCDocSuper; papers(l, iv).forEach(function(d){ if (d.docArchived === true) return; var a = { at: at, by: by, why: 'invoice voided: ' + why }; o[d.id] = Object.assign({}, S && S.archive ? S.archive(d, a) : Object.assign({}, d, { docArchived: true, archivedAt: at, archivedBy: by, archivedWhy: a.why, updatedAt: at }), { voidInv: s(iv.id) }); }); return o; }); }
function show(iv, by, at){ return docs(function(l){ var o = {}, S = W.GCDocSuper; l.forEach(function(d){ if (s(d.voidInv) !== s(iv.id) || d.docArchived !== true) return; o[d.id] = Object.assign({}, S && S.restore ? S.restore(d, { at: at, by: by }) : Object.assign({}, d, { docArchived: false, updatedAt: at }), { voidInv: '' }); }); return o; }); }
/* accounting: its line goes (kept on the invoice) and comes back as it was; then the CRM's own check of the lines */
async function regOut(id){ var k = []; try { k = arr(W.idbGet ? await W.idbGet('gcAcctRegister') : []).filter(function(r){ return s(r.srcInvId) === s(id) && !r.deleted; }).map(function(r){ var c = Object.assign({}, r); ['fileData', '_files'].forEach(function(f){ delete c[f]; }); return c; }); } catch (e) { warn(e); } return k.slice(0, 3); }
function recon(ms){ ST.call(W, function(){ try { if (W._gcReconcileAccounting) W._gcReconcileAccounting(); } catch (e) { warn(e); } }, ms || 600); }
function drawNo(iv){ var m = /^draw\s*#?\s*(\d+)/i.exec(s(iv.drawType)); return m ? +m[1] : /^deposit/i.test(s(iv.drawType)) ? 1 : 0; }
function redraw(){ try { D.dispatchEvent(new Event('gc:inv-sent')); } catch (e) {}
  var m = D.getElementById('gc-projinv-mount'); if (m && W._gcProjInvDraw) { try { W._gcProjInvDraw(); } catch (e) {} }
  var sh = D.querySelector('[data-iv-sheet]'); if (sh && W._gcFpMoney) { var p = jobOf({ pid: sh.getAttribute('data-iv-sheet') }), o = sh.closest('[data-iv-root]') || sh.parentElement; if (p) { if (o) o.remove(); try { W._gcFpMoney.sheet(p); } catch (e) {} } }
  try { if (W._gcBustTodoCache) W._gcBustTodoCache(); } catch (e) {} try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {} }

/* ── Void ── */
var WHY = ['Made twice', 'Wrong amount', 'Wrong job'];
async function ask(id){
  if (BUSY[id]) return; var l = await all(), iv = l.filter(function(x){ return s(x.id) === s(id); })[0] || invOf(id); if (!iv) { toast('That invoice is not on this computer yet. Try again in a moment.', true); return; }
  if (!may(iv)) return; if (isOff(iv)) { toast('It is already voided.'); return; }
  var led = await ledger(), R = real(iv, led), tot = r2(R.reduce(function(t, x){ return t + pay(x); }, 0)), m = M();
  var mates = l.filter(function(x){ return isClient(x) && s(x.id) !== s(iv.id) && s(x.pid) === s(iv.pid) && !isOff(x) && x.needsReview !== true; }), twin = mates.filter(function(x){ return Math.abs(amtOf(x) - amtOf(iv)) < 0.005; });
  P = { id: s(iv.id), iv: iv, led: led, R: R, tot: tot, why: '', other: '', ch: '', busy: false, err: '', stop: '', opts: [] };
  var pend = ''; try { pend = W._gcPayOpts && W._gcPayOpts.pill ? s(W._gcPayOpts.pill(iv.id)) : ''; } catch (e) {}
  if (pend) P.stop = 'The customer reported a payment for this one, and it still waits for a yes or no. Answer that first.';
  else if (R.length) {
    var on = R.some(online);
    if (!books()) P.stop = 'A payment is recorded on this one. The office voids it.';
    else if (on) { P.stop = money(tot) + ' was paid online by the customer on this one. That payment is not moved or dropped here.' + (twin.length ? ' Void the other copy instead.' : ''); P.twin = twin.length ? s(twin[0].id) : ''; }
    else if (R.some(function(x){ return s(x.lumpId); })) P.stop = 'This money is part of one check that paid several invoices. Take it off in 💵 Payments first, then void.';
    else if (R.some(function(x){ return pay(x) < 0; })) P.stop = 'There is a refund on this one. Settle that in 💵 Payments first, then void.';
    else {
      var same = twin.filter(function(x){ var T = real(x, led); return R.every(function(a){ return T.some(function(b){ return Math.abs(pay(a) - pay(b)) < 0.005 && Math.abs(gap(a, b)) <= 5 && !(m && m.otherCheck(a, b)); }); }); })[0];
      if (same) { P.same = same; P.opts.push({ k: 'same', l: 'It is the same money, typed twice. Count it once (it stays on the ' + word(same) + ').' }); }
      mates.map(function(x){ var paidBare = isPaid(x) && !real(x, led).length, room = paidBare ? amtOf(x) : m ? m.balance(m.withLedger ? m.withLedger(x, arr(led[x.id])) : x) : 0; return { x: x, room: room, bare: paidBare, tw: Math.abs(amtOf(x) - amtOf(iv)) < 0.005 }; })
        .filter(function(o){ return low(o.x.status) !== 'draft' && (o.room >= tot - 0.005 || (same && o.x === same)); })
        .sort(function(a, b){ return (b.tw - a.tw) || (Math.abs(a.room - tot) - Math.abs(b.room - tot)); }).slice(0, 5)
        .forEach(function(o){ P.opts.push({ k: 'mv:' + s(o.x.id), to: s(o.x.id), l: 'Move ' + money(tot) + ' to the ' + word(o.x) + (same && o.x === same ? ' (it is a second payment; that one is then paid ' + money(tot) + ' too much)' : o.bare ? ' (marked paid, no payment written on it yet)' : '') }); });
      if (!P.opts.length) P.stop = 'There is no other open invoice on this job to move the money to. Make the right invoice first, then void this one.';
    }
  }
  draw();
}
function draw(){
  var iv = P.iv, j = jobOf(iv), h = '<h3>Void this invoice?</h3><div class="who">' + esc(word(iv)) + (j ? '<br>' + esc(j.name) : '') + '</div>';
  if (P.R.length) h += '<div class="n"><b>A real payment is on it: ' + esc(money(P.tot)) + '</b>' + P.R.slice(0, 4).map(function(x){ return '<br>' + esc(how(x)); }).join('') + (P.same ? '<br>The other copy (' + esc(word(P.same)) + ') already has the same payment.' : '') + (P.stop ? '<br><br>' + esc(P.stop) : '') + '</div>';
  else if (P.stop) h += '<div class="n">' + esc(P.stop) + '</div>';
  else if (isPaid(iv)) h += '<div class="n i">It is only marked Paid; no payment is written on it. ' + esc(money(amtOf(iv))) + ' leaves Collected with it.</div>';
  if (P.stop) { h += '<div class="f">' + (P.twin ? '<button type="button" class="ok" data-iv="twin">Void the other copy</button>' : '') + '<button type="button" data-iv="stop">Close</button></div>'; shell(h, act); return; }
  if (P.opts.length) h += '<p><b>What about the money?</b></p>' + P.opts.map(function(o, i){ return '<label' + (P.ch === o.k ? ' class="on"' : '') + '><input type="radio" name="gc-iv-m" data-iv-m="' + i + '"' + (P.ch === o.k ? ' checked' : '') + '><span>' + esc(o.l) + '</span></label>'; }).join('');
  if (out(iv)) h += '<div class="n i"><b>The customer has this one.</b> It leaves their page. No message goes out.</div>';
  h += '<p><b>Why?</b></p><div class="q">' + WHY.map(function(w){ return '<button type="button" data-iv="why" data-w="' + w + '"' + (P.why === w ? ' class="on"' : '') + '>' + w + '</button>'; }).join('') + '</div><input type="text" data-iv="other" maxlength="160" placeholder="Or type why" aria-label="Or type why">'
    + '<div class="e" role="alert"></div><div class="f"><button type="button" class="go" data-iv="go">Void this invoice</button><button type="button" data-iv="stop">No, keep this invoice</button></div>';
  var o = shell(h, act), t = o.querySelector('input[data-iv="other"]'); t.value = P.other; t.addEventListener('input', function(){ P.other = t.value; if (s(t.value)) { P.why = ''; paint(o); } });
  o.addEventListener('change', function(e){ var r = e.target; if (r && r.hasAttribute && r.hasAttribute('data-iv-m')) { P.ch = P.opts[+r.getAttribute('data-iv-m')].k; paint(o); } }); paint(o);
}
function paint(o){ [].forEach.call(o.querySelectorAll('[data-iv="why"]'), function(b){ b.className = b.getAttribute('data-w') === P.why ? 'on' : ''; }); [].forEach.call(o.querySelectorAll('[data-iv-m]'), function(r){ var on = P.opts[+r.getAttribute('data-iv-m')].k === P.ch; r.closest('label').className = on ? 'on' : ''; });
  var g = o.querySelector('[data-iv="go"]'); if (g) { g.textContent = P.busy ? 'One moment…' : /^mv:/.test(P.ch) ? 'Move the payment and void' : 'Void this invoice'; g.disabled = !!P.busy; } var e = o.querySelector('.e'); if (e) e.textContent = P.err; }
function act(k, b){
  var o = D.getElementById('gc-iv'); if (!P || !o) { close(); return; } if (P.busy) return;
  if (k === 'stop') { P = null; close(); return; }
  if (k === 'twin') { var t = P.twin; P = null; close(); ask(t); return; }
  if (k === 'why') { P.why = b.getAttribute('data-w'); P.other = ''; P.err = ''; var i = o.querySelector('input[data-iv="other"]'); if (i) i.value = ''; paint(o); return; }
  if (k !== 'go') return; var why = s(P.other) || P.why;
  if (P.opts.length && !P.ch) { P.err = 'Pick what happens with the money first.'; paint(o); return; }
  if (!why) { P.err = 'Pick or type why first.'; paint(o); return; }
  P.err = ''; P.busy = true; paint(o); var p = P; BUSY[p.id] = 1;
  doVoid(p.id, why, p.ch, p.tot).then(function(r){ if (P === p) { P.busy = false; if (r.ok) { P = null; close(); toast(r.say); } else { P.err = r.why; paint(o); } } }, function(e){ warn(e); if (P === p) { P.busy = false; P.err = 'It did not save. Nothing is lost; press it again.'; paint(o); } }).then(function(){ delete BUSY[p.id]; });
}
async function doVoid(id, why, ch, tot){
  var l = await all(), iv = l.filter(function(x){ return s(x.id) === s(id); })[0], by = me().name; if (!iv) return { ok: false, why: 'That invoice is not on this computer any more.' }; if (isOff(iv)) return { ok: true, say: 'It is already voided.' }; if (!may(iv)) return { ok: false, why: 'Only the office or an admin can void this one.' };
  var led = await ledger(), R = real(iv, led), now = r2(R.reduce(function(t, x){ return t + pay(x); }, 0)); if (Math.abs(now - tot) > 0.004) return { ok: false, why: 'A payment on it changed just now. Close this and press Void again.' };
  if (R.length && !ch) return { ok: false, why: 'Pick what happens with the money first.' };
  var C = {}, at = after(iv), marks = [], add = [], to = null, src = Object.assign({}, iv), m = M();
  if (/^mv:/.test(ch)) {
    to = l.filter(function(x){ return s(x.id) === ch.slice(3); })[0]; if (!to || isOff(to) || !m) return { ok: false, why: 'The other invoice is not open any more. Close this and press Void again.' };
    led = Object.assign({}, led); var T = m.withLedger ? m.withLedger(to, arr(led[to.id])) : to, F = Object.assign({}, m.withLedger ? m.withLedger(src, arr(led[id])) : src), t0 = after(to);
    R.forEach(function(x){
      var row = Object.assign({}, x, { id: 'MV-' + s(id) + '-' + s(x.id || pay(x)), amount: pay(x), at: t0, movedFrom: s(id), movedBy: by, movedAt: t0 }); delete row.field; delete row.amt; delete row.portalPay; if (!s(row.type)) row.type = 'Payment';
      var f = m.withPayment(T, row); if (f) T = Object.assign({}, T, f); add.push(row);
      var g = s(x.id) ? m.withoutPayment(F, x.id, 'Moved to the ' + word(to)) : null; if (g) F = Object.assign({}, F, g); else F.voidedPayments = arr(F.voidedPayments).concat([Object.assign({}, x, { status: 'void', voidWhy: 'Moved to the ' + word(to), voidedAt: at })]); marks.push(x);
    });
    var mine = R.map(function(x){ return s(x.id); }); led[id] = arr(led[id]).map(function(x){ return gone(x) || (mine.indexOf(s(x.id)) < 0 && !R.some(function(z){ return Math.abs(pay(z) - pay(x)) < 0.005 && Math.abs(gap(z, x)) <= 1; })) ? x : m.offRow(x, at, by); }); led[to.id] = arr(led[to.id]).filter(function(x){ return !add.some(function(a){ return a.id === s(x.id); }); }).concat(add);
    var keep = arr(F.payments).filter(function(x){ return gone(x); }); F = Object.assign({}, F, { payments: keep, paid: false, paidDate: '', lastPaidDate: '', amountPaid: 0, partialPaid: 0, openBalance: amtOf(iv), checkNo: '', payMethod: '', payInfo: { none: true }, status: low(iv.status) === 'draft' ? 'draft' : 'sent' });
    ['payments', 'voidedPayments', 'paid', 'paidDate', 'lastPaidDate', 'amountPaid', 'partialPaid', 'openBalance', 'checkNo', 'payMethod', 'payInfo', 'status'].forEach(function(k){ src[k] = F[k]; });
    var tc = { updatedAt: t0 }; ['payments', 'voidedPayments', 'status', 'paid', 'paidDate', 'lastPaidDate', 'amountPaid', 'partialPaid', 'openBalance'].forEach(function(k){ if (T[k] !== undefined && T[k] !== to[k]) tc[k] = T[k]; }); C[to.id] = tc;
  }
  var reg = await regOut(id), was = { status: s(src.status) || 'draft', paid: src.paid === undefined ? '' : src.paid }, V = { status: 'void', paid: false, archived: true, archivedAt: at, archivedBy: by, archivedWhy: 'voided: ' + why, statusBeforeArchive: was.status, voidedAt: at, voidedBy: by, voidWhy: why, voidWas: was, voidReg: reg, voidMoved: to ? s(to.id) : '', voidNext: others(iv), updatedAt: at };
  if (ch === 'same') V.voidSame = R.map(function(x){ return s(x.id); });
  if (to) ['payments', 'voidedPayments', 'paidDate', 'lastPaidDate', 'amountPaid', 'partialPaid', 'openBalance', 'checkNo', 'payMethod', 'payInfo'].forEach(function(k){ V[k] = src[k]; });
  C[id] = V;
  if (to && W._gcPayNote) { arr(V.voidedPayments).forEach(function(x){ if (marks.some(function(z){ return s(z.id) && s(z.id) === s(x.id); })) W._gcPayNote(id, x, true); }); add.forEach(function(r){ W._gcPayNote(to.id, r); }); }
  await save(C, to ? led : null, 'Invoice voided: ' + why);
  await hide(iv, by, at, why); try { if (W._gcRemoveFromRegister) await W._gcRemoveFromRegister(id); } catch (e) { warn(e); }
  var n = drawNo(iv), j = jobOf(iv); if (n && j && Array.isArray(j.billedDraws) && j.billedDraws.indexOf(n) >= 0 && W._gcxPatchJob && !(W._gcDrawInvoiced && W._gcDrawInvoiced(j.id, n))) { try { W._gcxPatchJob(s(j.id), { billedDraws: j.billedDraws.filter(function(x){ return x !== n; }) }, 'draw ' + n + ' voided'); } catch (e) { warn(e); } }
  ST.call(W, function(){ try { if (W._gcPayApps) W._gcPayApps.together(); } catch (e) { warn(e); } }, 400);   /* patch PAYAPPINV: a voided invoice voids its pay application at once */
  recon(); redraw(); return { ok: true, say: to ? 'Voided. ' + money(tot) + ' is on the ' + word(to) + ' now.' : 'Voided. It stays in the list, crossed out.' };
}

/* ── Put it back ── */
async function back(id){
  if (BUSY[id]) return; BUSY[id] = 1;
  try {
    var l = await all(), iv = l.filter(function(x){ return s(x.id) === s(id); })[0]; if (!iv || !isOff(iv) || !may(iv)) return;
    var tw = !Array.isArray(iv.voidNext) ? null : live().filter(function(x){ return isClient(x) && s(x.id) !== s(id) && s(x.pid) === s(iv.pid) && !isOff(x) && Math.abs(amtOf(x) - amtOf(iv)) < 0.005 && iv.voidNext.indexOf(s(x.id)) < 0; })[0]; if (tw && !(await fresh(iv, 'Put it back too', tw))) return;   /* a new one took its place after the void: billed twice only when a person says so */
    var by = me().name, at = after(iv), w = iv.voidWas && typeof iv.voidWas === 'object' ? iv.voidWas : null, st = s(w ? w.status : iv.statusBeforeArchive) || 'draft', f = Object.assign({}, w || {}, { status: st, archived: false, archivedAt: '', archivedBy: '', archivedWhy: '', statusBeforeArchive: '', voidedAt: '', voidedBy: '', voidWhy: '', voidWas: '', voidReg: [], voidMoved: '', voidSame: [], voidNext: [], putBackAt: at, putBackBy: by, updatedAt: at }), C = {}; if (!w) f.paid = st === 'paid'; f.notCopyOf = apart({ id: iv.id, pid: iv.pid, amt: amtOf(iv), notCopyOf: iv.notCopyOf }).notCopyOf || [];
    var m = M(), in1 = m && m.voidMoney ? m.voidMoney(iv) : []; if (in1.length && m.settle && !(f.status === 'paid')) Object.assign(f, m.settle(Object.assign({}, iv, f), arr(iv.payments), s(in1[in1.length - 1].date).slice(0, 10)));   /* a check that came in on it meanwhile counts again */
    C[id] = f; await save(C, null, 'Invoice put back'); await show(iv, by, at);
    try { if (W._gcAddToRegister) for (var i = 0, R = arr(iv.voidReg); i < R.length; i++) { var c = Object.assign({}, R[i]); delete c._id; delete c.id; if (!iv.voidMoved) await W._gcAddToRegister(c); } } catch (e) { warn(e); }
    var n = drawNo(iv), j = jobOf(iv); if (n && j && Array.isArray(j.billedDraws) && j.billedDraws.indexOf(n) < 0 && W._gcxPatchJob) { try { W._gcxPatchJob(s(j.id), { billedDraws: j.billedDraws.concat([n]) }, 'draw ' + n + ' put back'); } catch (e) { warn(e); } }
    recon(); redraw(); var to = iv.voidMoved ? invOf(iv.voidMoved) : null; toast('It is back' + (iv.voidMoved ? ', open. The payment stays on the ' + (to ? word(to) : 'other invoice') + '.' : ', as it was.'));
  } catch (e) { warn(e); toast('It did not save. Press Put it back again.', true); } finally { delete BUSY[id]; }
}

/* ── no doubles: the same job, the same amount, the same type (or one of them has no type of its own) or the same number, not voided ── */
function sort(v){ v = low(v).replace(/\(.*$/, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); return !v || /^(invoice|other|custom|progress|progress payment|payment)$/.test(v) ? '' : v; }
function number(v){ return low(v.invNum || v.number || v.invoiceNumber || v.gcNo || v.num); }
function twinOf(o){ var a = r2(amtOf(o)), k = sort(o.drawType), n = number(o); if (!(a > 0) || !s(o.pid)) return null;
  return live().filter(function(x){ return isClient(x) && s(x.id) !== s(o.id) && s(x.pid) === s(o.pid) && !isOff(x) && Math.abs(amtOf(x) - a) < 0.005 && ((n && number(x) === n) || !k || !sort(x.drawType) || sort(x.drawType) === k); }).sort(function(x, y){ return s(y.date).localeCompare(s(x.date)); })[0] || null; }
/* one made by hand is its own invoice: the clean-ups that fold copies of ONE record leave it and the equal ones on the job alone */
function others(o){ return live().filter(function(x){ return isClient(x) && s(x.id) && s(x.id) !== s(o.id) && s(x.pid) === s(o.pid) && Math.abs(amtOf(x) - amtOf(o)) < 0.02; }).map(function(x){ return s(x.id); }).slice(-20); }
function apart(o){ var l = others(o), h = Array.isArray(o.notCopyOf) ? o.notCopyOf : []; l.forEach(function(i){ if (h.indexOf(i) < 0) h = h.concat([i]); }); if (h.length) o.notCopyOf = h; return o; }
/* → true = go on. A question in the page; "Open that one" opens it and stops */
function fresh(o, too, tw){ var x = tw || twinOf(o); if (!x) return Promise.resolve(true); if (Q) return Promise.resolve(false);
  return new Promise(function(res){ Q = 1; P = null; var end = function(v){ Q = null; close(); res(v); };
    shell('<h3>There is already one for ' + esc(money(amtOf(x))) + ' from ' + esc(day(x.date || x.sentDate || x.createdAt)) + '. ' + (too || 'Add another') + '?</h3><div class="who">' + esc(kind(x)) + ' · ' + esc(isPaid(x) ? 'paid' : s(x.status) || 'open') + (jobOf(x) ? '<br>' + esc(jobOf(x).name) : '') + '</div><div class="f"><button type="button" class="ok" data-iv="open">Open that one</button><button type="button" data-iv="add">' + (too || 'Add another') + '</button></div>',
      function(k){ if (k === 'add') end(true); else if (k === 'open') { end(false); D.querySelectorAll('#_gcInvEditOv,#_gcJTIOv').forEach(function(e){ e.remove(); }); if (W._gcInvoiceEditor) W._gcInvoiceEditor(x.id); } else if (k === 'stop') end(false); }); }); }
/* one press at a time: the same button pressed again while it saves does nothing */
function once(k, f){ if (BUSY['o:' + k]) return Promise.resolve(); BUSY['o:' + k] = 1; var end = function(){ delete BUSY['o:' + k]; }; return Promise.resolve().then(f).then(function(v){ end(); return v; }, function(e){ end(); throw e; }); }

W._gcInvVoid = { voidIt: doVoid, may: may, mayNew: mayNew, books: books, isOff: isOff, buttons: buttons, note: note, noteRow: noteRow, pageOff: note, pageVoid: pageVoid, phone: phone, said: said, ask: ask, back: back, twin: twinOf, fresh: fresh, others: others, apart: apart, once: once, paid: isPaid, out: out, real: real, ledger: ledger, toast: toast, save: save, after: after, recon: recon, redraw: redraw };
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
