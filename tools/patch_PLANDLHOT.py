#!/usr/bin/env python3
"""patch PLANDLHOT (owner 12/14): the CRM's ✅ Approvals shows the 🙏 "Resend invites — apology" card for Admins (apology-crm.js; the
same list and Send as the bid site's card). Adds one script tag after planaccess.js. Idempotent: a second run prints "already patched"."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = os.path.join(ROOT, 'index.html')
TAG = '<script src="apology-crm.js" id="gc-patch-apology" defer></script>   <!-- PLANDLHOT (owner 12/14): ✅ Approvals — 🙏 Resend invites — apology (Admins; nothing sends until Send) -->'
def main():
    s = open(PAGE, encoding='utf-8').read()
    if 'id="gc-patch-apology"' in s:
        print('PLANDLHOT: already patched'); return
    anchor = '<script src="planaccess.js" id="gc-patch-planaccess" defer></script>'
    i = s.find(anchor)
    if i < 0: sys.exit('PLANDLHOT: anchor (planaccess.js script tag) not found')
    j = s.find('\n', i)
    s = s[:j + 1] + TAG + '\n' + s[j + 1:]
    open(PAGE, 'w', encoding='utf-8').write(s)
    print('PLANDLHOT: patched index.html (apology-crm.js)')
if __name__ == '__main__':
    main()
