#!/usr/bin/env python3
"""patch PMLISTAMT (index.html): the "pick a PM" lists wrote each PM's contract total and only hid it afterwards, so an Assistant PM
could read it for a moment. The total is now only written for a person who sees money. A second run prints "already patched"."""
import os
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html'); t = open(p, encoding='utf-8', newline='').read()
A = "(w.leads === 1 ? '' : 's') + ' · ' + k0(w.contract) + (w.overdue"
B = "(w.leads === 1 ? '' : 's') + (W._gcSeesMoney && !W._gcSeesMoney.yes() ? '' : ' · ' + k0(w.contract)) /* patch PMLISTAMT: never written for a person who sees no money */ + (w.overdue"
if 'patch PMLISTAMT' in t: print('index.html: already patched')
else:
    assert t.count(A) == 1, t.count(A)
    open(p, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); print('index.html: patched')
