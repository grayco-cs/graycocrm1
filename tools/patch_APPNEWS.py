#!/usr/bin/env python3
"""patch APPNEWS (owner 12/22): ⚙ Admin → 📣 News & offers — portal + app notifications only. Block: tools/appnews_block.js. Idempotent."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
OPEN, CLOSE = '<script id="gc-patch-appnews">', '</script><!-- /APPNEWS -->'
src = orig = open(path, encoding='utf-8').read()
block = OPEN + '\n' + open(os.path.join(HERE, 'appnews_block.js'), encoding='utf-8').read() + CLOSE
i = src.find(OPEN)
if i < 0: src = src.rstrip('\n') + '\n' + block + '\n'
else: j = src.index(CLOSE, i) + len(CLOSE); src = src[:i] + block + src[j:]
if src != orig: open(path, 'w', encoding='utf-8').write(src); print('APPNEWS: patched')
else: print('APPNEWS: already patched')
