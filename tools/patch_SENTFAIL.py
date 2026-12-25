#!/usr/bin/env python3
"""patch SENTFAIL (index.html part): the change-order form asks "make the document?" with a box in the form, no browser yes/no box. The rest is in invsend.js
and netlify/functions (_lib/invsend.js, portal.js). A second run prints "already patched"."""
import os
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = open(p, encoding='utf-8', newline='').read()
i = t.index("      var doGen = confirm(\n") if "      var doGen = confirm(\n" in t else -1
E = [("""    '<div id="gc-co-err" style="color:#dc2626;font-size:11px;margin-bottom:8px;"></div>',""",
 """    '<label style="display:flex;align-items:center;gap:10px;min-height:44px;margin-bottom:6px;font-size:13px;font-weight:600;color:#334155;cursor:pointer;"><input type="checkbox" id="gc-co-mkdoc" style="width:20px;height:20px;flex:none;accent-color:#2563eb;">Also make the change order document to print or send</label>',   /* patch SENTFAIL */
    '<div id="gc-co-err" style="color:#dc2626;font-size:11px;margin-bottom:8px;"></div>',"""),
 ("""    var errEl  = document.getElementById('gc-co-err');

    if(!desc){""", """    var errEl  = document.getElementById('gc-co-err');
    var doGen  = !!(document.getElementById('gc-co-mkdoc')||{}).checked;   /* patch SENTFAIL */

    if(!desc){""")]
# an invoice card whose e-mail waits on the "same e-mail to many people" card says so
E += [("var waits = step === 'scheduled' ? (x.pauseHeld === true ?", "var waits = step === 'scheduled' ? (Array.isArray(x.massHeld) ? 'Not sent yet: it waits on the ✋ card “The same e-mail to … more people” (an admin or the office decides)' /* patch SENTFAIL */ : x.pauseHeld === true ?"),
 ("d.status === 'scheduled' ? (d.pauseHeld ? 'approved, not sent (messages to customers start January 4)' : 'approved (goes out at 7:00 AM)')", "d.status === 'scheduled' ? (d.waits ? 'not sent yet, it waits on the ✋ card' : d.pauseHeld ? 'approved, not sent (messages to customers start January 4)' : 'approved (goes out at 7:00 AM)')")]
if 'id="gc-co-mkdoc"' in t: print('index.html: already patched')
else:
    assert i > 0; z = t.index(");\n", i) + 3; t = t[:i] + t[z:]
    for a, b in E:
        assert t.count(a) == 1, (t.count(a), a[:80]); t = t.replace(a, b)
    open(p, 'w', encoding='utf-8', newline='').write(t); print('index.html: patched')
