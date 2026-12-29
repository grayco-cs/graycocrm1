#!/usr/bin/env python3
"""patch_OFFNOW.py [index.html] — __GC_PATCH_OFFNOW__ — somebody taken off the team while their CRM is open.
The server refuses such a person at once, but the page went on showing its own copy of the jobs and customers (up to an hour, until the sign-in had to be
renewed), and what they typed looked saved. Now a "not allowed" (403) from the server makes the page look at the staff list once (at most every 2 minutes; every 15 while the answer is "on the list"):
not on it any more = the sign-in screen, with the reason. On the list = nothing changes. No timer. Tests: tools/tests/test_OFFNOW_fn.mjs, test_ROLESWITCH.mjs (PART=off)."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_OFFNOW__' in src:
    print('already patched'); sys.exit(0)
A = "function again401(res, used, input, init, send){\n  try {\n"
assert src.count(A) == 1
src = src.replace(A, """/* __GC_PATCH_OFFNOW__ — the server said no: still on the staff list? (asked at most every 2 minutes, 15 when the answer was yes; not on it = the sign-in screen says so) */
var offAt = 0;
function offTeam(){
  if (!S || now() < offAt) return; offAt = now() + 120e3;
  checkStaff().then(function(st){ if (st === 'staff') offAt = now() + 900e3; if (st === 'not-staff' && S) lock('This account is no longer on the GrayCo staff list.'); });
}
""" + A + "    if (res && res.status === 403) offTeam();   /* patch OFFNOW */\n")
open(path, 'w', encoding='utf-8').write(src)
print('patched')
