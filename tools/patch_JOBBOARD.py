#!/usr/bin/env python3
"""patch JOBBOARD (owner 12/14: "I like that job board — if I click on the button on the schedule to look at the entire job, yes";
then: it is a VIEW on the Schedule page — "☰ List · 📊 Job board" next to 👁 View As, List stays the default, each person's last
pick is remembered; "📊 Whole job" on a list row opens the board on that one job with a "Showing: <job> ✕ show all" chip).
Gantt-style: one grey row per job (start → finish), one colored bar per real schedule entry ("<entry> · <sub / crew>"), 2-week day
header (today highlighted, weekends shaded), ◀ ▶ weeks, zoom Week / 2 weeks / Month / Fit job; drag to move / resize by role; a sub's
new dates wait for the job's PM. The script lives in tools/jobboard.js and is inlined in its own <script id="gc-patch-jobboard">
block at the end of index.html (after SCHEDTOOLS's block when present — neither touches the other's block).
Idempotent: a second run prints "already patched"; a changed jobboard.js refreshes the inlined copy."""
import pathlib, re, sys
here = pathlib.Path(__file__).resolve().parent
p = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else here.parent / 'index.html'
s = p.read_text(encoding='utf-8')
js = (here / 'jobboard.js').read_text(encoding='utf-8')
assert '</script' not in js
m = re.search(r'<script id="gc-patch-jobboard">\n(.*?)</script>', s, re.S)
if m:
    if m.group(1) == js:
        print('already patched'); sys.exit(0)
    s = s[:m.start(1)] + js + s[m.end(1):]
    p.write_text(s, encoding='utf-8'); print('patched (updated)'); sys.exit(0)
assert 'children:"👁 View As:"' in s, 'Schedule page (View As) not found'
s = s.rstrip('\n') + '\n<script id="gc-patch-jobboard">\n' + js + '</script>\n'
p.write_text(s, encoding='utf-8')
print('patched')
