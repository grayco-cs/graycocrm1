#!/usr/bin/env python3
"""patch QBMATCH — 🔗 Import & match for the accounting transfer (owner 12/16).

  python3 tools/patch_QBMATCH.py [index.html]

  index.html loads /qbmatch-core.js (the rules: keys, row hash, the multi-key matcher, reconcile) and /qbmatch-ui.js
  (💎 → 🔗 Import & match, the office's "Check this match" cards in ✅ Approvals, 📊 Reconcile), after the accounting
  import (patch QBCSV) they build on. tools/qbmatch-core.js and tools/qbmatch-ui.js are word-for-word copies (kept in sync here).
A second run prints "already patched".
"""
import os, sys, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
ipath = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
changed = False
for f in ('qbmatch-core.js', 'qbmatch-ui.js'):
    a, b = os.path.join(ROOT, f), os.path.join(HERE, f)
    if not os.path.exists(b) or open(a, encoding='utf-8').read() != open(b, encoding='utf-8').read():
        shutil.copyfile(a, b); changed = True
src = open(ipath, encoding='utf-8').read()
assert '__GC_PATCH_QBCSV__' in src, 'the accounting import (patch QBCSV) must be in index.html'
if 'src="qbmatch-core.js"' not in src:
    src = src.rstrip('\n') + ('\n<script src="qbmatch-core.js"></script>   <!-- patch QBMATCH: accounting rows matched by PO / address / customer / invoice # (100% or the office) -->'
                              '\n<script src="qbmatch-ui.js" id="gc-patch-qbmatch"></script>   <!-- patch QBMATCH: 💎 → 🔗 Import & match, "Check this match" cards, reconcile to the cent -->\n')
    open(ipath, 'w', encoding='utf-8').write(src); changed = True
print('patched' if changed else 'already patched')
