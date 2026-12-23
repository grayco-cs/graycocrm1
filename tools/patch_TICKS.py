#!/usr/bin/env python3
"""patch TICKS (found overnight 12/23): on a phone every plain checkbox and round choice was invisible. Two phone rules made for text boxes ("no browser look",
"at least 46 px high") also hit checkboxes and radio buttons: 0 px wide, no dot, no tick ("Customer can see this photo? Yes / No" showed no choice at all).
About fifteen screens had worked around it one by one. The two rules now skip them, and a plain one is 22 px. A screen's own styles still win.   Idempotent."""
import os, sys
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = open(p, encoding='utf-8', newline='').read(); n = 0
N = ':where(:not([type=checkbox]):not([type=radio]))'
E = [("    'input, select, textarea {',\n      'font-size: 16px !important;',", "    /* patch TICKS */ ':where(input[type=checkbox], input[type=radio]) { width: 22px; height: 22px; flex: 0 0 auto; accent-color: #16a34a; }',\n    'input" + N + ", select, textarea {',\n      'font-size: 16px !important;',"),
     ('"html._fieldmode input,html._fieldmode select,html._fieldmode textarea{font-size:16px!important;min-height:46px;}"', '"html._fieldmode input' + N + ',html._fieldmode select,html._fieldmode textarea{font-size:16px!important;min-height:46px;}"')]
for a, b in E:
    if b in t: continue
    if t.count(a) != 1: sys.exit('TICKS: %d of %s' % (t.count(a), a[:80]))
    t = t.replace(a, b); n += 1
if n: open(p, 'w', encoding='utf-8', newline='').write(t)
print('TICKS patched %d' % n if n else 'TICKS already patched')
