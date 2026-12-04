#!/usr/bin/env python3
"""patch PFOOT (owner 12/4 screenshot): the proposal's "GrayCo Construction Services LLC" footer printed ON TOP of the last
exclusion line — in print it was position:fixed at the bottom of every page, over the text. Now it prints once, after the
content (normal flow, kept with its line, never over text). Idempotent; the anchor must be there exactly once."""
import os, sys
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = open(p, encoding='utf-8').read()
OLD = ".pfoot{margin-top:24px;text-align:center;font-size:8.5pt;color:#555}@media print{.pfoot{position:fixed;bottom:6px;left:0;right:0;margin:0}}"
NEW = ".pfoot{margin-top:24px;text-align:center;font-size:8.5pt;color:#555}@media print{.pfoot{position:static;margin:18px 0 0;break-inside:avoid;page-break-inside:avoid}}/*PFOOT*/"
if NEW in t and OLD not in t:
    print('PFOOT: already patched'); sys.exit(0)
assert t.count(OLD) == 1, 'PFOOT anchor found %d times' % t.count(OLD)
t = t.replace(OLD, NEW)
open(p, 'w', encoding='utf-8').write(t)
print('PFOOT: patched')
