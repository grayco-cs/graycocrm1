#!/usr/bin/env python3
"""Idempotent patch REFON (12/25): a referral credit / gift code that pays part of an invoice makes it "partial", as Payment details does; the Invoices page said "SENT" for the
whole amount. (The credit going on by itself: _lib/automations.js + tools/patch_AUTOREGSYNC.py.) Usage: python3 tools/patch_REFON.py [index.html]"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'; t = open(p, encoding='utf-8', newline='').read()
if '/* patch REFON: part paid */' in t: print('already patched'); sys.exit(0)
a = "status: full ? 'paid' : (r.status || 'outstanding'), paidDate: full ? (r.paidDate || today())"
assert t.count(a) == 1, t.count(a)
t = t.replace(a, "status: full ? 'paid' : tot > 0.004 && !/^(draft|void|cancel|partial)/i.test(s(r.status)) ? 'partial' : (r.status || 'outstanding') /* patch REFON: part paid */, paidDate: full ? (r.paidDate || today())")
open(p, 'w', encoding='utf-8', newline='').write(t); print('patched')
