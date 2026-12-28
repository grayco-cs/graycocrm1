#!/usr/bin/env python3
"""patch LEADDRAFT (12/28): a PM saved an estimate for a lead on the phone, went Home, and "Estimates to build → 📐 Estimate" on the same lead opened an EMPTY estimate: his work
looked lost and a second estimate got made. On a job the form already comes back with the unsent draft; now a lead does the same. tools/quickest_tail.js is updated word for
word. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
A1 = """function draftOf(pid){
  pid = s(pid); if (!pid) return null;
  return ests().filter(function(e){ return s(e.pid) === pid && s(e.source) === SRC && e.quick && """
B1 = """function draftOf(pid, lid){   /* patch LEADDRAFT: on a lead too */
  pid = s(pid); lid = s(lid); if (!pid && !lid) return null;
  return ests().filter(function(e){ return (pid ? s(e.pid) === pid : s(e.leadId) === lid) && s(e.source) === SRC && e.quick && """
A2 = "ctx.sections ? null : draftOf(pid);"; B2 = "ctx.sections ? null : draftOf(pid, lead && lead.id);"
def one(p):
    t = open(p, encoding='utf-8', newline='').read()
    if B1 in t and B2 in t: print('LEADDRAFT: already patched', os.path.basename(p)); return
    for a, b in ((A1, B1), (A2, B2)):
        if t.count(a) != 1: sys.exit('LEADDRAFT: %d places in %s: %s' % (t.count(a), os.path.basename(p), a[:60]))
        t = t.replace(a, b)
    open(p, 'w', encoding='utf-8', newline='').write(t); print('LEADDRAFT: patched', os.path.basename(p))
one(P)
if len(sys.argv) < 2: one(os.path.join(here, 'quickest_tail.js'))
