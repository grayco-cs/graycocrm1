#!/usr/bin/env python3
"""CLAIMSTRAIGHT (owner 12/24): a new claim from claims@ goes straight to the insurance PM (netlify/functions/_lib/claim-lead.js). Here, in the CRM:
  · the lead that comes in from the Lead Inbox keeps who it was given to, by what rule and when (so it is in the insurance PM's own list, not "unassigned");
  · a claim the Senior Insurance PM got to pass on: the Senior can pick the person on the lead. By position, never by name. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
t = open(p, encoding='utf-8', newline='').read(); t0 = t
def ed(old, new):
    global t
    if new in t: return
    if t.count(old) != 1: sys.exit('CLAIMSTRAIGHT: found %d times: %s' % (t.count(old), old[:90]))
    t = t.replace(old, new)
A = "  try { if (window._gcLeadKeep) window._gcLeadKeep.apply(l); } catch (e) {}\n  try { if (window._gcLeadNameSync)"
ed(A, """  if (fresh && it.pm && it.pmAssign && it.pmAssign.role === 'position' && low(it.pmAssign.email) === low(it.pmEmail)) { l.pm = s(it.pm); l.pmEmail = low(it.pmEmail); l.assignedBy = s(it.assignedBy); l.assignedAt = s(it.assignedAt) || nowIso(); l.pmAssign = it.pmAssign; l.inboxState = 'assigned'; }   /* patch CLAIMSTRAIGHT: a claims@ claim given to the insurance PM */
""" + A)
ed("""'<div class="row"><select data-d="assign" aria-label="Assign"' + (adm || canAssignAll()""", """'<div class="row"><select data-d="assign" aria-label="Assign"' + (adm || (/^Given to the Senior Insurance PM/.test(s(l.assignedBy)) && !!myEmail() && low(l.pmEmail) === low(myEmail())) /* patch CLAIMSTRAIGHT: the Senior picks who takes it */ || canAssignAll()""")
if t != t0: open(p, 'w', encoding='utf-8', newline='').write(t); print('CLAIMSTRAIGHT: patched')
else: print('CLAIMSTRAIGHT: already patched')
