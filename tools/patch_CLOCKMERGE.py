#!/usr/bin/env python3
"""patch CLOCKMERGE (owner 12/28: "fix payroll ... more accurate"): two copies of one time clock entry are put together by the payroll rule
(payexact-core.js: the office's own time first), whichever list came in first.   python3 tools/patch_CLOCKMERGE.py [dir]"""
import os, sys
ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
f = os.path.join(ROOT, 'index.html'); t = open(f, encoding='utf-8', newline='').read()
if 'patch CLOCKMERGE' in t: print('already patched'); sys.exit(0)
a = "        else { var _m3 = null; try{ if(window._gcsv3way) _m3 = window._gcsv3way(key, byId[id], rec); }catch(_e3){ _m3 = null; }"
assert t.count(a) == 1, t.count(a)
new = """        else if(key==='timesheets' && tsPick(rec, byId[id])){ byId[id]=tsPick(rec, byId[id]); }   /* patch CLOCKMERGE */
"""
b = "  // THE universal merge: union of a+b by id, minus tombstones. Never drops\n"; assert t.count(b) == 1, t.count(b)
fn = """  /* patch CLOCKMERGE: which copy of a time clock entry counts is the payroll rule's answer; null = no rule here, or the same for both (then as every list) */
  function tsPick(x, prev){ var X=window._gcPayExactCore; if(!X || !X.newer) return null; var w=X.newer(x, prev); return w===prev && X.newer(prev, x)===x ? null : w===x ? Object.assign({}, prev, x) : w; }
"""
t = t.replace(a, new + a).replace(b, fn + b)
open(f, 'w', encoding='utf-8', newline='').write(t); print('patched')
