#!/usr/bin/env python3
"""HOMESEL (owner 12/17): 🏠 Home record & selections. The CRM side lives in its own files (homesel-core.js shared with the
portal and netlify/functions/homesel.js; homesel-ui.js the staff screen); this patch only loads them, right after patch
PORTALCHOICES (they hook patch CH's chips / hydrate the same way). Idempotent: run it again and nothing changes."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
s = open(p, encoding='utf-8').read()
TAG = ('<script src="homesel-core.js"></script><script src="homesel-ui.js"></script>   <!-- patch HOMESEL (__GC_PATCH_HOMESEL__): '
       '🏠 Home record & selections on the job\'s Customer portal card, ⏳ 6-month price chips in the 📚 Product library — staff only, by role -->')
if 'src="homesel-ui.js"' in s:
    print('HOMESEL already patched'); sys.exit(0)
i = s.find('<script id="gc-patch-portalchoices">')
if i < 0: print('HOMESEL: patch PORTALCHOICES not found'); sys.exit(1)
e = s.find('</script>', i)
if e < 0: print('HOMESEL: end of patch PORTALCHOICES not found'); sys.exit(1)
e += len('</script>')
s = s[:e] + '\n' + TAG + s[e:]
open(p, 'w', encoding='utf-8').write(s)
print('HOMESEL patched')
