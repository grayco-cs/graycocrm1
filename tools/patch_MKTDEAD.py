#!/usr/bin/env python3
"""MKTDEAD: Marketing > Storm response and Print & brand kit: a button to a screen that is not on the person's tab list is not shown
(it only answered "not on your tab list"); the Storm page no longer talks about a roadmap. Run twice: "already patched"."""
import os
f = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html'); t = open(f, encoding='utf-8', newline='').read()
if 'patch MKTDEAD' in t: print('already patched'); raise SystemExit
def rep(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:80]); t = t.replace(a, b)
rep("ACT['go-rs'] = function(){", "function tabOn(v){ try { return typeof W._gcViewAllowed !== 'function' || !!W._gcViewAllowed(v); } catch (e) { return true; } }   /* patch MKTDEAD: no button to a screen this person cannot open */\nACT['go-rs'] = function(){")
rep("""<button class="gmt-btn o" data-a="go-rs">Open RoofScout map</button></div></div>';""", """' + (tabOn('roofscout') ? '<button class="gmt-btn o" data-a="go-rs">Open RoofScout map</button>' : '') + '</div></div>';""")
rep("""<button class="gmt-btn o" data-a="go-docs">Company Docs</button></div></div>';""", """' + (tabOn('docs') ? '<button class="gmt-btn o" data-a="go-docs">Company Docs</button>' : '') + '</div></div>';""")
rep("The automatic “storm → leads” alerts are next on the roadmap (#1). Until then: check the hail reports here after any storm.", "Nothing is sent by itself. Check the hail reports here after any storm.")
open(f, 'w', encoding='utf-8', newline='').write(t); print('patched')
