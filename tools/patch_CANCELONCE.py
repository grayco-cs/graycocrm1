#!/usr/bin/env python3
"""Idempotent patch CANCELONCE (12/22): on a phone, 🗑 Cancel on an appointment asked twice ("Tap again to take it off…", then the "Cancel it?"
sheet), so people stopped after the second tap and it stayed on the schedule. Now the one sheet asks.
Usage: python3 tools/patch_CANCELONCE.py [index.html]  (also tools/phonesimple.js, the same block)"""
import sys, os
idx = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
A = """    if (!cb.classList.contains('gc-ps-arm')) { stop(ev);"""
B = """    if (typeof W._gcSheet === 'function') return;   /* patch CANCELONCE: the "Cancel it?" sheet asks, once */
""" + A
n = 0
for f in [idx, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'phonesimple.js')]:
    t = open(f, encoding='utf-8').read()
    if 'patch CANCELONCE' in t: continue
    assert t.count(A) == 1, (f, t.count(A))
    open(f, 'w', encoding='utf-8').write(t.replace(A, B)); n += 1
print('patched' if n else 'already patched')
