#!/usr/bin/env python3
"""patch POSTCAL — 📣 Marketing → 🗓 Content calendar: ready daily posts, drag one onto a day and it posts by itself (owner 12/23).

  python3 tools/patch_POSTCAL.py [index.html]

What this changes in index.html (everything else lives in its own files):
  1. loads post-cal.js (the calendar's page code);
  2. 📱 Social posts no longer lists the ready daily drafts (they are on the calendar under "Ready to use");
  3. the ⚙ Automations list (a word-for-word copy of netlify/functions/_lib/automations.js between the AUTOREG markers) gets "mkt_dailyposts".
Server side: netlify/functions/mkt.js (cal_*), _lib/postcal.js, _lib/dailypost.js, _lib/dailypost-lib.js, mkt-scheduled.js.
Each step has its own marker; a re-run prints "already patched".
"""
import os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

TAG = '<script src="post-cal.js" defer></script>   <!-- patch POSTCAL: Marketing → 🗓 Content calendar, drag and drop (netlify/functions/_lib/postcal.js) -->'
if 'src="post-cal.js"' not in src:
    anchor = 'src="mkt-plan.js"'
    assert src.count(anchor) == 1, 'mkt-plan.js tag not found once'
    e = src.index('\n', src.index(anchor))
    src = src[:e + 1] + TAG + '\n' + src[e + 1:]

OLD = "  var list = MK.all('posts').sort(function(a, b){ return s(a.scheduleAt || a.createdAt || a.at)"
NEW = "  var list = MK.all('posts').filter(function(p){ return !(p.daily && /^(draft|expired)$/.test(s(p.status))); /* patch POSTCAL */ }).sort(function(a, b){ return s(a.scheduleAt || a.createdAt || a.at)"
if NEW not in src:
    assert src.count(OLD) == 1, 'social list not found once'
    src = src.replace(OLD, NEW)

auto = open(os.path.join(ROOT, 'netlify', 'functions', '_lib', 'automations.js'), encoding='utf-8').read()
assert "['mkt_dailyposts', 'staff'" in auto, 'automations.js lacks the mkt_dailyposts row'
m = re.search(r'/\* AUTOREG-BEGIN \*/\n([\s\S]*?)/\* AUTOREG-END \*/', src)
assert m, 'AUTOREG markers not found'
if m.group(1) != auto:
    src = src[:m.start(1)] + auto + src[m.end(1):]

if src == orig:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched')
