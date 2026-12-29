#!/usr/bin/env python3
"""patch MAILOPEN (12/28): the button in a staff e-mail opens that bid job, its questions, its bids, Approvals or the Bid portal in the CRM (also right after signing in).
index.html gets tools/mailopen_block.js word for word after its last script. Idempotent. usage: python3 tools/patch_MAILOPEN.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(R, 'index.html'); t = open(P, encoding='utf-8', newline='').read()
B = open(os.path.join(R, 'tools/mailopen_block.js'), encoding='utf-8').read().rstrip('\n')
A, Z = '<script id="gc-patch-mailopen">', '</script>'
if B in t: print('index.html: already patched'); sys.exit(0)
if A in t:
    i = t.index(A); t = t[:i] + B + t[t.index(Z, i) + len(Z):]; what = 'updated'
else:
    i = t.rindex(Z) + len(Z); t = t[:i] + '\n' + B + t[i:]; what = 'patched'
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('index.html: ' + what + ' MAILOPEN')
