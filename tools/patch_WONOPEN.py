#!/usr/bin/env python3
"""patch WONOPEN: on a Won lead the "Estimate & job" part (with Convert to job) stands in view under the contact info; on every other lead
it stays in its closed section. Changes index.html and its word-for-word copy tools/leadpage_block.js. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); n = 0
PAIRS = [
 ("function group(x){\n", "function group(x){\n  if (wonJob(x)) return '';\n"),
 ("function nav(d, st){\n", "/* patch WONOPEN: won → its next step (Convert to job) is in view */\nfunction wonJob(x){ var b = x.querySelector && x.querySelector('[data-d=\"convert\"]'), l = b && lead(), on = !!(l && /^won/i.test(s(l.stage || l.status))); if (on !== (x.getAttribute('data-lpw') === '1')) { if (on) x.setAttribute('data-lpw', '1'); else x.removeAttribute('data-lpw'); } return on; }\nfunction nav(d, st){\n"),
 (" + G.map(function(g, n){ return '#gcl-drawer[data-lp]>[data-lpg='", " + '#gcl-drawer[data-lp]>[data-lpw]{order:6}' + G.map(function(g, n){ return '#gcl-drawer[data-lp]>[data-lpg='"),
]
for f in ('index.html', 'tools/leadpage_block.js'):
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read()
    for a, b in PAIRS:
        if b in t: continue
        if t.count(a) != 1: sys.exit('WONOPEN: %d spots in %s for %s' % (t.count(a), f, a[:40]))
        t = t.replace(a, b); n += 1
    open(p, 'w', encoding='utf-8', newline='').write(t)
print('WONOPEN patched (%d)' % n if n else 'WONOPEN already patched')
