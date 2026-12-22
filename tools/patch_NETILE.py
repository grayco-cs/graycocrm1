#!/usr/bin/env python3
"""patch NETILE (12/22): the phone Home's "New estimate" tile says what it takes for everyone who gets the quick form (an admin saw "Builder · your
template" while the tap opened notes / screenshot / file). Words only. Run twice = already patched."""
import os
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html'); MARK = '/* patch NETILE */'
a = "try { if (W._gcPhoneEst && W._gcPhoneEst.want()) return NE_TILE.replace("
t = open(P, encoding='utf-8', newline='').read()
if MARK in t: print('NETILE already patched')
else:
    assert t.count(a) == 1, t.count(a)
    t = t.replace(a, "try { if ((W._gcPhoneEst && W._gcPhoneEst.want()) || (W._gcQuickEst && W._gcQuickEst.want())) " + MARK + " return NE_TILE.replace(")
    open(P, 'w', encoding='utf-8', newline='').write(t); print('NETILE patched')
