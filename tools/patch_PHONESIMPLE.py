#!/usr/bin/env python3
"""patch PHONESIMPLE — the phone Home tiles open simple, fast, full-screen pages; a compact bottom bar (owner 12/9).
  python3 tools/patch_PHONESIMPLE.py [repo-dir]
Owner: "So many lags on the app still. It's hard for my pms. Make these buttons easy not like pop ups and easy to use simple on
the app." and (bottom bar) "This should have more open at the bottom. That white banner goes up too high, and center the Home
lower and more in line so I can see more info on the screen — it's blocked."
What this changes (a PHONE in GrayCo Field only — computers and tablets are not touched; tools/phonesimple.js says it all):
  • ✏️ Update job: Recent + search job picker page → patch PMFIELD's one-screen update → "✓ Saved".
  • 📸 Photo to a job: the camera first → tap the job (Recent / search, customer-can-see on the same page) → saved.
  • 🧾 Snap a receipt: the Field's expense screen (LEJOBS / PAYBACK / receipt reader kept) as a white page, the camera first.
  • 🏗 Bid portal: a simple list of open bids by due date → the bid's own page; 🧲 Leads → Open › = the lead's simple page.
  • New appointment / Schedule work / Update: "✓ Saved" inline; 🗑 Cancel = a second tap (no confirm() dialog).
  • The bottom bar: one compact row (🏠 Home in line, 💎 Menu a tab in the same row).
index.html: (1) patch PMFIELD hands out its own job list (window._gcPmField.myJobs / seesAll — read only);
(2) the block <script id="gc-patch-phonesimple"> = tools/phonesimple.js word for word, before patch SUPPLIERS' screen;
(3) <style id="gc-ps-early-css"> in <head>: the compact bar's rules (the same lines as the block's), so the bar is compact from the first paint.
Kill switch (this device): localStorage gc_phonesimple_off = "1".
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, '..')
MARK = '__GC_PATCH_PHONESIMPLE__'
P = os.path.join(ROOT, 'index.html')
t = open(P, encoding='utf-8').read()
if MARK in t:
    print('already patched')
    sys.exit(0)

def rep(text, old, new, what):
    n = text.count(old)
    assert n == 1, (what, n)
    return text.replace(old, new)

# 1. PMFIELD: its job list for the phone pages' job picker (the same list its own Update job / Photo pickers use)
t = rep(t, """try { console.log('[GC] 📱 PM field: 🏠 Home in the middle, the home dashboard, 📅 My Schedule, ✏️ Update job (patch PMFIELD) — _gcPmField.state()'); } catch (e) {}
""", """W._gcPmField.myJobs = function(){ return myJobs(); }; W._gcPmField.seesAll = function(){ return seesAll(); };   /* patch PHONESIMPLE: the phone pages' job picker */
try { console.log('[GC] 📱 PM field: 🏠 Home in the middle, the home dashboard, 📅 My Schedule, ✏️ Update job (patch PMFIELD) — _gcPmField.state()'); } catch (e) {}
""", 'pmfield api')

# 2. the block
src = open(os.path.join(HERE, 'phonesimple.js'), encoding='utf-8').read()
assert MARK in src and '</script' not in src
t = rep(t, '\n<script id="gc-patch-suppliers-screen">', '\n<script id="gc-patch-phonesimple">\n' + src + '</script>\n<script id="gc-patch-suppliers-screen">', 'block anchor')

# 3. the compact bottom bar's rules, also in <head>: the block sits near the end of a very long page, so on a slow phone Home
#    painted with the old tall bar first and jumped when the block ran. The same rules (copied from tools/phonesimple.js, gated by
#    html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) — a phone in the Field, kill switch honoured) now apply from the first paint;
#    the block's own copy still comes later and wins any tie.
import re
bar = [m.group(1) for m in re.finditer(r"^\s*'(html\._fieldmode\.gc-phone-nodesk:not\(\.gc-ps-off\)[^'\\]*)',?\s*$", src, re.M)]
assert len(bar) >= 10, len(bar)
t = rep(t, '\n</style>\n</head>\n', '\n</style>\n<style id="gc-ps-early-css">/* patch PHONESIMPLE: the compact phone bottom bar from the first paint */\n' + '\n'.join(bar) + '\n</style>\n</head>\n', 'head anchor')

open(P, 'w', encoding='utf-8').write(t)
print('patched PHONESIMPLE')
