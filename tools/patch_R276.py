#!/usr/bin/env python3
"""Idempotent release bump r274 (PASCAL3D): the three BUILD_ID places in index.html (version.txt carries the same)."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
OLDV, NEWV = '33.568-2026-12-18-r275', '33.569-2026-12-18-r276'
if t.count(NEWV) == 3 and OLDV not in t: print('R276: already patched'); sys.exit(0)
assert t.count(OLDV) == 3, ('R276: expected 3 x', OLDV, t.count(OLDV))
open(p, 'w', encoding='utf-8').write(t.replace(OLDV, NEWV))
print('R276: patched')
