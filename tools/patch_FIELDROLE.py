#!/usr/bin/env python3
"""patch FIELDROLE (12/27): a Field Supervisor (a role ⚙ Admin → 👤 Employees offers) and a Field Technician (📋 hired from the positions list) opened the phone app of a
Project Manager: New job, New estimate, Bid portal, Estimates to build, commission. The phone's list of roles knew superintendent, crew, foreman and laborer only and gave
every other word the PM's app. Field people get the crew's app. Role words only, never a name. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
A = "  if (/superintendent|crew|foreman|laborer/i.test(r)) return 'super';\n  if (/mitigation/i.test(r)) return 'mit';\n"
B = "  if (/superintendent|crew|foreman|laborer|\\bfield\\b|\\bhelper\\b|\\binstaller\\b|\\bapprentice\\b/i.test(r)) return 'super';   /* patch FIELDROLE: Field Supervisor, Field Technician */\n  if (/mitigation/i.test(r)) return 'mit';\n"
t = open(P, encoding='utf-8', newline='').read()
if B in t: print('FIELDROLE: already patched')
elif t.count(A) != 1: sys.exit('FIELDROLE: %d places' % t.count(A))
else: open(P, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); print('FIELDROLE: patched')
