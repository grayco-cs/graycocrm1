#!/usr/bin/env python3
"""patch ASKAI (owner 12/18): "✨ Ask AI" — a small, uniform button that LINKS to the company's own ChatGPT / Claude accounts.
Owner: "Make ChatGPT in the CRM too, it does good design work." → "The ask ai button can be our Claude account link or a link to our
chat gpt account". Gated by ROLE (⚙ Admin settings → ✨ Ask AI), never by a name. The CRM sends nothing to any AI.
  · index.html: two scripts are loaded right after the 🌐 portal-health script:
      /askai-core.js — the pure rules (the setting, role keys, the role-scoped "Copy this job for AI" summary)
      /askai-ui.js   — the top-bar button (desktop), the ☰ More row (phones), the menu, ⚙ Admin settings → ✨ Ask AI
  · docs/askai.sql (run once in Supabase) makes gc_kv "gc_askai_cfg" admin-written.
Idempotent: a second run says "already patched".
Usage: python3 tools/patch_ASKAI.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
TAGS = ('<script src="askai-core.js" id="gc-patch-askai-core" defer></script>'
        '<script src="askai-ui.js" id="gc-patch-askai-ui" defer></script>   <!-- ASKAI (owner 12/18): ✨ Ask AI — links to the company ChatGPT / Claude accounts + 📋 Copy this job for AI (role-scoped) -->\n')
if 'id="gc-patch-askai-ui"' in src:
    print('ASKAI: already patched ' + os.path.basename(path)); sys.exit(0)
ANCHOR = '<script src="portalhealth-ui.js" id="gc-patch-portalwatch" defer></script>\n'
k = src.find(ANCHOR)
assert k > -1 and src.count(ANCHOR) == 1, 'ASKAI: the portal-health script tag (the anchor) was not found exactly once'
e = k + len(ANCHOR)
out = src[:e] + TAGS + src[e:]
open(path, 'w', encoding='utf-8').write(out)
print('ASKAI: patched ' + os.path.basename(path))
