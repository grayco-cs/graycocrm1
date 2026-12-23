#!/usr/bin/env python3
"""patch LEADPAGE (owner 12/23): the lead page — intro first, the ⚡ Auto takeoff box near the top, buttons one size with More ▾.
Puts tools/leadpage_block.js into index.html right after autotakeoff-ui.js. Idempotent; a changed block replaces the old one."""
import os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(R, 'index.html'); s = open(P, encoding='utf-8').read(); blk = open(os.path.join(R, 'tools/leadpage_block.js'), encoding='utf-8').read().strip('\n')
A, Z = '<!-- LEADPAGE block -->', '<!-- end LEADPAGE block -->'
new = A + '\n' + blk + '\n' + Z
if new in s: print('already patched'); sys.exit(0)
if A in s: i = s.index(A); j = s.index(Z, i) + len(Z); s = s[:i] + new + s[j:]
else:
    m = re.search(r'<script src="autotakeoff-ui\.js"></script>[^\n]*\n', s)
    if not m or len(re.findall(r'<script src="autotakeoff-ui\.js"></script>', s)) != 1: sys.exit('anchor not found')
    s = s[:m.end()] + new + '\n' + s[m.end():]
open(P, 'w', encoding='utf-8').write(s); print('patched')
