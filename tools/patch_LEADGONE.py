#!/usr/bin/env python3
"""patch LEADGONE (app watch 12/30): a lead's notice whose lead is gone says so at once (tools/leadlink_early.js, put in by
patch_LEADLINK.py), and the notice of a lead that was joined with another opens the one it was joined with. A second run changes nothing."""
import os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); f = os.path.join(os.path.dirname(HERE), 'index.html')
subprocess.check_call([sys.executable, os.path.join(HERE, 'patch_LEADLINK.py')])
t = open(f, encoding='utf-8').read()
if 'patch LEADGONE' in t.split('function tickWant(){', 1)[1][:900]: print('LEADGONE: already patched'); sys.exit(0)
A = "function tickWant(){\n  if (!WANT || !signedIn()) return false;\n"; assert t.count(A) == 1
t = t.replace(A, 'W._gcWantOff = function(){ clearHash(); WANT = { id: "", at: Date.now() }; tickWant(); };   /* patch LEADGONE: "See all leads" on the notice of a lead that is gone */\n' + "function keptId(id){ for (var n = 0, l; n < 5 && (l = byId(id)) && l.archived && s(l.mergedInto) && byId(l.mergedInto); n++) id = s(l.mergedInto); return id; }\n" + A + "  if (WANT.id) WANT.id = keptId(WANT.id);   /* patch LEADGONE: joined with another lead: open that one */\n")
open(f, 'w', encoding='utf-8').write(t); print('LEADGONE: patched')
