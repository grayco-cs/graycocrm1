#!/usr/bin/env python3
"""patch EXTPAINT (owner 12/15: "should have exterior paint as option here too"). Idempotent.
  trades-core.js       'Exterior paint' (ext-paint) in the Exterior group; one family with Paint for matching (a Paint job still finds
                       exterior painters and the other way round); "exterior paint(ing)" typed before now means Exterior paint
  subportal/index.html loads /trades-core.js again AFTER the app (deferred), so the bid site shows the new list without rebuilding the
                       bid app (the app's own copy is the older list until the next build; it reads window._gcTrades each time)
  netlify.toml         bids.grayco-cs.com/trades-core.js → the site root file (the catch-all would answer with the page)"""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def edit(rel, pairs):
    p = os.path.join(ROOT, rel); src = open(p, encoding='utf-8').read(); out = src
    for a, b, mark in pairs:
        if mark in out: continue
        assert out.count(a) == 1, 'EXTPAINT anchor %r in %s: %d' % (a[:50], rel, out.count(a))
        out = out.replace(a, b, 1)
    if out != src: open(p, 'w', encoding='utf-8').write(out); return 1
    return 0
n = 0
n += edit('trades-core.js', [
  ("['eifs', 'EIFS & stucco', 'EIFS y estuco'] ] },   /* patch ESTFIX5 */",
   "['eifs', 'EIFS & stucco', 'EIFS y estuco'],\n    ['ext-paint', 'Exterior paint', 'Pintura exterior'] ] },   /* patch ESTFIX5 · patch EXTPAINT */", "'ext-paint', 'Exterior paint'"),
  ("'interior paint': 'paint', 'exterior paint': 'paint',",
   "'interior paint': 'paint', 'exterior paint': 'ext-paint', 'exterior painting': 'ext-paint', 'exterior painter': 'ext-paint', 'exterior painters': 'ext-paint', 'pintura exterior': 'ext-paint',", "'exterior paint': 'ext-paint'"),
  ("const FAMILY = { 'plumbing-new': 'plumbing' };",
   "const FAMILY = { 'plumbing-new': 'plumbing', 'ext-paint': 'paint' };   /* patch EXTPAINT: Exterior paint matches Paint */", "'ext-paint': 'paint'"),
])
n += edit('subportal/index.html', [
  ('    <script src="/gc-hp.js" defer></script>',
   '    <script src="/trades-core.js" defer></script><!-- patch EXTPAINT: the newest master trade list, after the app (module scripts run in order with deferred ones) -->\n  <script src="/gc-hp.js" defer></script>', 'patch EXTPAINT'),
])
n += edit('netlify.toml', [
  ('# patch BIDNOTICE: the 📣 notice-to-bidders page script, served from the site root on the bid site too\n',
   '# patch EXTPAINT: the master trade list on the bid site too (loaded after the app)\n[[redirects]]\n  from = "https://bids.grayco-cs.com/trades-core.js"\n  to = "/trades-core.js"\n  status = 200\n  force = true\n\n# patch BIDNOTICE: the 📣 notice-to-bidders page script, served from the site root on the bid site too\n', 'patch EXTPAINT'),
])
print('patched %d file(s)' % n if n else 'already patched')
