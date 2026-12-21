#!/usr/bin/env python3
"""patch FWR296 (field watch 12/21: "GET /.netlify/functions/bid-inbox -> 403", PMs / estimators on GrayCo Field and the desk):
  the To-Do list's plan-room part asked bid-inbox ?planpick=1&admin=1 for PMs, APMs, estimators and the office, but the server
  answers that list for the Admin ROLE only (patch BIDFULL, bid-inbox.js planPickApi R.adm) -> a 403 on each page. It now asks only
  when the page knows the person has the Admin role. Both it and "Ready to post" (?planpick=1&ready=1) no longer ask while the role
  is not known yet (they were asking every role then); they ask on a later redraw once it is. Gated by role, never by name.
Idempotent: "already patched" on a re-run.   Usage: python3 tools/patch_FWR296.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* FWR296: the plan-room admin list is for the Admin role only (server R.adm) */'
if MARK in src:
    assert src.count(MARK) == 1
    print('already patched'); sys.exit(0)
A = """function ppMayRead(){ /* PPTODO: only the roles the server lets read the plan-room list ask for it */
  try {
    var S2 = W.__GC_SEC2, a = S2 && typeof S2.access === 'function' ? S2.access() : null;
    if (!a || !a.known) return true;   /* role not known yet: the server decides */
    if (a.admin || a.office || a.officeDb) return true;
    var m = W._gcMeNow || {}, r = '';
    try { r = typeof W._gcRoleOf === 'function' ? s(W._gcRoleOf(m)) : s(m.role); } catch (e) { r = s(m.role); }
    return [r, m.role, m.profile, m.title].some(function(x){ x = s(x).trim(); return /estimat|project ?manager/i.test(x) || /^(a|senior ?)?pm\\b/i.test(x); });
  } catch (e) { return true; }
}"""
assert src.count(A) == 1, ('ppMayRead anchor', src.count(A))
src = src.replace(A, """function ppMayRead(){ /* PPTODO: only the roles the server lets read the plan-room list ask for it */
  """ + MARK + """
  try {
    var S2 = W.__GC_SEC2, a = S2 && typeof S2.access === 'function' ? S2.access() : null;
    return !!(a && a.known && a.admin);   /* role not known yet: ask on a later redraw */
  } catch (e) { return false; }
}""")
B = """function rdyMayRead(){ /* PPTODO: only the roles the server lets read Ready to post ask for it */
  try {
    var S2 = W.__GC_SEC2, a = S2 && typeof S2.access === 'function' ? S2.access() : null;
    if (!a || !a.known) return true;   /* role not known yet: the server decides */"""
assert src.count(B) == 1, ('rdyMayRead anchor', src.count(B))
src = src.replace(B, """function rdyMayRead(){ /* PPTODO: only the roles the server lets read Ready to post ask for it */
  try {
    var S2 = W.__GC_SEC2, a = S2 && typeof S2.access === 'function' ? S2.access() : null;
    if (!a || !a.known) return false;   /* FWR296: role not known yet → ask on a later redraw (it was a 403 for PMs) */""")
open(path, 'w', encoding='utf-8').write(src)
print('FWR296: patched')
