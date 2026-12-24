#!/usr/bin/env python3
"""patch PMDUPNAME (12/23): the lead page's "Already in the CRM" box named another PM's lead / job. Somebody who is not the office or an admin and does
not own the other record reads "This may already be in the CRM. Ask the office." and nothing else (no name, address, PM or Link button).
index.html + tools/leadsrc2_tail.js. Test: tools/tests/test_PMDUPNAME.mjs. Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
R = [
 ("function paintDrawer(d, l){\n  try {\n    if (!d || !l) return;\n    var old = d.querySelector('[data-gcls2]')",
  "/* patch PMDUPNAME: may this person read the other record? the office and admins, or his own */\nfunction mayName(r){ var m = me(), n = low(m.name); return m.priv || (!!n && ['pm', 'apm', 'assistantPm', 'estimator', 'superintendent', 'createdBy', 'addedBy', 'assignedTo'].some(function(f){ return low(r && r[f]) === n; })); }\n"
  "function paintDrawer(d, l){\n  try {\n    if (!d || !l) return;\n    var old = d.querySelector('[data-gcls2]')"),
 ("Merged into ' + esc(kr ? title({ kind: k, rec: kr }) : s(l.mergedIntoPO || l.mergedInto)) + ' '", "Merged into ' + (kr && !mayName(kr) ? 'a record the office has' : esc(kr ? title({ kind: k, rec: kr }) : s(l.mergedIntoPO || l.mergedInto))) + ' '"),
 ("can = me().priv || mineLead(l);\n      M.forEach(function(x, i){\n", "can = me().priv || mineLead(l), hid = M.some(function(x){ return !mayName(x.rec); });\n      if (hid) h += '<div data-gcls2-hid style=\"margin-top:6px;padding:6px 8px;border-radius:8px;background:#fef9c3;border:1px solid #facc15\">⚠ This may already be in the CRM. Ask the office.</div>';\n      M.forEach(function(x, i){\n        if (!mayName(x.rec)) return;\n"),
]
def run(f):
    t = open(f, encoding='utf-8', errors='surrogateescape', newline='').read(); n = 0
    for a, b in R:
        if b in t: continue
        if t.count(a) != 1: sys.exit('PMDUPNAME: %s: %d of: %s' % (f, t.count(a), a[:90]))
        t = t.replace(a, b); n += 1
    if n: open(f, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
    return n
n = run(p) + (run(os.path.join(root, 'tools', 'leadsrc2_tail.js')) if len(sys.argv) < 2 else 0)
print('PMDUPNAME: %d edits' % n if n else 'PMDUPNAME: already patched')
