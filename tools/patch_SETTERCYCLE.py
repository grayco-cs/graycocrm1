#!/usr/bin/env python3
"""patch SETTERCYCLE: "Not posted. Maximum call stack size exceeded" on a 🎤 voice note (seen 1 run in 3-5 on the phone harness).

Two guards wrap window._setProjects and, started in one order, call each other forever:
  · Persist-on-write makes window._setProjects an accessor: reading it gives its wrapper, assigning to it replaces
    the function the wrapper calls (`orig = fn`).
  · patch ONLYYOU (window.__GC_WAIT, a 600 ms poll) reads window._setProjects (= the persist wrapper), wraps it, and
    assigns its wrapper back. The persist setter takes that as its new `orig`.
  → persist wrapper → ONLYYOU wrapper → persist wrapper → … whenever the write is "because of you" (a tap: a voice
    note post, a Save). Only when persist-on-write's 1 s retry wins the race against ONLYYOU's poll, hence intermittent.

Fix (same rule the redraw hold already uses): the persist wrapper counts its depth; when a wrapper it calls calls it
back, it goes straight to React's own setter (window.__GC_RAW_SETTERS__._setProjects), so every guard stays in the
chain and the chain ends.
Usage: python3 tools/patch_SETTERCYCLE.py [repo root]   (idempotent)
"""
import sys, os
ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'
if ROOT.endswith('index.html'):
    ROOT = os.path.dirname(ROOT) or '.'
P = os.path.join(ROOT, 'index.html')
s = open(P, encoding='utf-8').read()
if '__GC_PATCH_SETTERCYCLE__' in s:
    print('index.html already patched (SETTERCYCLE)')
    sys.exit(0)

old = """    var wrapper = function(arg){
      var res = orig(arg);
      schedulePersist();     // after React updates state, persist the new projects list
      return res;
    };
    wrapper.__gcPersist = true;"""
new = """    var depth = 0;   /* __GC_PATCH_SETTERCYCLE__: a guard that wrapped us and was handed back as `orig` (patch ONLYYOU)
                        calls us again — go to React's own setter then, never round again (stack overflow on a voice note post) */
    var wrapper = function(arg){
      var f = orig;
      if (depth > 0) {
        var raw = null;
        try { raw = window.__GC_RAW_SETTERS__ && window.__GC_RAW_SETTERS__._setProjects; } catch (e) {}
        if (typeof raw !== 'function' || raw === wrapper) return undefined;
        f = raw;
      }
      depth++;
      var res;
      try { res = f(arg); } finally { depth--; }
      schedulePersist();     // after React updates state, persist the new projects list
      return res;
    };
    wrapper.__gcPersist = true;"""
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new)
open(P, 'w', encoding='utf-8').write(s)
print('index.html patched (SETTERCYCLE)')
