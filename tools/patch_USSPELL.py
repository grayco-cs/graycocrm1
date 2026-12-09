#!/usr/bin/env python3
"""Idempotent patch USSPELL (owner 12/9: "It's labor not labour"): American spelling in the CRM page's English words
(labour, colour, centre, organise, licence, cheque → labor, color, center, organize, license, check). The rule and the kept
exceptions (typed-word recognition, proper names, Spanish) live in tools/usspell.py. Running it again changes nothing.
usage: python3 tools/patch_USSPELL.py [repo root]"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import usspell
root = sys.argv[1] if len(sys.argv) > 1 else '.'
p = os.path.join(root, 'index.html')
s = open(p, encoding='utf-8').read()
t, n = usspell.fix_text(s)
if t != s:
    open(p, 'w', encoding='utf-8').write(t)
print('USSPELL index.html: %d line(s) changed' % n)
