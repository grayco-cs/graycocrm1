#!/usr/bin/env python3
"""patch INSPMTABS (12/27): somebody whose position was typed as "Insurance PM" (or "Insurance Project Manager", "Senior Insurance PM") got 7 tabs, no Insurance
tab among them, because only the word "Insurance" had a menu. The page already knows which names lead to that position (pickroles.js, insPm); the menu, the
home and the phone now read them as "Insurance". A position an Admin made with its own tabs keeps its own. By position, never by name. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
R = [("  if (/^office/i.test(r) && !ux()[r]) return 'Office';\n  return r;\n",
      "  if (/^office/i.test(r) && !ux()[r]) return 'Office';\n  if (r !== 'Insurance' && !ux()[r] && W._gcPickRoles && W._gcPickRoles.insPm(r)) return 'Insurance';   /* patch INSPMTABS */\n  return r;\n")]
t = open(P, encoding='utf-8', newline='').read()
if 'patch INSPMTABS' in t: print('INSPMTABS: already patched'); sys.exit(0)
for a, b in R:
    if t.count(a) != 1: sys.exit('INSPMTABS: %d times' % t.count(a))
    t = t.replace(a, b)
open(P, 'w', encoding='utf-8', newline='').write(t); print('INSPMTABS: patched')
