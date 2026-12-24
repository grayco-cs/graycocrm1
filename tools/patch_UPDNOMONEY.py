#!/usr/bin/env python3
"""UPDNOMONEY — "Updates & notes" shows no amounts to people who see no money.

A superintendent read "... signed the contract ... ($...)" in the job's updates on the phone. The words of every line (old lines
too) lose their amounts for superintendents, field supervisors, Assistant PMs and field people, by ROLE, with the page's own rule
(_gcNoCustMoney). PMs, office and admins read them as before. Three places:
  1. tools/jobupdates.js, word for word in <script id="gc-patch-jobupdates">  (updates window, bell notices, job Notes tab)
  2. the updates list on the old Job Info sheet
  3. the "Signed" card of bulk signing (tools/bulksign_tail.js, word for word)
Run from the repo root; a second run says "already patched".
"""
import os, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
def rd(f): return open(os.path.join(ROOT, f), encoding='utf-8').read()
s = s0 = rd('index.html')

OPEN = '<script id="gc-patch-jobupdates">'
if s.count(OPEN) != 1: sys.exit('jobupdates block: found %d times' % s.count(OPEN))
i = s.index(OPEN) + len(OPEN); j = s.index('</script>', i)
s = s[:i] + '\n' + rd('tools/jobupdates.js').strip('\n') + '\n' + s[j:]

def once(t, old, new, what):
    if new in t: return t
    if t.count(old) != 1: sys.exit('%s: found %d times' % (what, t.count(old)))
    return t.replace(old, new)

s = once(s, "'+(u.text||'').replace(/</g,'&lt;')+'",
         "'+(window._gcJobUpdates?window._gcJobUpdates.words(u.text):'').replace(/</g,'&lt;')+'", 'Job Info sheet')
CARD = " — in the system' + amt };"
CARDN = " — in the system' + (W._gcJobUpdates && !W._gcJobUpdates.noMoney() ? amt : '') };"
s = once(s, CARD, CARDN, 'signed card')
t0 = rd('tools/bulksign_tail.js'); t = once(t0, CARD, CARDN, 'signed card copy')

if s == s0 and t == t0: print('already patched'); sys.exit(0)
for f, a, b in (('index.html', s0, s), ('tools/bulksign_tail.js', t0, t)):
    if a != b: open(os.path.join(ROOT, f), 'w', encoding='utf-8').write(b)
print('patched')
