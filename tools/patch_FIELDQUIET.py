#!/usr/bin/env python3
"""Idempotent patch FIELDQUIET: GrayCo Field saves silently (owner 12/1: "The saved on phone / sent button is making it lag.
Don't show that action, just do it -- but if you do it there should be no lag. Stop switching the buttons, and how much writing
is in that line keeps messing the screen up on Field view.").

What lagged: the Field header's save pill (#gc-fh-sync) changed its words on every save -- "✓ All sent" (71 px) <->
"⏳ Saved on phone, sending…" (183 px): the header row re-laid out, the date line wrapped, the header grew 59 -> 79 px and the
whole Home (tiles, job cards) jumped 20 px down and back up (CLS 0.14 over three saves on an emulated iPhone, 9 header
shifts). Each paint while not "All sent" also started its own 2.5 s re-paint chain (every Home render and every save added
one more chain), on top of a 2 s timer; and the bottom-left "☁ Saved on this phone — sending…" / "☁ Sent ✓" note
(#gc-save-note, every 1.5 s) popped over the Home tiles, which the phone-UI sweep then measured and moved.

Fix (Field view only; the desk keeps its notes -- they are fixed-position and never move the page):
1. The header holds ONE fixed-size slot (22 x 22, contain:strict) instead of the pill. It is invisible (visibility, not
   display: it keeps its box) while saves go up normally; it never changes words or width.
2. Only when saves have been waiting to go up, or the phone has been offline / the database not answering, for longer than
   the limit (2 minutes; window.__gcFieldQuietMs for tests) the slot shows a small ⚠. A tap opens a small
   non-blocking details card (what is waiting, why, Send now, ✕). When everything is sent the ⚠ and the card go away
   silently. No toasts.
3. Cheap tracking: paintSync() is coalesced (one pending check at a time, no re-paint chains), reads no layout, writes
   nothing unless the state changed (one attribute), and is checked on saves, on online / offline and every 5 s.
4. In Field view the bottom "☁ Saved on this phone / ☁ Sent ✓" note and the amber "⏳ Not sent yet — retrying" pill are not
   shown (the ⚠ says it instead); on the desk they are unchanged.
5. A Home redraw keeps the nodes other patches put in the header row (the ❓ Report a problem button is appended by its own
   1.5 s timer): before, each redraw after a save dropped it for up to 1.5 s (the header went 3 parts -> 2 -> 3). The ❓'s
   own code is not touched.
Measured (tools/tests/test_FIELDQUIET.mjs, emulated iPhone 390 px, 4x CPU, three schedule saves + a job note + a tile tap):
   before: header shifts 8, header boxes 4 different sizes (59 <-> 79 px), "☁ Sent ✓" note, page CLS 0.47;
   after: header shifts 0, one header box, no note.
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* FIELDQUIET: the Field saves silently'
if MARK in src:
    print('FIELDQUIET already applied'); sys.exit(0)

def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('anchor found %d times' % n, old[:120])
    src = src.replace(old, new)

# ── 1. the sync state + its (now silent) paint ──
OLD_STATE_HEAD = "function syncState(){\n  var waiting = 0;"
rep(OLD_STATE_HEAD, MARK + " (owner 12/1): the header never changes words or width on a save; one fixed-size ⚠ only when\n   saves have been waiting longer than the limit (2 min). Coalesced, no layout reads, no re-paint chains. */\nfunction syncState(){\n  var waiting = 0;")
rep("  if (!navigator.onLine) return (waiting || sbDirty) ? { k: 'off', t: '📴 Saved on phone, will send' } : { k: 'off', t: '⚠️ Offline — showing saved data' };   /* patch FIELDFAST */\n  if (waiting || sbDirty) return { k: 'wait', t: '⏳ Saved on phone, sending…' };",
    "  var nW = waiting + (sbDirty ? 1 : 0);   /* FIELDQUIET */\n  if (!navigator.onLine) return nW ? { k: 'off', t: '📴 Saved on phone, will send', n: nW } : { k: 'off', t: '⚠️ Offline — showing saved data', n: 0 };   /* patch FIELDFAST */\n  if (nW) return { k: 'wait', t: '⏳ Saved on phone, sending…', n: nW };")
OLD_PAINT = "(W.__GC_NATIVE_SETINTERVAL__ || W.setInterval).call(W, function(){ try { if (!D.hidden && D.getElementById('gc-fh-sync')) paintSync(); } catch (e) {} }, 2000);   /* patch FIELDFAST: a stall changes nothing else on screen — the pill is looked at again */\nfunction paintSync(){ var el = D.getElementById('gc-fh-sync'); if (!el) return; var st = syncState(); if (el.textContent !== st.t) el.textContent = st.t; if (el.getAttribute('data-k') !== st.k) el.setAttribute('data-k', st.k); if (st.k !== 'ok') later(paintSync, 2500); }"
NEW_PAINT = r"""var FQ = { since: 0, clean: 0, fail: 0, stuck: false, n: 0, k: 'ok', t: '', q: 0 };   /* FIELDQUIET */
function fqLimit(){ var v = +W.__gcFieldQuietMs; return v > 0 ? v : 120000; }
(W.__GC_NATIVE_SETINTERVAL__ || W.setInterval).call(W, function(){ try { if (!D.hidden && (FQ.since || FQ.stuck || D.getElementById('gc-fh-sync'))) fqCheck(); } catch (e) {} }, 5000);   /* FIELDQUIET: the 2-minute limit is looked at every 5 s (no DOM work unless the state changed) */
try { W.addEventListener('online', function(){ paintSync(); }); W.addEventListener('offline', function(){ paintSync(); }); } catch (e) {}
/* FIELDQUIET: after a save / a Home render — one check at a time (the old pill started a new 2.5 s re-paint chain on every call) */
function paintSync(){ if (FQ.q) return; FQ.q = later(function(){ FQ.q = 0; try { fqCheck(); } catch (e) {} }, 120); }
function fqCheck(){
  var st = syncState(), now = Date.now(); FQ.k = st.k; FQ.t = st.t; FQ.n = st.n || 0;
  /* saves waiting, or offline / requests hung. A failed upload (the app retries it) can read as "nothing waiting" between
     its tries: once an upload failure was seen, the episode ends only after 15 s with nothing waiting and nothing failing. */
  var bad = FQ.n > 0 || st.k === 'off', fail = fqFailed();
  if (bad || fail) { if (!FQ.since) FQ.since = now; FQ.clean = 0; if (fail) FQ.fail = 1; }
  else { if (!FQ.clean) FQ.clean = now; if (!FQ.fail || now - FQ.clean >= 15000) { FQ.since = 0; FQ.fail = 0; } }
  FQ.stuck = !!FQ.since && now - FQ.since >= fqLimit() && (bad || fail || !!FQ.fail);
  var el = D.getElementById('gc-fh-sync');
  if (el) {
    if (el.getAttribute('data-k') !== st.k) el.setAttribute('data-k', st.k);   /* (only a colour / cursor hook: the box never changes) */
    if (FQ.stuck !== (el.getAttribute('data-stuck') === '1')) { if (FQ.stuck) el.setAttribute('data-stuck', '1'); else el.removeAttribute('data-stuck'); }
  }
  if (!FQ.stuck) fqInfoClose(); else if (D.getElementById('gc-fq-info')) fqInfoFill();
}
function fqFailed(){
  try { if (typeof W._gcUnsent === 'function' && arr(W._gcUnsent()).length) return true; } catch (e) {}
  try { if (W._gcSyncQ && arr(W._gcSyncQ.waiting()).some(function(x){ return x && x.tries > 0; })) return true; } catch (e) {}
  try { var lf = W.__gcLiveFail; if (lf && Date.now() - lf.at < 120000) return true; } catch (e) {}
  return false;
}
function fqWhat(){
  var out = [];
  try { if (W._gcSyncQ) arr(W._gcSyncQ.waiting()).forEach(function(x){ if (x && x.key) out.push(x.key + (x.tries ? ' (' + x.tries + ' tries)' : '')); }); } catch (e) {}
  try { if (typeof W._gcUnsent === 'function') arr(W._gcUnsent()).forEach(function(x){ if (x && x.key && out.indexOf(x.key) < 0) out.push(x.key); }); } catch (e) {}
  return out;
}
function fqInfoClose(){ var d = D.getElementById('gc-fq-info'); if (d) d.remove(); }
function fqInfoFill(){
  var d = D.getElementById('gc-fq-info'); if (!d) return;
  var why = navigator.onLine === false ? 'this phone has no connection' : 'the office database did not answer';
  var mins = FQ.since ? Math.max(1, Math.round((Date.now() - FQ.since) / 60000)) : 0, what = fqWhat();
  var h = '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px"><b>' + (FQ.n ? '⚠ Not sent yet' : (navigator.onLine === false ? '⚠ No connection' : '⚠ The office database is not answering')) + '</b><button type="button" data-fq="x" aria-label="Close" style="border:none;background:none;font-size:18px;line-height:1;padding:2px 6px;cursor:pointer;color:#7c2d12">✕</button></div>' +
    '<div style="margin:4px 0 8px">' + (FQ.n ? esc(String(FQ.n)) + ' save' + (FQ.n === 1 ? ' is' : 's are') + ' kept on this phone' : 'Anything you save now is kept on this phone') + (mins ? ' (' + mins + ' min)' : '') + ' — ' + esc(why) + '. Nothing is lost: it keeps trying by itself and sends as soon as it can.</div>' +
    (what.length ? '<div style="font-size:12px;color:#9a3412;margin-bottom:8px">Waiting: ' + esc(what.slice(0, 6).join(', ')) + '</div>' : '') +
    '<button type="button" data-fq="send" style="padding:8px 14px;border-radius:10px;border:1px solid #c2410c;background:#fff;color:#9a3412;font:700 14px Inter,sans-serif;cursor:pointer">Send now</button>';
  if (d.__fqH !== h) { d.__fqH = h; d.innerHTML = h; }
}
function fqInfoOpen(){
  var d = D.getElementById('gc-fq-info');
  if (!d) {
    d = D.createElement('div'); d.id = 'gc-fq-info'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Saves not sent yet'); d.setAttribute('data-gcnav-ignore', '1');
    d.style.cssText = 'position:fixed;top:calc(64px + env(safe-area-inset-top,0px));right:10px;left:auto;max-width:min(320px,calc(100vw - 20px));z-index:99995;background:#fff7ed;color:#7c2d12;border:1px solid #fdba74;border-radius:12px;box-shadow:0 6px 20px rgba(0,0,0,.18);padding:10px 12px;font:500 13.5px/1.35 Inter,-apple-system,sans-serif';
    d.addEventListener('click', function(ev){
      var b = ev.target && ev.target.closest ? ev.target.closest('[data-fq]') : null; if (!b) return;
      ev.preventDefault(); ev.stopPropagation();
      if (b.getAttribute('data-fq') === 'x') { fqInfoClose(); return; }
      b.disabled = true; b.textContent = 'Trying…';
      try { if (typeof W._gcPushAll === 'function') W._gcPushAll(); } catch (e) {}
      try { if (W._gcSyncQ && typeof W._gcSyncQ.flush === 'function') W._gcSyncQ.flush(); } catch (e) {}
      try { if (W._gcClaims && typeof W._gcClaims.flush === 'function') W._gcClaims.flush(); } catch (e) {}
      later(function(){ d.__fqH = ''; fqCheck(); }, 4000);
    });
    (D.body || D.documentElement).appendChild(d);
  }
  fqInfoFill();
}
D.addEventListener('click', function(ev){ var t = ev.target && ev.target.closest ? ev.target.closest('#gc-fh-sync') : null; if (!t) return; ev.preventDefault(); if (t.getAttribute('data-stuck') === '1') { if (D.getElementById('gc-fq-info')) fqInfoClose(); else fqInfoOpen(); } });
W._gcFieldQuiet = { state: function(){ return { k: FQ.k, n: FQ.n, stuck: FQ.stuck, since: FQ.since ? new Date(FQ.since).toISOString() : '', limit: fqLimit(), words: FQ.t }; }, check: function(){ fqCheck(); return W._gcFieldQuiet.state(); }, open: fqInfoOpen };"""
rep(OLD_PAINT, NEW_PAINT)

# ── 2. the header: a fixed-size slot instead of the pill ──
rep("<span id=\"gc-fh-sync\" data-k=\"ok\">✓ All sent</span>",
    "<button type=\"button\" id=\"gc-fh-sync\" data-quiet=\"1\" data-k=\"' + esc((FQ && FQ.k) || 'ok') + '\"' + (FQ && FQ.stuck ? ' data-stuck=\"1\"' : '') + ' aria-label=\"Saves not sent yet — details\" title=\"Saves not sent yet — tap for details\">⚠</button>")
rep("    '.gc-fh #gc-fh-sync{font-size:11.5px;border-radius:999px;padding:4px 8px;white-space:nowrap;color:#047857;background:#ecfdf5;border:1px solid #a7f3d0}',\n    '.gc-fh #gc-fh-sync[data-k=\"wait\"]{color:#92400e;background:#fffbeb;border-color:#fcd34d}.gc-fh #gc-fh-sync[data-k=\"off\"]{color:#9a3412;background:#fff7ed;border-color:#fdba74}',",
    "    '.gc-fh #gc-fh-sync{flex:0 0 22px;width:22px!important;height:22px!important;min-width:22px!important;min-height:22px!important;max-width:22px;max-height:22px;box-sizing:border-box;padding:0!important;margin:0;border:0;border-radius:50%;background:#f59e0b;color:#fff;font:700 12px/22px system-ui,sans-serif;text-align:center;overflow:hidden;contain:strict;visibility:hidden;cursor:pointer;-webkit-tap-highlight-color:transparent}',   /* FIELDQUIET: one fixed box, shown only when saves are stuck */\n    '.gc-fh #gc-fh-sync[data-stuck=\"1\"]{visibility:visible}',")

# ── 3. Field view: no bottom "☁ Saved on this phone / ☁ Sent ✓" note, no amber "Not sent yet" pill ──
rep("    var q = W._gcSyncQ; if (!q || typeof q.state !== 'function') return;",
    "    if (D.documentElement.classList.contains('_fieldmode')) { show('', ''); prevWaiting = 0; return; }   /* FIELDQUIET: Field saves silently (the header's ⚠ says when something is stuck) */\n    var q = W._gcSyncQ; if (!q || typeof q.state !== 'function') return;")
rep("    if(!keys.length){ if(el) el.remove(); return; }",
    "    try{ if(document.documentElement.classList.contains('_fieldmode')) keys = []; }catch(e){}   /* FIELDQUIET: in Field view the header's ⚠ says it (after 2 min), not this pill */\n    if(!keys.length){ if(el) el.remove(); return; }")

# ── 4. the header keeps what other patches put in it (the ❓ is appended to .fh-top by its own 1.5 s timer): a Home redraw
#    moves those same nodes into the new header instead of dropping them for up to 1.5 s (the header re-laid out after every
#    save that redrew the Home: 3 parts -> 2 -> 3). The ❓'s own code is unchanged.
rep("  var _foK = []; Array.prototype.forEach.call(el.children, function(c){",
    "  var _fqX = []; try { var _fqT = el.querySelector(':scope > .fh-top'); if (_fqT) Array.prototype.forEach.call(_fqT.children, function(c){ if (c.id && !/^gc-fh-sync$/.test(c.id)) _fqX.push(c); }); } catch (e) {}   /* FIELDQUIET: the header's added buttons (❓) stay */\n  var _foK = []; Array.prototype.forEach.call(el.children, function(c){")
rep("  paintSync(); paintTabs(m.n);\n}\nvar orig = null;",
    "  try { var _fqN = el.querySelector(':scope > .fh-top'); if (_fqN) _fqX.forEach(function(c){ if (!_fqN.querySelector('#' + c.id)) _fqN.appendChild(c); }); } catch (e) {}   /* FIELDQUIET */\n  paintSync(); paintTabs(m.n);\n}\nvar orig = null;")

open(path, 'w', encoding='utf-8').write(src)
print('FIELDQUIET applied')
