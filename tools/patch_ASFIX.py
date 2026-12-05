#!/usr/bin/env python3
"""Idempotent patch ASFIX: two CRM faults behind test_ACCTSIMPLE U5 and N4 (both timing races, not the test).

1. A part-paid invoice stays "partial" once it is past its due date (U5).
   The invoice-date sweep (_gcNormalizeInvoice, run 6 s after load, 15 s after load and every 90 s) set ANY late,
   unpaid, sent invoice to "overdue", so a QuickBooks part payment's "partial" (set on purpose by the import: Lee's
   $1,000 on #1043) was overwritten as soon as the next sweep ran. Whether U5 saw "partial" or "overdue" depended on
   whether the 6 s sweep after the test's reload landed before or after the upload. Late is still shown for a
   part-paid invoice: _gcInvoiceOverdue works it out from the due date, whatever the status.

2. An archived record is never "the same record on two computers" (N4).
   The sync merge (collapse, "SYNC same record, two ids") paired the record ✎ Fix archived (deleted: true, archived:
   true, #1048 on Lee Bath) with the new live #1048 on Ann Lake Deck (same number, client and amount) and folded one
   of them away: the archived copy vanished from the list at the next write (whichever merge ran next), so it was not
   kept. A deleted row is never a twin now, for invoices and cost rows (as REGFIX already does for the register and
   _gcDupCheck does for every list).

Each anchor asserted exactly once; the marker comment makes a second run print "already patched".
Usage: python3 tools/patch_ASFIX.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
MARK = 'patch ASFIX'
if MARK in src:
    print('already patched'); sys.exit(0)


def once(old, new, label):
    global src
    n = src.count(old); assert n == 1, ('ASFIX: anchor count != 1', label, n)
    src = src.replace(old, new)


# 1. the invoice-date sweep keeps a part payment's "partial"
once("  if(late){ if(st!=='overdue') inv.status='overdue'; }",
     "  if(late){ if(st!=='overdue' && st!=='partial') inv.status='overdue'; }   /* patch ASFIX: part paid stays \"partial\" (late is read from the due date) */",
     'normalize late')

# 2. sync collapse: a deleted / archived row is never a twin
once("  collapse._nfDead=new Map();   /* patch NICKFREEZE: a fresh answer per pass */",
     "  collapse._nfDead=new Map();   /* patch NICKFREEZE: a fresh answer per pass */\n"
     "  var deadAS=function(x){ var m=collapse._nfDead, v=m.get(x); if(v===undefined){ v=rowDead(kl, x); m.set(x, v); } return v; };   /* patch ASFIX: an archived (deleted) row is never a twin — it is kept as it is */",
     'collapse dead helper')
once("if(isClientLike(r)||isSubInv(r)) twin=out.find(function(x){ return x.id!==r.id && (isClientLike(x)||isSubInv(x)) && sameInvoice(x, r)",
     "if((isClientLike(r)||isSubInv(r)) && !deadAS(r)) twin=out.find(function(x){ return x.id!==r.id && !deadAS(x) && (isClientLike(x)||isSubInv(x)) && sameInvoice(x, r)",
     'collapse invs twin')
once("twin=out.find(function(x){ return x.id!==r.id && ((x.subInvId && x.subInvId===r.subInvId",
     "twin=deadAS(r) ? null : out.find(function(x){ return x.id!==r.id && !deadAS(x) && ((x.subInvId && x.subInvId===r.subInvId",
     'collapse expenses twin')

open(path, 'w', encoding='utf-8').write(src)
print('patched ASFIX')
