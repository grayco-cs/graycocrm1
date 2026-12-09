#!/usr/bin/env python3
"""Idempotent patch DUEKEEP — an open invoice marked "sent" with no sent date keeps its own due date on the load sweep.
   _gcNormalizeInvoice rule 2 stamped today as the sent date of every "sent" invoice that had none; rule 5 then saw the real
   due date (e.g. July 1) as "on or before the sent date" and moved it to today + 30. An invoice months past due left
   "Overdue now" (Dashboard → Cash coming in showed $0). Now such an invoice is read as sent on its own invoice date when it
   already carries a due date after that date — so its due date and "overdue" stay true. A draft has no due date (rule 4),
   so a person clicking Sent on a draft still stamps today, as before.
   Usage: python3 tools/patch_DUEKEEP.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
MARK = '/* patch DUEKEEP */'
OLD = "  if(st==='sent' && !window._gcInvSentDate(inv)) inv.sentDate=today();\n"
NEW = ("  if(st==='sent' && !window._gcInvSentDate(inv)){   " + MARK + "\n"
       "    var _dkD=String(inv.date||inv.invoiceDate||'').slice(0,10), _dkH=String(inv.due||inv.dueDate||'').slice(0,10);\n"
       "    inv.sentDate=(/^\\d{4}-\\d{2}-\\d{2}$/.test(_dkD) && _dkD<today() && /^\\d{4}-\\d{2}-\\d{2}$/.test(_dkH) && _dkH>_dkD) ? _dkD : today();\n"
       "  }\n")
src = open(path, encoding='utf-8').read()
if MARK in src:
    assert src.count(NEW) == 1, 'DUEKEEP: patched text not found once'
    print('DUEKEEP: already patched'); sys.exit(0)
assert src.count(OLD) == 1, ('DUEKEEP anchor', src.count(OLD))
open(path, 'w', encoding='utf-8').write(src.replace(OLD, NEW))
print('DUEKEEP: patched')
