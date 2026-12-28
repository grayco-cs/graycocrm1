#!/usr/bin/env python3
"""patch OUTJOBS (12/28): only the job list puts a waiting change onto a copy that comes in, and only there "sent" waits for the office's word. Bills and the other lists stay as they were:
their two copies are joined by their own rules, and a waiting payment put onto a newer copy of the bill is what brought a taken-off payment back. localsafe.js. Idempotent.
usage: python3 tools/patch_OUTJOBS.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def go(name, pairs):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch OUTJOBS' in t: print(name + ': already patched'); return
    for a, b in pairs:
        if t.count(a) != 1: print('patch_OUTJOBS: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched OUTJOBS')
go('localsafe.js', [
 ("onPull(); if (TRACK[k]) again(k);", "onPull(); if (k === 'projects') again(k);   /* patch OUTJOBS: the job list only */"),
 ("  if (e.id === '*' || !Array.isArray(list)) return true;\n  if (UPOK", "  if (k !== 'projects' || e.id === '*' || !Array.isArray(list)) return true;   /* patch OUTJOBS: the other lists as before */\n  if (UPOK")])
