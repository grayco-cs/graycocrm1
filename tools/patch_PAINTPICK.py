#!/usr/bin/env python3
"""PAINTPICK: paint calculator, "Paint material (search)": picking a paint (or adding a new one with +) fills in its $/gal again.
The field's own code had a misplaced quote and never ran; it now looks the paint up the way the flooring calculator does."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf-8', newline='').read()
if 'patch PAINTPICK' in s: print('already patched'); sys.exit(0)
a = "var opt=document.querySelector('#pt-ml-'+zid+' option[value=\\''+el.value+'\\']');"
b = "/* patch PAINTPICK */var dl=document.getElementById('pt-ml-'+zid);var opt=dl?Array.from(dl.options).find(function(o){return o.value===el.value;}):null;"
assert s.count(a) == 1, s.count(a)
s = s.replace(a, b)
open(p, 'w', encoding='utf-8', newline='').write(s); print('patched')
