#!/usr/bin/env python3
"""patch P3DELEC (idempotent): "⚡ Electrical → estimate" on a lead's / job's 📐 PlanBuilder, next to "🧊 3D model".
The 3D model's ⚡ Electrical layer (pascal3d-app/src/elec) saves its quantities with the job's scene; the small file
pascal3d-elec-crm.js reads them (netlify/functions/pascal3d.js op "handoff") and puts them into the job's estimate, priced
from the estimate's own price book. index.html gets the file and one change in PlanBuilder's header bar.
Run from the repo root: python3 tools/patch_P3DELEC.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '<!-- patch P3DELEC -->'
if MARK in src:
    print('already patched'); sys.exit(0)

R = []
def rep(old, new):
    R.append((old, new))

# PlanBuilder's header bar: after "🧊 3D model" (pascal3d-elec-crm.js decides who sees it — the same rule as the 3D model)
rep("""(pid && W._gcP3D ? W._gcP3D.btn(pid) : '') + '<a class="mws-btn" href="' + url + '" target="_blank" rel="noopener" data-mws-pbx>""",
    """(pid && W._gcP3D ? W._gcP3D.btn(pid) : '') + (pid && W._gcP3DE ? W._gcP3DE.btn(pid) : '') + '<a class="mws-btn" href="' + url + '" target="_blank" rel="noopener" data-mws-pbx>""")

# the small file, right after the 3D model's
rep("""<script src="pascal3d-crm.js"></script>""",
    """<script src="pascal3d-crm.js"></script><script src="pascal3d-elec-crm.js"></script> """ + MARK)

for old, new in R:
    c = src.count(old)
    assert c == 1, ('anchor count != 1', c, old[:90])
for old, new in R:
    src = src.replace(old, new, 1)
open(path, 'w', encoding='utf-8').write(src)
print('patched (%d edits)' % len(R))
