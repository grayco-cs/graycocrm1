#!/usr/bin/env python3
"""patch DRAFTDATE — a draft invoice stays a draft.
The "fill in client and PO" pass (once, some seconds after the page opens) also gave every customer invoice without a sent date its invoice date as
SENT date, drafts included; the invoice check then read "has a sent date" and turned the draft into Sent. It left the "to sign off" list though nobody
sent it, and its due date started to run. Now that pass gives no sent or due date to a draft. ("pending" / "in review" keep today's way: without a date the invoice check would turn them into drafts and their approval card could not send.)
Idempotent; optional argument: another index.html."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); f = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
t = open(f, encoding='utf-8').read()
if 'patch DRAFTDATE' in t: print('already patched'); sys.exit(0)
old = "    var needDates = !(iv.sentDate) || !(iv.due);\n"
assert t.count(old) == 1
t = t.replace(old, "    var needDates = (!(iv.sentDate) || !(iv.due)) && !iv.coWait && !/^draft$/i.test(String(iv.status||'').trim());   /* patch DRAFTDATE: not sent yet = no sent date, no due date */\n")
old = "    var _base=out.sentDate||out.date||out.recvDate;\n"
assert t.count(old) == 1
t = t.replace(old, "    var _base=needDates?(out.sentDate||out.date||out.recvDate):'';\n")
open(f, 'w', encoding='utf-8').write(t); print('patched DRAFTDATE')
