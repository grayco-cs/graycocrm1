#!/usr/bin/env python3
"""patch PBBUILD (owner 12/3): "the build button doesnt work , make sure this planbuilder works well".

His screenshot: PlanBuilder (the 📐 tab's frame) reading a commercial plan set, with the CRM's
"⏸ Data-entry mode — recorded, nothing was sent to anyone outside GrayCo." toast sitting over the bottom of the screen.

That toast is the CRM page's own (the data-entry note), drawn over everything (z-index 100200) at the bottom centre for
4.5 s, and it took the taps meant for what was under it -- in the 📐 tab that is PlanBuilder's plan-set footer
(Stop reading / Read a sheet as a picture / Build) and its Estimate / 3D buttons.

Fix (this file): the data-entry toast never takes a tap (pointer-events: none -- it has no buttons of its own), and while
the 📐 PlanBuilder frame is on screen it shows at the top instead of over PlanBuilder's bottom buttons.
The Build button itself (it was disabled with no look of being disabled and no reason given) is fixed in
planbuilder/js/planset.js, not here.

Idempotent; every anchor must occur exactly once.
Usage: python3 tools/patch_PBBUILD.py [index.html]
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* PBBUILD: the data-entry note never takes a tap'
if MARK in src:
    print('PBBUILD already applied'); sys.exit(0)


def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('anchor found %d times' % n, old[:120])
    src = src.replace(old, new)


rep("""function toast(msg, bad){
  try { var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:100200;background:' + (bad ? '#7f1d1d' : '#78350f') + ';color:#fff;padding:10px 16px;border-radius:10px;font:600 13px Inter,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.3);max-width:90vw';
    D.body.appendChild(t);""",
    """function toast(msg, bad){
  """ + MARK + """ (patch PBBUILD, owner 12/3: "the build button doesnt work"): taps go through it to the
     button under it, and over the 📐 PlanBuilder frame it shows at the top, not over PlanBuilder's Build / Estimate buttons */
  try { var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.setAttribute('data-gc-pausetoast', '1'); t.textContent = msg;
    var pbUp = false; try { var pf = D.querySelector('#gc-pb-mount iframe'); if (pf) { var pr = pf.getBoundingClientRect(); pbUp = pr.width > 40 && pr.height > 40 && pr.bottom > 0 && pr.top < (W.innerHeight || 0); } } catch (e) {}
    t.style.cssText = 'position:fixed;left:50%;' + (pbUp ? 'top:12px' : 'bottom:22px') + ';transform:translateX(-50%);z-index:100200;pointer-events:none;background:' + (bad ? '#7f1d1d' : '#78350f') + ';color:#fff;padding:10px 16px;border-radius:10px;font:600 13px Inter,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.3);max-width:90vw';
    D.body.appendChild(t);""")

open(path, 'w', encoding='utf-8').write(src)
print('PBBUILD applied')
