#!/usr/bin/env python3
"""patch PAIDCHECKS (owner 12/19) — "🧾 Got a check" on the job for the PM / APM / Admin, the office's "Checks to deposit" list,
the job's payments timeline (/paidchecks.js), and paid in full → Completed with no closeout tap (/pmcloseout.js paidRule +
/payreview-core.js paidCloseout — both plain files, not in this page).

This script only loads /paidchecks.js right after /pmcloseout.js and refreshes /payreview-core.js from
netlify/functions/_lib/payreview.js (one file, two homes). Marker: id="gc-patch-paidchecks".
Idempotent: prints "patched" or "already patched".   python3 tools/patch_PAIDCHECKS.py [index.html]
Test: tools/tests/test_PAIDCHECKS.mjs
"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
root = os.path.dirname(os.path.abspath(path))
lib = os.path.join(root, 'netlify', 'functions', '_lib', 'payreview.js')
if os.path.exists(lib):
    core = open(lib, encoding='utf-8').read(); dst = os.path.join(root, 'payreview-core.js')
    if not os.path.exists(dst) or open(dst, encoding='utf-8').read() != core:
        open(dst, 'w', encoding='utf-8').write(core); print('payreview-core.js refreshed')
src = open(path, encoding='utf-8').read()
MARK = 'id="gc-patch-paidchecks"'
if MARK in src:
    print('already patched'); sys.exit(0)
OLD = '<script src="pmcloseout.js" id="gc-patch-pmcloseout"></script>'
NEW = OLD + '\n<script src="paidchecks.js" ' + MARK + '></script>   <!-- PAIDCHECKS (owner 12/19): 🧾 Got a check (PM / APM / Admin), Checks to deposit (office), the job\'s payments timeline -->'
assert src.count(OLD) == 1, ('anchor count != 1', src.count(OLD))
src = src.replace(OLD, NEW, 1)
open(path, 'w', encoding='utf-8').write(src)
print('patched')
