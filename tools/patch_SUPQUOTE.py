#!/usr/bin/env python3
r"""Idempotent patch SUPQUOTE (owner 12/18, a window maker's printed quote "-Job / P.O. #- Bell Tower Cabins"): "See this if we were to
send it to bids@ it should auto match the job to Belltower cabins cuz it says it in the name dates and address can help match too."

The server side is new / edited directly (netlify/functions/_lib/supquote.js, _lib/supquote-box.js, bid-inbox.js: the 4th bids@ kind,
?supquotes). What this changes in index.html: inserts tools/supquote_ui.js (window._gcSupQuote) as its own <script id="gc-patch-supquote">
before the BARSTILL script — the job page's "🧾 Supplier quotes & orders" card (match reason, lines 🔵 stated, ⚠ does not add up,
the original file, Quote / Ordered / Invoiced, "Wrong job? Move it") and "🧾 Supplier quotes — which job?" above Unsorted bids@ mail
(Leads → 📨 Sub bids: the top 3, one click).
Usage: python3 tools/patch_SUPQUOTE.py [index.html]
"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
src = open(path, encoding='utf-8').read()
MARK = '/* __GC_PATCH_SUPQUOTE__ */'
if MARK in src:
    print('SUPQUOTE: already patched'); sys.exit(0)

def once(s, old, new, what):
    n = s.count(old)
    assert n == 1, ('SUPQUOTE anchor count != 1', what, n, old[:140])
    return s.replace(old, new)

ui = open(os.path.join(here, 'supquote_ui.js'), encoding='utf-8').read()
assert ui.startswith(MARK) and '</script>' not in ui

src = once(src, '<script id="gc-patch-barstill">', '<script id="gc-patch-supquote">\n' + ui.rstrip('\n') + '\n</script>\n<script id="gc-patch-barstill">', 'ui block')

open(path, 'w', encoding='utf-8').write(src)
print('SUPQUOTE: patched', path)
