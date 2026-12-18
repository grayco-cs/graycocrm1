#!/usr/bin/env python3
"""patch POLISHBTN — uniform buttons (owner 12/18: "all the buttons need to be uniform ... don't take its look away, just shape it up a
little better"). index.html gets a word-for-word copy of tools/polishbtn_block.js as <script id="gc-patch-polishbtn"> early in <head>
(right after the FIELDWATCH block): one button family (tiers: action / small / chip / icon) that keeps every button's own colors, gradients, shine and
shadows and only makes height, radius, padding, font and alignment uniform. Nothing moves, merges or hides.
Idempotent: a second run says "already patched" (a changed polishbtn_block.js is copied in again: "refreshed").
Usage: python3 tools/patch_POLISHBTN.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
JS = open(os.path.join(HERE, 'polishbtn_block.js'), encoding='utf-8').read().rstrip('\n')
assert '__GC_PATCH_POLISHBTN__' in JS and '</script' not in JS
OPEN = '<script id="gc-patch-polishbtn">\n'
src = open(path, encoding='utf-8').read()
if OPEN in src:
    i = src.index(OPEN) + len(OPEN); j = src.index('</script>', i)
    if src[i:j].rstrip('\n') == JS:
        print('POLISHBTN: already patched'); sys.exit(0)
    out = src[:i] + JS + '\n' + src[j:]
    msg = 'POLISHBTN: refreshed'
else:
    # early in <head>, right after the FIELDWATCH block (the screens draw long before the end of this large page is read; the end of the
    # file is also where other branches append their blocks)
    F = '<script id="gc-patch-fieldwatch">\n'
    if F in src:
        k = src.index('</script>\n', src.index(F)) + len('</script>\n')
    else:
        k = src.index('\n', src.index('<head>')) + 1
    out = src[:k] + OPEN + JS + '\n</script><!-- /POLISHBTN -->\n' + src[k:]
    msg = 'POLISHBTN: patched'
open(path, 'w', encoding='utf-8').write(out)
print(msg)
