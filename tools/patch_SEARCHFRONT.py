#!/usr/bin/env python3
"""patch SEARCHFRONT (24 Dec, found by pressing every button as a PM on a phone): "Search Everything" did nothing when a search was still open under
another sheet: the open one was meant to come forward, but only got the cursor. Now it is put on top. index.html + its copies. Idempotent."""
import glob, os, sys
T = os.path.dirname(os.path.abspath(__file__)); A = "if (ov) { try { ins[ins.length - 1].focus(); } catch (e) {} return; }"
B = "if (ov) { try { D.body.appendChild(ov); /* patch SEARCHFRONT: on top of what covers it */ ins[ins.length - 1].focus(); } catch (e) {} return; }"
n = 0
for p in [os.path.join(os.path.dirname(T), 'index.html')] + sorted(glob.glob(os.path.join(T, '*.js'))):
    t = open(p, encoding='utf-8', newline='').read()
    if A in t and '_usInput' in t:
        if t.count(A) != 1: sys.exit('SEARCHFRONT: %d in %s' % (t.count(A), p))
        open(p, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); n += 1
    elif p.endswith('index.html') and B not in t: sys.exit('SEARCHFRONT: not found')
print('SEARCHFRONT patched (%d)' % n if n else 'SEARCHFRONT already patched')
