#!/usr/bin/env python3
"""Idempotent release bump r300 (PMPOSTALL): the three BUILD_ID places in index.html (version.txt carries the same)."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
OLDV, NEWV = '33.592-2026-12-21-r299', '33.593-2026-12-21-r300'
if t.count(NEWV) == 3 and OLDV not in t: print('R300: already patched'); sys.exit(0)
assert t.count(OLDV) == 3, ('R300: expected 3 x', OLDV, t.count(OLDV))
open(p, 'w', encoding='utf-8').write(t.replace(OLDV, NEWV))
print('R300: patched')
