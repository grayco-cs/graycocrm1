#!/usr/bin/env python3
"""Idempotent patch REVWORDS (12/22; owner: hide QuickBooks wording): the small line under the dashboard's Billed number says "imported" and
"made here". Usage: python3 tools/patch_REVWORDS.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(path, encoding='utf-8').read(); t0 = t
def once(a, b):
    global t
    if b in t: return
    assert t.count(a) == 1, (t.count(a), a[:80]); t = t.replace(a, b)
once("' look like a copy of a QuickBooks one · ' : '✓ ') + 'QuickBooks ' + money(r.qb) + (r.crm > 0.5 ? ' · CRM-only ' + money(r.crm) + ' (' + r.nCrm + ')' : '');", "' look like a copy of an imported one · ' : '✓ ') + 'Imported ' + money(r.qb) + (r.crm > 0.5 ? ' · Made here ' + money(r.crm) + ' (' + r.nCrm + ')' : '');   /* patch REVWORDS */")
once("'Same customer and amount as a QuickBooks invoice: '", "'Same customer and amount as an imported invoice: '")
once("'QuickBooks invoices + invoices made in the CRM that are not in QuickBooks yet'", "'Imported invoices + invoices made in the CRM'")
if t == t0: print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(t); print('patched')
