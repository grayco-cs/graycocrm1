#!/usr/bin/env python3
"""patch INVTYPE: a new invoice on a job without insurance started on the type "Deductible" (the first in the list). Now "Deductible" is first only on
an insurance job (the CRM's one insurance rule); on every other job it is near the end. A second run prints "already patched"."""
import os
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = open(p, encoding='utf-8', newline='').read()
E = [
 ("'Punch List Draw','Change Order Billing','Other'];\n",
  "'Punch List Draw','Change Order Billing','Other'];\n"
  "function drawTypes(p){ var ins = false; try{ ins = !!(p && (window._gcIsInsuranceJob ? window._gcIsInsuranceJob(p) : p.isInsurance)); }catch(e){}   /* patch INVTYPE: \"Deductible\" first only on an insurance job */\n"
  "  return ins ? DRAW_TYPES : DRAW_TYPES.filter(function(t){ return t!=='Deductible' && t!=='Other'; }).concat(['Deductible','Other']); }\n"),
 ("onchange=\"window.gcProjInvoices.onTypeChange()\">'+DRAW_TYPES.map(", "onchange=\"window.gcProjInvoices.onTypeChange()\">'+drawTypes(proj).map("),
]
n = 0
for a, b in E:
    if b in t: continue
    assert t.count(a) == 1, (t.count(a), a[:80]); t = t.replace(a, b); n += 1
if n: open(p, 'w', encoding='utf-8', newline='').write(t)
print('index.html: patched (%d)' % n if n else 'index.html: already patched')
