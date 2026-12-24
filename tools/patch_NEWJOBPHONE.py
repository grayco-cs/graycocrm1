#!/usr/bin/env python3
"""NEWJOBPHONE — + New Project on a computer: Create needs the customer's phone or e-mail (JOBCONTACT), but both boxes were folded
under "More details (optional)", so Create looked broken. They now stay in view with the name, customer and address (the phone
form already did this). Changes index.html and its copy tools/datafull.js. A second run says "already patched"."""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = r"|address|job\s*address|project\s*address|service\s*address)\s*\*?\s*$/i;"
B = r"|address|job\s*address|project\s*address|service\s*address|(?:client|customer)\s*(?:phone|e-?mail))\s*\*?\s*$/i;   /* patch NEWJOBPHONE: one of the two is required */"
done = 0
for f in ('index.html', 'tools/datafull.js'):
    p = os.path.join(ROOT, f); t = open(p, encoding='utf-8').read()
    if 'patch NEWJOBPHONE' in t: done += 1; continue
    assert t.count(A) == 1, (f, t.count(A))
    open(p + '.new', 'w', encoding='utf-8').write(t.replace(A, B)); os.replace(p + '.new', p)
print('NEWJOBPHONE: already patched' if done == 2 else 'NEWJOBPHONE: patched')
