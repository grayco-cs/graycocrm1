#!/usr/bin/env python3
"""patch LEADLINK (owner 12/23, recording): a lead's link in a GrayCo text opens the lead directly on a phone. See tools/leadlink_early.js
(put in <head> right after patch FIELDBOOT's script). Server: netlify/functions/lead-mail.js ?peek=. A second run changes nothing."""
import os, re
HERE = os.path.dirname(os.path.abspath(__file__)); f = os.path.join(os.path.dirname(HERE), 'index.html')
t = o = open(f, encoding='utf-8').read(); js = open(os.path.join(HERE, 'leadlink_early.js'), encoding='utf-8').read(); TAG = '<script id="gc-patch-leadlink">'
assert '</script' not in js
new = TAG + '\n' + js + '</script>\n'
if TAG in t:
    a = t.index(TAG); b = t.index('</script>\n', a) + 10; t = t[:a] + new + t[b:]
else:
    a = t.index('<script id="gc-patch-fieldboot">') if '<script id="gc-patch-fieldboot">' in t else t.rindex('<script', 0, t.index('__GC_PATCH_FIELDBOOT__')); b = t.index('</script>\n', a) + 10; t = t[:b] + new + t[b:]
if t != o: open(f, 'w', encoding='utf-8').write(t); print('LEADLINK: patched')
else: print('LEADLINK: already patched')
