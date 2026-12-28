#!/usr/bin/env python3
"""patch OLDCOPY (12/28): a word a coworker wrote is never put down as "taken off here" because this screen was a step behind.
A person's edit is found where a list is saved: what is saved is compared with what this disk had. While a form is open (or right after the signal came back) the disk already has the coworker's newer bill and
the screen does not yet; the next save of ANY bill saved the whole list from the screen, and the coworker's word was noted as "a person here took it off, now": it went from the office and from everybody.
Now a record that is exactly an older copy this disk had, with an older time than the newer copy that came in from the office, is nobody's edit: the newer copy stays on the disk and is drawn. A record changed
on this page (its own edit, or one taken back) is never looked at this way.
The same when the person changed something else on that very bill: a field that nobody changed on this page (TYPEDKEEP sees every change of the screen) keeps the newer value from the office. All lists of that block: bills, expenses, leads, subs, vendors ... tools/acctstick_tail.js, index.html. Idempotent.
usage: python3 tools/patch_OLDCOPY.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [("function record(L, list){\n  var prev = SNAP[L], next = snapOf(L, list); SNAP[L] = next;\n", """/* patch OLDCOPY: PAST = what this disk said about a record before a newer copy came in from the office (the last 3); a screen that is a step behind saves one of them again: nobody's edit, the newer one stays */
var PAST = {};
function oldCopies(L, list){
  var prev = SNAP[L], past = PAST[L], out = null; if (!prev || !past) return list;
  for (var i = 0; i < list.length; i++) { var r = list[i], id = rid(L, r), h = id && past[id], p = h && prev[id]; if (!p || r === p.r || !(s(r.updatedAt) < s(p.r.updatedAt))) continue; var b = body(r); if (b !== p.b && h.indexOf(b) >= 0) { out = out || list.slice(); out[i] = p.r; STATS.oldCopy = (STATS.oldCopy || 0) + 1; } }
  return out || list;
}
/* the screen is a step behind on this very record and a person changed something else on it: a field nobody changed on this page keeps the newer value from the office */
function theirs(L, list){
  var prev = SNAP[L], TK = W._gcTypedKeep, out = null; if (!prev || !TK || !TK.notSaid) return list;
  for (var i = 0; i < list.length; i++) { var r = list[i], id = rid(L, r), p = id && prev[id] && prev[id].r, o = null; if (!p || p === r) continue;
    for (var f in p) { var a = p[f], b = r[f]; if (a === b || a === undefined || a === null || typeof a === 'object' || (b && typeof b === 'object') || !takeable(f, a) || !TK.notSaid(L, id, f, b)) continue; o = o || Object.assign({}, r); o[f] = a; }
    if (o) { if (s(o.updatedAt) < s(p.updatedAt)) o.updatedAt = p.updatedAt; out = out || list.slice(); out[i] = o; STATS.theirs = (STATS.theirs || 0) + 1; } }
  return out || list;
}
function pastOf(L, prev, next, hit){
  var past = PAST[L] || (PAST[L] = {}); Object.keys(next).forEach(function(id){ var p = prev[id]; if (!p || p.b === next[id].b) return; if (hit && hit[id]) { delete past[id]; return; } past[id] = [p.b].concat(arr(past[id]).filter(function(b){ return b !== p.b; })).slice(0, 3); });
}
function record(L, list){ var prev = SNAP[L], rr = record0(L, list); try { if (prev) pastOf(L, prev, SNAP[L], rr && rr.ids); } catch (e) { warn(e); } return rr; }
function record0(L, list){
  var prev = SNAP[L], next = snapOf(L, list); SNAP[L] = next;
"""),
 ("          var lk0 = payKeep(L, list), rr", "          var lk0 = payKeep(L, theirs(L, oldCopies(L, list))), rr")]
for name in ('tools/acctstick_tail.js', 'index.html'):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'function oldCopies(L, list)' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_OLDCOPY: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched OLDCOPY')
