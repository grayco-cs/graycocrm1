/* cardsrc.js — patch CARDSRC (owner 12/14, about the "Invoice e-mail · Invoice #… to <customer>" cards: "how did we create these?").
   Loaded by index.html after cardsrc-core.js (tools/patch_CARDSRC.py). Three jobs:
     1. "Made by" on every ✅ Approvals card: who or what made the record behind it and from where, and who made the card
        (e.g. "Invoice made by Steven Biffle on Dec 10, 2026 in Invoices & Payments · card made by automation “Invoice e-mail queueing”").
     2. Provenance stamped at creation: a NEW invoice / change order saved on this computer (right after a tap or key press here —
        never a row that only arrived from the cloud) gets madeBy { kind, name, at, where } — a sub bill entered here is an invoice row (type sub), so it is stamped the same way.
        The document reader's rows say "made by the document reader from <file> (uploaded by <name>)"; older rows are inferred.
     3. Hold words (HOLD · HOLD UNTIL … · DO NOT SEND · SEND AFTER <date>) in an invoice's notes or a file name: a red / amber
        "On hold" banner, Approve & send turned off until the date passes (SEND AFTER) or a person taps "▶ Release hold" (HOLD),
        and the card is left out of "Select all routine" / bulk approve. The server refuses the send as well (portal.js aqSend) —
        nothing is ever sent automatically because of this patch.
   Console: _gcCardSrc.state() */
(function(W, D){
'use strict';
if (W._gcCardSrc) return;
var CS = W.GCCardSrc; if (!CS) { try { console.warn('[GC CARDSRC] cardsrc-core.js is missing'); } catch (e) {} return; }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function crm(){ return W._crm || {}; }
function warn(e){ try { console.warn('[GC CARDSRC]', e && e.message || e); } catch (x) {} }
function toast(m){ try { if (typeof W.showToast === 'function') { W.showToast(m); return; } } catch (e) {} try { var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.className = 'apx-toast'; t.textContent = m; t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#fff;border:1px solid #d1d5db;border-radius:10px;padding:10px 14px;z-index:2147483600;font:600 14px Arial;box-shadow:0 8px 24px rgba(0,0,0,.18)'; D.body.appendChild(t); (W.__GC_NATIVE_SETTIMEOUT__ || setTimeout).call(W, function(){ try { t.remove(); } catch (x) {} }, 4200); } catch (e) {} }
function users(){ return arr(crm().users); }
function myEmail(){ try { var A = W.__GC_AUTH__; var e = A && A.email && A.email(); if (e) return low(e); } catch (e) {} try { return low(localStorage.getItem('grayco_user')); } catch (e) { return ''; } }
function myName(){ var e = myEmail(), u = users().filter(function(x){ return x && e && low(x.email) === e; })[0]; if (u && u.name) return s(u.name); try { var g = s(localStorage.getItem('grayco_user')); return /@/.test(g) ? g.split('@')[0] : g; } catch (x) { return ''; } }
function nameOf(email){ var e = low(email), u = users().filter(function(x){ return x && low(x.email) === e; })[0]; return u ? s(u.name) : ''; }
var CTX = { nameOf: nameOf };

/* ── 2. stamping at creation ───────────────────────────────────────────── */
var GEST = 0, LAST_TAB = { t: '', at: 0 };
var TABRE = /^(?:\W*\s*)?(Invoices & Payments|COs|Invoices|Payments|Expenses|Files & Docs|Docs|Overview|Scope|Materials|Subs\/Vendors|Plans & Bidding|📝 Estimates|Estimates)\b/;
['click', 'keydown', 'change', 'submit', 'drop', 'paste', 'touchend'].forEach(function(ev){
  D.addEventListener(ev, function(e){
    if (e && e.isTrusted === false) return;
    GEST = Date.now();
    seedNow();   /* before the tap's own handler runs: what is on screen now is not new */
    ownWrap();
    if (ev === 'click') { try { var b = e.target && e.target.closest ? e.target.closest('button,[role=tab],a') : null; var tx = b ? s(b.textContent).replace(/\s*\(\d+(\/\d+)?\)\s*$/, '') : ''; var m = TABRE.exec(tx); if (m) LAST_TAB = { t: m[1].replace(/^📝 /, ''), at: Date.now() }; } catch (x) {} }
  }, true);
});
var VIEW_L = { projects: 'Jobs', invoices: 'Invoices', payments: 'Payments', accounting: 'Accounting', approvals: 'Approvals', dashboard: 'Dashboard', subs: 'Subs', estimates: 'Estimates', leads: 'Leads', forms: 'Forms & Docs', expenses: 'Expenses' };
function whereNow(kind){
  var v = ''; try { v = s(localStorage.getItem('grayco_view')); } catch (e) {}
  if (LAST_TAB.t && Date.now() - LAST_TAB.at < 30 * 60e3 && (!v || v === 'projects')) return LAST_TAB.t;
  if (v && v !== 'projects') return VIEW_L[v] || v.replace(/_/g, ' ').replace(/^\w/, function(c){ return c.toUpperCase(); });
  return CS.WHERE_OF[kind] || '';
}
function stampFor(r, kind){
  var src = low(r.source || r.createdVia), at = new Date().toISOString(), me = myName();
  if (/quickbooks|^qb/.test(src) || r.qbId) return { kind: 'import', name: 'QuickBooks', at: at };
  if (/sub.?portal/.test(src)) return { kind: 'sub', name: s(r.sub || r.subName || r.vendor), at: at };
  if (/scanner|reader|^pdf$|upload|^ai\b|post-job-files|supplier-statement/.test(src) || /scanner|document reader/i.test(s(r.createdBy) + ' ' + s(r.addedBy)))
    return { kind: 'reader', file: s(r.fileName || r.filename || r.pdfName), uploadedBy: s(r.uploadedBy) || me, at: at };
  if (r._autoDrafted === true) return { kind: 'automation', name: 'Draw auto-draft', at: at };
  var by = s(r.createdBy || r.enteredBy || r.addedBy); if (/^(server|crm|system|auto)$/i.test(by)) by = '';
  return { kind: 'person', name: by || me, at: at, where: whereNow(kind) };
}
function madeMs(r){
  var t = Date.parse(s(r.createdAt || r.created || r.enteredAt || r.at || r.submittedAt)); if (isFinite(t)) return t;
  var m = /(1[6-9]\d{11})/.exec(s(r.id)); return m ? +m[1] : NaN;
}
var KEYS = { invs: 'invoice', invoices: 'invoice', changeOrders: 'change_order', cos: 'change_order' };
var SEEN = {}, STAMPED = [];
function idOf(r){ return r && typeof r === 'object' ? s(r.id || r._id) : ''; }
function seedNow(){
  try { var c = crm();
    if (!SEEN.invs && (Array.isArray(c.invs) || Array.isArray(c.invoices))) { var l = invList(); seed('invs', l); seed('invoices', l); }
    if (!SEEN.changeOrders && Array.isArray(c.changeOrders)) { seed('changeOrders', c.changeOrders); seed('cos', c.changeOrders); }
    if (!SEEN.gc_sub_approvals) seed('gc_sub_approvals', safeJson(rawGet('gc_sub_approvals')));
  } catch (e) {}
}
function seed(key, list){ if (SEEN[key] || !Array.isArray(list)) return; SEEN[key] = {}; list.forEach(function(r){ var id = idOf(r); if (id) SEEN[key][id] = 1; }); }
function stampList(key, list){
  if (!Array.isArray(list)) return 0;
  var first = !SEEN[key], set = SEEN[key] || (SEEN[key] = {}), touched = Date.now() - GEST < 20000, n = 0;
  list.forEach(function(r){
    var id = idOf(r); if (!id || set[id]) return; set[id] = 1;
    if (!touched || r.madeBy) return;
    var t = madeMs(r); if (isFinite(t) && Math.abs(Date.now() - t) > (first ? 2 : 30) * 60e3) return;   /* an old row arriving now is not new */
    if (first && !isFinite(t)) return;
    try { r.madeBy = stampFor(r, KEYS[key] || (key === 'gc_sub_approvals' ? 'sub_bill' : '')); n++; STAMPED.push({ key: key, id: id, at: Date.now() }); if (STAMPED.length > 50) STAMPED.shift(); } catch (e) {}
  });
  return n;
}
try {
  var P = IDBObjectStore.prototype, origPut = P.put, origGet = P.get;
  P.put = function(v, k){ try { if (this.name === 'kv' && typeof k === 'string' && KEYS[k] && Array.isArray(v)) stampList(k, v); } catch (e) {} return origPut.apply(this, arguments); };
  P.get = function(k){ var req = origGet.apply(this, arguments); try { if (this.name === 'kv' && typeof k === 'string' && KEYS[k]) req.addEventListener('success', function(){ try { seed(k, req.result); } catch (e) {} }); } catch (e) {} return req; };
} catch (e) { warn(e); }
function subStamp(k, v){
  if (k !== 'gc_sub_approvals' || typeof v !== 'string') return v;
  try { if (!SEEN[k]) seed(k, JSON.parse(rawGet(k) || '[]')); var l = JSON.parse(v); if (Array.isArray(l) && stampList(k, l)) return JSON.stringify(l); } catch (e) {}
  return v;
}
try {
  var rawSet = Storage.prototype.setItem;
  Storage.prototype.setItem = function(k, v){ if (this === W.localStorage) v = subStamp(k, v); return rawSet.call(this, k, v); };
} catch (e) { warn(e); }
/* older scripts put their own setItem on the localStorage object itself (bound to the old prototype method, and set again later) — wrap
   that one too: at load and before each tap's own handler runs (no timer) */
function ownWrap(){
  try {
    var d = Object.getOwnPropertyDescriptor(W.localStorage, 'setItem');
    if (!d || typeof d.value !== 'function' || d.value.__csrc) return;
    var f = d.value, w2 = function(k, v){ return f.call(this, k, subStamp(String(k), v)); };
    w2.__csrc = true; if (f.__gcxTomb) w2.__gcxTomb = true;
    try { Object.defineProperty(W.localStorage, 'setItem', { value: w2, writable: true, configurable: true }); } catch (e) { W.localStorage.setItem = w2; }
  } catch (e) {}
}
ownWrap();
function rawGet(k){ try { return Storage.prototype.getItem.call(W.localStorage, k); } catch (e) { return null; } }

/* ── 1 + 3. the card ───────────────────────────────────────────────────── */
function invList(){ var c = crm(); return arr(c.invoices).length ? arr(c.invoices) : arr(c.invs); }
function byId(l, id){ id = s(id); return id ? arr(l).filter(function(x){ return x && s(x.id) === id; })[0] || null : null; }
function queueItem(id){ try { var c = W._gcCustApprovals ? W._gcCustApprovals() : null; return arr(c && c.all).filter(function(x){ return x && s(x.id) === s(id); })[0] || null; } catch (e) { return null; } }
var RELEASED = {};   /* released here, before the list reloads */
function cardOf(r){
  if (!r) return null;
  var src = s(r.src), id = s(r.id), item = null, rec = null, noun = '';
  if (src === 'queue') {
    item = queueItem(id); var m = (item && item.meta) || {};
    var invId = s(m.invoiceId) || s((arr(item && item.attachments).filter(function(a){ return a && a.invoiceId; })[0] || {}).invoiceId);
    if (invId) { rec = byId(invList(), invId); noun = 'Invoice'; }
    else if (m.coId || m.changeOrderId) { rec = byId(crm().changeOrders, m.coId || m.changeOrderId); noun = 'Change order'; }
    else if (s(item && item.kind) === 'portal_publish') { rec = byId(W._gcProjectDocs || crm().projectDocs, m.refId) || byId(crm().estimates, m.refId); noun = /^e$/.test(s(m.type)) ? 'Estimate' : 'Document'; }
    if (item && RELEASED[id] && !item.holdRelease) item = Object.assign({}, item, { holdRelease: RELEASED[id] });
  } else if (src === 'inv') { rec = byId(invList(), id); noun = 'Invoice'; }
  else if (src === 'sub') { var a = arr(safeJson(rawGet('gc_sub_approvals'))).filter(function(x){ return x && (s(x.id) === id || s(x.invId) === id); })[0] || null, iv = byId(invList(), id); rec = iv && iv.madeBy ? iv : (a || iv); noun = 'Sub bill'; }
  else if (src === 'exp') { rec = byId(crm().expenses, s(r.eid || id).replace(/^expId:/, '')); noun = 'Expense'; }
  else if (src === 'mat') { noun = 'Materials request'; }
  else if (src === 'other') { try { rec = arr(W._gcTD2 && W._gcTD2.__lastItems).filter(function(x){ return x && x.key === id; })[0] || null; } catch (e) { rec = null; } noun = 'Item'; }
  else if (/^bp/.test(src) || r.raw) { rec = r.raw || null; noun = 'Item'; }
  var hold = null;
  if (src === 'queue' || src === 'inv') { try { hold = CS.holdFor(rec, item); } catch (e) { hold = null; } }
  var mb = CS.madeBy(rec, item, Object.assign({ noun: noun || undefined, where: src === 'inv' || (src === 'queue' && noun === 'Invoice') ? 'Invoices & Payments' : '' }, CTX));
  return { key: s(r.key), src: src, id: id, item: item, rec: rec, hold: hold, made: mb };
}
function safeJson(t){ try { return JSON.parse(t || '[]'); } catch (e) { return []; } }
function held(r){ var c = cardOf(r); return !!(c && c.hold && c.hold.active); }
function rowHtml(r){
  var c = cardOf(r); if (!c) return '';
  var h = '';
  if (c.hold) {
    if (c.hold.active) h += '<div class="csrc-hold ' + (c.hold.type === 'after' ? 'amber' : 'red') + '" data-csrc-hold="' + esc(c.key) + '">⛔ <b>On hold:</b> ' + esc(c.hold.reason) + (c.hold.type === 'after' ? ' — Approve &amp; send stays off until then.' : ' — Approve &amp; send stays off until a person releases it.') + '</div>';
    else if (c.hold.released) h += '<div class="csrc-note">▶ Hold released by ' + esc(c.hold.released.by) + (c.hold.released.at ? ' (' + esc(s(c.hold.released.at).slice(0, 10)) + ')' : '') + ' — it still needs Approve &amp; send.</div>';
    else if (c.hold.type === 'after') h += '<div class="csrc-note">' + esc(c.hold.phrase) + ' — that date has passed.</div>';
  }
  h += '<div class="csrc-made' + (c.made.known ? '' : ' unk') + '" data-csrc-made="' + esc(c.key) + '">🛈 ' + esc(c.made.text) + '</div>';
  return h;
}
/* the approve button's place while held: off, and "▶ Release hold" for a HOLD / DO NOT SEND on a ✅ Approvals card */
function btnHtml(r){
  var c = cardOf(r); if (!c || !c.hold || !c.hold.active) return '';
  return '<button type="button" class="apx-b go" disabled data-csrc-off="' + esc(c.key) + '" title="' + esc('On hold: ' + c.hold.reason) + '">⛔ On hold — Approve &amp; send is off</button>'
    + (c.hold.needsPerson && c.src === 'queue' ? '<button type="button" class="apx-b op" data-csrc-release="' + esc(c.key) + '">▶ Release hold</button>' : '');
}
function release(key){
  var m = /^ap2:(.+?)(?:#\d+)?$/.exec(s(key)); if (!m) return;
  var id = m[1];
  W.fetch('/.netlify/functions/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'approval', op: 'holdrelease', id: id }), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }); }, function(){ return { error: 'No internet' }; })
    .then(function(j){
      if (!j || !j.ok) { toast('Not released: ' + s(j && j.error || 'try again')); return; }
      if (j.item && j.item.holdRelease) RELEASED[id] = j.item.holdRelease;
      toast('▶ Hold released — nothing was sent. It still needs Approve & send.');
      try { if (typeof W._gcApprovalsRefresh === 'function') W._gcApprovalsRefresh(); } catch (e) {}
      try { W.dispatchEvent(new CustomEvent('gc-approvals-changed')); } catch (e) {}
    });
}
/* every other approve door (the e-mail preview, the older card list): a held card's Approve is stopped here, with the reason */
var SEL = 'button[data-apx-act$="|approve"], ._ap2Card[data-id] ._ap2Yes, ._apCard[data-id] ._apApprove, #_gcAp2Prev ._ap2PvYes';
function idForBtn(b){
  var a = b.getAttribute('data-apx-act'), m;
  if (a && (m = /\|((?:ap2|inv):.+?)(?:#\d+)?\|approve$/.exec(a))) return m[1];
  var c = b.closest && b.closest('._ap2Card[data-id], ._apCard[data-id]'); if (c) return 'ap2:' + c.getAttribute('data-id');
  var pv = b.closest && b.closest('#_gcAp2Prev'); if (pv && pv.__id) return 'ap2:' + pv.__id;
  return '';
}
function rowFor(key){ var m = /^(ap2|inv):(.+)$/.exec(s(key)); if (!m) return null; return { key: key, src: m[1] === 'ap2' ? 'queue' : 'inv', id: m[2] }; }
D.addEventListener('click', function(e){
  var t = e.target; if (!t || !t.closest) return;
  var rb = t.closest('[data-csrc-release]'); if (rb) { e.preventDefault(); e.stopPropagation(); rb.disabled = true; release(rb.getAttribute('data-csrc-release')); return; }
  var b = t.closest(SEL); if (!b) return;
  var k = idForBtn(b), r = k ? rowFor(k) : null, c = r ? cardOf(r) : null;
  if (c && c.hold && c.hold.active) { e.preventDefault(); e.stopImmediatePropagation(); toast('⛔ On hold: ' + c.hold.reason); }
}, true);
/* the one door most screens send an approval through */
function wrapAct(){
  var f = W._gcApprovalAct; if (typeof f !== 'function' || f.__csrc) return;
  var g = function(id, op){ if (op === 'approve') { var c = cardOf({ key: 'ap2:' + s(id), src: 'queue', id: s(id) }); if (c && c.hold && c.hold.active) { toast('⛔ On hold: ' + c.hold.reason); return Promise.resolve({ ok: false, held: true, error: 'On hold: ' + c.hold.reason }); } } return f.apply(this, arguments); };
  g.__csrc = true; W._gcApprovalAct = g;
}
D.addEventListener('click', wrapAct, true);
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', wrapAct); else wrapAct();

try {
  var st = D.createElement('style'); st.id = 'csrc-css';
  st.textContent = '.csrc-made{font:12px/1.35 Arial,sans-serif;color:#475569;margin:3px 0}.csrc-made.unk{color:#94a3b8;font-style:italic}'
    + '.csrc-hold{border-radius:8px;padding:7px 10px;margin:5px 0;font:13px/1.35 Arial,sans-serif}.csrc-hold.red{background:#fee2e2;color:#991b1b;border:1px solid #fca5a5}.csrc-hold.amber{background:#fef3c7;color:#92400e;border:1px solid #fcd34d}'
    + '[data-csrc-off]{background:#f3f4f6!important;color:#991b1b!important;border:1px solid #fca5a5!important;cursor:not-allowed!important;opacity:1!important}'
    + '.csrc-note{font:12px Arial,sans-serif;color:#475569;background:#f1f5f9;border-radius:7px;padding:4px 8px;margin:4px 0}';
  (D.head || D.documentElement).appendChild(st);
} catch (e) {}

W._gcCardSrc = { rowHtml: rowHtml, btnHtml: btnHtml, held: held, card: cardOf, release: release, stampList: stampList,
  state: function(){ return { seen: Object.keys(SEEN), stamped: STAMPED.slice(), lastTab: LAST_TAB, gestureAgoMs: Date.now() - GEST }; } };
try { console.log('[GC] patch CARDSRC: Made by on every approval card; hold words stop Approve & send'); } catch (e) {}
})(window, document);
