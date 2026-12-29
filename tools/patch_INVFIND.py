#!/usr/bin/env python3
"""patch INVFIND (12/28): the search at the top of the CRM finds an invoice by the number printed on it. It only looked at invNum / the bookkeeping number, so an invoice whose
number is kept as num or number, or that shows INV- and the end of its id, answered "No results for". Idempotent. usage: python3 tools/patch_INVFIND.py [index.html | dir]"""
import os, sys
p = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch INVFIND' in t: print('index.html: already patched'); sys.exit(0)
A = 'inv.type,inv.invNum,inv.qbNum].filter(Boolean)'
assert t.count(A) == 1, t.count(A)
t = t.replace(A, 'inv.type,inv.invNum,inv.qbNum]/* patch INVFIND: every number an invoice can carry, with or without # */'
    '.concat([inv.num,inv.number,inv.invNum,inv.invoiceNumber,inv.id?"INV-"+String(inv.id).slice(-6):""].filter(Boolean).map(function(n){return "#"+n})).filter(Boolean)')
open(p, 'w', encoding='utf-8', newline='').write(t); print('index.html: patched')
