#!/usr/bin/env python3
"""patch FIRSTCODE (12/24) — the CRM page's part: the portal-link text a PM sends says a 6-digit code comes the first time.
The rest is in netlify/functions/portal-access.js + portal.js, portal.html, portal-i18n.js and portalhealth-ui.js.
  python3 tools/patch_FIRSTCODE.py [index.html]      a second run says "already patched"."""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
A = "(you will pick your own password the first time you sign in).'"
B = "(the first time, we send you a 6-digit code and you pick your own password).' /* patch FIRSTCODE */"
t = open(path, encoding='utf-8').read()
if B in t:
    print('already patched'); sys.exit(0)
assert t.count(A) == 1, 'anchor found %d times' % t.count(A)
open(path, 'w', encoding='utf-8').write(t.replace(A, B))
print('FIRSTCODE: patched ' + path)
