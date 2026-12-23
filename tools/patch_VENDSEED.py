#!/usr/bin/env python3
"""patch VENDSEED (found 12/23): the built-in starter supplier list (Home Depot Pro, Lowe's Pro … ids V1–V24+) was every device's first supplier list until the
real one came. On a new phone or computer it was then saved into the shared list by itself: starter suppliers came back, and their website / phone landed on
the company's own V1… records. The list now starts empty, like leads and customers, and fills from the shared one. Idempotent."""
import os, sys
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html'); t = open(p, encoding='utf-8', newline='').read()
E = [('[kn,La]=ce.useState(Xx)', '[kn,La]=ce.useState([])'), ('await g("vendors",Xx);La(E)', 'await g("vendors",[]);La(E)'),
     ('[me,lt]=ce.useState(xi)', '[me,lt]=ce.useState([])'), ('await g("ccCards",xi);lt(de)', 'await g("ccCards",[]);lt(de)')]   # the four built-in company cards: the same
n = 0
for a, b in E:
    if b in t: continue
    if t.count(a) != 1: sys.exit('VENDSEED %d of %s' % (t.count(a), a))
    t = t.replace(a, b); n += 1
if n: open(p, 'w', encoding='utf-8', newline='').write(t)
print('VENDSEED patched' if n else 'VENDSEED already patched')
