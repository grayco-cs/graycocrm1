#!/usr/bin/env python3
"""patch INVMAILNAMES — the 📭 "… mail not connected yet" notice names an owner's mailbox by that owner's first name, read from the
people list (⚙ Admin → 👤 Employees, via window._gcRoleHolders), e.g. "Owner1first/Owner2first/office mail not connected yet".
Since NONAMES the server labels a watched mailbox by its user id only (never a person's name in code), so the notice had shown
mailbox ids. A shared mailbox (office@) or one whose holder is not an active owner keeps its mailbox id. No name is in the code.
Idempotent: run it again and nothing changes. Usage: python3 tools/patch_INVMAILNAMES.py [index.html]"""
import sys, os
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'index.html')
t = open(path, encoding='utf-8').read()
MARK = '/* __GC_PATCH_INVMAILNAMES__ */'
if MARK in t:
    print('INVMAILNAMES: already patched'); sys.exit(0)
A = "function lbl(b){ return s(b.label).replace(/@$/, ''); }"
A2 = ("function lbl(b){ " + MARK + " /* an owner's mailbox → that owner's first name from the people list (by role, never a name in code); else the mailbox id */\n"
      "  try { var R = W._gcRoleHolders, u = R && R.userOf(s(b.box)); if (u && R.isActiveUser(u) && R.isOwnerPerson(u)) { var f = s(u.name).replace(/\\s+[\\u2014\\u2013-]+\\s+\\d+\\s+jobs?\\b.*$/, '').split(/\\s+/)[0]; if (f) return f; } } catch (e) {}\n"
      "  return s(b.label).replace(/@$/, ''); }")
n = t.count(A)
if n != 1:
    print('INVMAILNAMES: anchor found %d times: %s' % (n, A[:90])); sys.exit(1)
t = t.replace(A, A2)
open(path, 'w', encoding='utf-8').write(t)
print('INVMAILNAMES: applied')
