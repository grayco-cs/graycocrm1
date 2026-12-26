#!/usr/bin/env python3
"""INSPNAME: on the job page, Job tools said "Home & codes" for the panel that holds Inspections and Permits, so nobody could find them.
It says "Inspections & codes" now. Idempotent; keeps tools/jobtoolsbtn.js the same."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'; A, B = "'🏠 Home & codes'", "'📋 Inspections & codes'"
for f in [p, os.path.join(os.path.dirname(os.path.abspath(p)), 'tools', 'jobtoolsbtn.js')]:
    s = open(f, encoding='utf-8', newline='').read()
    if B in s: print('already patched'); continue
    if s.count(A) != 1: print('anchor not found', f, s.count(A)); sys.exit(1)
    open(f, 'w', encoding='utf-8', newline='').write(s.replace(A, B)); print('patched')
