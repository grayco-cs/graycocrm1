#!/usr/bin/env python3
"""FIELDNEWJOB (24 Dec): GrayCo Field, "+ New project": "Create project" insists on the kind of work, but that box was folded away under
"More details (optional)". It stays in sight now, under Phone, with a * like the other boxes that are asked for. index.html + tools/datafull.js."""
import sys, pathlib
ROOT = pathlib.Path(sys.argv[1]).resolve().parent if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent
A = """  [nm, ad].forEach(function(x){ var l = x && x.closest('label');"""
A2 = """  [nm, ad, ov.querySelector('#gc-cc2-type')].forEach(function(x){ var l = x && x.closest('label');"""
B = """  ['#gc-cc2-type'].forEach(function(sel){   /* JOBCONTACT: Phone stays on top (phone or e-mail is required) */ var el = ov.querySelector(sel), l = el && el.closest('label'); if (l) x.insertBefore(l, x.children[1] || null); });
"""
C = """  ['#gc-cc2-phone', '#gc-cc2-type'].forEach(function(sel){ var el = ov.querySelector(sel), l = el && el.closest('label'); if (l) x.insertBefore(l, x.children[1] || null); });
"""   # the copy in tools/ never got JOBCONTACT's line
B2 = """  /* JOBCONTACT: Phone stays on top (phone or e-mail is required). FIELDNEWJOB: the kind of work too, "Create project" asks for it */
"""
for f in ('index.html', 'tools/datafull.js'):
    p = ROOT / f; t = p.read_text(encoding='utf-8')
    if B2 in t: print(f, 'already patched'); continue
    t = t.replace(C, B)
    if t.count(A) != 1 or t.count(B) != 1: sys.exit(f + ': place not found, nothing written')
    p.write_text(t.replace(A, A2).replace(B, B2), encoding='utf-8'); print(f, 'patched')
