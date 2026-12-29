#!/usr/bin/env python3
"""patch BRANDREAD (owner 12/28, his Dashboard): on the navy left menu the line under "GrayCo" was dark blue, not readable, as long as "All companies" was picked
(one company had its light color). It is light now, always. The small round gear at the logo: full color, dark sign on gold. The numbers on the Approvals and Leads buttons read too. The navy stays as it is.
Test: tools/tests/test_BRANDREAD.mjs. Idempotent."""
import os, sys
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
t = open(P, encoding='utf-8', errors='surrogateescape', newline='').read(); M = '/* patch BRANDREAD */'
did = 0
def once(a, b):
    global t, did
    if b in t: return
    if t.count(a) != 1: sys.exit('BRANDREAD: %d of: %s' % (t.count(a), a[:90]))
    t = t.replace(a, b); did = 1
if 'patch NAVYCO' not in t:   # a newer version has the light line already (NAVYCO)
    once("c.color === '#0e7490' ? '#67e8f9' : '#86efac' : '';   /* patch NAVYBACK */", "c.color === '#0e7490' ? '#67e8f9' : '#86efac' : '#c7d6e6';   /* patch NAVYBACK */ " + M)
once("font-size:10px;opacity:.75;transition:opacity .2s;pointer-events:none;z-index:10;}',", "font-size:10px;color:#1c1917;opacity:1;transition:opacity .2s;pointer-events:none;z-index:10;}',")
# the numbers on the left menu's buttons: white on light green (Approvals) and on amber (Leads) could not be read
once(".apx-nb{margin-left:auto;background:#16a34a;color:#fff;", ".apx-nb{margin-left:auto;background:#15803d;color:#fff;")
once("border-radius:999px;background:#f59e0b;color:#fff;font:700 11px Arial;line-height:18px;text-align:center}", "border-radius:999px;background:#f59e0b;color:#1c1917;font:700 11px Arial;line-height:18px;text-align:center}")
if not did: print('BRANDREAD: already patched'); sys.exit(0)
open(P + '.tmp', 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t); os.replace(P + '.tmp', P); print('BRANDREAD: patched')
