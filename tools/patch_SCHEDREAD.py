#!/usr/bin/env python3
"""patch SCHEDREAD — 📅 read the schedule in the job's files and put it on the Schedule as 📋 Tentative (owner 12/11: "i posted
tentative schedules or schedules in those zip files documents and posted to the job, it should read the schedule and transfer it to
schedules" + "when a schedule is superseded … remove ALL the old version's dates" + "read schedules from any format").

  python3 tools/patch_SCHEDREAD.py [index.html]

The page code is tools/schedread_tail.js (see its header). This adds it as its own block, <script id="gc-patch-schedread">, at the
end of index.html (its own block, so the parallel Schedule-page / import-dialog work merges cleanly). A re-run replaces the block's
body with the current tools/schedread_tail.js, or prints "already patched" when it is the same.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
tail = open(os.path.join(HERE, 'schedread_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in tail.lower(), 'no </script> inside the patch'
assert '__GC_PATCH_SCHEDREAD__' in tail
open_tag = '<script id="gc-patch-schedread">\n'
n = src.count(open_tag)
assert n in (0, 1), ('SCHEDREAD script', n)
if n == 1:
    a = src.index(open_tag) + len(open_tag)
    b = src.index('\n</script>', a)
    if src[a:b] == tail:
        print('already patched')
        sys.exit(0)
    src = src[:a] + tail + src[b:]
else:
    for need in ('<script id="gc-patch-zipimp">', 'window._gcPdfText = async function', 'window._gcDocxText = async function'):
        assert src.count(need) == 1, ('the readers this uses', need, src.count(need))
    body = src.rstrip('\n')
    assert body.endswith('</script>'), 'index.html ends with a script block'
    src = body + '\n' + open_tag + tail + '\n</script>\n'
open(path, 'w', encoding='utf-8').write(src)
print('SCHEDREAD ok')
