#!/usr/bin/env python3
"""patch PREBIDGO — pre-bid invites: only one owner needs to go (owner 12/11: "for invites for pre bids for admin, only one needs to go,
if they click going then it shows for other admin they are going or not").

  python3 tools/patch_PREBIDGO.py [index.html]

Needs patch PREBIDSCHED (the derived pre-bid rows on the Schedule) and patch PREBID (the lead's pre-bid banner).
The page code is tools/prebidgo_tail.js, added as <script id="gc-patch-prebidgo"> right after the PREBIDSCHED script; it wraps
window._gcPrebidSched (ver / mix / cell) and adds a line under the lead's #gcpb-lead banner. The Schedule row (the minified Su component)
gets two small hooks: data-gc-pbg (how the row reads for this viewer) and a dimmed row when another owner has it covered.
Every step is guarded by its own marker; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
orig = src
tail = open(os.path.join(HERE, 'prebidgo_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in tail.lower(), 'no </script> inside the patch'
assert 'patch PREBIDGO' in tail
M = '/*PREBIDGO*/'

def rep(old, new, mark):
    global src
    if mark in src:
        return
    assert src.count(old) == 1, (mark, src.count(old))
    src = src.replace(old, new)

# 1. the Schedule row: how it reads for this viewer + dimmed when another owner has it covered
rep('"data-gc-pbs-row":F._gcDerived?F.id:void 0,',
    '"data-gc-pbs-row":F._gcDerived?F.id:void 0,' + M + '"data-gc-pbg":F._gcDerived&&F._gcGoView||void 0,', '"data-gc-pbg":F._gcDerived')
rep('cursor:F._gcDerived?"pointer":void 0,opacity:_cp?.65:1}',
    'cursor:F._gcDerived?"pointer":void 0,' + M + 'opacity:F._gcDerived&&F._gcDim?.72:(_cp?.65:1)}', 'opacity:F._gcDerived&&F._gcDim')

# 2. the page code, after the PREBIDSCHED script
TAG = '<script id="gc-patch-prebidgo">\n'
if TAG in src:
    a = src.index(TAG) + len(TAG); b = src.index('\n</script>', a)
    if src[a:b] != tail:
        src = src[:a] + tail + src[b:]
else:
    pre = '<script id="gc-patch-prebidsched">\n'
    assert src.count(pre) == 1, ('PREBIDSCHED script', src.count(pre))
    a = src.index(pre); b = src.index('\n</script>', a) + len('\n</script>')
    src = src[:b] + '\n' + TAG + tail + '\n</script>' + src[b:]

if src == orig:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src)
print('PREBIDGO ok')
