#!/usr/bin/env python3
# patch_TERMWAIT.py — a sub's bill stamped "Net 30" by mistake (12/27, seen by tools/tests/test_SUBSHOWN.mjs and test_SUPPLIEROWED.mjs).
#   In the first seconds after opening, the bills can be on the page before the Subs list. Every sub then counted as "not a sub", so a supplier: Net 30 and
#   a pay day a month later were written on the bill, and the bill kept them for good (terms on a bill win). Now nothing is written on a bill until the
#   Subs list is in. Needs patch SUBSHOWN (_gcSubsReady). A bill that already has the wrong Net 30 is not touched here.
# index.html and the word-for-word copy. Idempotent.
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = "function restamp(){ if (RS) return; RS = ST(function(){ RS = 0; try {"
B = "function subsIn(){ try { return !W._gcSubsReady || !!W._gcSubsReady(); } catch (e) { return true; } }   /* patch TERMWAIT: until the Subs list is in, nobody knows who is a sub and who a supplier: write nothing */\nW._gcPayeeKnown = function(){ return subsIn(); };\nfunction restamp(){ if (RS) return; RS = ST(function(){ RS = 0; if (!subsIn()) { RS = ST(function(){ RS = 0; restamp(); }, 4000); return; } try {"
C = "function stampNet(){\n  if (typeof W._setInvoices !== 'function') return 0;"
def go(name, need):
    P = os.path.join(R, name)
    if not os.path.exists(P): return
    t = open(P, encoding='utf-8', newline='').read()
    if 'patch TERMWAIT' in t: print(name + ': already patched'); return
    for a, b in ((A, B), (C, C + "\n  if (!subsIn()) return 0;")):
        if t.count(a) != 1: print('TERMWAIT: a place is there %d times in %s: %s' % (t.count(a), name, a[:80])); sys.exit(1)
        t = t.replace(a, b)
    open(P, 'w', encoding='utf-8', newline='').write(t); print(name + ': patched TERMWAIT')
go('index.html', True)
