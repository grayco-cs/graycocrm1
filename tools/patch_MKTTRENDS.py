#!/usr/bin/env python3
"""patch MKTTRENDS — 📣 Marketing → 📈 Trends & timing (owner 12/13).

  python3 tools/patch_MKTTRENDS.py [index.html]

What this changes in index.html (everything else lives in its own files):
  1. loads mkt-trends.js (the section's page code: trends by source × day × hour, month / season / job type, cost per lead / won job,
     spend suggestions + their history and change log with ↩ Undo, safety settings, timed posts, the Owners' sealed-key connect screen);
  2. the ⚙ Automations list (a word-for-word copy of netlify/functions/_lib/automations.js) gets the new row "mkt_trends".
Server side: netlify/functions/mkt-trends.js, mkt-trends-scheduled.js, _lib/mkttrends.js, _lib/mktkeys.js (see their headers).
Every step is guarded by its own marker; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

def rep(old, new, mark):
    global src
    if mark in src:
        return
    assert src.count(old) == 1, (mark, src.count(old))
    src = src.replace(old, new)

TAG = '<script src="mkt-trends.js" defer></script>   <!-- patch MKTTRENDS: Marketing → 📈 Trends & timing (netlify/functions/mkt-trends.js) -->'
anchor = '<script src="docname-core.js"></script>'
i = src.find(anchor)
assert i >= 0
line_end = src.index('\n', i)
rep(src[i:line_end + 1], src[i:line_end + 1] + TAG + '\n', 'src="mkt-trends.js"')

ROW = ("  ['mkt_trends', 'staff', 'B', 0, 1, 'server', 'Marketing trends + spend suggestions', 'Monday morning: the 📈 Trends snapshot, the best posting times for the "
       "Week plan / Autopilot, and ad spend suggestions on ✅ Approvals (Owner / Admin). Nothing changes and nothing posts until a person approves.'],   /* patch MKTTRENDS */")
k = src.find("  ['mkt_autopilot', 'cust',")
assert k >= 0
k_end = src.index('\n', k)
rep(src[k:k_end + 1], src[k:k_end + 1] + ROW + '\n', "['mkt_trends', 'staff'")

if src == orig:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched')
