#!/usr/bin/env python3
"""patch DASHQUIET (12/28): a field technician, a superintendent or an Assistant PM who opens the CRM on a computer got a home page that starts with five money boxes
("Collected (cash in)", "Billed", "Contracted", "Backlog", "Pending pay") that say "loading…" for a few seconds and then only "—". These people see no money
(owner's rule), so the boxes are not drawn for them. Everybody else: no change.
And an Assistant PM nobody was given to yet read "Nothing on the schedule" though the crews were out: the page says now what is missing (Admin > Team roles picks
which PM they assist). Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
A = '{l:"Pending Pay",v:ue(z),c:z>0?u.yel:u.tx}].map(N=>e.jsxs("div",{style:{...Ke,padding:"10px 12px"}'
B = '{l:"Pending Pay",v:ue(z),c:z>0?u.yel:u.tx}].filter(N=>!(window._gcSeesMoney&&window._gcSeesMoney.no&&window._gcSeesMoney.no())||!/^(Collected|Billed|Contracted|Backlog|Job Costs|Gross|Pending Pay)/.test(N.l))/* patch DASHQUIET */.map(N=>e.jsxs("div",{style:{...Ke,padding:"10px 12px"}'
A2 = "'⏳ Loading your schedule…' : 'Nothing on the schedule today or in the next 6 days.')"
B2 = "'⏳ Loading your schedule…' : noPm(sc) ? 'No PM is picked for you yet, so no jobs show here. Ask an admin to pick one: Admin → Team roles.' : 'Nothing on the schedule today or in the next 6 days.')"
A3 = "function cardHtml(sc){\n  var M = model(sc), wk = M.wk.slice(0, MAXROWS)"
B3 = """/* patch DASHQUIET: an Assistant PM without a PM (Team roles) */
function noPm(sc){ var u = (sc && !sc.all && sc.u) || {}; if (!/assistant (project manager|pm)|\\bapm\\b/i.test(s(u.role) + ' ' + s(u.jobTitle))) return false;
  if (arr([].concat(u.assistsPm || [], u.apmFor || [], u.reportsTo || [])).some(function(x){ return !!s(x); })) return false;
  return !arr(C().projects).some(function(p){ return p && !deadJob(p) && jobVisibleTo(p, u); }); }
"""
t = open(P, encoding='utf-8', newline='').read(); n = 0
for a, b in [(A, B), (A2, B2), (A3, B3 + A3)]:
    if b in t: n += 1; continue
    if t.count(a) != (2 if a == A2 else 1): sys.exit('DASHQUIET: %d places: %s' % (t.count(a), a[:50]))
    t = t.replace(a, b)
if n == 3: print('DASHQUIET: already patched'); sys.exit(0)
open(P, 'w', encoding='utf-8', newline='').write(t); print('DASHQUIET: patched')
