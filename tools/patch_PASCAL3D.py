#!/usr/bin/env python3
"""patch PASCAL3D (idempotent): the "🧊 3D model" button on a lead's / job's 📐 PlanBuilder in the CRM.
The 3D editor itself (Pascal Editor, MIT) is a separate page, /pascal3d/ (built from pascal3d-app/); the CRM page only gets
the small pascal3d-crm.js (the button + the full-screen sheet) and one change in PlanBuilder's header bar.
Run from the repo root: python3 tools/patch_PASCAL3D.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '<!-- patch PASCAL3D -->'
if MARK in src:
    print('already patched'); sys.exit(0)

R = []
def rep(old, new):
    R.append((old, new))

# PlanBuilder's header bar: the button sits before "Open in a new window ↗" (pascal3d-crm.js decides who sees it)
rep("""<span class="mws-sp"></span><a class="mws-btn" href="' + url + '" target="_blank" rel="noopener" data-mws-pbx>""",
    """<span class="mws-sp"></span>' + (pid && W._gcP3D ? W._gcP3D.btn(pid) : '') + '<a class="mws-btn" href="' + url + '" target="_blank" rel="noopener" data-mws-pbx>""")

# the small file, next to the other per-feature files
rep("""<script src="estloop.js"></script>""",
    """<script src="pascal3d-crm.js"></script>   """ + MARK + """ <!-- 🧊 3D model button on PlanBuilder; the editor is /pascal3d/ -->
<script src="estloop.js"></script>""")

for old, new in R:
    c = src.count(old)
    assert c == 1, ('anchor count != 1', c, old[:90])
for old, new in R:
    src = src.replace(old, new, 1)
open(path, 'w', encoding='utf-8').write(src)
print('patched (%d edits)' % len(R))
