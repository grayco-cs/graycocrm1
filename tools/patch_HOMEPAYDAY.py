#!/usr/bin/env python3
"""HOMEPAYDAY: Accounting > Home, the Bills due card said "this Friday Fri 1/1/27" in the New Year week; the check run (and Money out next to it) pays on Thu 12/31.
The card now gives the day the run pays. The amounts are the same. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch HOMEPAYDAY' in t: print('already patched'); sys.exit(0)
a = """<div class="gck-sub">this Friday '+fmtDay(out.thisFri)+("""
assert t.count(a) == 1, t.count(a)
t = t.replace(a, """<div class="gck-sub">'+(out.payThis&&out.payThis!==out.thisFri?'this week, '+fmtDay(out.payThis):'this Friday '+fmtDay(out.thisFri))+/* patch HOMEPAYDAY */(""")
open(p, 'w', encoding='utf-8', newline='').write(t); print('patched')
