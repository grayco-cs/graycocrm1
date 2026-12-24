#!/usr/bin/env python3
"""COUNTSTOP: a draft order made from a takeoff before this rule (also one made since WALLSTOP2, gate 1) is marked again: its counts were read by the
computer and nobody typed or ticked them. The block is tools/wallstop2_block.js, word for word. A second run says 'already patched'."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); A = "return po.gate ? [] :"; B = "return +po.gate >= 2 ? [] :"
for f in ('tools/wallstop2_block.js', 'index.html'):
    p = os.path.join(ROOT, f)
    with open(p, encoding='utf-8', newline='') as h: s = h.read()
    if s.count(B) == 1 and A not in s: print(f + ': already patched'); continue
    if s.count(A) != 1: sys.exit(f + ': anchor found %d times' % s.count(A))
    with open(p, 'w', encoding='utf-8', newline='') as h: h.write(s.replace(A, B))
    print(f + ': patched')
