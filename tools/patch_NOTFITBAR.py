#!/usr/bin/env python3
"""patch NOTFITBAR (12/22) — Leads → 📐 Bids: the "🗃 Not a fit" bar shows (it never did), so an archived bid can be found and restored.

  python3 tools/patch_NOTFITBAR.py

BIDFULL looked for its place on the page through arr(), which answers an empty list for anything that is not a true Array — and
querySelectorAll gives a NodeList. So the bar never found the chip row. The same slip kept "📋 Bid info" from redrawing when folded.
Both word-for-word copies: index.html and tools/bidfull_block.js. A second run prints "already patched"."""
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); MARK = '/* patch NOTFITBAR */'
P = [("  var fil = null; arr(D.querySelectorAll('#gc-leads-hub .gclu-chips')).some(", "  var fil = null; " + MARK + " Array.from(D.querySelectorAll('#gc-leads-hub .gclu-chips')).some("),
     ("  if (!fil) arr(D.querySelectorAll('.gcl-fil')).some(", "  if (!fil) Array.from(D.querySelectorAll('.gcl-fil')).some("),
     ("arr(D.querySelectorAll('section.gcbf[data-gcbf-lead=\"' + id + '\"]')).forEach(", "Array.from(D.querySelectorAll('section.gcbf[data-gcbf-lead=\"' + id + '\"]')).forEach(")]
for n in ('index.html', 'tools/bidfull_block.js'):
    f = os.path.join(R, n); t = open(f, encoding='utf-8', newline='').read()
    if MARK in t: print('NOTFITBAR already patched', n); continue
    for a, b in P:
        assert t.count(a) == 1, (n, t.count(a), a); t = t.replace(a, b)
    open(f, 'w', encoding='utf-8', newline='').write(t); print('NOTFITBAR patched', n)
