#!/usr/bin/env python3
"""patch OLDCOPY (12/28): a word a coworker wrote on a bill stays when somebody else changes something else on that SAME bill (patch OLDROW: another bill).
A person's edit is found where a list is saved: what is saved is compared with what this disk had. While a form is open (or right after the signal came back) the disk already has the coworker's newer bill and
the screen does not yet. A payment or a word put on that bill then saved the bill from the screen, and the coworker's word was noted as "a person here took it off, now": it went from the office and from everybody.
Now a plain field that nobody changed on this page (patch TYPEDKEEP sees every change of the screen) keeps the newer value from the disk. Bills, expenses, leads, schedule. Needs TYPEDKEEP and goes on
before or after OLDROW. tools/acctstick_tail.js, index.html. Idempotent.
usage: python3 tools/patch_OLDCOPY.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [("function record(L, list){\n  var prev = SNAP[L], next = snapOf(L, list); SNAP[L] = next;\n", """/* patch OLDCOPY: the screen is a step behind on this very record and a person changed something else on it: a field nobody changed on this page keeps the newer value from the office */
function theirs(L, list){
  var prev = SNAP[L], TK = W._gcTypedKeep, out = null; if (!prev || !TK || !TK.notSaid) return list;
  for (var i = 0; i < list.length; i++) { var r = list[i], id = rid(L, r), p = id && prev[id] && prev[id].r, o = null; if (!p || p === r) continue;
    for (var f in p) { var a = p[f], b = r[f]; if (a === b || a === undefined || a === null || typeof a === 'object' || (b && typeof b === 'object') || !takeable(f, a) || !TK.notSaid(L, id, f, b)) continue; o = o || Object.assign({}, r); o[f] = a; }
    if (o) { if (s(o.updatedAt) < s(p.updatedAt)) o.updatedAt = p.updatedAt; out = out || list.slice(); out[i] = o; STATS.theirs = (STATS.theirs || 0) + 1; } }
  return out || list;
}
function record(L, list){
  var prev = SNAP[L], next = snapOf(L, list); SNAP[L] = next;
"""),
 ("          var lk0 = payKeep(L, list), rr", "          var lk0 = payKeep(L, theirs(L, list)), rr")]
for name in ('tools/acctstick_tail.js', 'index.html'):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'function theirs(L, list)' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_OLDCOPY: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched OLDCOPY')
