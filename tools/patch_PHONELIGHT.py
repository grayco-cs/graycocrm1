#!/usr/bin/env python3
"""patch PHONELIGHT (owner 12/23): a phone shows the finished 3D, it does not build. The ways into PlanBuilder, RoofScout, the 3D editor and the
takeoff / measuring tools are not shown on a phone (nothing is removed; the computer is as before); 🧊 View the 3D (look only: planbuilder/js/look.js)
where a model is built; an old way in shows "This is built on the computer" with a notes box; 📐 Notes for the plan on the job / lead page, and one
line with them at the top of PlanBuilder on the computer. Block gc-patch-phonelight = tools/phonelight.js. Also edited by hand, not by this script:
planbuilder/ (js/look.js + its hooks), netlify/functions/weekly-update.js (those notes stay out of the customer's weekly update).
Test: tools/tests/test_PHONELIGHT.mjs. Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
t = open(p, encoding='utf-8', errors='surrogateescape', newline='').read(); n = 0
R = [
 ('case"roofscout":return e.jsx("iframe",', 'case"roofscout":return window._gcPhoneLight&&window._gcPhoneLight.on()?e.jsx("div",{key:"gc-pl-rs","data-gc-keep":"1",ref:el=>{if(el&&!el.__pl){el.__pl=1;window._gcPhoneLight.card(el)}}}):e.jsx("iframe",'),
 ("""data-mws-pbx>Open in a new window ↗</a></div>';""", """data-mws-pbx>Open in a new window ↗</a></div>' + (pid && W._gcPhoneLight ? W._gcPhoneLight.headHtml(pid) : '');   /* patch PHONELIGHT */"""),
]
for a, b in R:
    if b in t: continue
    if t.count(a) != 1: sys.exit('PHONELIGHT: %d of: %s' % (t.count(a), a[:90]))
    t = t.replace(a, b); n += 1
def block(t, bid, mark, f):
    blk = '<script id="%s">\n' % bid + open(os.path.join(root, 'tools', f), encoding='utf-8').read() + '</script>\n'
    if blk in t: return t, 0
    if mark in t: i = t.index('<script id="%s">' % bid); return t[:i] + blk + t[t.index('</script>\n', i) + 10:], 1
    return t.rstrip('\n') + '\n' + blk, 1
t, k = block(t, 'gc-patch-phonelight', '__GC_PATCH_PHONELIGHT__', 'phonelight.js'); n += k
if n: open(p, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
print('PHONELIGHT: %d edits' % n if n else 'PHONELIGHT: already patched')
