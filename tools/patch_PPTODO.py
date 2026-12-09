#!/usr/bin/env python3
"""patch PPTODO (daily run 12/9, test_FIELDALL acct): the To-Do list's plan-room part ("📐 Which lead are these plans for?" for the
  office / estimators, plan-holder notes for the Owners) asked the server for the plan-room admin list (bid-inbox ?planpick=1&admin=1)
  for EVERY signed-in person. A Bookkeeper opening GrayCo Field -> My Schedule (the To-Dos) got a 403 from the server ("Owners,
  executives, the office, PMs and estimators only.") on each new page. The part now asks only when the person's role may read it,
  by the server's own rule (bid-inbox.js planPickApi / ppRole): an Owner / executive, the office, a PM / APM or an estimator (role,
  profile or title). When the page does not know the role yet, the server decides, as before. Gated by role, never by name.
  The same for "📢 Ready to post" (✅ Approvals, bid-inbox ?planpick=1&ready=1): a PM opening GrayCo Field got a 403 ("Owners,
  executives, the office and estimators only.") — it is asked for only by an Owner / executive, the office or an estimator.
Idempotent: two anchors; "already patched" on a re-run.   Usage: python3 tools/patch_PPTODO.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* PPTODO: only the roles the server lets read the plan-room list ask for it */'
MARK2 = '/* PPTODO: only the roles the server lets read Ready to post ask for it */'
if MARK in src or MARK2 in src:
    assert src.count(MARK) == 1 and src.count(MARK2) == 1, ('marker counts', src.count(MARK), src.count(MARK2))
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
B = """function rdyLoad(force){
  if (RDY.loading || (!force && Date.now() - RDY.t < 120000)) return;"""
assert src.count(B) == 1, ('ready anchor', src.count(B))
src = src.replace(B, """function rdyMayRead(){ """ + MARK2 + """
  try {
    var S2 = W.__GC_SEC2, a = S2 && typeof S2.access === 'function' ? S2.access() : null;
    if (!a || !a.known) return true;   /* role not known yet: the server decides */
    if (a.admin || a.office || a.officeDb) return true;
    var m = W._gcMeNow || {}, r = '';
    try { r = typeof W._gcRoleOf === 'function' ? s(W._gcRoleOf(m)) : s(m.role); } catch (e) { r = s(m.role); }
    return [r, m.role, m.profile, m.title].some(function(x){ return /estimat/i.test(s(x)); });
  } catch (e) { return true; }
}
function rdyLoad(force){
  if (!rdyMayRead()) { if (!RDY.v) RDY.v = []; return; }
  if (RDY.loading || (!force && Date.now() - RDY.t < 120000)) return;""")
open(path, 'w', encoding='utf-8').write(src)
print('PPTODO: patched')
