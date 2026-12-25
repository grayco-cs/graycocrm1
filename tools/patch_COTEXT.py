#!/usr/bin/env python3
"""patch COTEXT (index.html): the "Add Change Order" form: what a person types was white on white, "Cancel" and "Read" light grey on white. A second run prints "already patched"."""
import os
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = open(p, encoding='utf-8', newline='').read()
E = [(".gc-co-inp{background:#ffffff;border:1px solid #e2e8f0;color:#fff;", ".gc-co-inp{background:#ffffff;border:1px solid #e2e8f0;color:#111827;"),
     (".gc-co-btn-s{background:#ffffff;color:#ccc;", ".gc-co-btn-s{background:#ffffff;color:#334155;")]
if all(b in t for a, b in E): print('index.html: already patched')
else:
    for a, b in E:
        assert t.count(a) == 1, (t.count(a), a); t = t.replace(a, b)
    open(p, 'w', encoding='utf-8', newline='').write(t); print('index.html: patched')
