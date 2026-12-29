#!/usr/bin/env python3
# patch PHOTOTERMS (owner 12/28): the customer portal terms say how photos of the work are used. index.html, portal-terms.html and the source of the papers.
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OLD = 'GrayCo will not post your photos publicly without your permission.'
NEW = "GrayCo may use photos of the work in our marketing. We never show your name or address. Tell us if you'd rather we didn't."
done = 0
for f in ('index.html', 'portal-terms.html', 'tools/legal2/portal.py'):
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read(); o = t
    if OLD in t:
        assert t.count(OLD) == 1, (f, t.count(OLD)); t = t.replace(OLD, NEW)
    assert t.count(NEW) == 1, (f, 'sentence not found')
    if f == 'portal-terms.html': t = t.replace('Last updated October 26, 2026', 'Last updated December 28, 2026')
    if t != o: open(p, 'w', encoding='utf-8', newline='').write(t); done += 1
print('PHOTOTERMS: patched ' + str(done) + ' files' if done else 'PHOTOTERMS: already patched')
