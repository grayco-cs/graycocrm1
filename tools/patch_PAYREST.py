#!/usr/bin/env python3
"""patch PAYREST (12/24): after a payment is saved the amount stays empty (it filled itself with everything still owed next to a live "Record Payment": one tap
   too many booked the rest of the invoice). What is left is a small button "Rest: $…". Changes index.html. A second run says "already patched"."""
import os, sys
p = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html'); t = open(p, encoding='utf-8', newline='').read()
if 'patch PAYREST' in t: print('already patched'); sys.exit()
A = """value="'+(remaining > 0 && payments.length===0 ? invAmt.toFixed(2) : remaining > 0 ? remaining.toFixed(2) : '')+'">',"""
B = """value="'+(remaining > 0 && payments.length===0 ? invAmt.toFixed(2) : '')+'">',   /* patch PAYREST: empty once there is a payment; one tap too many must not book the rest */
            (remaining > 0.004 && payments.length ? '<button type="button" id="gc-pl-rest" onclick="document.getElementById(\\'gc-pl-amount\\').value=\\''+remaining.toFixed(2)+'\\'" style="margin-top:6px;background:none;border:1px solid #cbd5e1;border-radius:8px;padding:4px 10px;font-size:12px;color:#374151;cursor:pointer">Rest: '+_gcPLFmt$(remaining)+'</button>' : ''),"""
if t.count(A) != 1: sys.exit('PAYREST: %d places instead of 1' % t.count(A))
open(p, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); print('patched')
