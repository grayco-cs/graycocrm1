#!/usr/bin/env python3
"""patch SIGNEDREPPHONE: on a phone the "✍ This is the signed copy" box on the "✍ Signed copies?" card was invisible — the
page's phone styles give every input `appearance:none` (and a 46 px height), so the checkbox drew nothing. The card's own style
now puts the real checkbox back (as the other phone sheets do). Edits <script id="gc-patch-signedrep"> in index.html and its
word-for-word copy tools/signedrep_block.js.

  python3 tools/patch_SIGNEDREPPHONE.py [index.html]      (a re-run prints "already patched")
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
is_repo = os.path.abspath(path) == os.path.abspath(os.path.join(HERE, '..', 'index.html'))
OLD = "#gcsr-up input[type=checkbox]{width:20px;height:20px}"
NEW = ("#gcsr-up input[type=checkbox]{width:20px;height:20px;min-width:20px;min-height:0;flex:0 0 20px;margin:0;padding:0;"
       "-webkit-appearance:checkbox;appearance:auto;accent-color:#15803d}")   # patch SIGNEDREPPHONE
files = [path] + ([os.path.join(HERE, 'signedrep_block.js')] if is_repo else [])
ch = False
for fp in files:
    t = open(fp, encoding='utf-8').read()
    if NEW in t:
        continue
    assert t.count(OLD) == 1, (fp, t.count(OLD))
    open(fp, 'w', encoding='utf-8').write(t.replace(OLD, NEW)); ch = True; print(os.path.basename(fp) + ': patched')
print('patched' if ch else 'already patched')
