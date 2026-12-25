#!/usr/bin/env python3
"""patch COSEG: the change order form on a phone: "Unforeseen" ran over the edge of its button. The four reasons stand two in a row there; a computer keeps
four in a row. index.html, tools/fieldsimple.js. Idempotent."""
import os, sys
T = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(T)
A = ".gc-fs-sheet .seg button[aria-pressed=true]{background:#111827;border-color:#111827;color:#fff}',\n"
B = A + "    '@media (max-width:600px){.gc-fs-sheet .seg[data-fs-coseg=reason]{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr))}}',   /* patch COSEG */\n"
done = 0
for p in (os.path.join(R, 'index.html'), os.path.join(T, 'fieldsimple.js')):
    t = open(p, encoding='utf-8', newline='').read()
    if B in t: continue
    if t.count(A) != 1: sys.exit('COSEG: %d times in %s' % (t.count(A), os.path.basename(p)))
    open(p, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); done += 1
print('COSEG patched (%d)' % done if done else 'COSEG already patched')
