/* ============================================================================
   GrayCo — PRE-BID: ONE OWNER GOES (patch PREBIDGO).
   Owner: "for invites for pre bids for admin, only one needs to go, if they click going then it shows for other admin they are going or not".
   · on each pre-bid row of the Schedule (patch PREBIDSCHED's derived rows) and on the lead's pre-bid banner (patch PREBID), the owners
     (Admin / owner by ROLE — never by name) get "✋ I'm going" / "Not going" (and "↩ Undo" to take the answer back);
   · the answer is stored on the lead: lead.preBidGoing = { by, email, at, going, for, answers: { <email>: {by, email, at, going, for} },
     history: [...] } and goes through the normal lead save (the Leads hub's setLeads), so the other owner sees it after the sync;
     "for" is the meeting time it answers — the meeting moved → the old answers no longer count;
   · one owner going → "✅ <Name> is going" for everyone; on the other owner's schedule the row turns grey with "Covered by <Name> — you
     don't need to go" (still there, still opens the lead); the going owner's row turns green. "Not going" → "<Name> can't go" (the row
     stays as it was for the other owner); every owner not going → "⚠ Nobody going" in red (+ MANDATORY when it is).
   In-CRM only: no text / e-mail / push, no alert / confirm / prompt, no cloud call of its own (the lead save is the CRM's usual one).
   The lead's line: a MutationObserver on the lead panel (+ the existing heartbeat __GC_BEAT, paint only — no timer of its own).
   Console: _gcPrebidGo.status(leadId)  _gcPrebidGo.answer(leadId, true|false|null)
   ========================================================================== */
(function(W){
'use strict';
if (W.__GC_PATCH_PREBIDGO__) return; W.__GC_PATCH_PREBIDGO__ = true;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function cleanName(n){ return low(n).replace(/\s+/g, ' '); }
function nowIso(){ return new Date().toISOString(); }
function crm(){ return W._crm || {}; }
function warn(e){ try { console.warn('[GC PREBIDGO]', e && e.message || e); } catch (x) {} }
function toast(m, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(m, bad); if (W._gcToast) W._gcToast(m); } catch (e) {} }
function PS(){ return W._gcPrebidSched || null; }

/* ── who is signed in ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function myUser(){ var em = myEmail(); var u = em ? arr(crm().users).filter(function(x){ return x && low(x.email) === em; })[0] : null; if (!u) { try { u = W._gcMeNow || null; } catch (e) { u = null; } } return u || null; }
function myName(){ var u = myUser(); return s(u && u.name) || myEmail() || 'Staff'; }
function myKey(){ return myEmail() || cleanName(myName()); }
/* the buttons: Admin / owner by role (the staff list), never by name */
function canAnswer(){
  var u = myUser(); if (!u || u.active === false) return false;
  if (/^(admin|owner)\b/i.test(s(u.role)) || low(u.payType) === 'owner') return true;
  try { if (typeof W._gcIsOwnerUser === 'function' && W._gcIsOwnerUser(u)) return true; } catch (e) {}
  return false;
}
function owners(){ try { var P = PS(); return P && P.owners ? arr(P.owners()) : []; } catch (e) { return []; } }
function isOwnerName(n){ var k = cleanName(n); return !!k && owners().some(function(o){ return cleanName(o) === k; }); }
function sameWho(a, name, email){ a = obj(a); return (!!s(email) && low(a.email) === low(email)) || (!!cleanName(name) && cleanName(a.by) === cleanName(name)); }

/* ── the leads ── */
function allLeads(){ var a = arr(crm().leads); try { var k = W._gcLeadsHubKit && W._gcLeadsHubKit.all && W._gcLeadsHubKit.all(); if (arr(k).length) a = arr(k).concat(a); } catch (e) {} return a; }
function lead(id){ id = s(id); if (!id) return null; var alt = /^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : ''; return allLeads().filter(function(l){ return l && (s(l.id) === id || (alt && s(l.id) === alt)); })[0] || null; }
function meetingOf(l){
  if (!l) return null;
  var C = W._gcPreBidCore;
  if (C && C.of) { try { return C.of(l, { parse: false }); } catch (e) { warn(e); } }
  if (l.preBidCleared === true) return null;
  var at = s(l.preBid); return /^\d{4}-\d{2}-\d{2}/.test(at) ? { at: at.slice(0, 16), mandatory: l.preBidMandatory === true } : null;
}
function setLead(id, mut){
  var K = W._gcLeadsHubKit, done = false;
  var apply = function(list){ list = arr(list).slice(); var i = -1; list.forEach(function(l, k){ if (l && s(l.id) === s(id)) i = k; }); if (i < 0) return null;
    var l = Object.assign({}, list[i]); if (mut(l) === false) return null; l.updatedAt = nowIso(); list[i] = l; done = true;
    try { var cl = W._crm && W._crm.leads; if (Array.isArray(cl)) W._crm.leads = cl.map(function(x){ return x && x.id === id ? l : x; }); } catch (e) {}
    return list; };
  try { if (K && K.setLeads) return Promise.resolve(K.setLeads(apply)).then(function(){ return done; }, function(e){ warn(e); return false; }); } catch (e) { warn(e); }
  try { if (typeof W._setLeads === 'function') { W._setLeads(function(list){ return apply(list) || list; }); return Promise.resolve(done); } } catch (e) { warn(e); }
  return Promise.resolve(false);
}

/* ── the answers for this meeting ── */
function answersOf(l){
  var m = meetingOf(l); if (!m) return [];
  var g = obj(l.preBidGoing), out = [];
  Object.keys(obj(g.answers)).forEach(function(k){ var a = obj(g.answers[k]); if (typeof a.going !== 'boolean') return; if (s(a.for) && s(a.for) !== s(m.at)) return; out.push(a); });
  out.sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); });
  return out;
}
function status(l){
  if (typeof l === 'string') l = lead(l);
  var m = meetingOf(l); if (!l || !m) return null;
  var A = answersOf(l), yes = A.filter(function(a){ return a.going === true; }), no = A.filter(function(a){ return a.going === false; });
  var mine = A.filter(function(a){ return sameWho(a, myName(), myEmail()); })[0] || null;
  var own = owners(), kind = 'open';
  if (yes.length) kind = 'covered';
  else if (no.length && (own.length ? own.every(function(o){ return no.some(function(a){ return cleanName(a.by) === cleanName(o); }); }) : no.length >= 2)) kind = 'nobody';
  else if (no.length) kind = 'cant';
  return { kind: kind, by: yes[0] ? s(yes[0].by) : '', going: yes.map(function(a){ return s(a.by); }), cant: no.map(function(a){ return s(a.by); }),
    mine: mine ? mine.going : null, mandatory: m.mandatory === true, at: s(m.at) };
}
/* how the row reads for one viewer (an owner's My Schedule = that owner; Everything = the person signed in) */
function viewFor(st, viewer){
  if (!st) return 'open';
  if (st.kind === 'covered') return st.going.some(function(n){ return cleanName(n) === cleanName(viewer); }) ? 'going' : (isOwnerName(viewer) ? 'covered' : 'covered-info');
  return st.kind;
}

/* ── answer (one click, no dialog) ── */
var BUSY = {};
function answer(leadId, going){
  leadId = s(leadId); if (!leadId || BUSY[leadId]) return Promise.resolve(false);
  if (!canAnswer()) { toast('Only the owners answer pre-bid invites', true); return Promise.resolve(false); }
  var who = myName(), em = myEmail(), key = myKey(), at = nowIso(), val = going === true ? true : going === false ? false : null;
  BUSY[leadId] = 1;
  return setLead(leadId, function(l){
    var m = meetingOf(l); if (!m) return false;
    var g = Object.assign({}, obj(l.preBidGoing)), ans = Object.assign({}, obj(g.answers));
    var rec = { by: who, email: em, at: at, going: val, for: s(m.at) };
    ans[key] = rec;   /* undo = going: null (not deleted: the sync never lets a missing field beat a filled one) */
    g.answers = ans; g.by = who; g.email = em; g.at = at; g.going = val; g.for = s(m.at);
    g.history = arr(g.history).concat([rec]).slice(-30);
    l.preBidGoing = g;
  }).then(function(ok){
    delete BUSY[leadId];
    toast(ok ? (val === true ? '✋ You’re going to the pre-bid' : val === false ? 'Marked: not going to the pre-bid' : '↩ Your pre-bid answer is cleared') : 'Could not save — try again.', !ok);
    paintLead(true); return ok;
  });
}

/* ── words ── */
function labels(st, view){
  var L = [];
  if (!st) return L;
  if (st.kind === 'covered') {
    L.push({ k: 'going', t: '✅ ' + st.going.join(' + ') + (st.going.length > 1 ? ' are going' : ' is going'), css: 'background:#dcfce7;color:#166534;border:1px solid #86efac' });
    if (view === 'covered') L.push({ k: 'covered', t: 'Covered by ' + st.by + ' — you don’t need to go', css: 'background:#f3f4f6;color:#4b5563;border:1px solid #d1d5db' });
  } else if (st.kind === 'nobody') {
    L.push({ k: 'nobody', t: '⚠ Nobody going' + (st.mandatory ? ' — MANDATORY' : ''), css: 'background:#dc2626;color:#fff;border:1px solid #b91c1c' });
  } else if (st.kind === 'cant') {
    L.push({ k: 'cant', t: st.cant.join(' + ') + ' can’t go', css: 'background:#fff7ed;color:#9a3412;border:1px solid #fdba74' });
  }
  return L;
}
var PILL = 'display:inline-block;font-size:11px;font-weight:700;border-radius:8px;padding:1px 7px;margin:3px 5px 0 0;white-space:nowrap;vertical-align:middle';
var BTN = 'font:700 11px Arial,sans-serif;border-radius:7px;padding:3px 8px;margin:3px 5px 0 0;cursor:pointer;min-height:26px;';
function btnCss(k, on){
  if (k === 'yes') return BTN + (on ? 'background:#16a34a;color:#fff;border:1px solid #15803d' : 'background:#fff;color:#15803d;border:1px solid #16a34a');
  if (k === 'no') return BTN + (on ? 'background:#6b7280;color:#fff;border:1px solid #4b5563' : 'background:#fff;color:#4b5563;border:1px solid #9ca3af');
  return BTN + 'background:#fff;color:#6b7280;border:1px dashed #9ca3af';
}
function sty(str){ var o = {}; str.split(';').forEach(function(p){ var i = p.indexOf(':'); if (i > 0) o[p.slice(0, i).trim().replace(/-([a-z])/g, function(_, c){ return c.toUpperCase(); })] = p.slice(i + 1).trim(); }); return o; }

/* ── the Schedule: decorate the derived rows (PREBIDSCHED mix), re-render when an answer changes (ver), add the line to the cell ── */
function goSig(){
  var o = [];
  try { allLeads().forEach(function(l){ var g = l && l.preBidGoing; if (g && typeof g === 'object') o.push(s(l.id) + '@' + s(g.at)); }); } catch (e) {}
  return o.join(',') + '|' + myKey() + '|' + owners().join('+');
}
function decorate(rows, U, who){
  var viewer = U === 'mine' ? s(who) : myName();
  return arr(rows).map(function(r){
    if (!r || !r._gcDerived || r._gcKind !== 'prebid' || !s(r.leadId)) return r;
    var st = status(r.leadId); if (!st) return r;
    var v = viewFor(st, viewer), o = Object.assign({}, r, { _gcGo: st, _gcGoView: v });
    if (v === 'going') { o._gcBg = '#f0fdf4'; o._gcColor = '#16a34a'; }
    else if (v === 'covered') { o._gcBg = '#f3f4f6'; o._gcColor = '#9ca3af'; o._gcDim = true; }
    else if (v === 'nobody') { o._gcBg = '#fee2e2'; o._gcColor = '#dc2626'; }
    return o;
  });
}
function rowLine(e, r){
  var st = r._gcGo || (s(r.leadId) ? status(r.leadId) : null); if (!st) return null;
  var view = r._gcGoView || viewFor(st, myName()), kids = [];
  labels(st, view).forEach(function(x){ kids.push(e.jsx('span', { 'data-gc-pbg-tag': x.k, style: sty(PILL + ';' + x.css), children: x.t }, 'l' + x.k)); });
  if (canAnswer()) {
    var mk = function(k, t, val, tip){ return e.jsx('button', { type: 'button', 'data-gc-pbg-btn': k, 'aria-pressed': k === 'yes' ? st.mine === true : k === 'no' ? st.mine === false : void 0, title: tip, style: sty(btnCss(k, k === 'yes' ? st.mine === true : st.mine === false)),
      onClick: function(ev){ try { ev.stopPropagation(); ev.preventDefault(); } catch (x) {} answer(r.leadId, val); }, children: t }, 'b' + k); };
    kids.push(mk('yes', '✋ I’m going', true, 'Only one owner needs to go — the other owner sees you have it'));
    kids.push(mk('no', 'Not going', false, 'The other owner sees you can’t go'));
    if (st.mine !== null) kids.push(mk('undo', '↩ Undo', null, 'Take your answer back'));
  }
  if (!kids.length) return null;
  return e.jsxs('div', { 'data-gc-pbg': st.kind, style: { marginTop: 3, display: 'flex', flexWrap: 'wrap', alignItems: 'center' }, children: kids });
}
function hookSched(){
  var P = PS(); if (!P || P.__gcGo) return !!P;
  P.__gcGo = true;
  var ver = P.ver, mix = P.mix, cell = P.cell;
  P.ver = function(sched){ return ver(sched) + '|' + goSig(); };
  P.mix = function(list, U, who, sched){ var out = mix(list, U, who, sched); try { return decorate(out, U, who); } catch (e) { warn(e); return out; } };
  P.cell = function(e, r){
    var base = cell(e, r);
    if (!r || r._gcKind !== 'prebid') return base;
    var line = null; try { line = rowLine(e, r); } catch (x) { warn(x); }
    if (!line) return base;
    if (r._gcDim) base = e.jsx('span', { style: { color: '#6b7280' }, children: base });
    return e.jsxs('span', { 'data-gc-pbg-cell': r.id, children: [base, line] });
  };
  return true;
}

/* ── the lead's pre-bid banner (PREBID's #gcpb-lead): the same line, under it ── */
function openLeadId(){ try { var u = W._gcLeadsHub && W._gcLeadsHub.ui && W._gcLeadsHub.ui(); return s(u && u.open); } catch (e) { return ''; } }
function leadHtml(l){
  var st = status(l); if (!st) return '';
  var C = W._gcPreBidCore; try { if (C && C.passed && C.passed({ at: st.at }, Date.now())) return ''; } catch (e) {}
  var view = viewFor(st, myName()), h = '';
  labels(st, view).forEach(function(x){ h += '<span data-gc-pbg-tag="' + x.k + '" style="' + PILL + ';' + x.css + '">' + esc(x.t) + '</span>'; });
  if (canAnswer()) {
    h += '<button type="button" data-gc-pbg-btn="yes" aria-pressed="' + (st.mine === true) + '" style="' + btnCss('yes', st.mine === true) + '" title="Only one owner needs to go">✋ I’m going</button>'
      + '<button type="button" data-gc-pbg-btn="no" aria-pressed="' + (st.mine === false) + '" style="' + btnCss('no', st.mine === false) + '">Not going</button>'
      + (st.mine !== null ? '<button type="button" data-gc-pbg-btn="undo" style="' + btnCss('undo') + '">↩ Undo</button>' : '');
  }
  if (!h) return '';
  var bg = view === 'nobody' ? '#fee2e2' : view === 'going' ? '#f0fdf4' : view === 'covered' ? '#f3f4f6' : '#fff';
  return '<div data-gc-pbg="' + st.kind + '" data-gc-pbg-view="' + view + '" style="margin:0 0 10px;padding:6px 10px;border-radius:10px;border:1px solid #e5e7eb;background:' + bg + ';font:12px Arial,sans-serif;display:flex;flex-wrap:wrap;align-items:center">'
    + '<span style="font-weight:700;color:#374151;margin:3px 8px 0 0">Owners:</span>' + h + '</div>';
}
function drawer(){ var d = D.getElementById('gcl-drawer'); try { return d && d.isConnected && getComputedStyle(d).display !== 'none' ? d : null; } catch (e) { return null; } }
function paintLead(force){
  try {
    var d = drawer(), old = D.getElementById('gcpbgo-lead');
    var id = d ? openLeadId() : '', l = id ? lead(id) : null;
    var h = l ? leadHtml(l) : '';
    if (!h) { if (old) old.remove(); return; }
    if (!old) {
      old = D.createElement('div'); old.id = 'gcpbgo-lead'; old.setAttribute('data-gc-keep', '1');
      old.addEventListener('click', function(ev){ var t = ev.target.closest ? ev.target.closest('[data-gc-pbg-btn]') : null; if (!t) return; ev.preventDefault(); ev.stopPropagation();
        var k = t.getAttribute('data-gc-pbg-btn'), lid = old.getAttribute('data-lead'); answer(lid, k === 'yes' ? true : k === 'no' ? false : null); });
    }
    if (old.__h !== h || force) { old.__h = h; old.innerHTML = h; }
    if (old.getAttribute('data-lead') !== id) old.setAttribute('data-lead', id);
    /* under PREBID's pre-bid banner; without it (not painted yet) under the panel's header */
    var ban = D.getElementById('gcpb-lead'), body = d.querySelector('.gcl-body, [data-gcl-body]') || d;
    var at = ban && d.contains(ban) ? ban : body.querySelector('.hd');
    if (at && at.parentNode) { if (at.nextSibling !== old) at.parentNode.insertBefore(old, at.nextSibling); }
    else if (old.parentNode !== body) body.insertBefore(old, body.firstChild);
  } catch (e) { warn(e); }
}
function watch(){
  var d = D.getElementById('gcl-drawer'); if (!d) return false;
  if (!d.__gcpbgoMo && typeof MutationObserver === 'function') { d.__gcpbgoMo = 1; try { new MutationObserver(function(ms){ if (ms.every(function(r){ return r.target && r.target.closest && r.target.closest('#gcpbgo-lead'); })) return; paintLead(); }).observe(d, { childList: true, subtree: true }); } catch (e) {} }
  return true;
}
/* the lead panel is made on first use: wait for it once (then the panel's own observer takes over) */
if (!watch() && typeof MutationObserver === 'function') { try { var mo0 = new MutationObserver(function(){ if (watch()) { mo0.disconnect(); paintLead(); } }); mo0.observe(D.documentElement, { childList: true, subtree: true }); } catch (e) {} }
function beat(){ if (D.hidden) return; hookSched(); watch(); paintLead(); }
hookSched();
try { if (typeof W.__GC_BEAT === 'function') W.__GC_BEAT('pre-bid who is going (PREBIDGO)', beat); } catch (e) { warn(e); }

W._gcPrebidGo = { status: status, answer: answer, canAnswer: canAnswer, viewFor: viewFor, paint: function(){ hookSched(); watch(); paintLead(true); } };
try { console.log('[GC] ✋ Pre-bid: one owner goes — I’m going / Not going on the Schedule and the lead (patch PREBIDGO) — _gcPrebidGo.status(id)'); } catch (e) {}
})(window);
