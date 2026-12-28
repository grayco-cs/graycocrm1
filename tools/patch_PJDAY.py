#!/usr/bin/env python3
"""patch PJDAY (12/28): the job's phone pages (Estimate & plans, Change orders, Punch, RFIs …) showed tomorrow's date on everything saved after 6 PM (the day was cut from the UTC
time). A time now shows as its day here; a plain day stays as it is. And a phone estimate showed no price in "Estimate & plans" (its total has another name).
tools/pmfield2_tail.js is updated word for word. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
L = [("function dt(v){ var d = ymd(v); if (!d) return ''; try { return new Date(d + 'T12:00:00').toLocaleDateString(",
      "function dt(v){ var d = ymd(v), x = s(v); if (!d) return ''; try { return new Date(/T\\d\\d:\\d\\d/.test(x) && !/T00:00:00(\\.0+)?Z$/.test(x) && Date.parse(x) ? x : d + 'T12:00:00').toLocaleDateString("),
     ("tot = e.total != null ? e.total : e.grandTotal != null ? e.grandTotal : e.amount;", "tot = e.total != null ? e.total : e.grandTotal != null ? e.grandTotal : e.amount != null ? e.amount : e.totalCharge;   /* patch PJDAY */")]
def one(p):
    t = open(p, encoding='utf-8', newline='').read()
    if all(b in t for a, b in L): print('PJDAY: already patched', os.path.basename(p)); return
    for a, b in L:
        if t.count(a) != 1: sys.exit('PJDAY: %d places in %s: %s' % (t.count(a), os.path.basename(p), a[:60]))
        t = t.replace(a, b)
    open(p, 'w', encoding='utf-8', newline='').write(t); print('PJDAY: patched', os.path.basename(p))
one(P)
if len(sys.argv) < 2: one(os.path.join(here, 'pmfield2_tail.js'))
