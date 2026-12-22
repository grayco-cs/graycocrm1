#!/usr/bin/env python3
"""patch QUIETSIGN (12/22): a customer paper the CRM filed by itself (the intake, nobody clicked) asks for the signature through Approvals only.
The page now says so (quiet: true); netlify/functions/portal-sign.js request() then never treats it as the staff person's own click.
index.html + every tools/*.js copy of the block. Run twice = already patched."""
import glob, os
H = os.path.dirname(os.path.abspath(__file__))
OLD = "docName: it.name, amount: m.amount || null, auto: true })"
NEW = "docName: it.name, amount: m.amount || null, auto: true, quiet: it.quiet === true })"
for f in [os.path.join(H, '..', 'index.html')] + sorted(glob.glob(os.path.join(H, '*.js'))):
    t = open(f, encoding='utf-8').read(); n = os.path.basename(f)
    if NEW in t: print('QUIETSIGN already patched', n); continue
    if OLD not in t:
        assert n != 'index.html', 'anchor missing'; continue
    assert t.count(OLD) == 1; open(f, 'w', encoding='utf-8').write(t.replace(OLD, NEW)); print('QUIETSIGN patched', n)
