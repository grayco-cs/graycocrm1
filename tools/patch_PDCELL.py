#!/usr/bin/env python3
"""patch PDCELL (index.html + tools/paydetail_tail.js): after EDIT on an invoice row is closed, "Payment details" stayed in the DUE
column (the edit form has fewer cells, the page reuses the cell). The button now always goes back to the last cell. A second run prints "already patched"."""
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
A = "    if (have && have.getAttribute('data-pd-open') === k) {"
B = "    if (have && have.parentNode !== tr.lastElementChild) { have.parentNode.classList.remove('gc-inv-acts'); have.remove(); have = null; }   /* patch PDCELL: never left behind in another column */\n" + A
for f in ('index.html', 'tools/paydetail_tail.js'):
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read()
    if 'patch PDCELL' in t: print(f + ': already patched'); continue
    assert t.count(A) == 1, (f, t.count(A))
    open(p, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); print(f + ': patched')
