#!/usr/bin/env python3
# patch REFTIERS (owner 12/24): referral credit $100 / $250 / $400 / $1,000 (over $50,000). Usage: patch_REFTIERS.py index.html
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'; t = open(p, encoding='utf-8').read()
SW = [("var FN = '/.netlify/functions/referral', MIN = 100, MAX = 500, GMIN = 10;", "var FN = '/.netlify/functions/referral', MIN = 100, MAX = 1000, GMIN = 10;"),
      ("<b>$100–$500 of GrayCo credit<\\/b>", "<b>$100–$1,000 of GrayCo credit<\\/b>"),
      ("Stacking $100–$500 credit per referral", "Stacking $100–$1,000 credit per referral"),
      ("d: '$100–$500 of stacking credit per referral", "d: '$100–$1,000 of stacking credit per referral"),
      ("'–$' + MAX + ' of GrayCo credit.", "'–$' + MAX.toLocaleString('en-US') + ' of GrayCo credit."),
      ("(i < tiers.length - 1 ? 'Under $<input type=\"number\" min=\"0\" step=\"1000\"", "(i < tiers.length - 1 ? (i < tiers.length - 2 ? 'Under $' : 'Up to $') + '<input type=\"number\" min=\"0\" step=\"1000\"")]
SW.append(("tiers = arr(st.tiers).slice(0, 3); while (tiers.length < 3)", "tiers = arr(st.tiers).slice(0, 6); while (tiers.length < 3)"))
SW.append(("var tiers = [0, 1, 2].map(function(i){ return { upTo: i < 2 ? num(v('up' + i)) : 0, amount: num(v('amt' + i)) }; });", "var tiers = [].map.call(box.querySelectorAll('[data-ra^=\"amt\"]'), function(el, i, all){ return { upTo: i < all.length - 1 ? num(v('up' + i)) : 0, amount: num(el.value) }; });   /* patch REFTIERS: as many steps as are shown */"))
if all(b in t for a, b in SW): print('REFTIERS: already patched'); sys.exit(0)
for a, b in SW:
    if b in t: continue
    if t.count(a) != 1: print('REFTIERS: anchor', t.count(a), a[:60]); sys.exit(1)
    t = t.replace(a, b)
open(p, 'w', encoding='utf-8').write(t); print('REFTIERS: patched')
