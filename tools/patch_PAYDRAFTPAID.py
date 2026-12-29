#!/usr/bin/env python3
"""patch PAYDRAFTPAID - "Record a customer payment": an invoice that already has a payment on it but no sent date is shown as a draft until the CRM has
read that payment; in those seconds the window said "No customer invoice has money open". A draft with money already on it is offered too.
Run: python3 tools/patch_PAYDRAFTPAID.py [index.html]"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf-8').read()
if 'patch PAYDRAFTPAID' in s: print('already patched'); sys.exit(0)
i = s.index('window._gcRecordCustomerPayment = async function(presetPid){')
a = "      if(st==='void'||st==='cancelled'||st==='draft') return false;\n"
j = s.index(a, i); assert j - i < 1200, j - i
s = s[:j] + "      if(st==='void'||st==='cancelled'||(st==='draft' && !((i.payments||[]).length || (+i.amountPaid||0)>0))) return false;   /* patch PAYDRAFTPAID: a customer already paid on it, so it did go out */\n" + s[j+len(a):]
open(p, 'w', encoding='utf-8').write(s); print('patched PAYDRAFTPAID')
