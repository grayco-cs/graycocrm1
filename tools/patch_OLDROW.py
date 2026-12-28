#!/usr/bin/env python3
"""patch OLDROW (12/28, found by the checker's shuffled days 9089, all clocks right): a word on a bill is not taken off by someone who saved ANOTHER bill.
The office records a payment and types a word on a bill. A second computer's upload pass picks the bill up and writes it to its disk; its screen shows it a moment later. In that moment the person there saves
another bill: the whole list on the screen is written, with the first bill as it was before the word. (1) The list of what people decided took that for a decision ("this person removed the word") and stamped
the bill "now". (2) The totals it works out from the payments were noted "now" too, and the old copy of the bill took that time over. Either way the word was gone on every computer.
(3) The payment put back onto that old copy gave it a time 1 ms past the newer one.
Now (1) a field that goes back to what an earlier copy here said, on a row that still carries an older time than the copy it replaces, is an old copy, nobody's decision (a person who really puts it back has
the newer time); (2) amounts that only follow from the payments do not make a bill newer than what people saved (1 ms more than the copy they correct, as for the other
corrections); (3) a bill that is word for word an earlier copy here, with its older time, does not replace the newer copy at all.
tools/acctstick_tail.js, index.html. Idempotent. usage: python3 tools/patch_OLDROW.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [
("if (!isObj(r)) continue; var p = S[rid(L, r)]; if (!p || !p.r || p.r === r || (", """if (!isObj(r)) continue; var p = S[rid(L, r)];
    if (p && p.r && p.r !== r && p.u && s(r.updatedAt) && s(r.updatedAt) < p.u && WAS[L] && WAS[L][rid(L, r)] && WAS[L][rid(L, r)].indexOf(body(r)) >= 0) { out = out || list.slice(); out[i] = I.join(p.r, r); continue; }   /* patch OLDROW: word for word an earlier copy, with its older time: the newer copy already here stays */
    if (!p || !p.r || p.r === r || ("""),
("    if (s(E.at) > top) top = s(E.at);\n", "    if (s(E.at) > top && !(E.pf && L === 'invs')) top = s(E.at);   /* patch OLDROW: a total worked out here from the payments is nobody's save */\n"),
("var id = rid(L, r); if (id) m[id] = { b: body(r), r: r }; } return m; }\n",
 "var id = rid(L, r); if (id) m[id] = { b: body(r), r: r, u: s(r.updatedAt) }; } return m; }\nvar WAS = {};   /* patch OLDROW: list → id → the last few copies written here, before the present one */\n"),
("  var prev = SNAP[L], next = snapOf(L, list); SNAP[L] = next;\n",
 """  var prev = SNAP[L], next = snapOf(L, list), H = WAS[L] || (WAS[L] = {}), old = {}; SNAP[L] = next;
  if (prev) Object.keys(next).forEach(function(id){ var p = prev[id], x = next[id]; if (!p || p.b === x.b) return;
    if (p.u && x.u && x.u < p.u && H[id]) old[id] = H[id].map(function(b){ return jparse(b, {}); });   /* patch OLDROW: a row older than the one it replaces, from a screen that is a moment behind */
    H[id] = [p.b].concat(arr(H[id]).filter(function(b){ return b !== p.b; })).slice(0, 4); });
"""),
("      var bv = b[f]; if (canon(a[f]) === canon(bv)) return;\n",
 "      var bv = b[f]; if (canon(a[f]) === canon(bv)) return;\n      if (old[id] && old[id].some(function(q){ return canon(q[f]) === canon(bv); })) return;   /* patch OLDROW: what an earlier copy said: nobody's decision */\n"),
]
for name in ('tools/acctstick_tail.js', 'index.html'):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch OLDROW' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_OLDROW: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched OLDROW')
