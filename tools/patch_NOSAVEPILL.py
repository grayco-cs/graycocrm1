#!/usr/bin/env python3
"""patch NOSAVEPILL (owner 12/9, again: "don't show it moving, delete the all sent thing, just do it"): no save / sync
status on any screen (phone or desk). Saves go on silently.
  - the GrayCo Field header pill (#gc-fh-sync, FIELDQUIET's ⚠ box / the older "✓ All sent" pill) is no longer drawn;
  - the bottom "☁ Saved on this phone — sending…" / "☁ Sent ✓" note (PERFCLICK #gc-save-note) is never drawn;
  - the "✅ Synced with company" corner flash (#gc-sync-status) and the amber "⏳ Not sent yet" pill (SAVES
    #gc-unsent-note) are not drawn; the ⏳ job-message note (#_jmNotSent) and FIELDQUIET's details card are hidden;
  - only a real problem shows: a save that failed or has waited more than 60 s (e.g. offline) puts ONE small, fixed,
    red "⚠ Not saved yet — will retry" at the bottom; it goes away by itself once the save is through. No popup.
  - the Field header's red ❓ (#gc-rpb-q) has a fixed place and size: nothing next to it can move it.
Runs last (after every other patch). Idempotent; every anchor must occur exactly once.
Usage: python3 tools/patch_NOSAVEPILL.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* __GC_PATCH_NOSAVEPILL__ */'
if MARK in src:
    assert src.count(MARK) == 1, ('marker count != 1', src.count(MARK))
    print('already patched'); sys.exit(0)

EDITS = [
    # 1. the Field header: no sync pill in the markup (FIELDQUIET / FIELDFAST / SAVES drew it here)
    ("""<button type="button" id="gc-fh-sync" data-quiet="1" data-k="' + esc((FQ && FQ.k) || 'ok') + '"' + (FQ && FQ.stuck ? ' data-stuck="1"' : '') + ' aria-label="Saves not sent yet — details" title="Saves not sent yet — tap for details">⚠</button>' + """,
     """' + /* NOSAVEPILL: no save / sync pill in the header */ '' + """),
    # 2. PERFCLICK's bottom save note ("☁ Saved on this phone — sending…", "☁ Sent ✓"): never drawn
    ("""    if (D.documentElement.classList.contains('_fieldmode')) { show('', ''); prevWaiting = 0; return; }""",
     """    show('', ''); prevWaiting = 0; return;   /* NOSAVEPILL: saves are silent on every screen (the red ⚠ shows a real problem) */
    if (D.documentElement.classList.contains('_fieldmode')) { show('', ''); prevWaiting = 0; return; }"""),
    # 3. the old company-sync corner flash ("✅ Synced with company" / "⚠️ Sync offline")
    ("""function showSyncStatus(msg, color){
  var el = document.getElementById('gc-sync-status');""",
     """function showSyncStatus(msg, color){
  return;   /* NOSAVEPILL: no sync flash */
  var el = document.getElementById('gc-sync-status');"""),
    # 4. SAVES' amber "⏳ Not sent yet — retrying" pill: the one red notice below says it
    ("""    try{ if(document.documentElement.classList.contains('_fieldmode')) keys = []; }catch(e){}   /* FIELDQUIET: in Field view the header's ⚠ says it (after 2 min), not this pill */""",
     """    try{ if(document.documentElement.classList.contains('_fieldmode')) keys = []; }catch(e){}   /* FIELDQUIET: in Field view the header's ⚠ says it (after 2 min), not this pill */
    keys = [];   /* NOSAVEPILL: never drawn — the one red "⚠ Not saved yet — will retry" (patch NOSAVEPILL) says it */"""),
]
TAIL = """patch ESTTYPES) — _gcEstTypes.cfg(type)'); } catch (e) {}
})();
</script>"""

BLOCK = r'''
<script id="gc-patch-NOSAVEPILL">
/* __GC_PATCH_NOSAVEPILL__ */
/* patch NOSAVEPILL (owner 12/9): no "✓ All sent" / "Saving…" pill, no "☁ Sent ✓" note — saves are silent on every screen.
   One small fixed red "⚠ Not saved yet — will retry" only when a save failed or has waited more than 60 s; it clears by
   itself once the save is through. The Field header's ❓ sits in a fixed place with a fixed size. */
(function(){
'use strict';
var W = window, D = document; if (W._gcNoSavePill) return;
var SI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_REAL_SETINTERVAL__ || W.setInterval;
var arr = function(x){ return Array.isArray(x) ? x : []; };
var TXT = '⚠ Not saved yet — will retry';
(function css(){
  var st = D.createElement('style'); st.id = 'gc-nsp-css';
  st.textContent =
    /* every save / sync status note, whichever patch made it */
    '#gc-fh-sync,#gc-save-note,#gc-sync-status,#gc-unsent-note,#_jmNotSent,#gc-fq-info{display:none!important}' +
    /* the Field header: the ❓ has its own fixed spot at the right end; the row keeps room for it */
    '#_gcJobPick.gc-fh > .fh-top{padding-right:72px!important}' +
    'html.gc-ra-field #_gcJobPick.gc-fh > .fh-top{padding-right:calc(max(14px,calc(50% - 380px)) + 58px)!important}' +
    '#_gcJobPick.gc-fh > .fh-top > #gc-rpb-q{position:absolute!important;right:14px!important;left:auto!important;top:auto!important;bottom:12px!important;width:44px!important;height:34px!important;min-width:44px!important;max-width:44px!important;min-height:34px!important;max-height:34px!important;margin:0!important;padding:0!important;box-sizing:border-box;flex:none!important;transform:none!important;transition:none!important;animation:none!important}' +
    'html.gc-ra-field #_gcJobPick.gc-fh > .fh-top > #gc-rpb-q{right:max(14px,calc(50% - 380px))!important}' +
    '#_gcJobPick.gc-fh > .fh-top > .fh-desk{margin-left:auto}' +
    /* the one notice: small, fixed, red, never moves; a tap only tries again (no popup) */
    '#gc-nsp-warn{position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147482500;background:#b91c1c;color:#fff;font:700 12.5px/1.2 Inter,-apple-system,system-ui,sans-serif;padding:6px 12px;border-radius:999px;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.25);cursor:pointer;-webkit-tap-highlight-color:transparent;transition:none;animation:none}' +
    'html._fieldmode #gc-nsp-warn{bottom:calc(150px + env(safe-area-inset-bottom,0px))}' +   /* the phone: above the Field's bottom bar */
    '#gc-nsp-warn[hidden]{display:none!important}';
  (D.head || D.documentElement).appendChild(st);
})();
var el = null, S = { since: 0, clean: 0, on: false, n: 0, why: [], calm: false };
function box(){
  if (el && el.isConnected) return el;
  el = D.getElementById('gc-nsp-warn');
  if (!el) { el = D.createElement('div'); el.id = 'gc-nsp-warn'; el.setAttribute('role', 'status'); el.setAttribute('data-gcnav-ignore', '1'); el.hidden = true; el.textContent = TXT;
    el.addEventListener('click', function(ev){ ev.preventDefault(); ev.stopPropagation(); retry(); }); }
  if (D.body && el.parentNode !== D.body) D.body.appendChild(el);
  return el;
}
/* what is not in the office database yet: failed uploads, the save queue, uploads still on their way, drying readings,
   the Site Book, a live push that failed, saves the database refused */
function pending(){
  var n = 0, why = [], add = function(k, c){ if (c > 0) { n += c; why.push(k + (c > 1 ? ' ×' + c : '')); } };
  try { if (W._gcStaleGate && typeof W._gcStaleGate.stale === 'function' && W._gcStaleGate.stale()) { S.why = ['stale copy']; return 0; } } catch (e) {}   /* the stale bar says it */
  try { if (typeof W._gcUnsent === 'function') add('failed: ' + arr(W._gcUnsent()).map(function(x){ return x && x.key; }).join(','), arr(W._gcUnsent()).length); } catch (e) {}
  try { if (W._gcSyncQ && typeof W._gcSyncQ.waiting === 'function') add('queue: ' + arr(W._gcSyncQ.waiting()).map(function(x){ return x && x.key; }).join(','), arr(W._gcSyncQ.waiting()).length); } catch (e) {}
  try { if (typeof W._gcSending === 'function') add('sending: ' + arr(W._gcSending()).map(function(x){ return x && x.key; }).join(','), arr(W._gcSending()).length); } catch (e) {}
  try { var cs = W._gcClaims && W._gcClaims.status && W._gcClaims.status(); if (cs && cs.dirty && (cs.dirty.claims || cs.dirty.outbox)) add('drying readings', 1); } catch (e) {}
  try { if (W._gcRP && W._gcRP.site && W._gcRP.site().state().dirty) add('site book', 1); } catch (e) {}
  try { var lf = W.__gcLiveFail; if (lf && Date.now() - lf.at < 60000) add('live push failed', 1); } catch (e) {}
  try { if (W._gcSaveKeep && typeof W._gcSaveKeep.list === 'function') add('refused', arr(W._gcSaveKeep.list()).filter(function(x){ return x && x.refused && !x.sent; }).length); } catch (e) {}
  /* no connection (or requests hang): a list saved on this device that has not been sent yet */
  try { if (navigator.onLine === false || (W.__gcNet && typeof W.__gcNet.stuck === 'function' && W.__gcNet.stuck())) { var dbg = typeof W._gcSyncDebug === 'function' ? W._gcSyncDebug() : null; if (dbg && Array.isArray(dbg.written) && dbg.written.length) add('offline: ' + dbg.written.join(','), 1); } } catch (e) {}
  S.why = why;
  return n;
}
/* a tap on the notice: one more try of everything waiting, silently */
function retry(){
  try { if (W._gcSaveKeep && typeof W._gcSaveKeep.retry === 'function') W._gcSaveKeep.retry(); } catch (e) {}
  try { if (typeof W._gcPushAll === 'function') W._gcPushAll(); } catch (e) {}
  try { if (W._gcSyncQ && typeof W._gcSyncQ.flush === 'function') W._gcSyncQ.flush(); } catch (e) {}
  try { if (W._gcClaims && typeof W._gcClaims.flush === 'function') W._gcClaims.flush(); } catch (e) {}
}
var BOOT = Date.now(), SK = 'gc_nsp_since';
function limit(){ var v = +W.__gcNoSaveMs; return v > 0 ? v : 60000; }
/* when the waiting began survives a reload (a save stuck before the reload is still stuck after it) */
function kept(){ try { var v = +localStorage.getItem(SK); return v > 0 && v <= Date.now() && Date.now() - v < 3600000 ? v : 0; } catch (e) { return 0; } }
function keep(v){ try { if (v) localStorage.setItem(SK, String(v)); else localStorage.removeItem(SK); } catch (e) {} }
function check(){
  var now = Date.now(), n = pending(); S.n = n;
  if (n > 0) { if (!S.since) { S.since = (!S.calm && kept()) || now; keep(S.since); } S.clean = 0; if (!S.on && now - S.since > limit() && now - BOOT > 10000) S.on = true; }
  else {
    S.since = 0; if (!S.clean) S.clean = now;
    if (now - S.clean >= 3000 && now - BOOT >= 8000) { S.calm = true; keep(0); }   /* calm since this load (its first seconds: the save queue may not be read back yet) */
    if (S.on && now - S.clean >= 2000) S.on = false;   /* clear once the save is through (2 s calm: no flicker between tries) */
  }
  var b = S.on || (el && !el.hidden) ? box() : el;
  if (b && b.hidden === S.on) b.hidden = !S.on;
  return state();
}
function state(){ return { on: S.on, waiting: S.n, calm: S.calm, what: S.why.slice(), since: S.since ? new Date(S.since).toISOString() : '', limit: limit(), text: S.on ? TXT : '' }; }
SI.call(W, function(){ try { check(); } catch (e) {} }, 1000);
try { W.addEventListener('online', function(){ try { check(); } catch (e) {} }); } catch (e) {}
try { W.addEventListener('pagehide', function(){ try { if (!pending()) keep(0); } catch (e) {} }); } catch (e) {}   /* nothing waiting when the page goes: nothing to carry over */
W._gcNoSavePill = { check: check, state: state, retry: retry, text: TXT };
try { console.log('[GC] Saves are silent; one red notice only when a save is stuck over 60 s (patch NOSAVEPILL): _gcNoSavePill.state()'); } catch (e) {}
})();
</script>'''

for a, b in EDITS:
    assert src.count(a) == 1, ('anchor count != 1', a[:80], src.count(a))
    src = src.replace(a, b, 1)
assert src.count(TAIL) == 1, ('anchor count != 1', TAIL[:60], src.count(TAIL))
i = src.index(TAIL) + len(TAIL)
src = src[:i] + BLOCK + src[i:]
assert src.count(MARK) == 1
open(path, 'w', encoding='utf-8').write(src)
print('patched: no save / sync pill or note; one red notice when a save is stuck; the ❓ stays put')
