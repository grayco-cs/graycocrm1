#!/usr/bin/env python3
"""patch LATEOPEN (12/28): the late sign-in check never loads the page again over a person's work.
A phone's first sign-in: the phone home and a job's "Updates & notes" lie on top of the CRM's old sign-in screen. The check (_gcSigninLateCheck) sees that screen
underneath, finds the person and loads the page again 0.9 s later: a note being typed was gone. Now, while something lies on top of that screen, it waits until
nothing typed is unsaved, no form is open and nobody tapped or typed for 3.5 s (a save that was just tapped gets to the phone's disk and out).
index.html only. Idempotent. usage: python3 tools/patch_LATEOPEN.py [index.html | dir]"""
import os, sys
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch LATEOPEN' in t: print('index.html: already patched'); sys.exit(0)
A = "var busy = false, done = false;\nasync function check(){\n  if (busy || done || document.hidden) return;\n  var em = companyEmail(); if (!em || !appLoginShown()) return;\n"
i = t.find(A)
if i < 0 or t.count(A) != 1: print('LATEOPEN: the late sign-in check is not there once'); sys.exit(1)
j = t.index('window._gcSigninLateCheck = check;', i); b = t[i:j]
R = [
("var busy = false, done = false;\n", """/* patch LATEOPEN: the phone home or a job's notes can lie on top of the old sign-in screen: whatever a person does there is finished and saved first */
var lastTap = 0; ['pointerdown', 'touchstart', 'keydown', 'input'].forEach(function(t){ document.addEventListener(t, function(e){ if (!e || e.isTrusted !== false) lastTap = Date.now(); }, true); });
function atWork(){
  try {
    var e = document.querySelector('input[type=email][placeholder="you@grayco-cs.com"]'), r = e && e.getBoundingClientRect(), top = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (top && (top === e || (top.contains && top.contains(e)))) return false;   /* the sign-in screen itself is in front: nothing to lose */
    if (Date.now() - lastTap < 3500 || window.__GC_FORM_OPEN__ === true) return true;
    if (typeof window.__GC_UNSAVED_TYPING__ === 'function' && window.__GC_UNSAVED_TYPING__()) return true;
    return Array.prototype.some.call(document.querySelectorAll('textarea'), function(a){ return a.value && a.value !== a.defaultValue && a.getClientRects().length > 0; });
  } catch (x) { return false; }
}
var busy = false, done = false;
"""),
("    try { sessionStorage.setItem(guard, em); } catch (e) {}\n", "    if (atWork()) return;   /* patch LATEOPEN: asked again in 1.5 s */\n    try { sessionStorage.setItem(guard, em); } catch (e) {}\n"),
("    setTimeout(function(){ location.reload(); }, 900);\n", "    (function go(ms){ setTimeout(function(){ if (atWork()) return go(1000); location.reload(); }, ms); })(900);   /* patch LATEOPEN: somebody began to type in between */\n"),
]
for a, c in R:
    if b.count(a) != 1: print('LATEOPEN: the place is not there once: ' + a[:70].strip()); sys.exit(1)
    b = b.replace(a, c)
t = t[:i] + b + t[j:]
# the check goes on while somebody works (it used to stop 90 s after the sign-in); no question to the cloud: this device's own lists only
a = "  if (seen ? Date.now() - seenAt < 90000 : Date.now() - T0 < 1800000) setTimeout(loop, 1500);\n"
if t.count(a) != 1: print('LATEOPEN: the loop is not there once'); sys.exit(1)
t = t.replace(a, "  if (seen ? Date.now() - seenAt < 90000 || (Date.now() - seenAt < 1800000 && appLoginShown() && atWork()) : Date.now() - T0 < 1800000) setTimeout(loop, 1500);   /* patch LATEOPEN */\n")
open(p, 'w', encoding='utf-8', newline='').write(t); print('index.html: patched LATEOPEN')
