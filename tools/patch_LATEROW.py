#!/usr/bin/env python3
"""patch LATEROW (12/28, shuffled day 30024): a list written to this computer a moment late is not "a person took it off". Builds on OLDCOPY and TYPEDKEEP.

What happened: somebody added a new bill. In the second before that list was written to the disk, a coworker's word on ANOTHER bill came in (a joined copy, with the time the bill already had) and
was shown. The late list still had that bill without the word: it went over it, and the record of people's decisions said "taken off by" a person who never touched it: gone everywhere.
OLDCOPY did not help, because the word had been on the screen.

Now: a row that is word for word an earlier copy of this computer, with no newer time (a time given by this very write counts for nothing), keeps the newer value of a field unless this page
itself last made it what the late row says. Only in the 5 seconds after the coworker's change came: somebody who undoes it on purpose has read it first. A colleague's change back comes through a join and is taken.
A word a person typed and took off here is known by that page and stays off.
index.html and the word-for-word copies tools/acctstick_tail.js and tools/typedkeep_block.html. Run twice: "already patched"."""
import sys
MARK = 'patch LATEROW'
S1 = ("|| !TK.notSaid(L, id, f, b, p.updatedAt)) continue; o = o || Object.assign({}, r); o[f] = a; }",
      "|| !(TK.notSaid(L, id, f, b, p.updatedAt) || (was(L, id, r, p) && TK.saidIt && !TK.saidIt(L, id, f, b)))) continue; o = o || Object.assign({}, r); o[f] = a; }")
S2 = ("function theirs(L, list){",
      "function was(L, id, r, p){ var h = WAS[L] && WAS[L][id], b, u = s(r.updatedAt); if (!h || !h.length || Date.now() - (h.t || 0) > 5000) return false; b = body(r); if (h.indexOf(b) < 0) return false; return !(u > s(p.updatedAt)) || (Math.abs(Date.now() - (Date.parse(u) || 0)) < 250 && !fromMerge(L, id, b)); }   /* patch LATEROW: word for word an earlier copy, with no newer time (or stamped by this very write), not a colleague's change back*/\nfunction theirs(L, list){")
S3 = ("H[id] = [p.b].concat(arr(H[id]).filter(function(b){ return b !== p.b; })).slice(0, 4); });",
      "H[id] = [p.b].concat(arr(H[id]).filter(function(b){ return b !== p.b; })).slice(0, 4); H[id].t = Date.now(); });")
T1 = ("  over: function(k, l, why){",
      "  saidIt: function(k, id, f, v){ var o = D[k] && D[k].to && D[k].to.get(id), e = o && o[f]; return !!(e && e.v === v && Date.now() - e.t < 600000); },   /* patch LATEROW: this page itself last made it exactly this */\n  over: function(k, l, why){")
T2 = ("else { if (!o) m.set(id, o = {}); o[f] = n; } }); }",
      "else { if (!o) m.set(id, o = {}); o[f] = n; var to = data(k).to || (data(k).to = new Map()), e = to.get(id); if (!e) to.set(id, e = {}); e[f] = { v: b, t: n }; } }); }")
for P, R in (('index.html', (S1, S2, S3, T1, T2)), ('tools/acctstick_tail.js', (S1, S2, S3)), ('tools/typedkeep_block.html', (T1, T2))):
    s = open(P, encoding='utf-8', newline='').read()
    if MARK in s: print(P + ': already patched'); continue
    for a, b in R:
        n = s.count(a)
        if n != 1: print('LATEROW: %s: place found %d times, nothing changed: %s' % (P, n, a[:70])); sys.exit(1)
        s = s.replace(a, b)
    open(P, 'w', encoding='utf-8', newline='').write(s); print(P + ': patched')
