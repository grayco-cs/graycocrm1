#!/usr/bin/env python3
"""patch KEEP409 (12/28, found by the checker's shuffled day 18030; live has it too): a save the office answered with 409, 408 or 429 (or not at all) is joined again, never sent over everything.
The save "only if nobody saved in between" was refused, and the page then sent its whole list without that condition: a colleague's new bill that had arrived in that second was gone, everywhere.
Now those answers count as "somebody was in between", as 500 and above do since SAVEFAULT: read again, join, send again. A write the database does not allow at all (400, 401, 403, 404) goes as before.
index.html. Idempotent. usage: python3 tools/patch_KEEP409.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = "    if (r && r.status >= 500) return raced();   /* patch SAVEFAULT"
B = "    if (!r || r.status === 409 || r.status === 408 || r.status === 429) return raced();   /* patch KEEP409: the same: never the whole list over what a colleague just saved */\n" + A
P = os.path.join(R, 'index.html'); t = open(P, encoding='utf-8', newline='').read()
if 'patch KEEP409' in t: print('index.html: already patched'); sys.exit(0)
if t.count(A) != 1: print('patch_KEEP409: the place %d times' % t.count(A)); sys.exit(1)
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t.replace(A, B)); os.replace(P + '.tmp', P); print('index.html: patched KEEP409')
