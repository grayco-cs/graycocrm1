#!/usr/bin/env python3
"""patch SCHEDSYNC — one schedule: the CRM schedule is what both portals read; sub / customer change requests go to the PM;
schedule PDFs go onto the schedule (owner 12/03).

  python3 tools/patch_SCHEDSYNC.py [index.html]

The page code is tools/schedsync_block.html (<script id="gc-patch-schedsync">), put in before the PORTALED script. The
📄 Post job files done path (PORTALDOCS2 + DOCFILL) gets ONE anchored line that hands a schedule paper's read to
window._gcSchedFromDoc (the document intake's hook; doc.schedRead keeps it once). Each anchor must occur exactly once;
a re-run prints "already patched". The same line goes into tools/portaldocs2_block.html (the PORTALDOCS2 source).
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
block = open(os.path.join(HERE, 'schedsync_block.html'), encoding='utf-8').read().rstrip('\n')
assert block.startswith('<script id="gc-patch-schedsync">') and block.count('</script>') == 1

HOOK_A = "      var fillP = null; try { if (W._gcDocFill && p) fillP = W._gcDocFill.run({ card: card, it: it, m: m, read: read, p: p, rec: rec, docs: all }); } catch (e) {}   /* patch DOCFILL: the paper's values → the job */"
HOOK_B = HOOK_A + "\n      try { if (W._gcSchedFromDoc && p && read && read.schedule) W._gcSchedFromDoc(String(p.id), Object.assign({}, rec, { name: rec.name || it.name, ref: rec.ref || it.ref }), read, { fromSub: m && m.from === 'sub' }); } catch (e) {}   /* patch SCHEDSYNC: a schedule paper → the job's schedule (once: doc.schedRead) */"

def rep(t, a, b, what):
    n = t.count(a)
    assert n == 1, (what, n)
    return t.replace(a, b)

if 'id="gc-patch-schedsync"' in src:   # a re-run: the block is brought up to date (the hook is already in)
    assert src.count('<script id="gc-patch-schedsync">') == 1 and src.count(HOOK_B) == 1
    a = src.index('<script id="gc-patch-schedsync">'); b = src.index('</script>', a) + len('</script>')
    if src[a:b] == block:
        print('already patched')
        sys.exit(0)
    src = src[:a] + block + src[b:]
else:
    src = rep(src, '<script id="gc-patch-portaled">', block + '\n<script id="gc-patch-portaled">', 'PORTALED script')
    src = rep(src, HOOK_A, HOOK_B, 'the 📄 Post job files done path')
open(path, 'w', encoding='utf-8').write(src)

bp = os.path.join(HERE, 'portaldocs2_block.html')
if os.path.exists(bp):
    b = open(bp, encoding='utf-8').read()
    if 'patch SCHEDSYNC' not in b:
        b = rep(b, HOOK_A, HOOK_B, 'portaldocs2_block')
        open(bp, 'w', encoding='utf-8').write(b)
print('SCHEDSYNC ok')
