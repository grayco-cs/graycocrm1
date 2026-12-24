#!/usr/bin/env python3
"""patch INSASK: the claims pages ask on the page (window._gcOk / _gcSheet, patches OKSHEET and PMJAN), never with a browser pop-up. Idempotent."""
import os, sys
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html'); n = 0
t = open(P, encoding='utf-8', newline='').read()
def once(a, b):
    global t, n
    if b in t: return
    if t.count(a) != 1: sys.exit('INSASK: %d of %s' % (t.count(a), a[:90]))
    t = t.replace(a, b); n += 1
for q in ["'Remove this room?'", "'First e-mail to ' + fresh.join(', ') + ' — is the address right?'", "'Stop it — it will not be sent?'"]: once('!window.confirm(' + q + ')', '!window._gcOk(' + q + ')')
for q in ["'Undo the supplement step?'", "'Mark the supplement denied?'", "'Mark the depreciation denied?'", "'Reopen the depreciation step?'", "'Remove this saved scope?'"]: once('!c || !confirm(' + q + ')', '!c || !window._gcOk(' + q + ')')
once("""if (v === 'partial') { var x = W.prompt('Approved amount?', ''); if (x == null) return A.render(true); ap = num(x); } return suppStatus(c.id, t.getAttribute('data-id'), v, ap); };""",
     """var id = t.getAttribute('data-id'); if (v === 'partial') return W._gcSheet({ title: 'Approved amount?', text: 'What the insurance company approved on this supplement.', input: { value: '', placeholder: '0.00' }, choices: [{ label: 'Save', primary: true }] }).then(function(x){ if (x == null || !num(x)) return A.render(true); return suppStatus(c.id, id, v, num(x)); }); return suppStatus(c.id, id, v, ap); };   /* patch INSASK */""")
if n: open(P, 'w', encoding='utf-8', newline='').write(t)
print('INSASK patched (%d)' % n if n else 'INSASK already patched')
