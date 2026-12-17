#!/usr/bin/env python3
"""patch FIELDSIMPLESYNC: the <script id="gc-patch-fieldsimple"> block in index.html is the current one (later patches JOBLOC,
PORTFORM, PMFIELD2 and the message-author name edited it in place); tools/fieldsimple.js had fallen behind. This copies the
block word for word back into tools/fieldsimple.js (so tools/patch_FIELDSIMPLE*.py, which copy the file into the page, can
never put the old code back). Same check for tools/fieldsimple_net.js / gc-patch-fieldsimple-net. index.html is not changed.

  python3 tools/patch_FIELDSIMPLESYNC.py [index.html]      (a re-run prints "already patched")
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
t = open(path, encoding='utf-8').read()
ch = False
for bid, fn in (('gc-patch-fieldsimple', 'fieldsimple.js'), ('gc-patch-fieldsimple-net', 'fieldsimple_net.js')):
    tag = '<script id="' + bid + '">\n'
    assert t.count(tag) == 1, (bid, t.count(tag))
    i = t.index(tag) + len(tag); j = t.index('</script>', i)
    blk = t[i:j]
    fp = os.path.join(HERE, fn)
    if open(fp, encoding='utf-8').read() != blk:
        open(fp, 'w', encoding='utf-8').write(blk); ch = True; print(fn + ': synced from index.html')
print('patched' if ch else 'already patched')
