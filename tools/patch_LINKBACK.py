#!/usr/bin/env python3
"""patch LINKBACK (12/28, after LINKOPEN): a tap on a link that names a screen is not the Back button.
A new # in the address makes the browser tell the page about it in the same way as Back; the Back code then said "Press Back again to leave
GrayCo", closed a page, went one tab back, or left the CRM when a second link came within 3 seconds. Both Back listeners (the phone's, patch NAV,
and the computer's tab history) now ask LINKOPEN first: an address that names a screen is a link.
A second run says "already patched". Usage: python3 tools/patch_LINKBACK.py [folder or index.html]"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(path): path = os.path.join(path, 'index.html')
src = open(path, encoding='utf-8', newline='').read()
if '__GC_PATCH_LINKBACK__' in src: print('already patched'); sys.exit(0)
ASK = "if (!ev.state && window._gcLinkOpen && window._gcLinkOpen.want()) return;"
for a, b in [("W.addEventListener('popstate', function(ev){\n  if (leaving) {", "W.addEventListener('popstate', function(ev){\n  " + ASK + "   /* __GC_PATCH_LINKBACK__: a new link in the address, not Back */\n  if (leaving) {"),
             ('  window.addEventListener("popstate",function(){\n    if(window._gcNavOwnsBack', '  window.addEventListener("popstate",function(ev){\n    ' + ASK + '   /* LINKBACK */\n    if(window._gcNavOwnsBack')]:
    assert src.count(a) == 1, (a, src.count(a)); src = src.replace(a, b)
# the link to a lead goes on through the Leads page's own link: that second step is no Back either (index.html and the block in patch_LINKOPEN.py)
LEAD = "  if (w.v === 'lead') { W.location.hash"
WANT = "W._gcLinkOpen = { want: want, "
def step(t):
    assert t.count(LEAD) == 1 and t.count(WANT) == 1
    return t.replace(LEAD, "  if (w.v === 'lead') { HOP = Date.now(); W.location.hash").replace(WANT, "W._gcLinkOpen = { want: function(){ return want() || Date.now() - HOP < 300; }, ").replace("SEQ = 0, LAST = '';", "SEQ = 0, LAST = '', HOP = 0;")
src = step(src); open(path, 'w', encoding='utf-8', newline='').write(src)
own = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'patch_LINKOPEN.py'); t = open(own, encoding='utf-8').read()
if 'HOP = 0' not in t: open(own, 'w', encoding='utf-8').write(step(t))
print('patched')
