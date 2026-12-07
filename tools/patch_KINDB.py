#!/usr/bin/env python3
"""KINDB: the job-kind word patterns in PORTALTPL kindText had literal backspace characters where \\b (word edge) was meant
(around lead, mold, ti), so a job typed only "Mold" fell to Residential instead of Mitigation. Only those three lines change."""
import sys
ENDS = ("return 'environmental';", "return 'mitigation';", "return 'commercial';")
for path in ['index.html', 'tools/portaltpl.js']:
    L = open(path, encoding='utf-8').read().split('\n'); n = 0
    for i, l in enumerate(L):
        if '\x08' in l and l.lstrip().startswith('if (') and any(e in l for e in ENDS):
            L[i] = l.replace('\x08', '\\b'); n += 1
    if n == 0: print(path, 'already patched'); continue
    assert n == 3, (path, n)
    open(path, 'w', encoding='utf-8').write('\n'.join(L)); print(path, 'patched', n)
