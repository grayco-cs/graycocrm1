#!/usr/bin/env python3
"""Idempotent patch AHORDER: index.html's 📞 Call order card (Admin) mirrors the owner-approved after-hours emergency order —
Mitigation manager → On call → Senior PM (insurance lead manager) → Owner 1 → Owner 2 — for the after-hours "1" and the
🚨 escalation calls after hours. The order itself comes from the server (_lib/callorder.js defaults); this fixes the words."""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_AHORDER__'
if MARK in src:
    print('already patched'); sys.exit(0)

A = 'the 🌙 after-hours emergency order (Mitigation manager → Owner 2 → Owner 1).'
A2 = ('the 🌙 after-hours emergency order (Mitigation manager → On call → Senior PM → Owner 1 → Owner 2).\n'
      '     • patch AHORDER (owner-approved): after hours, 1 and the 🚨 escalation calls ring the Mitigation manager, this week\'s on-call\n'
      '       person, the insurance lead manager (Senior PM), Owner 1, Owner 2 — by role, never by name. ' + MARK)
B = "Calls this week\\'s on-call person first, then the list below (25 s each):"
B2 = ("Calls this week\\'s on-call person first, then the list below (25 s each); after hours the 🌙 after-hours order above instead "
      "(Mitigation manager → On call → Senior PM → Owner 1 → Owner 2). Each person who misses it is noted on the lead:")
for k in (A, B):
    assert src.count(k) == 1, ('anchor count != 1', k[:60], src.count(k))
src = src.replace(A, A2).replace(B, B2)
assert src.count(MARK) == 1
open(path, 'w', encoding='utf-8').write(src)
print('patched AHORDER')
