#!/usr/bin/env python3
"""patch TOOLTOP: a window opened from a job tool's drawer (📢 Put on bid portal → the form) stood UNDER the drawer, half of it hidden.
While the drawer is open every new window stands in front of it. The block is tools/jobtoolsbtn.js, word for word; this copies it into index.html. Idempotent."""
import pathlib, re, sys
here = pathlib.Path(__file__).resolve().parent
p = here.parent / 'index.html'
s = p.read_text(encoding='utf-8'); js = (here / 'jobtoolsbtn.js').read_text(encoding='utf-8')
assert 'patch TOOLTOP' in js and '</script' not in js
m = re.search(r'<script id="gc-patch-jobtoolsbtn">\n(.*?)</script>', s, re.S); assert m, 'block'
if m.group(1) == js: print('already patched'); sys.exit(0)
p.write_text(s[:m.start(1)] + js + s[m.end(1):], encoding='utf-8'); print('patched')
