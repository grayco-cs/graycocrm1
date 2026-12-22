#!/usr/bin/env python3
"""patch KEEPDEL: what a person deletes is kept whole in the cloud and an admin can put it back (tools/keepdel.js, word for word). Run twice = already patched
(a changed tools/keepdel.js is put in again)."""
import os, re
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); P = os.path.join(R, 'index.html')
js = open(os.path.join(R, 'tools/keepdel.js'), encoding='utf-8').read(); B = '<script id="gc-patch-keepdel">\n' + js + '</script>\n'
t = open(P, encoding='utf-8', newline='').read(); t0 = t
m = re.search(r'<script id="gc-patch-keepdel">\n.*?</script>\n', t, re.S)
if m: t = t[:m.start()] + B + t[m.end():]
else:
    t = t + ('' if t.endswith('\n') else '\n') + B   # the file ends with the last patch's script
a = "    row('Recover deleted jobs', 'Scan the backups"
if '_gcOpenKeptDeletes\')' not in t.replace(B, ''):
    assert t.count(a) == 1; t = t.replace(a, "    row('Deleted records', 'What anyone deleted (documents, customers, estimates, invoices, expenses …), kept whole, with Put back.', 'Admin → Data', F('_gcOpenKeptDeletes')),\n" + a)
if t == t0: print('KEEPDEL already patched')
else: open(P, 'w', encoding='utf-8', newline='').write(t); print('KEEPDEL patched')
