#!/usr/bin/env python3
"""patch SCHEDNEWESTFIX: the schedule-document card's ✅ Approve / ✖ Decline (and its other buttons) always act.

  python3 tools/patch_SCHEDNEWESTFIX.py [index.html]

Root cause: the 📅 card redraws (innerHTML) whenever a paper on the job changes. A click that landed on a button just replaced
was dispatched on a node no longer inside the card, so the card's one click listener never heard it: the revision stayed pending
and nothing was said. Now each button has its own listener (it acts on the doc + job written on it), the card is not redrawn
for 2 s after a press, Approve / Decline say why when there is nothing pending (already approved / declined / undone / gone)
or the save failed, and the schedule step's own record on a paper (schedNew) wins over other copies of the paper by its change
stamp, not by the copy's updatedAt.

Replaces the body of <script id="gc-patch-schednewest"> with tools/schednewest_block.js (needs patch SCHEDNEWEST first).
A re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
block = open(os.path.join(HERE, 'schednewest_block.js'), encoding='utf-8').read().rstrip('\n')
assert 'SCHEDNEWESTFIX' in block and '</script' not in block.lower(), 'tools/schednewest_block.js is not the SCHEDNEWESTFIX block'
OPEN = '<script id="gc-patch-schednewest">\n'
assert src.count(OPEN) == 1, 'patch SCHEDNEWEST is not on the page (run tools/patch_SCHEDNEWEST.py first)'
a = src.index(OPEN) + len(OPEN)
b = src.index('\n</script>', a)
if src[a:b] == block:
    print('already patched'); sys.exit(0)
assert '__GC_PATCH_SCHEDNEWEST__' in src[a:b], 'unexpected script body'
src = src[:a] + block + src[b:]
open(path, 'w', encoding='utf-8').write(src)
print('SCHEDNEWESTFIX ok')
