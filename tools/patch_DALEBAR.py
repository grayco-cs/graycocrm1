#!/usr/bin/env python3
"""DALEBAR (owner 12/4: "why does this show dale, never should be showing"): the ⚠ Reassign bar
- skips bid opportunities that are lost / won / closed / archived (like jobs and leads);
- a name on this computer's let-go list counts only when it is (or was) a team member in Users."""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(P, encoding='utf-8').read()
if '/*DALEBAR*/' in src: print('already patched'); sys.exit(0)
def rep(old, new):
    global src
    n = src.count(old); assert n == 1, (n, old[:80]); src = src.replace(old, new)
rep("  Object.keys(f).forEach(function(k){ k = low(k); if (k && f[k] && !act[k] && !g[k]) g[k] = k; });\n  return g;",
    "  var known = {}; arr(crm().users).forEach(function(u){ var n = low(u.name), e = low(u.email); if (n) known[n] = s(u.name); if (e) known[e] = s(u.name) || e; });   /*DALEBAR*/\n"
    "  Object.keys(f).forEach(function(k){ k = low(k); if (k && f[k] && known[k] && !act[k] && !g[k]) g[k] = known[k]; });   /* DALEBAR: only someone who is (or was) on the team */\n  return g;")
rep("  arr(Array.isArray(crm().bidLists) ? crm().bidLists : BIDS).forEach(function(b){ chk(",
    "  arr(Array.isArray(crm().bidLists) ? crm().bidLists : BIDS).forEach(function(b){ if (/^(lost|won|closed|archived|declined|no.?bid|awarded)/i.test(s(b.status || b.stage)) || b.archived || b.deleted) return; chk(")
open(P, 'w', encoding='utf-8').write(src); print('patched')
