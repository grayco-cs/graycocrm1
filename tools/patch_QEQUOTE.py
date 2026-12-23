#!/usr/bin/env python3
"""QEQUOTE (owner 12/23): a sub's / supplier's quote PDF on an estimate line: its written total goes on that line.
Puts tools/quickest_tail.js and tools/estany.js into index.html word for word. Server: netlify/functions/estimate-read.js { what: 'quote' }.
Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
rd = lambda f: open(f, encoding='utf-8', newline='').read()
t = rd(p); n = 0
for head, f in (('<script id="gc-patch-quickest">', 'quickest_tail.js'), ('<script id="gc-patch-estany">', 'estany.js')):
    b = rd(os.path.join(here, f)).strip(); i = t.find(head); e = t.find('</script>', i)
    if i < 0: sys.exit('QEQUOTE: %s not found' % head)
    i += len(head)
    if t[i:e].strip() != b: t = t[:i] + '\n' + b + '\n' + t[e:]; n += 1
if n: open(p, 'w', encoding='utf-8', newline='').write(t)
print('QEQUOTE: %d block(s) updated' % n if n else 'QEQUOTE: already patched')
