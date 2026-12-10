#!/usr/bin/env python3
"""patch NOTIFYONCE (owner 12/10: "i only need to see notifications in one place typically"): the ⚡ Automations row "notify_once"
(default ON, "One place per notification (owner 12/10)") in the page. The page carries netlify/functions/_lib/automations.js word for
word between /* AUTOREG-BEGIN */ and /* AUTOREG-END */ (patch AUTOPANEL), so this copies that file in again.
Idempotent; every marker must occur exactly once.  Usage: python3 tools/patch_NOTIFYONCE.py [index.html]"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
reg = open(os.path.join(here, '..', 'netlify', 'functions', '_lib', 'automations.js'), encoding='utf-8').read()
assert reg.count("['notify_once', 'staff', 'B', 0, 1, 'server',") == 1, 'the registry must carry the notify_once row once'
assert "'One place per notification (owner 12/10)'" in reg
src = open(path, encoding='utf-8').read()
B, E = '/* AUTOREG-BEGIN */\n', '/* AUTOREG-END */'
assert src.count(B) == 1 and src.count(E) == 1, ('AUTOREG markers', src.count(B), src.count(E))
b = src.index(B) + len(B); e = src.index(E)
assert b < e
if src[b:e] == reg:
    print('already patched'); sys.exit(0)
src = src[:b] + reg + src[e:]
assert src.count("['notify_once', 'staff'") == 1
open(path, 'w', encoding='utf-8').write(src)
print('patched: ⚡ Automations registry (notify_once) copied into the page')
