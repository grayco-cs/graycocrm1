#!/usr/bin/env python3
"""PAYTABEMP: after one employee's payroll page was open, the "Review" button of a waiting payroll run (and the 941, ADP and check-run doors) opened that employee
again. A door to another payroll tab now leaves the employee page. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch PAYTABEMP' in t: print('already patched'); sys.exit(0)
a = "window._gcOpenPayrollTab = function(tab){\n  if(tab) S.tab=tab;\n"
assert t.count(a) == 1, t.count(a)
t = t.replace(a, "window._gcOpenPayrollTab = function(tab){\n  if(tab){ S.tab=tab; if(tab!=='employees') S.emp=null; }   /* patch PAYTABEMP */\n")
open(p, 'w', encoding='utf-8', newline='').write(t); print('patched')
