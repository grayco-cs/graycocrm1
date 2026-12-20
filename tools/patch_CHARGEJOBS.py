#!/usr/bin/env python3
"""patch CHARGEJOBS (owner 12/20: charges with no receipt matched to jobs with suggestions; the 100% rule = job name, address,
customer name and PO; PMs post their receipts; a lost receipt can be posted as an expense).

tools/chargejobs.js (put on the page between CHARGEJOBS markers, refreshed when the file changed):
  • Accounting → 💳 Charges with no receipt gets "📋 Charges not on a job (N)": top-3 suggested jobs with evidence chips (active dates,
    card holder = PM / APM / super / crew lead / runner, store town / zip, PO, job name, customer, address), "File to this job" (in-page
    confirm) and Undo; auto-filed ONLY at a 100% match for exactly one job; "👤 Receipts missing by PM". Admin / Office / owner by role.
  • PMs: "🧾 Receipts to post (N)" (phone home, My day), a count on the phone job's receipt tile, "⚠ N charges with no receipt" on the
    job's P&L, and "📝 Lost receipt — post the expense" (also in the receipt menu). In-app only; nothing blocked; no new cloud timers.

Idempotent: a second run prints "already patched".
  python3 tools/patch_CHARGEJOBS.py [index.html]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
if os.path.isdir(path): path = os.path.join(path, 'index.html')
OPEN = '<script id="gc-patch-chargejobs">'
CLOSE = '</script><!-- /CHARGEJOBS -->'

src = open(path, encoding='utf-8').read()
orig = src
js = open(os.path.join(HERE, 'chargejobs.js'), encoding='utf-8').read().rstrip('\n')
block = OPEN + '\n' + js + '\n' + CLOSE
i = src.find(OPEN)
if i < 0:
    src = src.rstrip('\n') + '\n' + block + '\n'
else:
    j = src.find(CLOSE, i)
    if j < 0: raise SystemExit('CHARGEJOBS: block end missing')
    if src[i:j + len(CLOSE)] != block: src = src[:i] + block + src[j + len(CLOSE):]
if src.count(OPEN) != 1: raise SystemExit('CHARGEJOBS: block found %d times' % src.count(OPEN))
if src != orig:
    open(path, 'w', encoding='utf-8').write(src); print('CHARGEJOBS: patched')
else:
    print('CHARGEJOBS: already patched')
