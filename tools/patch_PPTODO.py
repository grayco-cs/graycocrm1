#!/usr/bin/env python3
"""patch PPTODO (daily run 12/9, test_FIELDALL acct): the To-Do list's plan-room part ("📐 Which lead are these plans for?" for the
  office / estimators, plan-holder notes for the Owners) asked the server for the plan-room admin list (bid-inbox ?planpick=1&admin=1)
  for EVERY signed-in person. A Bookkeeper opening GrayCo Field -> My Schedule (the To-Dos) got a 403 from the server ("Owners,
  executives, the office, PMs and estimators only.") on each new page. The part now asks only when the person's role may read it,
  by the server's own rule (bid-inbox.js planPickApi / ppRole): an Owner / executive, the office, a PM / APM or an estimator (role,
  profile or title). When the page does not know the role yet, the server decides, as before. Gated by role, never by name.
Idempotent: one anchor; "already patched" on a re-run.   Usage: python3 tools/patch_PPTODO.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* PPTODO: only the roles the server lets read the plan-room list ask for it */'
if MARK in src:
    assert src.count(MARK) == 1, ('marker count', src.count(MARK))
    print('already patched'); sys.exit(0)
A = "W._gcTodoExt.push(function(){ try { if (!ADM.v) { admLoad(); return []; } var out = [];"
assert src.count(A) == 1, ('to-do anchor', src.count(A))
src = src.replace(A, """function ppMayRead(){ """ + MARK + """
  try {
    var S2 = W.__GC_SEC2, a = S2 && typeof S2.access === 'function' ? S2.access() : null;
    if (!a || !a.known) return true;   /* role not known yet: the server decides */
    if (a.admin || a.office || a.officeDb) return true;
    var m = W._gcMeNow || {}, r = '';
    try { r = typeof W._gcRoleOf === 'function' ? s(W._gcRoleOf(m)) : s(m.role); } catch (e) { r = s(m.role); }
    return [r, m.role, m.profile, m.title].some(function(x){ x = s(x).trim(); return /estimat|project ?manager/i.test(x) || /^(a|senior ?)?pm\\b/i.test(x); });
  } catch (e) { return true; }
}
W._gcTodoExt.push(function(){ try { if (!ADM.v) { if (ppMayRead()) admLoad(); return []; } var out = [];""")
open(path, 'w', encoding='utf-8').write(src)
print('PPTODO: patched')
