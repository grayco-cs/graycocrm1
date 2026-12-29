#!/usr/bin/env python3
"""patch PORTALHELD: "Approve — let them in" said "their 'you are connected' e-mail went out" also when that e-mail was held
(messages to customers start January 4). The card now says the person is in and that no e-mail went, so the PM tells them.
Idempotent: a second run says "already patched"."""
import os, sys
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
s = open(P, encoding='utf-8', newline='').read()
if '/* patch PORTALHELD' in s: print('already patched'); sys.exit(0)
A = "PICK[aq] = j.ok ? null : PICK[aq];\n  loadCard(aq, true);"
if s.count(A) != 1: sys.exit('PORTALHELD: anchor found %d times' % s.count(A))
s = s.replace(A, "if (j.ok && !j.scheduled && (j.held || j.pauseHeld) && /^✅/.test(okMsg)) NOTE[aq] = '✅ Let in — they can sign in now. ⚠ The e-mail that tells them did NOT go out (messages to customers start January 4): call or text them yourself.';   /* patch PORTALHELD */\n  " + A)
open(P, 'w', encoding='utf-8', newline='').write(s)
print('patched')
