#!/usr/bin/env python3
"""TWOSUBS: "+ New Sub Invoice" refused the bill of another sub: two subs whose names begin with the same word (Memphis Tile, Memphis Electric), the same amount,
job and day = "already in the CRM … NOT saved again", with no way on. Two different subs on the Subs list are never the same bill. Everything else the
duplicate guard stops it still stops.
2. Invoices page, Thursday and Friday: "Next: Jan 6 — PAST DUE" under the sub invoice deadline said that next week's day was past due. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch TWOSUBS' in t: print(p + ' already patched'); sys.exit(0)
def rep(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:70])
    t = t.replace(a, b)
rep("/* LOOSE (the manual-entry guard): what a person would call \"the same invoice\" */\n", """/* patch TWOSUBS: both are on the Subs list, as two different subs */
function otherSub(a, b){
  if(a.subId && b.subId && a.subId!==b.subId) return true;
  var x=nk(party(a)), y=nk(party(b)); if(!x || !y || x===y) return false;
  var has={}; (crm().subs||[]).forEach(function(q){ if(q) has[nk(q.name||q.company)]=1; });
  return !!(has[x] && has[y]);
}
/* LOOSE (the manual-entry guard): what a person would call "the same invoice" */
""")
rep("    if(!isSubInv(r)) return false;\n    if(!sameParty(party(n),party(r))) return false;\n    var a=invNo(n), b=invNo(r);", "    if(!isSubInv(r)) return false;\n    if(!sameParty(party(n),party(r)) || otherSub(n,r)) return false;\n    var a=invNo(n), b=invNo(r);")
rep('ke&&q<5?" — PAST DUE":""', 'ke&&q<5?" · this week\'s cut-off has passed":""')
open(p, 'w', encoding='utf-8', newline='').write(t); print(p + ' patched')
