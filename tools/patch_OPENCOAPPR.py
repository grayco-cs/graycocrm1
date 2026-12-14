#!/usr/bin/env python3
"""Idempotent patch OPENCOAPPR: ✅ Approvals "✏️ Open change order" did nothing (owner screenshot, r230).

The card "CO pending approval: Change order from … .pdf — <job> — $900.00" comes from the office to-do list, whose action is a
code STRING. The To-Do runs such strings; the Approvals card called act.f() directly -> TypeError, swallowed by goAway()'s
try/catch -> nothing happened (✅ Approve on those cards was broken the same way).

Now (opencoappr.js, window._gcOpenCoAppr):
  1. rowOther: a to-do action given as a string becomes a function (every "other" card).
  2. rowOther: a change-order to-do card's ✏️ Open change order / ✅ Review & approve open the change-order review panel
     (the CO record + its PDF via window._gcFileDl, CO # / description / amount / job editable, Approve / Deny / Save).
  3. editForQueue: a change-order paper in the approval queue opens the same panel (was: the job page + a blind tab click).
  4. the module, after filedl.js."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '/* patch OPENCOAPPR */'
if MARK in t:
    print('OPENCOAPPR: already patched'); sys.exit(0)

def once(old, new):
    global t
    n = t.count(old)
    assert n == 1, ('OPENCOAPPR anchor count != 1', n, old[:90])
    t = t.replace(old, new)

# 1. string actions on "other" cards
once("  var p = proj(it.pid), act = o.act || it.act;\n",
     "  var p = proj(it.pid), act = o.act || it.act;\n"
     "  try { if (W._gcOpenCoAppr) act = W._gcOpenCoAppr.act(act); } catch (e) { warn(e); }   " + MARK + " /* a to-do action given as code (a string) runs, like in the To-Do */\n")
# 2. change-order to-do cards open the review panel
once("  return { key: 'td:' + key, id: key, src: 'other', kind: 'todo',",
     "  var ocaR = { key: 'td:' + key, id: key, src: 'other', kind: 'todo',")
once("    edit: editForOther(o, it, act) };\n}",
     "    edit: editForOther(o, it, act) };\n"
     "  return W._gcOpenCoAppr ? W._gcOpenCoAppr.row(ocaR, o, it) : ocaR;   " + MARK + " /* ✏️ Open change order = the change order + its PDF */\n}")
# 3. a change-order paper in the approval queue
once("  var m = x.meta || {}, pid = s(x.jobId || x.pid), k = s(x.kind), ref = s(m.refId || m.estId || m.estimateId);\n",
     "  var m = x.meta || {}, pid = s(x.jobId || x.pid), k = s(x.kind), ref = s(m.refId || m.estId || m.estimateId);\n"
     "  try { if (W._gcOpenCoAppr && W._gcOpenCoAppr.queueIsCo(x, inv)) return W._gcOpenCoAppr.queueEdit(x); } catch (e) { warn(e); }   " + MARK + "\n")
# 4. the module
t = t.rstrip('\n') + '\n<script src="opencoappr.js" defer></script>   <!-- patch OPENCOAPPR: Approvals "Open change order" opens the change order + its PDF -->\n'
open(p, 'w', encoding='utf-8').write(t)
print('OPENCOAPPR: patched')
