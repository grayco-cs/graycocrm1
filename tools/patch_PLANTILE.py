#!/usr/bin/env python3
"""patch PLANTILE (night test 12/28): a job billed once at the end showed "Next payment $5,515.77 — 0% at final completion" on its tiles. The payments of a ready-made
plan carry their own words ("Payment in full on completion"); the tile now shows those.
index.html and its copy tools/payterms_tail.js.   python3 tools/patch_PLANTILE.py [index.html]     a second run says "already patched" """
import sys, os
H = os.path.dirname(os.path.abspath(__file__)); F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, '..', 'index.html')
A = "function short(d){ return K.rowText(d, false); }"
B = "function short(d){ return d && d.v == null && d.type == null && s(d.label) ? s(d.label) : K.rowText(d, false); }   /* patch PLANTILE: a ready-made plan's payment has its own words */"
n = 0
for f in (F, os.path.join(H, 'payterms_tail.js')):
    s = open(f, encoding='utf-8').read()
    if 'patch PLANTILE' in s: continue
    if s.count(A) != 1: sys.exit('PLANTILE: found ' + str(s.count(A)) + ' times in ' + f)
    open(f, 'w', encoding='utf-8').write(s.replace(A, B)); n += 1
print('patched' if n else 'already patched')
