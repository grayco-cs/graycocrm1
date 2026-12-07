#!/usr/bin/env python3
"""Idempotent patch PERFREP3: dead taps, slow taps and saves that fail or are never confirmed ride PERFREP2's device report
(gc_perfrep_<device>, the same 2-minute send — no new cloud calls), with the person's role and the device kind.
Source: tools/perfrep3.js, put inside the PERFREP script (index.html <script id="gc-patch-perfrep">) right before
W._gcPerfRep = {...}; PERFREP2's fetch watch hands every call to it (one line).
Usage: python3 tools/patch_PERFREP3.py [index.html]"""
import os, sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
t = open(p, encoding='utf-8').read()
MARK = '/* patch PERFREP3 '
if MARK in t:
    print('PERFREP3: already patched')
    sys.exit(0)
js = open(os.path.join(here, 'perfrep3.js'), encoding='utf-8').read()
assert '</script' not in js and MARK in js
start = '<script id="gc-patch-perfrep">'
assert t.count(start) == 1, ('PERFREP3 script anchor', t.count(start))
i = t.index(start); j = t.index('</script>', i)
body = t[i:j]
a1 = '    var pr = NF.apply(this, arguments);\n'
assert body.count(a1) == 1 and t.count(a1) == 1, ('PERFREP3 fetch anchor', body.count(a1), t.count(a1))
a2 = 'W._gcPerfRep = { report: report, send: function(){ dirty = true; send(); },'
assert body.count(a2) == 1 and t.count(a2) == 1, ('PERFREP3 api anchor', body.count(a2), t.count(a2))
body = body.replace(a1, a1 + '    try { if (P3) P3.net(u, m, init, pr); } catch (e) {}   /* patch PERFREP3: taps that made a call; saves */\n')
body = body.replace(a2, js.rstrip('\n') + '\n' + a2.replace('W._gcPerfRep = { ', 'W._gcPerfRep = { taps: function(){ return P3.last(); }, '))
t = t[:i] + body + t[j:]
open(p, 'w', encoding='utf-8').write(t)
print('PERFREP3: patched', p)
