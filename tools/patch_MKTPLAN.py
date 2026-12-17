#!/usr/bin/env python3
"""patch MKTPLAN — 📣 Marketing → 📅 Monthly plan + 📸 Jobs & LSA leads (owner 12/17).

  python3 tools/patch_MKTPLAN.py [index.html]

What this changes in index.html (everything else lives in its own files):
  1. loads mkt-plan.js (the two sections' page code: the month's post options to pick / edit / swap / delete / add, ✅ Approve month for
     admins, the photo pool with ⭐, the day-of-week ad budget card with ✅ Apply, every job with its photos + Google LSA leads — no money);
  2. the ⚙ Automations list (a word-for-word copy of netlify/functions/_lib/automations.js between the AUTOREG markers) gets the rows
     "mkt_monthplan" and "mkt_ad_days".
Server side: netlify/functions/mkt-plan.js, mkt-plan-scheduled.js, _lib/mktplan.js (see their headers).
Each step has its own marker; a re-run prints "already patched".
"""
import os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

TAG = '<script src="mkt-plan.js" defer></script>   <!-- patch MKTPLAN: Marketing → 📅 Monthly plan + 📸 Jobs & LSA leads (netlify/functions/mkt-plan.js) -->'
if 'src="mkt-plan.js"' not in src:
    anchor = 'src="mkt-trends.js"'
    i = src.find(anchor)
    assert i >= 0 and src.count(anchor) == 1, 'mkt-trends.js tag not found once'
    line_end = src.index('\n', i)
    src = src[:line_end + 1] + TAG + '\n' + src[line_end + 1:]

auto = open(os.path.join(ROOT, 'netlify', 'functions', '_lib', 'automations.js'), encoding='utf-8').read()
assert "['mkt_monthplan', 'staff'" in auto and "['mkt_ad_days', 'staff'" in auto, 'automations.js lacks the MKTPLAN rows'
m = re.search(r'/\* AUTOREG-BEGIN \*/\n([\s\S]*?)/\* AUTOREG-END \*/', src)
assert m, 'AUTOREG markers not found'
if m.group(1) != auto:
    src = src[:m.start(1)] + auto + src[m.end(1):]

if src == orig:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched')
