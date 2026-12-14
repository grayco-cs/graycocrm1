#!/usr/bin/env python3
"""patch SCHEDTOOLS (owner 12/14, Schedule page: "these should be buttons down below all the schedule stuff — the buttons and
crew capacity, whatever that is"). The schedule (title + item count, 👁 View As, the list) is at the top; 👷 Crew capacity,
🌧 Weather day, 🚗 Drive times, 📅 Sub schedules, 🏖 Who's out / 🙋 My schedule & time off / 🏖 Requests become one
"🧰 Schedule tools" button row below the schedule (Who's out and Drive times open as a side drawer). The script lives in
tools/schedtools.js and is inlined at the end of index.html. Idempotent (re-run refreshes the inlined copy)."""
import pathlib, re, sys
here = pathlib.Path(__file__).resolve().parent
p = here.parent / 'index.html'
s = p.read_text(encoding='utf-8')
js = (here / 'schedtools.js').read_text(encoding='utf-8')
assert '</script' not in js
m = re.search(r'<script id="gc-patch-schedtools">\n(.*?)</script>', s, re.S)
if m:
    if m.group(1) == js:
        print('already patched'); sys.exit(0)
    s = s[:m.start(1)] + js + s[m.end(1):]
    p.write_text(s, encoding='utf-8'); print('patched (updated)'); sys.exit(0)
assert 'gc-patch-schedplus' in s and 'gc-patch-timeoff' in s, 'schedule patches missing'
s = s.rstrip('\n') + '\n<script id="gc-patch-schedtools">\n' + js + '</script>\n'
p.write_text(s, encoding='utf-8')
print('patched')
