#!/usr/bin/env python3
"""patch SCHEDPLUS — 📅 the owner's approved scheduling improvements (12/11), on top of patch SCHEDREAD's job schedule editor:
📋 templates (optional, default blank), ↔ drag to reschedule on the capacity calendar (preview + undo, locks kept), ⚠ sub double-booking
by crews, 🌧 weather day (cascade + "Weather day" delay), 🚗 drive time (≈ leave-by), 📱 the sub's own reminder-text choice shown.

  python3 tools/patch_SCHEDPLUS.py [index.html]

The page code is tools/schedplus_tail.js (see its header). This adds it as its own block, <script id="gc-patch-schedplus">, at the end
of index.html (after SCHEDREAD's block, which it uses). A re-run replaces the block's body with the current tools/schedplus_tail.js, or
prints "already patched" when it is the same.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
tail = open(os.path.join(HERE, 'schedplus_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in tail.lower(), 'no </script> inside the patch'
assert '__GC_PATCH_SCHEDPLUS__' in tail
open_tag = '<script id="gc-patch-schedplus">\n'
n = src.count(open_tag)
assert n in (0, 1), ('SCHEDPLUS script', n)
if n == 1:
    a = src.index(open_tag) + len(open_tag)
    b = src.index('\n</script>', a)
    if src[a:b] == tail:
        print('already patched')
        sys.exit(0)
    src = src[:a] + tail + src[b:]
else:
    for need in ('<script id="gc-patch-schedread">', '<script id="gc-patch-depth2">', 'W._gcSubTexts = {'):
        assert src.count(need) == 1, ('what this builds on', need, src.count(need))
    body = src.rstrip('\n')
    assert body.endswith('</script>'), 'index.html ends with a script block'
    src = body + '\n' + open_tag + tail + '\n</script>\n'
open(path, 'w', encoding='utf-8').write(src)
print('SCHEDPLUS ok')
