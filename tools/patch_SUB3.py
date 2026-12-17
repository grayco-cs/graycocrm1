#!/usr/bin/env python3
"""patch BIDPATH SUB3 (owner 12/16: "Emails to subs only go 3 a day — if I have to group notifications together then do that, but max 3
a day"). The CRM page: the ✉️ Invite subs picker's held-invite chip says why it waits — "📦 Grouped — sends 4:00 PM (3-a-day limit)"
for an invite grouped by the sub's 3 e-mails a day (sendsWhy 'grouped'), "⏰ Sends 7:00 AM" as before for the 6 PM – 7 AM hold.
Send now stays on the chip; the server lets only an admin send a grouped one (bid-hub op invitenow) and it still counts toward the 3.
Idempotent: a second run says "already patched". The anchor must appear exactly once.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* patch BIDPATH SUB3 v1 */'
if MARK in src:
    print('already patched'); sys.exit(0)
A = ("'\" title=\"Invites made after 6 PM go at 7:00 AM Central\" style=\"display:inline-flex;align-items:center;gap:4px;margin-left:4px;padding:2px 8px;"
     "border-radius:999px;background:#fef3c7;color:#92400e;font-size:12px;font-weight:700;white-space:nowrap\">⏰ Sends ' + esc(w)")
B = ("'\"' + (x && x.sendsWhy === 'grouped' ? ' data-invhold-grouped=\"1\" title=\"Subs get at most 3 GrayCo e-mails a day — the rest go together in one grouped "
     "e-mail (Send now: admins; it counts toward the 3)\"' : ' title=\"Invites made after 6 PM go at 7:00 AM Central\"') + ' style=\"display:inline-flex;align-items:center;"
     "gap:4px;margin-left:4px;padding:2px 8px;border-radius:999px;background:#fef3c7;color:#92400e;font-size:12px;font-weight:700;white-space:nowrap\">' + "
     "(x && x.sendsWhy === 'grouped' ? '📦 Grouped — sends ' + esc(w) + ' (3-a-day limit)' : '⏰ Sends ' + esc(w)) " + MARK)
assert src.count(A) == 1, 'anchor not found once'
src = src.replace(A, B)
open(path, 'w', encoding='utf-8').write(src)
print('patched')
