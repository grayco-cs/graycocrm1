#!/usr/bin/env python3
"""patch PAYAPPONE (code check 12/25, money 4): a new pay application is billed even when an older draw had the same amount.
  python3 tools/patch_PAYAPPONE.py [index.html]

The rule itself is in moneyreview.js (sameBill / planFor): an older draw's invoice is never tied to a new pay application, one invoice
goes to one pay application, and when it cannot tell, the new invoice waits in Approvals. Here: the Approvals row says why it waits.
Idempotent: a re-run prints "already patched". Every anchor must be there the expected number of times.
"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* patch PAYAPPONE'
EDITS = [   # (what, times, old, new)
 ('approvals row', 1,
r"""title: 'Invoice to sign off — ' + (s(iv.desc || iv.drawType) || 'Invoice') + (iv.invNum ? ' #' + s(iv.invNum) : ''),""",
r"""title: 'Invoice to sign off — ' + (s(iv.desc || iv.drawType) || 'Invoice') + (iv.invNum ? ' #' + s(iv.invNum) : '') + (iv.source === 'pay-app' && iv.reviewWhy ? ' — ⚠ ' + s(iv.reviewWhy) : ''),   /* patch PAYAPPONE */"""),
]
src = open(path, encoding='utf-8', newline='').read()
if MARK in src:
    print('already patched'); sys.exit(0)
for name, want, old, new in EDITS:
    n = src.count(old)
    if n != want: sys.exit('PAYAPPONE: "%s" found %d times, expected %d — nothing written' % (name, n, want))
for name, want, old, new in EDITS: src = src.replace(old, new)
open(path, 'w', encoding='utf-8', newline='').write(src)
print('patched: PAYAPPONE')
