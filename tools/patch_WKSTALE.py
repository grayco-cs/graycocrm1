#!/usr/bin/env python3
"""patch WKSTALE (weekly-sweep follow-up): "off must mean off" in ⚡ Automations.
  The 5-minute approval pings (AWAY), the daily building-permit scan (PERMITS) and its Monday Develop 901 Office To-Do ran while
  every automation was switched OFF. netlify/functions/_lib/automations.js now has two more switches (approval_pings, permit_watch,
  both ON by default = no change while ON) and the Office To-Do is under office_todos. The page carries automations.js word for
  word (/* AUTOREG-BEGIN */ … /* AUTOREG-END */), so the page copy is brought up to date here.
Idempotent: each anchor once; "already patched" on a re-run.   Usage: python3 tools/patch_WKSTALE.py [index.html]"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
src = open(path, encoding='utf-8').read()
reg_path = os.path.join(os.path.dirname(os.path.abspath(path)), 'netlify', 'functions', '_lib', 'automations.js')
if not os.path.exists(reg_path):
    reg_path = os.path.join(here, '..', 'netlify', 'functions', '_lib', 'automations.js')
reg = open(reg_path, encoding='utf-8').read()
MARK = "/* WKSTALE: the 5-minute approval pings (AWAY) had no switch */"
assert reg.count(MARK) == 1, ('automations.js has no WKSTALE rows', reg.count(MARK))
B, E = '/* AUTOREG-BEGIN */\n', '/* AUTOREG-END */'
assert src.count(B) == 1 and src.count(E) == 1, ('AUTOREG markers', src.count(B), src.count(E))
i = src.index(B) + len(B); j = src.index(E, i)
if src[i:j] == reg:
    assert src.count(MARK) == 1, ('marker count', src.count(MARK))
    print('already patched'); sys.exit(0)
assert src.count(MARK) == 0, ('marker already in the page but the registry differs', src.count(MARK))
src = src[:i] + reg + src[j:]
assert src.count(MARK) == 1
open(path, 'w', encoding='utf-8').write(src)
print('patched: the page registry = _lib/automations.js (approval_pings, permit_watch, office_todos wording)')
