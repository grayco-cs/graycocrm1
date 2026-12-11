#!/usr/bin/env python3
"""patch COFILES — 🏢 Company files (not a job) on 📄 Post job files; 🔎 Auto files résumés / company papers there, never on a job (owner 12/11).

  python3 tools/patch_COFILES.py [index.html]

The page code is tools/cofiles_block.js with the shared reader netlify/functions/_lib/cofiles.js inlined at /*__COFILES_GUESS__*/.
It lives in its own <script id="gc-patch-cofiles">, right after <script id="gc-patch-docunify"> (it wraps window._gcDocUnify).
Idempotent: a re-run with nothing new prints "already patched"; a changed block is replaced in place.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
block = open(os.path.join(HERE, 'cofiles_block.js'), encoding='utf-8').read().rstrip('\n')
guess = open(os.path.join(HERE, '..', 'netlify', 'functions', '_lib', 'cofiles.js'), encoding='utf-8').read().rstrip('\n')
assert block.count('/*__COFILES_GUESS__*/') == 1
block = block.replace('/*__COFILES_GUESS__*/', guess)
assert '</script' not in block.lower(), 'no </script> inside the patch'
assert 'patch COFILES' in block
TAG = '<script id="gc-patch-cofiles">\n'
if TAG in src:
    a = src.index(TAG) + len(TAG)
    b = src.index('\n</script>', a)
    if src[a:b] == block:
        print('already patched'); sys.exit(0)
    src = src[:a] + block + src[b:]
    open(path, 'w', encoding='utf-8').write(src)
    print('COFILES updated'); sys.exit(0)
DU = '<script id="gc-patch-docunify">\n'
assert src.count(DU) == 1, ('DOCUNIFY script', src.count(DU))
end = src.index('\n</script>', src.index(DU)) + len('\n</script>')
src = src[:end] + '\n' + TAG + block + '\n</script>' + src[end:]
open(path, 'w', encoding='utf-8').write(src)
print('COFILES ok')
