#!/usr/bin/env python3
"""Idempotent patch SIGNACK (portal.html): the customer portal sends BOTH acknowledgements of a Direction to Pay / Work
Authorization when the customer signs. The page already required the ticks (OPCLAUSE opAck, OWNER4 denAck) but only sent
emergencyPayAck; portal-sign.js now checks both on the server and keeps them with the signature and on the signed copy
(tools/tests/test_WASIGN_fn.mjs). Usage: python3 tools/patch_SIGNACK.py [portal.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'portal.html'
src = open(path, encoding='utf-8').read()
MARK = 'SIGNACK-patch'
if MARK in src:
    print('already patched'); sys.exit(0)
old = "emergencyPayAck: denAck ? true : undefined, "
new = "emergencyPayAck: denAck ? true : undefined, opAck: opAck ? true : undefined /* SIGNACK-patch */, "
assert src.count(old) == 1, ('anchor count != 1', src.count(old))
src = src.replace(old, new)
assert src.count(MARK) == 1
open(path, 'w', encoding='utf-8').write(src)
print('patched ' + path)
