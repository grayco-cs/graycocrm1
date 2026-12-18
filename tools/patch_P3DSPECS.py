#!/usr/bin/env python3
"""patch P3DSPECS (idempotent): "🎨 Finishes → estimate" on a lead's / job's 📐 PlanBuilder, next to "⚡ Electrical → estimate".
The 3D model's 🎨 Specs drawer (pascal3d-app/src/specs) saves its finish quantities with the job's scene (no prices); the small file
pascal3d-specs-crm.js reads them (netlify/functions/pascal3d.js op "specHandoff", staff only) and puts them into the job's estimate,
priced from the estimate's own Rate Book ("price needed" where it has none). index.html gets the file and one change in
PlanBuilder's header bar. Run from the repo root: python3 tools/patch_P3DSPECS.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '<!-- patch P3DSPECS -->'
if MARK in src:
    print('already patched'); sys.exit(0)

R = []
def rep(old, new):
    R.append((old, new))

# PlanBuilder's header bar: right after "⚡ Electrical → estimate" (pascal3d-specs-crm.js decides who sees it — the 3D model's rule)
rep("""(pid && W._gcP3DE ? W._gcP3DE.btn(pid) : '')""",
    """(pid && W._gcP3DE ? W._gcP3DE.btn(pid) : '') + (pid && W._gcP3DS ? W._gcP3DS.btn(pid) : '')""")

# the small file, right after the electrical one
rep("""<script src="pascal3d-elec-crm.js"></script>""",
    """<script src="pascal3d-elec-crm.js"></script><script src="pascal3d-specs-crm.js"></script> """ + MARK)

for old, new in R:
    c = src.count(old)
    assert c == 1, ('anchor count != 1', c, old[:90])
for old, new in R:
    src = src.replace(old, new, 1)
open(path, 'w', encoding='utf-8').write(src)
print('patched (%d edits)' % len(R))
