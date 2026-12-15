#!/usr/bin/env python3
"""patch UPDOCS — the GrayCo Field 🏠 Home tile 🧾 Snap a receipt becomes 🧾 Receipt / 📄 Upload documents (owner 12/14, iPhone).

  python3 tools/patch_UPDOCS.py [index.html]

1. The page code is tools/updocs_tail.js, in its own <script id="gc-patch-updocs">, right BEFORE <script id="gc-patch-pmfield">
   (so window._gcUpDocs.tile() is there when the Home is first drawn; everything else it uses is looked up when tapped).
2. Patch PMFIELD's quick tiles: the 🧾 receipt tile asks window._gcUpDocs.tile() first (one wide tile: 🧾 Receipt — the same
   data-pmf-a="receipt" / W._gcFieldLogExpense as before — and 📄 Upload documents); a role that may not post documents, or a page
   without UPDOCS, keeps the plain 🧾 Snap a receipt tile.
Idempotent: a re-run with nothing new prints "already patched"; a changed block is replaced in place.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
orig = src
block = open(os.path.join(HERE, 'updocs_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in block.lower(), 'no </script> inside the patch'
assert '__GC_PATCH_UPDOCS__' in block

# 1. the block
TAG = '<script id="gc-patch-updocs">\n'
if TAG in src:
    a = src.index(TAG) + len(TAG)
    b = src.index('\n</script>', a)
    if src[a:b] != block:
        src = src[:a] + block + src[b:]
else:
    PM = '<script id="gc-patch-pmfield">\n'
    assert src.count(PM) == 1, ('PMFIELD script', src.count(PM))
    i = src.index(PM)
    src = src[:i] + TAG + block + '\n</script>\n' + src[i:]

# 2. PMFIELD's 🧾 tile
OLD = "    if (q[0] === 'clock') { try { l = RA() && RA().label ? RA().label('clock') || l : l; } catch (e) {} sm = com ? 'Optional — only if you want to log it' : 'Start / end my day'; }\n"
NEW = OLD + "    if (q[0] === 'receipt' && W._gcUpDocs && typeof W._gcUpDocs.tile === 'function') { var udT = ''; try { udT = W._gcUpDocs.tile(); } catch (e) {} if (udT) return udT; }   /* patch UPDOCS: 🧾 Receipt / 📄 Upload documents */\n"
if NEW not in src:
    assert src.count(OLD) == 1, ('PMFIELD clock line', src.count(OLD))
    src = src.replace(OLD, NEW)

if src == orig:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src)
print('UPDOCS ok')
