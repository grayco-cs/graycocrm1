#!/usr/bin/env python3
"""Idempotent patch SPECMATS: specified materials from the plans / specs, straight to each trade's subs.

What it changes:
  1. index.html: <script id="gc-patch-specmats"> at the end of the page — tools/specmats-staff.js (📦 Specified materials card in the
     📐 Plans to bid window's 📝 Draft scopes tab: per trade, ✕ Hide / ↺ Show / ✎ Edit, the source of each line). Replaced when the file changes.
  2. subportal/index.html (bids.grayco-cs.com): <script src="/specmats-ui.js"> beside bidnotice-ui.js — the "Specified materials" /
     "Materials for <trade>" section on a sub's job page, read from the app's own job load (no rebuild of the app bundle).
Server half: netlify/functions/_lib/specmats.js (+ planscope.js / planscope-io.js / subportal.js / portal-access.js / bid-alerts.js).
Usage: python3 tools/patch_SPECMATS.py [index.html] [subportal/index.html]
"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
sp = sys.argv[2] if len(sys.argv) > 2 else os.path.join(root, 'subportal', 'index.html')
changed = False

# 1. the CRM block
t = open(p, encoding='utf-8').read(); orig = t
TAG = '<script id="gc-patch-specmats">'
MARK = '/* patch SPECMATS (script) */\n'
js = open(os.path.join(here, 'specmats-staff.js'), encoding='utf-8').read().strip() + '\n'
assert '</script' not in js.lower(), 'SPECMATS: a closing script tag in the source'
body = MARK + js
if TAG in t:
    assert t.count(TAG) == 1, 'SPECMATS: script tag twice'
    i = t.index(TAG) + len(TAG) + 1; j = t.index('</script>', i)
    if t[i:j] != body:
        t = t[:i] + body + t[j:]; print('SPECMATS: CRM script updated')
else:
    assert '<script id="gc-patch-planscope">' in t, 'SPECMATS: needs patch PLANSCOPE first'
    t = t.rstrip() + '\n' + TAG + '\n' + body + '</script>\n'
    print('SPECMATS: CRM script added')
assert t.count(MARK) == 1
if t != orig:
    open(p, 'w', encoding='utf-8').write(t); changed = True

# 2. the bid site page
u = open(sp, encoding='utf-8').read(); uorig = u
ANCH = '<script src="/bidnotice-ui.js"></script>'
ADD = '\n    <script src="/specmats-ui.js"></script><!-- patch SPECMATS: specified materials for the sub\'s trade (in the scope\'s place when none is written) -->'
if '/specmats-ui.js' not in u:
    assert u.count(ANCH) == 1, ('SPECMATS: bid site anchor', u.count(ANCH))
    i = u.index(ANCH); j = u.index('\n', i)
    u = u[:j] + ADD + u[j:]
    print('SPECMATS: bid site script added')
else:
    assert u.count('/specmats-ui.js') == 1, 'SPECMATS: bid site script twice'
if u != uorig:
    open(sp, 'w', encoding='utf-8').write(u); changed = True

print('SPECMATS: ' + ('patched' if changed else 'already patched'))
