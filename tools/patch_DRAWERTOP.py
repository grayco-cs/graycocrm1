#!/usr/bin/env python3
"""patch DRAWERTOP (night test 12/28): 📢 Put on bid portal and Compare by trade, pressed in a lead's drawer, opened their window UNDER the drawer and its grey
shade: the right half was hidden and no tap reached it. While a lead's drawer is open those windows now stand in front of it.
index.html only.   python3 tools/patch_DRAWERTOP.py [index.html]     a second run says "already patched" """
import sys, os
F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
A = "    '#gcl-drawer{position:fixed;top:0;right:0;bottom:0;width:min(560px,100vw);"
B = "    'body:has(#gcl-drawer) #gcsys-modal{z-index:100120!important}body:has(#gcl-drawer) #gcbp-modal{z-index:100130!important}',   /* patch DRAWERTOP: in front of the lead's drawer they were opened from */\n"
s = open(F, encoding='utf-8').read(); s0 = s
if 'patch DRAWERTOP:' not in s:
    if s.count(A) != 1: sys.exit('DRAWERTOP: found ' + str(s.count(A)) + ' times')
    s = s.replace(A, B + A)
"""2nd part (🏆 Won on a bid: "Pick the PM for this job" stood under the drawer, on a phone nobody could see it): every window that is put on the page while a
lead's drawer is open stands in front of it, for as long as the drawer is open."""
if 'patch DRAWERTOP2' not in s:
    A2 = "    'body:has(#gcl-drawer) #gcsys-modal{z-index:100120!important}"
    A3 = "    var sh = D.createElement('div'); sh.id = 'gcl-shade';"
    A4 = "function openDrawer(id){\n"
    for a in (A2, A3, A4):
        if s.count(a) != 1: sys.exit('DRAWERTOP2: found ' + str(s.count(a)) + ' times: ' + a[:50])
    s = s.replace(A2, "    'body:has(#gcl-drawer) .gcl-ontop{z-index:100130!important}',   /* patch DRAWERTOP2 */\n" + A2)
    s = s.replace(A3, "    windowsOnTop();\n" + A3)
    s = s.replace(A4, """/* patch DRAWERTOP2: a window opened from the drawer (or while it is open) stands in front of it; the class does nothing once the drawer is gone */
var ONTOP = null;
function windowsOnTop(){
  if (ONTOP || typeof MutationObserver !== 'function' || !D.body) return;
  var up = function(n){ try { if (!n.isConnected || !D.getElementById('gcl-drawer')) return; [n].concat([].slice.call(n.children || [], 0, 4)).forEach(function(x){ var c = W.getComputedStyle(x); if (c.position !== 'fixed' || c.display === 'none' || (+c.zIndex || 0) >= 100130) return; var q = x.getBoundingClientRect(); if (q.width > 280 && q.height > 140) x.classList.add('gcl-ontop'); }); } catch (e) {} };
  var K = null; try { var g = new MutationObserver(function(){}), n0 = g._n || g; K = n0.constructor; while (K && Object.getPrototypeOf(K) && Object.getPrototypeOf(K) !== Function.prototype) K = Object.getPrototypeOf(K); if (g.disconnect) g.disconnect(); } catch (e) {}   /* the browser's own watcher: the page's shared one waits until nobody taps, the window would stay behind the grey for 2 seconds */
  if (typeof K !== 'function' || !K.prototype || !K.prototype.observe) K = MutationObserver;
  ONTOP = new K(function(L){ if (!D.getElementById('gcl-drawer')) return; L.forEach(function(r){ [].forEach.call(r.addedNodes, function(n){ if (n.nodeType !== 1 || /^gcl-(drawer|shade)$/.test(n.id) || /^(SCRIPT|STYLE|LINK)$/.test(n.tagName)) return; up(n); later(function(){ up(n); }, 250); }); }); });
  ONTOP.observe(D.body, { childList: true });
}
""" + A4)
if s == s0: print('already patched'); sys.exit()
open(F, 'w', encoding='utf-8').write(s); print('patched')
