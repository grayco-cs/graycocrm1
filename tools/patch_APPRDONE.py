#!/usr/bin/env python3
"""patch APPRDONE (owner 12/10, ✅ Approvals with 21 cards — "New sub sign-up · Waller Heating & Air … already in CRM (linked)",
"New account request · … asks for a new bid-site account (same e-mail)": "did some of these already").
  python3 tools/patch_APPRDONE.py [index.html]

Why the cards stayed:
  · the sign-up cards are the list the CRM's minute check (portal-access s-sync) brought last; that check stops for good on a computer
    whose CRM version is out of date (epoch) or whose check hangs — the page kept showing the list from hours before, even after the
    sign-up was approved / denied on another computer, on the bid site, in 🔐 Sub portal accounts or Subs → 🔨 Bid site requests;
  · 🔐 Sub portal accounts (approve / deny / turn sign-in off / delete) never refreshed the list at all;
  · a 🔁 new-account request stayed open after the owner used the quick fix (🎲 a temporary password) — nothing closed it;
  · "🔗 already in CRM: <company> (linked)" was the CRM record the CRM itself made FROM that same sign-up (PORTALSUBS), so a waiting
    sign-up looked like one already taken care of.
What changes in index.html (the server side — portal-access.js s-signups / s-bids-approve, sub-accounts.js, subportal.js,
_lib/apprdone.js, _lib/subreacct.js — carries the rules and the stamps):
  · a new <script id="gc-patch-apprdone"> right after patch SUBREACCT's block: window._gcApprDone —
      - every path that approves / denies / turns off / deletes a sign-up closes its card AT ONCE on this computer (the CRM's own calls:
        ✅ Approvals, Subs → 🔨 Bid site requests, 🔐 Sub portal accounts), says where it was decided (the server stamps who / where /
        when on the profile and writes 📜 approvals history), and refreshes the list;
      - the cards are re-checked (portal-access s-signups — read only, files nothing) on load and whenever this computer's list is more
        than 2½ minutes old: a card whose sign-up is already approved / denied / turned off / archived / a duplicate (one card per e-mail)
        is closed (idempotent) and logged once in 📜 approvals history: "closed — already done on <where> by <who>";
      - new-account requests: the server closes the ones already done (the quick fix, deleted / archived, signed in since, already
        applied) when an owner's CRM loads them — kept for good, never purged; after the quick fix the list reloads at once;
      - "🔗 already in CRM" never points at the record made from that same sign-up.
  · patch APPRHIST's outcome words gain "closed" (✔ Closed — already done).
The Deny buttons / panels are not touched. Anchors are asserted to occur exactly once; a re-run prints "already patched".
Marker: /* APPRDONE */
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* APPRDONE */'

def once(t, a, b, name):
    n = t.count(a)
    assert n == 1, '%s: anchor found %d times: %r' % (name, n, a[:100])
    return t.replace(a, b)

t = open(path, encoding='utf-8').read()
if MARK in t:
    print('already patched')
    sys.exit(0)

BLOCK = r"""<script id="gc-patch-apprdone">
/* APPRDONE */
/* __GC_PATCH_APPRDONE__ — ✅ Approvals: a sign-up / new-account card closes wherever it was done (owner 12/10: "did some of these already";
   tools/patch_APPRDONE.py). Server rules: netlify/functions/_lib/apprdone.js.
   Console: _gcApprDone.state(), .check(true) */
(function(W, D){
'use strict';
if (W.__GC_PATCH_APPRDONE__) return; W.__GC_PATCH_APPRDONE__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function every(f, ms){ return SI.call(W, f, ms); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function warn(e){ try { console.warn('[GC APPRDONE]', e && e.message || e); } catch (x) {} }
function lsGet(k){ try { return W.localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v){ try { W.localStorage.setItem(k, v); } catch (e) {} }
function admin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function office(){ try { if (W._gcApOfficeMe && W._gcApOfficeMe()) return true; } catch (e) {} try { return !!(W._gcIsOfficeFull && W._gcIsOfficeFull()); } catch (e) { return false; } }
function staff(){ return admin() || office(); }
var PA = '/.netlify/functions/portal-access', SAF = '/.netlify/functions/sub-accounts';
var WHERE = { apx: '✅ Approvals', subs: 'Subs → 🔨 Bid site requests', acct: '🔐 Sub portal accounts', crm: 'the CRM' };
var STALE = 150000, CLOSED_TTL = 30 * 60000, LEDGER = 'gc_apprdone_logged_v1';

/* ── this computer's own decisions (any path), until the server's list agrees ── */
var CLOSED = {};   /* sign-up id → { decision, where, at } */
var FRESH = { at: 0, ids: null, done: [], busy: null, err: '' };
var CLICK = { at: 0, where: '' };
function closeLocal(id, decision, where){ id = s(id); if (!id) return; CLOSED[id] = { decision: decision, where: where || WHERE.crm, at: Date.now() }; poke(); }
function poke(){
  try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {}
  try { if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (e) {}
  try { if (W._gcAPX && W._gcAPX.draw) W._gcAPX.draw(); } catch (e) {}
}
function SB(){ return W._gcSubsBids || null; }
function sbAt(){ try { return +(SB() && SB().at && SB().at()) || 0; } catch (e) { return 0; } }

/* the list every card is made from (✅ Approvals rows, the APPROVE badge / To-Do set, the field's My Approvals): minus what is done */
function filterList(L){
  var now = Date.now(), at = sbAt(), fresh = FRESH.ids && FRESH.at > at ? FRESH.ids : null, seenE = {}, out = [];
  arr(L).forEach(function(b){
    var id = s(b && b.id); if (!id) return;
    var c = CLOSED[id];
    if (c) { if (now - c.at < CLOSED_TTL || at < c.at) return; delete CLOSED[id]; }   /* the server's list still has it 30 min on: shown again */
    if (fresh && !fresh[id]) return;   /* done on another computer / the bid site — this computer's list is older */
    var e = low(b.email); if (e && seenE[e]) return; if (e) seenE[e] = 1;   /* one card per e-mail */
    out.push(b);
  });
  return out;
}
function wrapList(){
  var S = SB(); if (!S || typeof S.list !== 'function' || S.list.__gcApprDone) return;
  var f = S.list, w = function(){ var L = []; try { L = f.apply(this, arguments); } catch (e) { warn(e); } seen(L); return filterList(L); };
  w.__gcApprDone = true; w.raw = f; S.list = w; poke();
}

/* ── the re-check: portal-access s-signups (read only) when this computer's list is old ── */
function check(force){
  if (!staff() || typeof W.fetch !== 'function') return Promise.resolve(FRESH);
  if (FRESH.busy) return FRESH.busy;
  if (!force && Date.now() - sbAt() < STALE && FRESH.at) return Promise.resolve(FRESH);
  if (!force && FRESH.at && Date.now() - FRESH.at < 60000) return Promise.resolve(FRESH);
  FRESH.busy = Promise.resolve().then(function(){ return W.fetch(PA, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 's-signups' }) }); })
    .then(function(r){ return r.json().catch(function(){ return null; }); })
    .then(function(j){
      FRESH.busy = null;
      if (!j || !j.ok || !Array.isArray(j.ids)) { FRESH.err = s(j && j.error) || 'no answer'; return FRESH; }
      var ids = {}; j.ids.forEach(function(x){ ids[s(x)] = 1; });
      FRESH.at = Date.now(); FRESH.ids = ids; FRESH.done = arr(j.done); FRESH.err = '';
      Object.keys(CLOSED).forEach(function(k){ if (!ids[k]) delete CLOSED[k]; });   /* the server agrees: nothing left to hold */
      logDone(FRESH.done); poke();
      return FRESH;
    }, function(e){ FRESH.busy = null; FRESH.err = s(e && e.message) || 'no connection'; return FRESH; });
  return FRESH.busy;
}

/* ── 📜 approvals history: "closed — already done on <where> by <who>", once per sign-up ── */
var SEEN = {};   /* the cards this computer showed (id → company) */
function seen(L){ arr(L).forEach(function(b){ var id = s(b && b.id); if (id && !SEEN[id]) SEEN[id] = s(b.company || b.name || b.email) || 'a sub'; }); }
function ledger(){ try { var v = JSON.parse(lsGet(LEDGER) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
function nameOf(by){ by = s(by); if (!by) return ''; var u = arr(W._crm && W._crm.users).filter(function(x){ return x && low(x.email) === low(by); })[0]; return s(u && u.name) || (/@/.test(by) ? by.split('@')[0] : by); }
function lineOf(d){ return 'closed — already done on ' + (s(d.where) || WHERE.crm) + (nameOf(d.by) ? ' by ' + nameOf(d.by) : '') + (s(d.why) && !/^(approved|denied)$/.test(s(d.why)) ? ' (' + s(d.why) + ')' : ''); }
function inHistory(key, since){
  try { var H = W._gcApprHist; if (!H || !H.all) return false; return arr(H.all()).some(function(x){ return x && s(x.key) === key && (Date.parse(s(x.at)) || 0) >= since; }); } catch (e) { return false; }
}
var FILTERED = /turned off|archived|merged|another account|second sign-up|job invite/;
function logDone(list){
  if (!W._gcApprHist || !W._gcApprHist.log) return;
  var L = ledger(), n = 0;
  arr(list).forEach(function(d){
    var id = s(d && d.id); if (!id || L[id]) return;
    var key = 'bp:su:' + id, at = Date.parse(s(d.at)) || 0;
    if (!SEEN[id] && !FILTERED.test(s(d.why))) return;   /* a decision this computer never showed as a card: already in history where it was made */
    if (inHistory(key, at ? at - 10 * 60000 : 0)) { L[id] = Date.now(); n++; return; }
    try { W._gcApprHist.log({ key: key, src: 'bp', kind: 'Sub sign-up', title: (d.decision === 'denied' ? 'Sign-up closed: ' : 'Sign-up approved: ') + (s(d.company) || SEEN[id] || 'a sub'), decision: 'closed', note: lineOf(d) }); } catch (e) { warn(e); }
    L[id] = Date.now(); n++;
  });
  if (n) { var keys = Object.keys(L); if (keys.length > 800) keys.sort(function(a, b){ return L[a] - L[b]; }).slice(0, keys.length - 800).forEach(function(k){ delete L[k]; }); lsSet(LEDGER, JSON.stringify(L)); }
}

/* ── every path that decides a sign-up goes through the CRM's own calls: watched here (nothing is changed but the "where") ── */
function whereNow(){ return Date.now() - CLICK.at < 15000 && CLICK.where ? CLICK.where : WHERE.crm; }
D.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest) return;
  var w = t.closest('#gc-sa-sheet, #gc-sa') ? WHERE.acct : t.closest('[data-p="bids-ok"], [data-p="bids-no"]') ? WHERE.subs : t.closest('#gcbpa-sheet, #gc-apx-mount, [data-apx-key], [data-apx]') ? WHERE.apx : '';
  if (w) CLICK = { at: Date.now(), where: w };
}, true);
function urlOf(u){ try { return typeof u === 'string' ? u : (u && u.url) || ''; } catch (e) { return ''; } }
function bodyOf(o){ try { return o && typeof o.body === 'string' ? JSON.parse(o.body) : null; } catch (e) { return null; } }
function wrapFetch(){
  var f = W.fetch; if (typeof f !== 'function' || f.__gcApprDone) return;
  var w = function(u, o){
    var url = urlOf(u), b = null, kind = '';
    try {
      if (/\/\.netlify\/functions\/portal-access(\?|$)/.test(url)) { b = bodyOf(o); if (b && b.action === 's-bids-approve') { kind = 'pa'; if (!b.where) { b.where = whereNow(); o = Object.assign({}, o, { body: JSON.stringify(b) }); } } }
      else if (/\/\.netlify\/functions\/sub-accounts(\?|$)/.test(url)) { b = bodyOf(o); if (b && /^(approve|disable|delete|set-password|link|reacct-decide|reacct-list)$/.test(s(b.action))) kind = 'sa'; }
    } catch (e) { kind = ''; }
    var p = f.apply(this, [u, o]);
    if (kind) Promise.resolve(p).then(function(r){ if (!r || !r.ok || typeof r.clone !== 'function') return; return r.clone().json().then(function(j){ after(kind, b, j || {}); }, function(){}); }, function(){});
    return p;
  };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  w.__gcApprDone = true; W.fetch = w;
}
function after(kind, b, j){
  try {
    if (!j.ok) return;
    if (kind === 'pa') closeLocal(b.id, b.approve === false ? 'denied' : 'approved', s(b.where) || WHERE.crm);
    else {
      var a = s(b.action);
      if (a === 'approve') closeLocal(b.id, b.approve === false ? 'denied' : 'approved', WHERE.acct);
      if (a === 'disable' || a === 'delete') closeLocal(b.id, 'denied', WHERE.acct);
      if (a === 'set-password' || a === 'delete' || a === 'reacct-decide') later(function(){ try { if (W._gcSubReacct && W._gcSubReacct.load) W._gcSubReacct.load(true); } catch (e) { warn(e); } }, 300);
      if (a === 'reacct-list' && arr(j.closed).length) { try { console.log('[GC APPRDONE] ' + j.closed.length + ' new-account request(s) closed — already done'); } catch (e) {} later(poke, 50); }
      if (a === 'link') later(function(){ try { if (SB() && SB().sync) SB().sync(); } catch (e) {} poke(); }, 300);
    }
    if (kind === 'pa' || /^(approve|disable|delete)$/.test(s(b.action))) later(function(){ try { if (SB() && SB().sync) SB().sync(); } catch (e) {} check(true); }, 800);
  } catch (e) { warn(e); }
}

/* ── "🔗 already in CRM": never the record the CRM made from this same sign-up (PORTALSUBS, portalHold) ── */
function shadow(r, b){
  if (!r || !b) return false;
  var made = r.portalHold === true || /^(bid )?portal$/i.test(s(r.source));
  if (!made) return false;
  var e = low(b.email), id = s(b.id);
  return (id && (s(r.bidPortalUserId) === id || s(r.portal && r.portal.userId) === id)) || (e && low(r.email) === e) || (e && s(r.id) === 'SBP' + e.replace(/[^a-z0-9]+/g, '').slice(0, 24));
}
function crmList(){ var a = arr(W._crm && W._crm.vendors), b = arr(W._crm && W._crm.subs), seenI = {}; return a.concat(b === a ? [] : b).filter(function(r){ var k = r && s(r.id); if (!k || seenI[k]) return false; seenI[k] = 1; return true; }); }
function wrapMatch(){
  var B = W._gcBidSubs; if (!B || typeof B.matchSignup !== 'function' || B.matchSignup.__gcApprDone) return;
  var f = B.matchSignup, w = function(b){
    var m = f.apply(this, arguments);
    try {
      if (!m || !b || m.kind === 'none' || s(b.crmSubId)) return m;
      var hit = m.kind === 'strong' ? shadow(m.rec, b) : arr(m.cands).some(function(c){ return shadow(c && c.rec, b); });
      if (!hit) return m;
      var M = W._gcSubMatch; if (!M || !M.match) return { kind: 'none', cands: [] };
      var dec = {}; try { var dd = B.decisions ? B.decisions() : {}; Object.keys(dd).forEach(function(k){ dec[k] = dd[k] && dd[k].d; }); } catch (e) {}
      var list = crmList().filter(function(r){ return !shadow(r, b) && !(typeof W._gcIsTombstoned === 'function' && (W._gcIsTombstoned('vendors', r.id) || W._gcIsTombstoned('subs', r.id))); });
      return M.match({ email: low(b.email), phone: s(b.phone), company: s(b.company), name: s(b.name), contact: s(b.name), city: s(b.city), state: s(b.state), portalUserId: s(b.id) }, list, { decisions: dec });
    } catch (e) { warn(e); return m; }
  };
  w.__gcApprDone = true; B.matchSignup = w;
}

function hooks(){ wrapFetch(); wrapList(); wrapMatch(); }
hooks(); (function(){ var n = 0, iv = every(function(){ hooks(); if (++n > 60) { clearInterval(iv); every(hooks, 30000); } }, 2000); })();
later(function(){ check(true); }, 8000);   /* on load */
every(function(){ if (!D.hidden) check(false); }, 60000);
try { D.addEventListener('visibilitychange', function(){ if (!D.hidden) check(false); }); } catch (e) {}
W._gcApprDone = { state: function(){ return { closed: Object.assign({}, CLOSED), fresh: { at: FRESH.at, n: FRESH.ids ? Object.keys(FRESH.ids).length : null, done: FRESH.done.length, err: FRESH.err }, listAt: sbAt(), seen: Object.keys(SEEN).length }; },
  check: check, closeLocal: closeLocal, filterList: filterList, lineOf: lineOf, shadow: shadow };
try { console.log('[GC] patch APPRDONE: ✅ Approvals sign-up / new-account cards close wherever they were done — _gcApprDone.state()'); } catch (e) {}
})(window, document);
</script>
"""

t = once(t, '<script id="gc-patch-coiappr">', BLOCK + '<script id="gc-patch-coiappr">', 'after SUBREACCT')
t = once(t, "kept: ['↔', 'Kept apart (different subs)'] };",
         "kept: ['↔', 'Kept apart (different subs)'], closed: ['✔', 'Closed — already done'] };   /* APPRDONE */", 'APPRHIST outcome words')
open(path, 'w', encoding='utf-8').write(t)
print('patched')
