#!/usr/bin/env python3
"""Idempotent release bump r306 (the PM app watch: a Site Book entry saved with no signal goes up): the three BUILD_ID places in index.html (version.txt carries the same)."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
OLDV, NEWV = '33.598-2026-12-22-r305', '33.599-2026-12-22-r306'
if t.count(NEWV) == 3 and OLDV not in t: print('R306: already patched'); sys.exit(0)
assert t.count(OLDV) == 3, ('R306: expected 3 x', OLDV, t.count(OLDV))
open(p, 'w', encoding='utf-8').write(t.replace(OLDV, NEWV))
print('R306: patched')
