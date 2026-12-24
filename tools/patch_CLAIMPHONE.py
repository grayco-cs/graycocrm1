#!/usr/bin/env python3
"""CLAIMPHONE — "Which number is the customer's?" on a claims@ lead (tools/claimphone_ui.js, word for word).

The block stands right behind the one of patch LEADHOLD; the lead page (tools/leadsui_hub.js) draws the box at the top of Contact. Server side: netlify/functions/_lib/claimwho.js.
Run from the repo root; a second run says "already patched"."""
import os, re, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
f = os.path.join(ROOT, 'index.html'); s = open(f, encoding='utf-8').read()
OPEN = '<script id="gc-patch-claimphone">'
new = OPEN + '\n' + open(os.path.join(ROOT, 'tools/claimphone_ui.js'), encoding='utf-8').read().strip('\n') + '\n</script>'
A = "+ '<section><h4>Contact</h4>' + secBody(con) + '</section>'"
B = "+ '<section><h4>Contact</h4>' + (W._gcClaimPhone ? W._gcClaimPhone.box(l) : '') /* patch CLAIMPHONE */ + secBody(con) + '</section>'"
H = os.path.join(ROOT, 'tools/leadsui_hub.js'); h = open(H, encoding='utf-8').read()
if B not in h:
    if h.count(A) != 1: sys.exit('leadsui_hub.js: Contact not found once')
    open(H, 'w', encoding='utf-8').write(h.replace(A, B))
if new in s and B in s: print('already patched'); sys.exit(0)
if B not in s:
    if s.count(A) != 1: sys.exit('index.html: Contact not found once')
    s = s.replace(A, B)
if new in s: pass
elif OPEN in s: i = s.index(OPEN); s = s[:i] + new + s[s.index('</script>', i) + 9:]
else:
    k = s.find('if (W.__GC_PATCH_LEADHOLD__) return;')
    if k < 0 or s.count('if (W.__GC_PATCH_LEADHOLD__) return;') != 1: sys.exit('LEADHOLD block not found once')
    k = s.index('</script>', k) + 9; s = s[:k] + '\n' + new + s[k:]
open(f, 'w', encoding='utf-8').write(s); print('patched')
