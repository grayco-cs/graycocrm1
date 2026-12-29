#!/usr/bin/env python3
"""patch BACKHOME (12/28): on the phone, "My Jobs" from the bottom bar treated the phone's Back as "leave GrayCo" (Press Back again to leave), though the person came from Home. Back now goes to Home;
Back on Home leaves as before. Idempotent. usage: python3 tools/patch_BACKHOME.py [index.html | dir]"""
import os, sys
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'index.html')
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch BACKHOME' in t: print('index.html: already patched'); sys.exit(0)
a = "  /* the very first screen */\n  if (Date.now() - armedAt < 3000) {"
b = """  /* patch BACKHOME: the full job list of the bottom bar is one step in: Back = Home (once; if Home does not come, the next Back is the ordinary one) */
  try { var jl = inField() && D.getElementById('_gcJobPick'), hm = D.querySelector('#gc-fh-tabs [data-t="home"]');
    if (jl && !jl.classList.contains('gc-fh') && hm && hm.getClientRects().length && Date.now() - (W.__gcBackHome || 0) > 3000) { W.__gcBackHome = Date.now(); hm.click(); guard(); return; } } catch (e) {}
"""
assert t.count(a) == 1, t.count(a)
open(p, 'w', encoding='utf-8', newline='').write(t.replace(a, b + a)); print('index.html: patched')
