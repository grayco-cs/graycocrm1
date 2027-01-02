#!/usr/bin/env python3
"""patch NAMECLASH — one name was used for two different things, so the later one switched the earlier one off:
  1. window._gcFold (fold a duplicate record, patch J) was replaced by the closed-rows helper of patch JOBFOLD: "Fold — keep", "kept one" and
     "not real" in the Duplicate check did nothing. The closed-rows helper is now window._gcRowFold (tools/jobfold_tail.js, word for word).
  2. window._gcFieldDocs (the phone menu's Contracts list) was replaced by the job documents of patch FIELDDOCS. The list is now _gcFieldDocList.
Test: tools/tests/test_NAMECLASH_fn.mjs (also looks for new clashes). Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(f): return open(f, encoding='utf-8', errors='surrogateescape', newline='').read()
def wr(f, t): open(f, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
ROW = [('W._gcFold = { isOpen: isOpen,', 'W._gcRowFold = { isOpen: isOpen,'), ('API: window._gcFold = { isOpen(key)', 'API: window._gcRowFold = { isOpen(key)')]
DOC = [("if(window._gcFieldDocs) window._gcFieldDocs('contract');", "if(window._gcFieldDocList) window._gcFieldDocList('contract');"), ('window._gcFieldDocs = function(kind){', 'window._gcFieldDocList = function(kind){')]
for f, L in (('index.html', ROW + DOC), ('tools/jobfold_tail.js', ROW)):
    p = os.path.join(R, f); t = t0 = rd(p)
    for a, b in L:
        if t.count(b) == 1 and not t.count(a): continue
        if t.count(a) != 1: sys.exit('NAMECLASH: %s: %d x %s' % (f, t.count(a), a))
        t = t.replace(a, b)
    if t != t0: wr(p, t)
    print(f, 'patched' if t != t0 else 'already patched')
