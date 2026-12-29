#!/usr/bin/env python3
"""patch PHOTOBACK (12/28): a photo (or a photo note) made with no signal never reached the company. The picture went up when the signal came back, but its line on the job did
not: on a field phone only a list a person just changed is sent (FIELDGUARD), and the photo list was sent long after the tap, so it was kept back, and the app was told
"saved". The photo list now says itself that a person changed it. A photo that got stuck that way on somebody's phone goes up at the next look at the photo list.
Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
L = [("    if (!rec._local) L.markDirty();\n    if (!quiet) emit(key);",
      "    if (!rec._local) { L.mine(); L.markDirty(); }\n    if (!quiet) emit(key);"),
     ("  L.markDirty = function(){ L.dirty = true; L.gen++;",
      "  L.mine = function(){ try { if (window.__gcFG && window.__gcFG.person) window.__gcFG.person(key); } catch (e) {} };   /* patch PHOTOBACK: a person's own change goes up later too (no signal then) */\n  L.markDirty = function(){ L.dirty = true; L.gen++;"),
     ("      if (L.dirty) L.schedule(3000);\n      emit(key);", "      if (L.dirty) { L.mine(); L.schedule(3000); }\n      emit(key);"),
     ("        if (L.ahead(cl.list)) L.markDirty();", "        if (L.ahead(cl.list)) { if (L.ahead(cl.list, myKey())) L.mine(); L.markDirty(); }"),
     ("  L.ahead = function(list){", "  L.ahead = function(list, who){"),
     ("    return L.all().some(function(r){ return !r._local && (!(r.id in by) || stampOf(r) > by[r.id]); });",
      "    return L.all().some(function(r){ return !r._local && (!who || (r.byKey || r.fromKey || r.from) === who) && (!(r.id in by) || stampOf(r) > by[r.id]); });")]
t = open(P, encoding='utf-8', newline='').read(); i = t.index('function SyncList(key, store){'); j = t.index("var PH = SyncList(", i); b = t[i:j]
if 'patch PHOTOBACK' in b: print('PHOTOBACK: already patched'); sys.exit(0)
for a, c in L:
    if b.count(a) != 1: sys.exit('PHOTOBACK: %d places: %s' % (b.count(a), a[:60]))
    b = b.replace(a, c)
open(P, 'w', encoding='utf-8', newline='').write(t[:i] + b + t[j:]); print('PHOTOBACK: patched')
