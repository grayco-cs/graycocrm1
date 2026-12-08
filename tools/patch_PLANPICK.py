#!/usr/bin/env python3
"""patch PLANPICK (owner 12/8): 📐 Plans on the lead and the bid job + ⚙ Admin settings → 📐 Plan rooms (tools/planpick_block.html).
Idempotent; the anchor must occur exactly once.  Usage: python3 tools/patch_PLANPICK.py [index.html]"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
src = open(path, encoding='utf-8').read()
MARK = '<script id="gc-patch-planpick">'
block = open(os.path.join(here, 'planpick_block.html'), encoding='utf-8').read().rstrip('\n')
assert block.count(MARK) == 1, 'the block must carry its marker once'
if MARK in src:
    assert src.count(MARK) == 1, ('marker count != 1', src.count(MARK))
    print('already patched'); sys.exit(0)
ANCHOR = "try { console.log('[GC] patch PLANROOM: 📐 Plan room details on the lead and the bid job — _gcPlanRoom.state()'); } catch (e) {}\n})(window);\n</script>"
assert src.count(ANCHOR) == 1, ('anchor count != 1', src.count(ANCHOR))
i = src.index(ANCHOR) + len(ANCHOR)
src = src[:i] + '\n' + block + src[i:]
assert src.count(MARK) == 1
open(path, 'w', encoding='utf-8').write(src)
print('patched: 📐 Plans (PLANPICK)')
