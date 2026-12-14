/* ============================================================================
   GrayCo — PRE-BID: MANDATORY OR NOT, AND WHY (patch MANDFIX).   /mandfix.js
   Owner (Schedule): "I know one of those wasn't mandatory; make sure if they're mandatory or not before posting that."
   · the pill on a pre-bid row says what the bid documents say: "⚠ MANDATORY" (red) only when the words say the meeting / site walk
     ITSELF is mandatory; "Pre-bid (optional)" when they say optional / not mandatory / encouraged; "Pre-bid (not stated)" otherwise.
     (A lead's Priority no longer makes a meeting "mandatory".)  The verdict is worked out each time it shows (prebid-core.js mandOf),
     so a wrong old flag disappears without anything being written;
   · hover / tap the pill: "Says: '…' — Addendum 1 p.2" + ✔ Mandatory / Optional / ↺ Use the documents. A staff correction is kept on
     the lead (preBidMandFix { v, by, at, was, says }), logged in the lead's activity, and wins over every later reading.
   No timer, no cloud call of its own (the lead saves the way every lead edit saves), no alert / confirm / prompt.
   Console: _gcMandFix.of(lead)
   ========================================================================== */
(function(W){
'use strict';
if (W._gcMandFix) return;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function nowIso(){ return new Date().toISOString(); }
function C(){ return W._gcPreBidCore || null; }
function crm(){ return W._crm || {}; }
function warn(e){ try { console.warn('[GC MANDFIX]', e && e.message || e); } catch (x) {} }
function toast(m, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(m, bad); if (W._gcToast) W._gcToast(m); } catch (e) {} }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function myName(){ try { var m = W._gcMeNow; if (m && m.name) return s(m.name); } catch (e) {} var u = arr(crm().users).filter(function(x){ return x && low(x.email) === myEmail(); })[0]; return s(u && u.name) || myEmail() || 'Staff'; }
function allLeads(){ var a = arr(crm().leads); try { var k = W._gcLeadsHubKit && W._gcLeadsHubKit.all && W._gcLeadsHubKit.all(); if (arr(k).length) a = arr(k).concat(a); } catch (e) {} return a; }
function lead(id){ id = s(id); if (!id) return null; var alt = /^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : ''; return allLeads().filter(function(l){ return l && (s(l.id) === id || (alt && s(l.id) === alt)); })[0] || null; }
function setLead(id, mut){
  var K = W._gcLeadsHubKit, done = false;
  var apply = function(list){ list = arr(list).slice(); var i = -1; list.forEach(function(l, k){ if (l && s(l.id) === s(id)) i = k; }); if (i < 0) return null;
    var l = Object.assign({}, list[i]); if (mut(l) === false) return null; l.updatedAt = nowIso(); list[i] = l; done = true;
    try { var cl = W._crm && W._crm.leads; if (Array.isArray(cl)) W._crm.leads = cl.map(function(x){ return x && x.id === l.id ? l : x; }); } catch (e) {}
    return list; };
  try { if (K && K.setLeads) return Promise.resolve(K.setLeads(apply)).then(function(){ return done; }, function(e){ warn(e); return false; }); } catch (e) { warn(e); }
  try { if (typeof W._setLeads === 'function') { W._setLeads(function(list){ return apply(list) || list; }); return Promise.resolve(done); } } catch (e) { warn(e); }
  return Promise.resolve(false);
}

/* ── the verdict for a schedule row ── */
function verdictOf(r){
  r = r || {};
  var l = s(r.leadId) ? lead(r.leadId) : null, P = C();
  if (l && P && P.mandOf) { try { return P.mandOf(l); } catch (e) { warn(e); } }
  var st = s(r._gcMandState || r.mandState);
  return { state: st === 'mandatory' || st === 'optional' ? st : 'unknown', says: s(r._gcSays || r.mandSays), from: s(r._gcSaysFrom || r.mandFrom), fixed: false };
}
function label(v){ var P = C(); return P && P.mandText ? P.mandText(v) : v.state === 'mandatory' ? '⚠ MANDATORY' : v.state === 'optional' ? 'Pre-bid (optional)' : 'Pre-bid (not stated)'; }
function tip(v){ var P = C(); var t = P && P.mandTip ? P.mandTip(v) : (v.says ? 'Says: “' + v.says + '”' + (v.from ? ' — ' + v.from : '') : 'Not stated in the bid documents we have.'); return t + ' · Tap to correct'; }
var CSS_M = 'background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5', CSS_O = 'background:#ecfdf5;color:#047857;border:1px solid #a7f3d0', CSS_U = 'background:#f8fafc;color:#64748b;border:1px dashed #cbd5e1';

/* the pill on the Schedule row (React element, rendered by the Schedule's own jsx) */
function pill(e, r, PILL, sty){
  var v = verdictOf(r), css = v.state === 'mandatory' ? CSS_M : v.state === 'optional' ? CSS_O : CSS_U;
  return e.jsx('span', { 'data-gc-pbs-tag': v.state === 'mandatory' ? 'mand' : v.state === 'optional' ? 'opt' : 'unk', 'data-gc-mand': v.state, title: tip(v), role: 'button', tabIndex: 0,
    style: sty(PILL + ';cursor:pointer;' + css + (v.fixed ? ';box-shadow:inset 0 -2px 0 rgba(0,0,0,.12)' : '')),
    onClick: function(ev){ try { ev.stopPropagation(); ev.preventDefault(); } catch (x) {} open(r, ev && ev.currentTarget); },
    onKeyDown: function(ev){ if (ev && (ev.key === 'Enter' || ev.key === ' ')) { try { ev.preventDefault(); ev.stopPropagation(); } catch (x) {} open(r, ev.currentTarget); } },
    children: label(v) + (v.fixed && /^Corrected/.test(s(v.from)) ? ' ✓' : '') }, 'mand');
}

/* ── the little card: what the documents say + the correction ── */
var CARD = { el: null, r: null };
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function css(){
  if (D.getElementById('gcmf-css')) return;
  var st = D.createElement('style'); st.id = 'gcmf-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = '.gcmf{position:fixed;z-index:100050;background:#fff;color:#111827;border:1px solid #d1d5db;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.18);padding:12px 14px;width:340px;max-width:calc(100vw - 32px);font:13px/1.4 Arial,sans-serif}'
    + '.gcmf h4{margin:0 0 6px;font-size:14px}.gcmf .says{background:#f9fafb;border-left:3px solid #9ca3af;padding:6px 8px;border-radius:6px;margin:6px 0;overflow-wrap:anywhere}.gcmf .from{font-size:12px;color:#4b5563}'
    + '.gcmf .bt{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.gcmf button{border:1px solid #d1d5db;background:#fff;color:#111827;border-radius:8px;padding:6px 10px;font:700 12px Arial;cursor:pointer;min-height:32px}'
    + '.gcmf button.m{border-color:#fca5a5;color:#b91c1c}.gcmf button.o{border-color:#a7f3d0;color:#047857}.gcmf button.on{outline:2px solid currentColor}.gcmf .x{position:absolute;top:6px;right:8px;border:0;font-size:16px;padding:2px 6px;min-height:0}'
    + '.gcmf .note{font-size:11px;color:#6b7280;margin-top:6px}';
  (D.head || D.documentElement).appendChild(st);
}
function close(){ if (CARD.el) { try { CARD.el.remove(); } catch (e) {} } CARD.el = null; CARD.r = null; D.removeEventListener('mousedown', outside, true); D.removeEventListener('keydown', onKey, true); }
function outside(ev){ if (CARD.el && !CARD.el.contains(ev.target) && !(ev.target.closest && ev.target.closest('[data-gc-mand]'))) close(); }
function onKey(ev){ if (ev.key === 'Escape') close(); }
function open(r, anchor){
  css(); close();
  var v = verdictOf(r), l = s(r.leadId) ? lead(r.leadId) : null, fix = l && l.preBidMandFix && l.preBidMandFix.v ? l.preBidMandFix : null;
  var el = D.createElement('div'); el.className = 'gcmf'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Is the pre-bid mandatory?'); el.setAttribute('data-gcmf', s(r.leadId) || s(r.bidJobId));
  el.innerHTML = '<button type="button" class="x" data-gcmf-a="close" aria-label="Close">×</button><h4>' + esc(label(v)) + '</h4>'
    + (v.says ? '<div class="says">“' + esc(v.says) + '”</div>' + (v.from ? '<div class="from">— ' + esc(v.from) + '</div>' : '')
      : '<div class="from">' + esc(v.from || 'The bid documents we have do not say whether the pre-bid meeting is mandatory.') + '</div>')
    + (fix ? '<div class="note">Corrected by ' + esc(fix.by) + (fix.at ? ' on ' + esc(new Date(fix.at).toLocaleDateString('en-US')) : '') + ' — the correction wins over later readings.</div>' : '')
    + (l ? '<div class="bt"><button type="button" class="m' + (fix && fix.v === 'mandatory' ? ' on' : '') + '" data-gcmf-a="mandatory">⚠ Mandatory</button><button type="button" class="o' + (fix && fix.v === 'optional' ? ' on' : '') + '" data-gcmf-a="optional">Optional</button>'
      + (fix ? '<button type="button" data-gcmf-a="reset">↺ Use the documents</button>' : '') + '</div>'
      : '<div class="note">Open the bid job to change it.</div>');
  D.body.appendChild(el); CARD.el = el; CARD.r = r;
  try {
    var b = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: 16, bottom: 80, top: 80 }, w = el.offsetWidth, h = el.offsetHeight, vw = W.innerWidth, vh = W.innerHeight;
    var x = Math.max(16, Math.min(b.left, vw - w - 16)), y = b.bottom + 6; if (y + h > vh - 8) y = Math.max(8, b.top - h - 6);
    el.style.left = x + 'px'; el.style.top = y + 'px';
  } catch (e) {}
  el.addEventListener('click', function(ev){
    var a = ev.target && ev.target.closest && ev.target.closest('[data-gcmf-a]'); if (!a) return;
    ev.stopPropagation(); var k = a.getAttribute('data-gcmf-a');
    if (k === 'close') return close();
    if (l) fix2(l.id, k === 'reset' ? '' : k, v);
  });
  setTimeout(function(){ D.addEventListener('mousedown', outside, true); D.addEventListener('keydown', onKey, true); }, 0);
}
/* a staff correction: kept on the lead, logged, wins */
function fix2(id, val, was){
  var who = myName(), at = nowIso();
  return setLead(id, function(l){
    var before = (was && was.state) || 'unknown';
    if (val) l.preBidMandFix = { v: val, by: who, at: at, was: before, says: s(was && was.says).slice(0, 300) };
    else l.preBidMandFix = { v: '', by: who, at: at, was: before, cleared: true };   /* blank, not deleted: the sync never lets a missing field beat a filled one */
    var a = arr(l.activity).slice();
    a.push({ type: 'note', text: ('🚶 Pre-bid marked ' + (val === 'mandatory' ? 'MANDATORY' : val === 'optional' ? 'optional (not mandatory)' : 'back to what the bid documents say') + ' (was: ' + (before === 'mandatory' ? 'mandatory' : before === 'optional' ? 'optional' : 'not stated') + ')').slice(0, 500), at: at, by: who, kind: 'mandfix' });
    l.activity = a.slice(-200);
  }).then(function(ok){
    close();
    toast(ok ? (val === 'mandatory' ? '⚠ Pre-bid marked mandatory' : val === 'optional' ? 'Pre-bid marked optional' : 'Pre-bid follows the bid documents again') : 'Could not save — try again.', !ok);
    try { if (W._gcPrebidSched && W._gcPrebidSched._reset) W._gcPrebidSched._reset(); } catch (e) {}
    try { if (W._gcPreBid && W._gcPreBid.paint) W._gcPreBid.paint(); } catch (e) {}
    try { W.dispatchEvent(new CustomEvent('gc-mandfix', { detail: { id: id, v: val } })); } catch (e) {}
    return ok;
  });
}

W._gcMandFix = { pill: pill, open: open, close: close, fix: fix2, verdictOf: verdictOf, label: label, tip: tip,
  of: function(l){ var P = C(); return P && P.mandOf ? P.mandOf(l) : null; } };
try { console.log('[GC] 🚶 Pre-bid mandatory check: the words decide, tap the pill to correct (patch MANDFIX) — _gcMandFix.of(lead)'); } catch (e) {}
})(window);
