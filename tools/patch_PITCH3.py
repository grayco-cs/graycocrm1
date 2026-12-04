#!/usr/bin/env python3
"""PITCH3 (owner 12/4): refresh the CRM page's sales-pitch rules (RULES-BEGIN … RULES-END) verbatim from _lib/salesguard.js."""
import sys, os
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
root = os.path.dirname(os.path.abspath(P))
lib = open(os.path.join(root, 'netlify/functions/_lib/salesguard.js'), encoding='utf-8').read()
src = open(P, encoding='utf-8').read()
def blk(t):
    a, b = t.find('/* RULES-BEGIN'), t.find('/* RULES-END */')
    assert a >= 0 and b > a and t.count('/* RULES-BEGIN') == 1 and t.count('/* RULES-END */') == 1
    return a, b + len('/* RULES-END */')
la, lb = blk(lib); ia, ib = blk(src)
if src[ia:ib] == lib[la:lb]: print('already patched'); sys.exit(0)
assert 'PITCH3' in lib[la:lb]
open(P, 'w', encoding='utf-8').write(src[:ia] + lib[la:lb] + src[ib:]); print('patched')
