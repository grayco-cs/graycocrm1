#!/usr/bin/env python3
"""patch PBSIMPLE (owner 12/24): "this pan builder and everything isn't too complicated make sure it doesn't have too many buttons I won't use put them
in more and have important ones and easy navigation in these it feels like I have a couple different options how we want to send the rendering".
The CRM side: block gc-patch-pbsimple = tools/pbsimple_crm.js (Back from PlanBuilder to its job or lead); the line over PlanBuilder keeps its name and
one "More". Run after tools/patch_PORTAL3D.py (its block carries the Send step's helpers). Edited by hand, not by this script: planbuilder/index.html,
planbuilder/css/frame.css, planbuilder/js/pbframe.js (main buttons, More, Back, Play), planbuilder/js/pbsend.js (the one Send step), and the lines
marked PBSIMPLE in app.js, pbeasy.js, ebsync.js, designpage-ui.js, designpage-core.js. Test: tools/tests/test_PBSIMPLE.mjs. Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
t = open(p, encoding='utf-8', errors='surrogateescape', newline='').read(); n = 0
R = [
 ("""<b>📐 PlanBuilder</b><span class="mws-sub">Floor plans, 3D and a priced estimate from the drawing — the same sign-in as the CRM.</span><span class="mws-sp"></span>' + (pid && W._gcP3D""",
  """<b>📐 PlanBuilder</b><span class="mws-sp"></span><details class="mws-pbmore"><summary class="mws-btn">More</summary><div>' + (pid && W._gcP3D"""),
 ("""data-mws-pbx>Open in a new window ↗</a></div>' + (pid && W._gcPhoneLight""",
  """data-mws-pbx>Open in a new window ↗</a></div></details></div>' + (pid && W._gcPhoneLight"""),
 ("""flex-wrap:wrap;font:14px Inter,Arial,sans-serif;color:var(--mws-ink)}.mws-pb iframe{""",
  """flex-wrap:wrap;font:14px Inter,Arial,sans-serif;color:var(--mws-ink)}.mws-pbmore{position:relative}.mws-pbmore>summary{list-style:none;cursor:pointer;min-height:36px;display:inline-flex;align-items:center}.mws-pbmore>summary::-webkit-details-marker{display:none}.mws-pbmore>div{position:absolute;right:0;top:calc(100% + 6px);z-index:30;display:grid;gap:6px;min-width:250px;max-width:calc(100vw - 24px);padding:10px;border:1px solid #d6d0c2;border-radius:12px;background:#fff;box-shadow:0 14px 34px rgba(0,0,0,.18)}.mws-pbmore>div>*{width:100%;min-height:44px;justify-content:flex-start;text-align:left}.mws-pb iframe{"""),
]
for a, b in R:
    if b in t: continue
    if t.count(a) != 1: sys.exit('PBSIMPLE: %d of: %s' % (t.count(a), a[:90]))
    t = t.replace(a, b); n += 1
blk = '<script id="gc-patch-pbsimple">\n' + open(os.path.join(root, 'tools', 'pbsimple_crm.js'), encoding='utf-8').read() + '</script>\n'
if blk not in t:
    if '<script id="gc-patch-pbsimple">' in t:
        i = t.index('<script id="gc-patch-pbsimple">'); t = t[:i] + blk + t[t.index('</script>\n', i) + 10:]
    else: t = t.rstrip('\n') + '\n' + blk
    n += 1
if n: open(p, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
print('PBSIMPLE: %d edits' % n if n else 'PBSIMPLE: already patched')
