#!/usr/bin/env python3
"""patch ANCHOREV (12/22): the ADP hand-off's "current" pay period keeps its label in a holiday week (the pay date moves a day earlier, so it no
longer matched the usual Friday). The other half — the first period start on every computer — is in payreview-ui.js. Run twice = already patched."""
import os
H = os.path.dirname(os.path.abspath(__file__))
A = "perRow(p, p.payDate === payDateOnOrAfter(cfg, t, t))"; B = "perRow(p, (p.nominal || p.payDate) === payDateOnOrAfter(cfg, t, t))"
for f in ('../index.html', 'adppay_block.js'):
    f = os.path.join(H, f); t = open(f, encoding='utf-8').read(); n = os.path.basename(f)
    if B in t: print('ANCHOREV already patched', n); continue
    assert t.count(A) == 1, n
    open(f, 'w', encoding='utf-8').write(t.replace(A, B)); print('ANCHOREV patched', n)
