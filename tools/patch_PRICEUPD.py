#!/usr/bin/env python3
"""Idempotent patch PRICEUPD — 💲 Price check: a short tracked-materials list, real supplier prices only, a person accepts each one
(owner 12/17: "Monthly price update can be made for us and we will go through it and approve what we want … just stuff we use the
most … keep prices for nails, tools and small items that are consumables once a year … PM, estimator and office notified in their
To-Dos").

  python3 tools/patch_PRICEUPD.py [index.html]

  · Loads /pricecheck-core.js (window.GCPriceCheck) and /pricecheck-ui.js (Products → 💲 Price check, #pricecheck) right after
    STOREPRICES' scripts.
  · ⚡ Automations: a new staff-only switch "Monthly price check (To-Do)" (ON — it only builds the list and the To-Do; it never
    changes a price), and the PPI row stays OFF and says "retired — replaced by 💲 Price check". netlify/functions/_lib/automations.js
    is copied word for word into index.html, so both copies get the same rows (test_AUTOPANEL checks they are identical).
The anchors must occur exactly once (else nothing is written). A second run prints "already patched"."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_PRICEUPD__'
src = open(path, encoding='utf-8').read()
if MARK in src:
    print('PRICEUPD: already patched'); sys.exit(0)
ANCHOR = '<script src="storeprices-ui.js" defer></script>'
n = src.count(ANCHOR)
assert n == 1, ('PRICEUPD anchor', n)
a = src.index(ANCHOR)
eol = src.index('\n', a)
ADD = ('\n<script src="pricecheck-core.js"></script><script src="pricecheck-ui.js" defer></script>   <!-- patch PRICEUPD (' + MARK + '): '
       '💲 Price check — tracked materials, real supplier prices only, ✅ Use / ✖ Keep old, one shared To-Do for estimators, PMs and the office -->')
src = src[:eol] + ADD + src[eol:]

PPI_OLD = "  ['price_index_monthly', 'rec', 'C', 0, 0, 'server', 'Monthly price update (PPI)', 'On the 3rd, moves every Products price by the national Producer Price Index change.'],\n"
PPI_NEW = "  ['price_index_monthly', 'rec', 'C', 0, 0, 'server', 'Monthly price update (PPI) — retired, replaced by 💲 Price check', 'Stays OFF (owner 12/17: not the whole catalog by an index). It would move every Products price by the national Producer Price Index change; the 💲 Price check proposes real supplier prices for the tracked materials instead, and a person accepts each one.'],\n"
EPW_OLD = "  ['est_price_watch', 'staff', 'B', 0, 1, 'server', 'Estimate price watch',"
CHK_ROW = "  ['price_check_monthly', 'staff', 'B', 0, 1, 'server', 'Monthly price check (To-Do)', 'patch PRICEUPD (owner 12/17): on the 2nd builds the 💲 Price check for the tracked build materials (and in January the yearly consumables check) from the real supplier prices read on the 1st, and puts ONE shared To-Do on the estimators\\', PMs\\' and office\\'s lists. It never changes a price: each line waits for ✅ Use / ✖ Keep old. No texts.'],\n"

def rows(t, label):
    assert t.count(PPI_OLD) == 1, (label + ': PPI row', t.count(PPI_OLD))
    assert t.count(EPW_OLD) == 1, (label + ': est_price_watch row', t.count(EPW_OLD))
    t = t.replace(PPI_OLD, PPI_NEW)
    i = t.index(EPW_OLD)
    return t[:i] + CHK_ROW + t[i:]

AUTO = os.path.join(ROOT, 'netlify', 'functions', '_lib', 'automations.js')
at = open(AUTO, encoding='utf-8').read()
if "'price_check_monthly'" not in at:
    open(AUTO, 'w', encoding='utf-8').write(rows(at, 'automations.js'))
src = rows(src, 'index.html')
open(path, 'w', encoding='utf-8').write(src)
print('PRICEUPD: patched')
