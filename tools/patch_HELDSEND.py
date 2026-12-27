#!/usr/bin/env python3
"""HELDSEND: a phone whose app stays open for days keeps the build it has while the live one is only a day newer, until it lies untouched on the screen
for 3 minutes (a phone locks before that). Changes a person made meanwhile wait for that update ("held"). With such changes waiting the update runs as it
does for an older copy: at once when the app comes to the front with nothing open or typed. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch HELDSEND' in t: print(p + ' already patched'); sys.exit(0)
A = "  var young = function(){ var a = dayNo(W.__GC_BUILD_ID__ || B.build), b = dayNo(LIVE.v); return !!a"
B = ("  /* patch HELDSEND: changes made on this copy wait for the update: then it does not wait for a quiet moment */\n"
     "  var heldWork = function(){ try { var L = W._gcLocalSafe; return !!(L && L.pending && L.pending().some(function(e){ return e && e.why === 'held'; })); } catch (e) { return false; } };\n"
     "  var young = function(){ if (heldWork()) return false; var a = dayNo(W.__GC_BUILD_ID__ || B.build), b = dayNo(LIVE.v); return !!a")
assert t.count(A) == 1, t.count(A)
open(p, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); print(p + ' patched')
