#!/usr/bin/env python3
"""Idempotent patch STOREPRICES — supplier prices + the choices catalog (owner 2026-12-15: "Yes use Home Depot and Lowe's prices
monthly", then every supplier with online prices, Sherwin-Williams colors, roofing / siding / tile / cabinets / lighting / plumbing
choices, Delta / Kohler / Moen MSRP, supplier accounts on the office / admin To-Do).

  python3 tools/patch_STOREPRICES.py [index.html]

  Loads, right after LOWBID's two files:
    /storeprices-core.js   the pure rules (adapters per supplier, the page reader, the 10% rule, tags) — window.GCStorePrices
    /choices-catalog.js    the catalog (category → line → option; customer shape without prices, staff shape with prices,
                           cabinet SKU pricer, supplier accounts) — window.GCChoices
    /storeprices-ui.js     the staff page side (🏬 Supplier prices on Products, tags in the builder / Rate Book / Products, the
                           supplier-account To-Dos)
  The server side is netlify/functions/store-prices.js + store-prices-scheduled.js (netlify.toml: the 1st of each month).
The anchor must occur exactly once (else nothing is written). A second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_STOREPRICES__'
src = open(path, encoding='utf-8').read()
if MARK in src:
    print('already patched'); sys.exit(0)
ANCHOR = '<script src="lowbid-ui.js"></script>'
n = src.count(ANCHOR)
assert n == 1, ('STOREPRICES anchor', n)
a = src.index(ANCHOR)
eol = src.index('\n', a)
ADD = ('\n<script src="storeprices-core.js"></script><script src="choices-catalog.js"></script>'
       '<script src="storeprices-ui.js" defer></script>   <!-- patch STOREPRICES (' + MARK + '): 🏬 supplier prices (source + date, monthly, '
       '>10% → ✅ Approvals), the choices catalog, supplier-account To-Dos — staff only, by role -->')
src = src[:eol] + ADD + src[eol:]

# the ⚡ Automations switch (owner said yes, so ON by default; an admin can switch it off). netlify/functions/_lib/automations.js is
# copied word for word into index.html — both copies get the same row (tools/tests/test_AUTOPANEL.mjs checks they are identical).
ROW_OLD = "  ['price_index_monthly', 'rec', 'C', 0, 0, 'server', 'Monthly price update (PPI)', 'On the 3rd, moves every Products price by the national Producer Price Index change.'],\n"
ROW_NEW = ROW_OLD + "  ['store_prices_monthly', 'rec', 'C', 0, 1, 'server', 'Monthly supplier prices (Home Depot, Lowe\\'s …)', 'On the 1st, reads each linked supplier product page once; changes over 10% wait in Approvals, smaller ones apply and are logged (owner 12/15: yes).'],\n"
AUTO = os.path.join(ROOT, 'netlify', 'functions', '_lib', 'automations.js')
at = open(AUTO, encoding='utf-8').read()
if ROW_NEW not in at:
    assert at.count(ROW_OLD) == 1, ('automations.js row', at.count(ROW_OLD))
    open(AUTO, 'w', encoding='utf-8').write(at.replace(ROW_OLD, ROW_NEW))
assert src.count(ROW_OLD) == 1 and ROW_NEW not in src, ('index.html automations row', src.count(ROW_OLD))
src = src.replace(ROW_OLD, ROW_NEW)
open(path, 'w', encoding='utf-8').write(src)
print('STOREPRICES ok')
