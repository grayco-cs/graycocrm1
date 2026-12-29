#!/usr/bin/env python3
"""patch HOMEAPPR (12/28): the phone's Home ("My jobs — what's next") made and sorted the whole approvals list again for every job: with 600 jobs the phone stood still 17 s (74 s on a loaded
machine). The list is now made once per drawing of Home. Same rows, same words. Also in tools/pmfield2_tail.js. Idempotent. usage: python3 tools/patch_HOMEAPPR.py [index.html | dir]"""
import os, sys
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else here
d = p if os.path.isdir(p) else os.path.dirname(os.path.abspath(p))
A = "function apprFor(p){ var L = []; try { L = arr(FLD() && FLD().approvals ? FLD().approvals() : []); } catch (e) {} var n"
B = """var APL = null;   /* patch HOMEAPPR: the approvals while Home is being drawn (every job asks) */
function apprList(){ if (APL) return APL; try { return arr(FLD() && FLD().approvals ? FLD().approvals() : []); } catch (e) { return []; } }
function apprFor(p){ var L = apprList(), n"""
C = "  var J = myJobs(), L = J.map(function(p){ var n = nexts(p); return { p: p, n: n, w: n.length ? ({ r: 0, o: 1, b: 2, g: 3 })[n[0].tone] : 9 }; }).sort(function(a, b){ return a.w - b.w; });"
E = "  var J = myJobs(), L; APL = apprList();\n  try { L = J.map(function(p){ var n = nexts(p); return { p: p, n: n, w: n.length ? ({ r: 0, o: 1, b: 2, g: 3 })[n[0].tone] : 9 }; }).sort(function(a, b){ return a.w - b.w; }); } finally { APL = null; }"
def do(f):
    if not os.path.exists(f): return
    t = open(f, encoding='utf-8', newline='').read()
    if 'patch HOMEAPPR' in t: print(os.path.basename(f) + ': already patched'); return
    assert t.count(A) == 1 and t.count(C) == 1, (f, t.count(A), t.count(C))
    open(f, 'w', encoding='utf-8', newline='').write(t.replace(A, B).replace(C, E)); print(os.path.basename(f) + ': patched')
do(os.path.join(d, 'index.html') if os.path.isdir(p) else p)
do(os.path.join(d, 'tools', 'pmfield2_tail.js'))
