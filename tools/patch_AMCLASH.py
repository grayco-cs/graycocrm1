#!/usr/bin/env python3
"""patch AMCLASH: the customer's e-mail window (Edit Project -> Edit on the customer) and the mass-approve bar of Approvals both mark their buttons with
data-am. The bar listens on the whole page and swallowed every tap in the window: no Save, no Cancel, no X. It now leaves that window alone.
Also: Performance report keeps one fixed place in the diamond menu (it no longer trades places with Away). Run twice = already patched."""
import os
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def put(files, old, new):
    for f in files:
        p = os.path.join(R, f); s = open(p, encoding='utf-8', newline='').read()
        if new in s: print(f, 'already patched'); continue
        assert s.count(old) == 1, (f, s.count(old), old[:60])
        open(p, 'w', encoding='utf-8', newline='').write(s.replace(old, new)); print(f, 'patched')
A = "closest('[data-am]'); if (!b || b.disabled) return;"
put(('index.html', 'tools/apprmass_block.js'), A, "closest('[data-am]'); if (!b || b.disabled || b.closest('#_gcAmOv')) return;")
put(('index.html', 'tools/teamact.js'), "panel.querySelector('.gc-hub-item:not([data-gc-pu-mic])');", "panel.querySelector('.gc-hub-item:not([data-gc-pu-mic]):not(#gc-away-hub)');")
# the close-out screen and the clock-in sheet used one name for their styles: the one opened second had no look
A = "  if (D.getElementById('gccl-css')) return;\n  var st = D.createElement('style'); st.id = 'gccl-css';\n  st.textContent = [\n    '.gccl-ov{"
put(('index.html', 'tools/closeout.js'), A, A.replace("'gccl-css'", "'gc-closeout-css'"))
