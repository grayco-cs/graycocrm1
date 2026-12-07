#!/usr/bin/env python3
"""Idempotent patch ROOFMEASURE (owner 12/7): "Roof estimate from the address — type the address, the CRM pulls the roof
measurements, and the Roofing estimate fills itself in with your prices and your labor."

  python3 tools/patch_ROOFMEASURE.py [index.html]

index.html
  1. tools/roofmeasure.js word for word (window._gcRoofMeasure), between /* ROOFMEASURE */ and /* /ROOFMEASURE */ at the end of
     the patch EST3 script (the 📐 Estimates tab) — no new <script> tag. "🏠 Measure roof from address" in the 📐 Estimate Builder and
     on a job page; "Fill roofing estimate" from the CRM's own Rate Book / price list. See the header of tools/roofmeasure.js.
  2. patch ESTFLOW readyWhy (and tools/estflow.js, its source copy): an estimate with roof lines that nobody has reviewed yet
     (line.roofm.reviewed false) is not put in the customer's portal by the builder's saves.
netlify/functions/solar-lookup.js (not touched here): POST { action:'roof', address } — server-side lookup, cached per address in gc_kv.

Every anchor is asserted to occur exactly once. A re-run prints "already patched".
"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(path):
    path = os.path.join(path, 'index.html')
here = os.path.dirname(os.path.abspath(__file__))
t0 = open(path, encoding='utf-8').read()
t = t0

MARK, END = '/* ROOFMEASURE */', '/* /ROOFMEASURE */'
js = open(os.path.join(here, 'roofmeasure.js'), encoding='utf-8').read().strip() + '\n'
assert '</script' not in js.lower()
block = MARK + '\n' + js + END + '\n'

# 1. the code, at the end of the patch EST3 script
ANCHOR = "try { console.log('[GC] One 📐 Estimates tab: list + builder, saves by itself, price watch (patch EST3) — _gcEST3.status()'); } catch (e) {}\n})();\n"
if MARK in t:
    assert t.count(MARK) == 1 and t.count(END) == 1, 'ROOFMEASURE: markers'
    i = t.index(MARK); j = t.index(END) + len(END) + 1
    if t[i:j] != block:
        t = t[:i] + block + t[j:]
        print('ROOFMEASURE: roofmeasure.js updated')
else:
    n = t.count(ANCHOR + '</script>')
    assert n == 1, 'ROOFMEASURE: EST3 end anchor found %d times' % n
    t = t.replace(ANCHOR + '</script>', ANCHOR + block + '</script>')
    print('ROOFMEASURE: roofmeasure.js added')

# 2. ESTFLOW: roof lines not reviewed → not in the portal yet (index.html and tools/estflow.js)
OLD = "  if (unpriced(e)) return unpriced(e) + ' line' + (unpriced(e) === 1 ? ' has' : 's have') + ' no price (❓) — price them in the builder';\n"
NEW = OLD + "  if (linesOf(e).some(function(l){ return l && l.roofm && !l.roofm.reviewed; })) return 'the roof lines from the satellite measurement are not reviewed yet — press ✔ I reviewed the roof lines in the builder';   /* ROOFMEASURE: portal hold */\n"


def hook(src, what):
    if NEW in src:
        return src, False
    n = src.count(OLD)
    assert n == 1, 'ROOFMEASURE: ESTFLOW readyWhy anchor found %d times in %s' % (n, what)
    return src.replace(OLD, NEW), True


t, did = hook(t, 'index.html')
if did:
    print('ROOFMEASURE: ESTFLOW portal hold added')
ef = os.path.join(here, 'estflow.js')
e0 = open(ef, encoding='utf-8').read()
e1, did2 = hook(e0, 'tools/estflow.js')
if did2:
    open(ef, 'w', encoding='utf-8').write(e1)
    print('ROOFMEASURE: tools/estflow.js portal hold added')

if t == t0 and not did2:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(t)
