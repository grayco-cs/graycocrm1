#!/usr/bin/env python3
"""patch_SEARCHTOP.py [index.html] — __GC_PATCH_SEARCHTOP__ — phone: a page with a head (the search box) and its own scrolling list under it drew the head
half a screen tall, so the search results began in the middle of the phone, behind the keyboard. The head is as tall as what is in it now.
Test: tools/tests/test_SEARCH20.mjs (phone). A second run prints "already patched"."""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
if os.path.isdir(path): path = os.path.join(path, 'index.html')
s = open(path, encoding='utf-8', newline='').read()
if '__GC_PATCH_SEARCHTOP__' in s: print('already patched'); sys.exit(0)
A = "    'html.gc-pu-app .gc-pu-page > .gc-pu-card{isolation:isolate}' +\n"
assert s.count(A) == 1, s.count(A)
s = s.replace(A, A + "    'html.gc-pu-app .gc-pu-page > .gc-pu-card:has(~ div[style*=\"flex: 1 1 0%\"]){flex:0 0 auto}' +   /* __GC_PATCH_SEARCHTOP__: a head above its own scrolling list is not stretched */\n")
open(path, 'w', encoding='utf-8', newline='').write(s); print('patched')
