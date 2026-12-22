#!/usr/bin/env python3
"""patch OFFICEOWN (overnight test 12/22; owner 12/21 "possible duplicates, that's office"): on a job with a PM those cards sat on the PM's step, the
office was refused and admins never saw them. The page now agrees with portal.js / _lib/apprtrust.js: the office's own cards are the office's
at any step. Idempotent."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
A = "x.chain.length && x.officeMay !== true); }"
B = "x.chain.length && x.officeMay !== true && !(x.meta && x.meta.officeOwn === true) && !(window._gcApprSlimCore && window._gcApprSlimCore.officeBasic(x))); }   /* patch OFFICEOWN */"
t = open(path, encoding='utf-8').read()
if B in t: print('OFFICEOWN: already patched')
else: assert t.count(A) == 1, t.count(A); open(path, 'w', encoding='utf-8').write(t.replace(A, B)); print('OFFICEOWN: patched')
