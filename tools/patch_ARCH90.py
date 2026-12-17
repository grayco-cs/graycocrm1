#!/usr/bin/env python3
"""Idempotent patch ARCH90 — 📦 90-day archive file, then delete (extends patch QARCHIVE; owner 12/17: "anything archived for more
than 90 days goes into an export ZIP … download, then confirm … deleted from storage and from the lists … restore from the file").

  python3 tools/patch_ARCH90.py [index.html]

  · Loads /arch90-core.js (window.GCArch90) and /arch90-ui.js (⚙ Admin → 📦 Restore from archive file, #gcadm=arch90 — the Owner
    only) right after QARCHIVE's scripts. The server door is netlify/functions/arch90.js; the monthly file and the deletions after
    30 days ride jobarchive-background's daily tick.
The anchor must occur exactly once (else nothing is written). A second run prints "already patched"."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_ARCH90__'
src = open(path, encoding='utf-8').read()
if MARK in src:
    print('ARCH90: already patched'); sys.exit(0)
ANCHOR = '<script src="qarchive-ui.js" defer></script>'
n = src.count(ANCHOR)
assert n == 1, ('ARCH90 anchor', n)
a = src.index(ANCHOR)
eol = src.index('\n', a)
ADD = ('\n<script src="arch90-core.js" defer></script><script src="arch90-ui.js" defer></script>   <!-- patch ARCH90 (' + MARK + '): '
       '📦 90-day archive file — archived 90+ days → one verified ZIP, ✅ I saved it → deleted after 30 days (↩ Cancel), restore by SHA-256 (the Owner) -->')
src = src[:eol] + ADD + src[eol:]
open(path, 'w', encoding='utf-8').write(src)
print('ARCH90: patched')
