#!/usr/bin/env python3
"""patch MAILGUARD — ⚙ Admin → 🛡 Security — mail & attack guard (owner 12/14: "We need to take precautions for hacking and people
and AI doing things to our open CRM").

  python3 tools/patch_MAILGUARD.py [index.html]

Adds ONE script tag after the 🧩 Plan & modules script (gc-features.js): /mailguard-ui.js — the Admin section (quarantine, blocks,
paused addresses / automations, incidents, limits). The rules live on the server (netlify/functions/_lib/mailguard.js,
_lib/pubguard.js). A re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = 'mailguard-ui.js'
if MARK in src:
    print('already patched')
    sys.exit(0)
OLD = '<script src="gc-features.js"></script>'
assert src.count(OLD) == 1, src.count(OLD)
i = src.index(OLD) + len(OLD)
j = src.index('\n', i)
src = src[:j + 1] + '<script src="mailguard-ui.js" defer></script>   <!-- patch MAILGUARD: ⚙ Admin → 🛡 Security — mail & attack guard (quarantine, blocks, limits; Admins) -->\n' + src[j + 1:]
open(path, 'w', encoding='utf-8').write(src)
print('patched MAILGUARD')
