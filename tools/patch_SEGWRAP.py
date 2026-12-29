#!/usr/bin/env python3
"""patch_SEGWRAP.py [index.html] — __GC_PATCH_SEGWRAP__ — 📅 New appointment on a phone: the five choices under "What" ran into each other
("InspectionWalkthroughMeeting"), so nobody could read or hit the right one. Choices that do not fit go on a second line. Test: tools/tests/test_SEGWRAP.mjs"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_SEGWRAP__' in src:
    print('already patched'); sys.exit(0)
A = "'.gc-pmf-seg.wide{display:flex}.gc-pmf-seg.wide button{flex:1;padding:10px 4px}',"
assert src.count(A) == 1
src = src.replace(A, "'.gc-pmf-seg.wide{display:flex;flex-wrap:wrap}.gc-pmf-seg.wide button{flex:1 1 auto;padding:10px 6px}',   /* __GC_PATCH_SEGWRAP__ */")
open(path, 'w', encoding='utf-8').write(src)
print('patched')
