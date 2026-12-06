#!/usr/bin/env python3
"""Idempotent patch CLAIMBARMOVE: the "🛡 Claim step" bar is moved back under the 🏠 Portal card, not rebuilt.

Seen (weekly run, CLAIMHELP on the combined build, about 1 run in 3): other job-page painters (📢 bid portal bar, the schedule
section, the 🛡 Insurance portal panel) insert themselves right after the Portal card. That pushed the claim bar down; the next
1.5 s paint threw it away and built a new one, so for a moment it sat in the wrong place and a half-made choice in its menu was lost.
Now the existing bar for that job is moved back under the card (kept as it is); a new one is built only when there is none.
Patches index.html and the block's source tools/claimhelp_tail.js the same way.
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
MARK = '/* CLAIMBARMOVE */'
OLD = "if (!mine) { mine = buildBar(String(pid), c.hasAttribute('data-field')); anchor.parentNode.insertBefore(mine, anchor.nextSibling); force = true; }"
NEW = ("if (!mine) { " + MARK + " var fld = c.hasAttribute('data-field'), old = null;\n"
       "      Array.prototype.forEach.call(anchor.parentNode.children, function(x){ if (!old && x.classList && x.classList.contains('gcch-bar') && x.getAttribute('data-pid') === String(pid) && x.hasAttribute('data-field') === fld) old = x; });\n"
       "      if (old) mine = old; else { mine = buildBar(String(pid), fld); force = true; }\n"
       "      anchor.parentNode.insertBefore(mine, anchor.nextSibling); }")
def apply(path):
    src = open(path, encoding='utf-8').read()
    if MARK in src:
        print('CLAIMBARMOVE: already patched', os.path.basename(path)); return
    assert src.count(OLD) == 1, (path, src.count(OLD))
    open(path, 'w', encoding='utf-8').write(src.replace(OLD, NEW))
    print('CLAIMBARMOVE: patched', os.path.basename(path))
target = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
apply(target)
apply(os.path.join(here, 'claimhelp_tail.js'))
