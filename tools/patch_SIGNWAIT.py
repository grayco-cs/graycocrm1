#!/usr/bin/env python3
"""patch SIGNWAIT (independent check of SIGNPLAN, 12/28): a signed estimate that is not on this computer (taken off since, or not loaded yet) made the page
wait 30 seconds at every look for new signatures; the change orders to be asked and the online payments behind it waited too. Now the wait runs beside it,
once per signature and page, and nothing behind it waits.
   python3 tools/patch_SIGNWAIT.py [index.html]     a second run says "already patched" """
import sys, os
F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
A = "  if (!e) return (k || 0) < 15 ? new Promise(function(z){ ST(z, 2000); }).then(function(){ return signPlan(r, (k || 0) + 1); }) : Promise.reject(new Error('estimate not loaded yet'));\n"
B = ("  if (!e) { if ((k || 0) < 15 && (k || !SIGNW[r.id])) { SIGNW[r.id] = 1; ST(function(){ signPlan(r, (k || 0) + 1).then(null, function(){}); }, 2000); }   /* patch SIGNWAIT: beside it, once — nothing behind it waits */\n"
     "    return Promise.reject(new Error('estimate not loaded yet')); }\n")
A2 = "function signPlan(r, k){\n"; B2 = "var SIGNW = {};\nfunction signPlan(r, k){\n"
t = open(F, encoding='utf-8', newline='').read()
if B in t and B2 in t: print('already patched'); sys.exit(0)
if t.count(A) != 1 or t.count(A2) != 1: print('SIGNWAIT: place not found, nothing changed'); sys.exit(1)
open(F, 'w', encoding='utf-8', newline='').write(t.replace(A, B).replace(A2, B2)); print('patched')
