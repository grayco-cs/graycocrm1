#!/usr/bin/env python3
"""patch HOMEDUE (night test 12/28): every homeowner who asked for a price on the website or by e-mail gave the PM the To-Do "Add the bid due date: <name>
 — who it is due to, too". A homeowner's bath has no bid due date and is due to nobody; with a busy website it reads "25 bids are missing their due date"
and hides the real bids. Now: only for a bid (a commercial / government / insurance invite, or a lead that names the company it is due to, a GC or a bid role).
index.html only.   python3 tools/patch_HOMEDUE.py [index.html]     a second run says "already patched" """
import sys, os
F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
R = [("    } else if (isBid && ((l.dueUnknown && (!due || !s(l.dueToCompany))) || !due)) {\n",
      "    } else if (isBid && ((l.dueUnknown && (!due || !s(l.dueToCompany))) || !due) && !(/^\\s*resid/i.test(s(l.leadKind) || s(l.type)) && !s(l.dueToCompany) && !s(l.gc) && !s(l.bidRole) && !s(l.bidNumber))) {   /* patch HOMEDUE: a homeowner's request is not a bid */\n")]
s = open(F, encoding='utf-8').read()
if 'patch HOMEDUE' in s: print('already patched'); sys.exit()
for a, b in R:
    if s.count(a) != 1: sys.exit('HOMEDUE: found ' + str(s.count(a)) + ' times: ' + a[:90])
    s = s.replace(a, b)
open(F, 'w', encoding='utf-8').write(s); print('patched')
