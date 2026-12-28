#!/usr/bin/env python3
"""patch OFFLIST (12/28, found by the checker's browser round 2): a payment that was taken off does not come back through the CRM's payment list as "Received before this list was kept".
A $200 part payment was taken off a $700 bill and another person recorded $150. One copy still said "$200 paid" without a line; the payment list had the $150: the join made a $50 line of the
difference, and the bill said $200 paid on every computer. The main join already knew better (OFFPRIOR, OFFWHOLE); now the two other places that make such a line ask the same question first: is the old
total only money that was taken off? Any other older money keeps its line.
onesource-core.js. Idempotent. usage: python3 tools/patch_OFFLIST.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [
 ("if (!invPaid(r) && was > have + 0.004) rows.unshift(", "if (!invPaid(r) && was > have + 0.004 && !offTotal(was, payRows(r), r.voidedPayments)) rows.unshift("),
 ("m1 = sumRows(miss); if (m1 >= g) return", "m1 = sumRows(miss); if (m1 >= g || offTotal(g, miss, r.voidedPayments) /* patch OFFLIST */) return"),
]
P = os.path.join(R, 'onesource-core.js'); t = open(P, encoding='utf-8', newline='').read()
if 'patch OFFLIST' in t: print('onesource-core.js: already patched'); sys.exit(0)
for a, b in PAIRS:
    if t.count(a) != 1: print('patch_OFFLIST: a place %d times: %s' % (t.count(a), a[:100])); sys.exit(1)
    t = t.replace(a, b)
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('onesource-core.js: patched OFFLIST')
