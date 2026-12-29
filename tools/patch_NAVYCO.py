#!/usr/bin/env python3
"""NAVYCO: the words "All companies" under the logo read on the navy menu (they fell back to the plain link blue)."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf-8', newline='').read()
if 'patch NAVYCO' in s: print('already patched'); sys.exit(0)
a = "c.color === '#0e7490' ? '#67e8f9' : '#86efac' : ''"
assert s.count(a) == 1, s.count(a)
s = s.replace(a, "c.color === '#0e7490' ? '#67e8f9' : '#86efac' : '#93c5fd' /* patch NAVYCO */")
open(p, 'w', encoding='utf-8', newline='').write(s); print('patched')
