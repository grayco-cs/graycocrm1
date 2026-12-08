#!/usr/bin/env python3
"""patch PPLOGIN (owner 12/8): plan-room logins entered in the CRM — ⚙ Admin settings / Leads → 📐 Plan rooms, ＋ Add this plan room on a
lead (tools/pplogin_block.html), right after the PLANPICK block.  Idempotent; the anchor must occur exactly once.
Usage: python3 tools/patch_PPLOGIN.py [index.html]"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
src = open(path, encoding='utf-8').read()
MARK = '<script id="gc-patch-pplogin">'
block = open(os.path.join(here, 'pplogin_block.html'), encoding='utf-8').read().rstrip('\n')
assert block.count(MARK) == 1, 'the block must carry its marker once'
assert block.startswith(MARK) and block.endswith('</script>') and block.count('</script>') == 1
if MARK in src:
    assert src.count(MARK) == 1, ('marker count != 1', src.count(MARK))
    a = src.index(MARK); b = src.index('</script>', a) + len('</script>')
    if src[a:b] == block: print('already patched'); sys.exit(0)
    open(path, 'w', encoding='utf-8').write(src[:a] + block + src[b:])
    print('updated: the PPLOGIN block'); sys.exit(0)
ANCHOR = "try { console.log('[GC] patch PLANPICK: 📐 Plans on the lead and the bid job, ⚙ Admin settings → 📐 Plan rooms — _gcPlanPick.state()'); } catch (e) {}\n})(window);\n</script>"
assert src.count(ANCHOR) == 1, ('anchor count != 1', src.count(ANCHOR))
i = src.index(ANCHOR) + len(ANCHOR)
src = src[:i] + '\n' + block + src[i:]
assert src.count(MARK) == 1
open(path, 'w', encoding='utf-8').write(src)
print('patched: 📐 plan-room logins in the CRM (PPLOGIN)')
