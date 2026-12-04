#!/usr/bin/env python3
# patch ESTPICK (owner 12/4, Admin → 🎯 Lead roles: "this should be chosen, not hardwired in there, same as the other ones"):
# the Senior Estimator line becomes a picker like the Senior Insurance / Roofing PM lines (it saves the same Leads ⚙ setting the
# rest of the CRM already reads), and a person an admin PICKED now wins over "the one person with the Estimator role".
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'index.html')
t = open(p, encoding='utf-8').read()
if '/*ESTPICK*/' in t:
    print('ESTPICK already patched'); sys.exit(0)
R = [
 ("""    + '<div style="margin:4px 0"><b>📐 Senior Estimator</b> — commercial / government bids: ' + (est ? esc(est.name) : '<span style="color:#475569">ℹ nobody yet — pick in Leads → 📥 Lead Inbox → ⚙</span>') + '</div>'""",
  """    + '<div style="margin:8px 0 4px"><b>📐 Senior Estimator</b> — commercial / government bids</div><div data-lr-est="1">' + (est ? esc(est.name) : '') + '</div>'/*ESTPICK*/
    + (setTimeout(function(){ try { Array.prototype.forEach.call(document.querySelectorAll('[data-lr-est]'), function(b){ if (!b.getAttribute('data-done') && typeof W._gcRenderDefaultEstimator === 'function') { b.setAttribute('data-done', '1'); W._gcRenderDefaultEstimator(b); } }); } catch (e) {} }, 0), '')"""),
 ("""  if (ests.length === 1) return { name: ests[0].name || ests[0].email, email: ests[0].email, source: 'role' };
  if (ests.length > 1) return sp && isEst(sp)""",
  """  if (sp && !sp.unlisted) return { name: sp.name || st.name, email: sp.email, source: 'setting' };   /* ESTPICK: an admin's pick wins over the role */
  if (ests.length === 1) return { name: ests[0].name || ests[0].email, email: ests[0].email, source: 'role' };
  if (ests.length > 1) return sp && isEst(sp)"""),
]
for a, b in R:
    n = t.count(a); assert n == 1, ('ESTPICK anchor found %d times' % n, a[:100])
    t = t.replace(a, b)
open(p, 'w', encoding='utf-8').write(t)
print('ESTPICK applied')
