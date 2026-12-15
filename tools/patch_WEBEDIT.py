#!/usr/bin/env python3
"""patch WEBEDIT — 📣 Marketing → 🌐 Website (owner 2026-12-15: "a spot in my CRM where I can edit my website pages and push live").

  python3 tools/patch_WEBEDIT.py [index.html]

Adds the <script id="gc-patch-webedit"> block (source: tools/webedit_block.js) right after the MKTBUTTONS block: a
"🌐 Website pages" card on the 📣 Marketing home for admins and the Marketing Manager (by role), and its sheet (pages,
edit, Save draft, Preview, Push live / Ask an admin to push, Undo). Server: netlify/functions/site-edit.js.
A second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
block = open(os.path.join(HERE, 'webedit_block.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in block.lower()
TAG = '<script id="gc-patch-webedit">\n' + block + '\n</script><!-- /WEBEDIT -->\n'
# the Marketing Manager's screen may call only listed server functions (MM_FNS): add the website editor
MMF_OLD = "bootwatch: 1 };   /* patch BOOTWATCH */"
MMF_NEW = "bootwatch: 1, 'site-edit': 1 };   /* patch BOOTWATCH; patch WEBEDIT: + site-edit */"
mmf_changed = False
if MMF_NEW not in src:
    assert src.count(MMF_OLD) == 1, src.count(MMF_OLD)
    src = src.replace(MMF_OLD, MMF_NEW); mmf_changed = True
if 'id="gc-patch-webedit"' in src:
    a = src.index('<script id="gc-patch-webedit">'); b = src.index('</script><!-- /WEBEDIT -->\n', a) + len('</script><!-- /WEBEDIT -->\n')
    if src[a:b] == TAG and not mmf_changed:
        print('already patched'); sys.exit(0)
    src = src[:a] + TAG + src[b:]   # the block changed: refresh it from tools/webedit_block.js
else:
    anchor = '</script><!-- /MKTBUTTONS -->\n'
    assert src.count(anchor) == 1, src.count(anchor)
    src = src.replace(anchor, anchor + TAG)
open(path, 'w', encoding='utf-8').write(src)
print('patched')
