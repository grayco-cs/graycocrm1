#!/usr/bin/env python3
"""PROBELOOP (owner: "Frozen in this page", "it's froze"). A lead / job saved before the customer list was in: the customer check asked the CRM
for its list, that redrew the CRM, the redraw asked again … with no pause, and the page locked up for good. It asks at most once every 2 seconds;
the waiting records still go through when the list comes in. Changes index.html and tools/custall_client.js. Safe to run twice."""
A = "  if (probing || (typeof W._setCustomers !== 'function' && typeof W.__gcSetCustomersNow !== 'function')) return; probing = true;\n"
B = "  if (probing || (typeof W._setCustomers !== 'function' && typeof W.__gcSetCustomersNow !== 'function')) return;\n  if (Date.now() - PROBED < 2000) { if (!ASK && TRIES++ < 30) ASK = (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ ASK = 0; if (Q.length) kick(); }, 2100); return; }\n  probing = true; PROBED = Date.now();   /* patch PROBELOOP: asking redraws the CRM, which asks again: never in a circle */\n"
C = "var probing = false, STAT ="
import sys
for p in ('index.html', 'tools/custall_client.js'):
    t = open(p, encoding='utf-8').read()
    if 'patch PROBELOOP' in t: print(p, 'already patched'); continue
    if t.count(A) != 1 or t.count(C) != 1: sys.exit('PROBELOOP: anchors not found once in ' + p)
    open(p, 'w', encoding='utf-8').write(t.replace(A, B).replace(C, "var probing = false, PROBED = 0, ASK = 0, TRIES = 0, STAT =")); print(p, 'patched')
