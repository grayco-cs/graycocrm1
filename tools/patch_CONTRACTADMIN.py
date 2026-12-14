#!/usr/bin/env python3
"""patch CONTRACTADMIN — owner 12/14: "Contracts are ADMIN ONLY, they can see pay though."
  · employee pay contracts (the 💵 Pay from contract card, its words / terms / file, Add contract, confirm / fix, the Run Payroll
    "What the contract says" panel) are for the Admin role only — the office sees the pay and "📄 Contract on file — admin only"
  · enforced on the server: netlify/functions/pay-contract.js (non-admins: who has a contract + commission amounts figured on the server)
Refreshes /payreview-core.js from netlify/functions/_lib/payreview.js (payOnly) and loads /contractadmin.js after payreview-ui.js.
Idempotent: marker id="gc-patch-contractadmin"; prints "already patched" on rerun (the core copy is refreshed).
Usage: python3 tools/patch_CONTRACTADMIN.py [index.html]"""
import os, sys, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
out_dir = os.path.dirname(os.path.abspath(path))
shutil.copyfile(os.path.join(ROOT, 'netlify', 'functions', '_lib', 'payreview.js'), os.path.join(out_dir, 'payreview-core.js'))
if os.path.abspath(out_dir) != os.path.abspath(ROOT):
    shutil.copyfile(os.path.join(ROOT, 'contractadmin.js'), os.path.join(out_dir, 'contractadmin.js'))
src = open(path, encoding='utf-8').read()
MARK = 'id="gc-patch-contractadmin"'
if MARK in src:
    print('already patched'); sys.exit(0)
ANCHOR = '<script src="payreview-ui.js" id="gc-patch-payreview"></script>'
n = src.count(ANCHOR)
assert n == 1, 'anchor found %d times (run tools/patch_PAYREVIEW.py first)' % n
i = src.index(ANCHOR)
eol = src.find('\n', i)
eol = len(src) if eol < 0 else eol
src = src[:eol] + '\n<script src="contractadmin.js" ' + MARK + '></script>   <!-- CONTRACTADMIN (owner 12/14): pay contracts are admin only; the office sees the pay -->' + src[eol:]
open(path, 'w', encoding='utf-8').write(src)
print('patched CONTRACTADMIN')
