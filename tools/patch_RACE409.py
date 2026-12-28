#!/usr/bin/env python3
"""patch RACE409 (12/28): the database answers a checked upload with 409 ("somebody else is writing this right now"). The page took that as "the check is not possible" and sent the whole older list without it:
a bill a coworker had just added went from the office. Now 409 means the same as "somebody was first": read again, join, send with the check. Every list. index.html (block gc-patch-ifsame). Idempotent.
usage: python3 tools/patch_RACE409.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(R, 'index.html'); t = open(P, encoding='utf-8', newline='').read()
A = "    if (r && r.status >= 500) return raced();   /* patch SAVEFAULT:"
if 'patch RACE409' in t: print('index.html: already patched'); sys.exit(0)
if t.count(A) != 1: print('patch_RACE409: the place was found %d times' % t.count(A)); sys.exit(1)
t = t.replace(A, "    if (r && r.status === 409) return raced();   /* patch RACE409: somebody else is writing it right now: read again and join, never the whole list without the check */\n" + A)
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('index.html: patched RACE409')
