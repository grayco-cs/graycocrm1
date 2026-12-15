#!/usr/bin/env python3
"""patch MKTBUTTONS — 📣 Marketing → 🚀 One-tap marketing tools (owner, Dec 2026: "for our marketing manager").

  python3 tools/patch_MKTBUTTONS.py [index.html]

What this changes in index.html:
  1. the Marketing tab's AI writer (patch MKT, function ai) is shared on window._gcMktExt as .ai — the same call
     (claude-proxy, the staff sign-in, the same settings); no new key;
  2. adds the <script id="gc-patch-mktbuttons"> block (source: tools/mktbuttons_block.js) right after the MKT block:
     seven one-tap tools on the 📣 Marketing home for the Marketing role and admins / owners (by role, never by name),
     a result sheet with Copy / Save to Marketing notes (archive, never delete) / Save as draft for approval, and
     "Use this in the week plan" (draft posts). Nothing posts or sends by itself.
Every step is guarded by its own marker; a second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

def rep(old, new, mark):
    global src
    if mark in src:
        return
    assert src.count(old) == 1, (mark, src.count(old))
    src = src.replace(old, new)

# 1. the writer (patch MKT's ai(): claude-proxy, the staff sign-in, its own settings) shared on _gcMktExt — the line itself is unchanged
OLD_EXT = "DATA: DATA, loadData: loadData, redrawSoon: redrawSoon };   /* patch MKT2: the part-2 sections plug in here */"
NEW_EXT = "DATA: DATA, loadData: loadData, redrawSoon: redrawSoon, ai: ai /* patch MKTBUTTONS */ };   /* patch MKT2: the part-2 sections plug in here */"
rep(OLD_EXT, NEW_EXT, 'ai: ai /* patch MKTBUTTONS */')

# 2. the block
block = open(os.path.join(HERE, 'mktbuttons_block.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in block.lower()
TAG = '<script id="gc-patch-mktbuttons">\n' + block + '\n</script><!-- /MKTBUTTONS -->\n'
anchor = '</script><!-- /MKT -->\n'
rep(anchor, anchor + TAG, 'id="gc-patch-mktbuttons"')

if src == orig:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched')
