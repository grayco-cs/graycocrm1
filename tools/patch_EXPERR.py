#!/usr/bin/env python3
"""patch EXPERR: ＋ Add expense: the red "Type the store" / "Type the total" line goes away as soon as the person types. Changes tools/phonefile.js
and its copy in index.html. Idempotent."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = "  var q = function(id){ return D.getElementById(id); }, err = SH && SH.ov.querySelector('[data-pf-err]');\n  var vendor = s(q('gc-pf-vendor').value)"
B = "  var q = function(id){ return D.getElementById(id); }, err = SH && SH.ov.querySelector('[data-pf-err]');\n  if (err && !err.__pfc) { err.__pfc = 1; SH.ov.addEventListener('input', function(){ err.style.display = 'none'; }); }   /* patch EXPERR */\n  var vendor = s(q('gc-pf-vendor').value)"
n = 0
for f in ('tools/phonefile.js', 'index.html'):
    p = os.path.join(ROOT, f); t = open(p, encoding='utf-8', newline='').read()
    if B in t: continue
    if t.count(A) != 1: sys.exit('EXPERR: anchor in %s found %d times' % (f, t.count(A)))
    open(p + '.new', 'w', encoding='utf-8', newline='').write(t.replace(A, B)); os.replace(p + '.new', p); n += 1
print('EXPERR:', 'patched %d files' % n if n else 'already patched')
