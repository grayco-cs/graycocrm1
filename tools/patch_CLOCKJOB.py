#!/usr/bin/env python3
"""patch CLOCKJOB (owner 12/28) — "Which job are you on today?" is part of the daily clock-in.

  python3 tools/patch_CLOCKJOB.py [index.html]

  1. tools/costcodes_labor.js → <script id="gc-patch-costcodes-labor"> again, word for word (the card on the phone's Home, one tap = the day on that
     job from the clock-in, active jobs only and each once, the round button beside the left menu and only for people who work on jobs);
  2. patch ROLEAPPS' run(): the ⏱ clock tile, pressed before a job was picked today, asks the same question (window._gcClockJob.tile).
A second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8', newline='').read(); orig = src
labor = open(os.path.join(HERE, 'costcodes_labor.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in labor.lower() and 'patch CLOCKJOB' in labor

TAG = '<script id="gc-patch-costcodes-labor">\n'
assert src.count(TAG) == 1, 'patch COSTCODES first'
a = src.index(TAG) + len(TAG); b = src.index('\n</script>', a)
if src[a:b] != labor: src = src[:a] + labor + src[b:]

OLD = "    var a = app(), list = jobsOf(a).list.filter(function(q){ return !x.jobOk || x.jobOk(q); });"
NEW = "    if (id === 'clock' && W._gcClockJob && W._gcClockJob.tile && W._gcClockJob.tile(function(q){ x.run(q); })) return true;   /* patch CLOCKJOB: which job today? */\n" + OLD
if NEW not in src:
    assert src.count(OLD) == 1, src.count(OLD)
    src = src.replace(OLD, NEW)

if src == orig:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8', newline='').write(src)
print('CLOCKJOB ok')
