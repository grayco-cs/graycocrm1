#!/usr/bin/env python3
"""patch HEALTHREC (12/22, overnight button test): 🩺 My health & exposure records — an answer with no record in it says "Could not load your records."
instead of staying on "Loading…". index.html + the word-for-word copy in tools/ (when there is one). Run twice = already patched."""
import os, glob
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
A = "    if (!j || !j.ok) { box.innerHTML = '<h3>🩺 My health & exposure records</h3>"; B = "    if (!j || !j.ok || !j.rec) { box.innerHTML = '<h3>🩺 My health & exposure records</h3>"; n = 0
for p in [os.path.join(R, 'index.html')] + glob.glob(os.path.join(R, 'tools/*.js')):
    t = open(p, encoding='utf-8', newline='').read()
    if t.count(A) == 1: open(p, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); n += 1; print('patched', os.path.basename(p))
    elif os.path.basename(p) == 'index.html': assert t.count(B) == 1
if not n: print('HEALTHREC already patched')
