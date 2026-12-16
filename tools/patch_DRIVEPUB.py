#!/usr/bin/env python3
"""patch DLFIX-DRIVE (owner 12/16): the CRM's ✅ Approvals shows "🔗 Make these Google Drive links viewable by anyone" for the admin and office
roles (drivepub-crm.js: 📂 Open in Drive + ✅ Done, which checks the link again). Adds one script tag after apology-crm.js.
Idempotent: a second run prints "already patched"."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = os.path.join(ROOT, 'index.html')
TAG = '<script src="drivepub-crm.js" id="gc-patch-drivepub" defer></script>   <!-- DLFIX-DRIVE (owner 12/16): ✅ Approvals — 🔗 Drive links to make viewable by anyone (admin + office; ✅ Done re-checks) -->'
def main():
    s = open(PAGE, encoding='utf-8').read()
    if 'id="gc-patch-drivepub"' in s:
        print('DRIVEPUB: already patched'); return
    anchor = '<script src="apology-crm.js" id="gc-patch-apology" defer></script>'
    i = s.find(anchor)
    if i < 0: sys.exit('DRIVEPUB: anchor (apology-crm.js script tag) not found')
    j = s.find('\n', i)
    s = s[:j + 1] + TAG + '\n' + s[j + 1:]
    open(PAGE, 'w', encoding='utf-8').write(s)
    print('DRIVEPUB: patched index.html (drivepub-crm.js)')
if __name__ == '__main__':
    main()
