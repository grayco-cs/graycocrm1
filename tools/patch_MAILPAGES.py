#!/usr/bin/env python3
"""MAILPAGES: a bill e-mailed to invoices@ was put into Invoices / Approvals / Money out only when somebody of the office or an admin opened the To-Do page. The
office works in Invoices, Approvals, Accounting and Payments, so the bill was missing there. Opening one of those pages reads the list now too (the same
10-minute rule, the same light look — no new timer). Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch MAILPAGES' in t: print('already patched'); sys.exit(0)
a = "    if (on && moneyPerson() && Date.now() - lastPull > 600000) { lastPull = Date.now(); pull(); }\n"
assert t.count(a) == 1, t.count(a)
t = t.replace(a, "    if (!on) { try { on = /^(invoices|approvals|taxcenter|payments)$/.test(W.localStorage.getItem('grayco_view') || ''); } catch (e) {} }   /* patch MAILPAGES: the pages where the bill is looked for */\n" + a)
open(p, 'w', encoding='utf-8', newline='').write(t); print('patched')
