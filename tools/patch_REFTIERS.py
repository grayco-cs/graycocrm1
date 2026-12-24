#!/usr/bin/env python3
# patch REFTIERS (owner 12/24): referral credit $100 / $400 / $1,000 (over $50,000). Usage: patch_REFTIERS.py index.html
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'; t = open(p, encoding='utf-8').read()
SW = [("var FN = '/.netlify/functions/referral', MIN = 100, MAX = 500, GMIN = 10;", "var FN = '/.netlify/functions/referral', MIN = 100, MAX = 1000, GMIN = 10;"),
      ("<b>$100–$500 of GrayCo credit<\\/b>", "<b>$100–$1,000 of GrayCo credit<\\/b>"),
      ("Stacking $100–$500 credit per referral", "Stacking $100–$1,000 credit per referral"),
      ("d: '$100–$500 of stacking credit per referral", "d: '$100–$1,000 of stacking credit per referral"),
      ("'–$' + MAX + ' of GrayCo credit.", "'–$' + MAX.toLocaleString('en-US') + ' of GrayCo credit."),
      ("(i < tiers.length - 1 ? 'Under $<input type=\"number\" min=\"0\" step=\"1000\"", "(i < tiers.length - 1 ? 'Up to $<input type=\"number\" min=\"0\" step=\"1000\"")]
if all(b in t for a, b in SW): print('REFTIERS: already patched'); sys.exit(0)
for a, b in SW:
    if b in t: continue
    if t.count(a) != 1: print('REFTIERS: anchor', t.count(a), a[:60]); sys.exit(1)
    t = t.replace(a, b)
open(p, 'w', encoding='utf-8').write(t); print('REFTIERS: patched')
