#!/usr/bin/env python3
"""ACCTHOME: clicking Accounting opens the Accounting home page (P&L, money in/out),
not Needs a match. Needs a match opens from its own button (with its count).
Idempotent: python3 tools/patch_ACCTHOME.py [index.html] [tools/acctsimple_block.js]"""
import sys
PAIRS = [
 ("if (!UI.view) { UI.view = 'needs'; UI.tab = UI.tab || 'needs'; } draw();",
  "/*ACCTHOME: Accounting opens on its home page; Needs a match opens from its button */ draw();"),
 ("function moreOpen(){ var v = lsGet(moreKey()); return v === '1'; }",
  "function moreOpen(){ var v = lsGet(moreKey()); return v !== '0'; }   /*ACCTHOME: the full page shows unless this person closed it */"),
]
files = sys.argv[1:] or ['index.html', 'tools/acctsimple_block.js']
for f in files:
    t = open(f, encoding='utf-8').read()
    if '/*ACCTHOME' in t:
        print(f, 'already patched'); continue
    for OLD, NEW in PAIRS:
        n = t.count(OLD)
        assert n == 1, (f, 'anchor count', n, OLD[:40])
        t = t.replace(OLD, NEW)
    open(f, 'w', encoding='utf-8').write(t)
    print(f, 'patched')
