#!/usr/bin/env python3
"""patch PARTKEEP (12/30): an invoice a customer paid part of is never turned back into a draft by the CRM's own check.
Without a sent date it was called "draft" again, and the rest was not counted as owed. Run twice = nothing changes."""
import os
p = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
s = open(p, encoding='utf-8', newline='').read()
A = "  if(!s){\n    inv.status='draft';\n    return (inv.status+'|'+inv.due"
N = ("  if(!s && st==='partial'){   /* patch PARTKEEP: money came in on it, so it is no draft (the rest is still owed); no sent date is made up */\n"
     "    var _pk=(window.GCOneSrc&&window.GCOneSrc.inv&&window.GCOneSrc.inv.got)?parseFloat(window.GCOneSrc.inv.got(inv))||0:(Array.isArray(inv.payments)&&inv.payments.length?inv.payments.reduce(function(t,x){ return t+(x&&!x.voided&&!x.deleted&&!/void|pending|failed/i.test(String(x.status||''))?parseFloat(x.amount)||0:0); },0):Math.max(parseFloat(inv.amountPaid)||0,parseFloat(inv.partialPaid)||0));\n"
     "    if(_pk>0.004) return false;\n"
     "  }\n")
if 'patch PARTKEEP' in s: print('index.html already patched')
else:
    assert s.count(A) == 1, s.count(A)
    open(p, 'w', encoding='utf-8', newline='').write(s.replace(A, N + A)); print('index.html patched')
