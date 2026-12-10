#!/usr/bin/env python3
"""patch BIDREDRAW — 📊 All bids never stays drawn for "who are you?" (on top of patch BIDPDF2 / BIDPDF3).

  python3 tools/patch_BIDREDRAW.py [index.html]

Who may act in 🏗 Bid portal → 📊 All bids is decided when the window is drawn: ⏳ Needs estimator OK (✅ Include / ✖ Don't include,
patch BIDPDF2), ✎ Enter amount next to 📎 See PDF (patch BIDPDF3) and 🏆 Award (patch BIDEST) — an estimator, the office or an admin,
from the signed-in person's record (window._gcMeNow → _gcRoleOf), the bid hub's own "me", or the sign-in's admin flag. Drawn before that
record had loaded (just after the page opens or reloads), the window showed the buttons to nobody — and stayed that way until it was
closed and opened again. Now:
  1. _gcBidEst.redraw() — draws the open All bids window again from what it already has (no new call; nothing when it is closed, while
     a project is being picked or the award confirm is up).
  2. A small watcher (script gc-patch-bidredraw, after BIDPDF3): who the signed-in person is (id / e-mail / role), may they decide, may
     they award, the bid hub's "me" and how many people the CRM has. When any of it changes, the All bids window and every ⏳ box drawn by
     _gcBidHeld.paint() are drawn again. It looks at once when window._gcMeNow is set, and every 0.5 s on animation frames only while one
     of them is on the screen (the page's interval governors pace or park ordinary timers); it waits while you type in it. It also runs
     once when it loads, so a window drawn before these scripts arrived is drawn again with them.
The server checks the role again on every tap (bid-hub op bidreview / bidamount / award); this only fixes what the page shows.
No alert / confirm. The anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/*BIDREDRAW*/'
if MARK in src:
    print('already patched')
    sys.exit(0)
for need in ('/*BIDPDF2*/', '/*BIDPDF3*/'):
    assert need in src, 'run tools/patch_BIDPDF.py first (' + need + ' missing)'


def rep(old, new, what):
    global src
    n = src.count(old)
    assert n == 1, (what, n)
    src = src.replace(old, new)


# 1. BIDEST: draw the open window again from what it has
rep("  state: function(){ return { jobId: UI.jobId, bids: UI.bids ? UI.bids.length : null, err: UI.err, picking: !!UI.pick, log: LOG.slice(-20) }; } };",
    "  redraw: function(){ var m = D.getElementById('gcsys-modal'); if (!m || !m.__bidest || UI.pick || UI.confirm || !UI.bids) return false; draw(); return true; },   " + MARK + "\n"
    "  state: function(){ return { jobId: UI.jobId, bids: UI.bids ? UI.bids.length : null, err: UI.err, picking: !!UI.pick, log: LOG.slice(-20) }; } };",
    'bidest redraw')

src += r"""
<script id="gc-patch-bidredraw">
/* patch BIDREDRAW: 📊 All bids (✅ Include / ✖ Don't include, ✎ Enter amount, 🏆 Award) is drawn again when who is signed in, their role, the
   bid hub's "me" or the CRM's people list changes — never left showing the buttons to nobody because it was drawn before the signed-in
   person's record had loaded. Looks only while such a window is on the screen. tools/patch_BIDREDRAW.py */
(function(W){
'use strict';
if (W._gcBidRedraw) return;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
var BOXES = [], LAST = null, RUNS = 0;
function st(){ try { var S = W._gcSys; return S && S.state ? S.state() : null; } catch (e) { return null; } }
function sig(){
  var a = '', me = W._gcMeNow || null, x = st(), m = x && x.me, dec = false, aw = false, n = 0;
  try { a = W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin() ? '1' : '0'; } catch (e) { a = '?'; }
  try { dec = !!(W._gcBidHeld && W._gcBidHeld.canDecide()); } catch (e) {}
  try { aw = a === '1' || !!(m && m.canPublic) || /estimat|^admin$/i.test(s(x && x.role)); } catch (e) {}
  try { n = ((W._crm && W._crm.users) || []).length; } catch (e) {}
  return [a, s(me && (me.id || me.email)), s(me && me.email), s(x && x.role), m ? [m.admin, m.estimator, m.office, m.canInvite, m.canPublic].map(function(v){ return v ? 1 : 0; }).join('') : '-', dec ? 1 : 0, aw ? 1 : 0, n].join('|');
}
function typing(el){ var f = D.activeElement; return !!(f && el && el.contains(f) && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName) && s(f.value)); }
function shown(){
  BOXES = BOXES.filter(function(b){ return b.box && b.box.isConnected; });
  var m = D.getElementById('gcsys-modal');
  return BOXES.length > 0 || !!(m && m.__bidest);
}
function redraw(){
  var m = D.getElementById('gcsys-modal'), drew = 0;
  if (m && m.__bidest) { if (typing(m)) return false; try { if (W._gcBidEst && W._gcBidEst.redraw && W._gcBidEst.redraw()) drew++; } catch (e) {} }
  for (var i = 0; i < BOXES.length; i++) { var b = BOXES[i]; if (!b.box.isConnected || (m && m.contains(b.box))) continue; if (typing(b.box)) return false; try { PAINT(b.box, b.held, b.jobId); drew++; } catch (e) {} }
  RUNS += drew; return true;
}
function check(){
  var now = sig();
  if (LAST === null) { LAST = now; return; }
  if (now === LAST) return;
  if (redraw()) LAST = now;
}
/* looks only while such a window is on the screen: a frame loop (checks every 0.5 s; the page's interval governors pace or park
   ordinary timers, which left the window wrong for seconds), plus at once when the signed-in person's record is set */
var LOOP = false, AT = 0;
function frame(){
  if (!shown()) { LOOP = false; LAST = null; return; }
  var n = Date.now(); if (n - AT >= 500) { AT = n; check(); }
  W.requestAnimationFrame(frame);
}
function watch(){ if (LOOP || !W.requestAnimationFrame) return; LOOP = true; AT = Date.now(); W.requestAnimationFrame(frame); }
function soon(){ if (!shown()) return; Promise.resolve().then(check); watch(); }
/* window._gcMeNow: the signed-in person's record (the app sets it when it is known and on every change) */
try {
  var d = Object.getOwnPropertyDescriptor(W, '_gcMeNow'), val = d && 'value' in d ? d.value : undefined;
  if (!d || d.configurable) Object.defineProperty(W, '_gcMeNow', { configurable: true, enumerable: true,
    get: d && d.get ? function(){ return d.get.call(W); } : function(){ return val; },
    set: function(n){ if (d && d.set) d.set.call(W, n); else val = n; soon(); } });
} catch (e) {}
var PAINT = W._gcBidHeld && W._gcBidHeld.paint;
if (PAINT) {
  W._gcBidHeld.paint = function(box, held, jobId){
    var r = PAINT.apply(this, arguments);
    if (box) { var f = BOXES.filter(function(b){ return b.box === box; })[0]; if (f) { f.held = held; f.jobId = jobId; } else BOXES.push({ box: box, held: held, jobId: jobId }); }
    LAST = sig(); watch();   /* drawn just now, for this person; keep looking while it is up */
    return r;
  };
}
/* a window drawn before these scripts arrived: draw it once more, with them */
try { if (W._gcBidEst && W._gcBidEst.redraw && W._gcBidEst.redraw()) watch(); } catch (e) {}
W._gcBidRedraw = { sig: sig, check: check, redraw: redraw, state: function(){ return { sig: LAST, boxes: BOXES.length, redraws: RUNS }; } };
try { console.log('[GC] patch BIDREDRAW: 📊 All bids is drawn again when who is signed in (or their role) becomes known — _gcBidRedraw.state()'); } catch (e) {}
})(window);
</script>
"""

open(path, 'w', encoding='utf-8').write(src)
print('patched BIDREDRAW')
