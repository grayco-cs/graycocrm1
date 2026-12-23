#!/usr/bin/env python3
"""patch WELCOMEFOLD (owner 12/23: no pop-up opens by itself): the new person's welcome starts as the small "Start here" button; a tap opens it.
Changes index.html and its word-for-word copy tools/pmjan_block.js. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); n = 0
A = "  wire();\n  return true;\n}\nW._gcPmWelcome = function(){ return welcome(true); };"
B = "  wire(); if (!force) fold(true);   /* patch WELCOMEFOLD: never opens by itself (owner 12/23) */\n  return true;\n}\nW._gcPmWelcome = function(){ return welcome(true); };"
for f in ('index.html', 'tools/pmjan_block.js'):
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read()
    if B in t: continue
    if t.count(A) != 1: sys.exit('WELCOMEFOLD: %d spots in %s' % (t.count(A), f))
    open(p, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); n += 1
print('WELCOMEFOLD patched (%d)' % n if n else 'WELCOMEFOLD already patched')
