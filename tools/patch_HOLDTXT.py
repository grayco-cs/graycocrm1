#!/usr/bin/env python3
"""patch HOLDTXT (12/28): the phone's job list showed the stored word "on_hold" under a job's name; it now reads "on hold". Idempotent."""
import os, sys
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
A = "        var status=p.status||'Active';\n"; B = "        var status=String(p.status||'Active').replace(/_/g,' ');   /* patch HOLDTXT */\n"
t = open(P, encoding='utf-8', newline='').read()
if B in t: print('HOLDTXT: already patched'); sys.exit(0)
if t.count(A) != 1: sys.exit('HOLDTXT: %d places' % t.count(A))
open(P, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); print('HOLDTXT: patched')
