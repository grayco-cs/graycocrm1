#!/usr/bin/env python3
"""BIDTOWEB (owner 12/3): a website lead's "Bid to" is the inquirer (their company, else their name) — never GrayCo.
Website leads carry owner:'GrayCo' (who owns the lead), which the Leads list read as the project owner we bid to."""
import sys
P = 'index.html'
h = open(P, encoding='utf-8').read()
if 'patch BIDTOWEB' in h:
    print('BIDTOWEB: already patched'); sys.exit(0)
A = "  var due = s(l.dueToCompany); if (due) return due;\n  var gc = s(l.gc), ow = s(l.owner);\n"
assert h.count(A) == 1, 'anchor A'
B = ("  var due = s(l.dueToCompany); if (due) return due;\n"
     "  var gc = s(l.gc), ow = s(l.owner);\n"
     "  if (/^gray\\s*co\\b/i.test(ow)) ow = '';   /* patch BIDTOWEB: owner 'GrayCo' = who owns the lead, not who we bid to */\n"
     "  if ((l.websiteLead || s(l.origin) === 'website') && !gc) { var wc = str(l.company) || str(l.client) || str(l.customerName) || s(l.contactName || l.contact || l.customer_name || l.fullName); if (wc && !/^gray\\s*co\\b/i.test(wc)) return wc; }   /* patch BIDTOWEB: a website lead is bid to the inquirer */\n")
h = h.replace(A, B)
open(P, 'w', encoding='utf-8').write(h)
print('BIDTOWEB: patched')
