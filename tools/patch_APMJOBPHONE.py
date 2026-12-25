#!/usr/bin/env python3
"""patch APMJOBPHONE: an Assistant PM who tapped a job on the phone got an empty page. Patch PMPOSTALL takes the Customer portal
row out: it looks for the "card" around those words, the first box with more in it. Automations next to it is hidden for him too, so the row held
nothing else, and the next box up is the whole job. The search now stops at the job page's own box and hides the row. index.html and
tools/pmpostall.js. Idempotent."""
import os, sys
T = os.path.dirname(os.path.abspath(__file__))
A = "var c = e, up = 0; while (c.parentElement && c.parentElement !== root && up < 4 && txt(c).length <= t.length + 4) { c = c.parentElement; up++; }\n"
B = "var c = e, up = 0; while (c.parentElement && c.parentElement !== root && up < 4 && txt(c).length <= t.length + 4) { if (/(^| )gc-fs-job( |$)/.test(c.parentElement.className)) { hide(c, 'card'); c = root; break; } c = c.parentElement; up++; }   /* patch APMJOBPHONE: the row, never the whole job page on the phone */\n"
n = 0
for p in (os.path.join(os.path.dirname(T), 'index.html'), os.path.join(T, 'pmpostall.js')):
    t = open(p, encoding='utf-8', newline='').read()
    if B in t: continue
    if t.count(A) != 1: sys.exit('APMJOBPHONE: %d times in %s' % (t.count(A), p))
    open(p, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); n += 1
print('APMJOBPHONE patched (%d)' % n if n else 'APMJOBPHONE already patched')
