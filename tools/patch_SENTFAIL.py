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
# what a person typed in this form was white on white, "Cancel" light grey on white
E += [("border:1px solid #e2e8f0;color:#fff;border-radius:6px;padding:8px 10px;font-size:12px;font-family:inherit;outline:none;width:100%;box-sizing:border-box;}.gc-co-inp:focus", "border:1px solid #e2e8f0;color:#111827;border-radius:6px;padding:8px 10px;font-size:12px;font-family:inherit;outline:none;width:100%;box-sizing:border-box;}.gc-co-inp:focus"),
 (".gc-co-btn-s{background:#ffffff;color:#ccc;", ".gc-co-btn-s{background:#ffffff;color:#334155;")]
if 'id="gc-co-mkdoc"' in t: print('index.html: already patched')
else:
    assert i > 0; z = t.index(");\n", i) + 3; t = t[:i] + t[z:]
    for a, b in E:
        assert t.count(a) == 1, (t.count(a), a[:80]); t = t.replace(a, b)
    open(p, 'w', encoding='utf-8', newline='').write(t); print('index.html: patched')
