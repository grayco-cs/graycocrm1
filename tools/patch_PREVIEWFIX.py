#!/usr/bin/env python3
"""patch PREVIEWFIX + PORTALOPEN: portal.html loads the new portal-app.js (the "waiting for approval" page gets 📋 Open my jobs & plans —
a sub who signed up and is not approved yet can see their invited jobs, open the plans and bid; GrayCo's approval gates the award).
Only the APP_JS version string changes. Idempotent: a second run prints "already patched"."""
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = os.path.join(ROOT, 'portal.html')
NEW = "var APP_JS = '/portal-app.js?v=33.358-portalopen'"
def main():
    s = open(PAGE, encoding='utf-8').read()
    if NEW in s:
        print('PREVIEWFIX: already patched'); return
    pat = re.compile(r"var APP_JS = '/portal-app\.js\?v=[^']+'")
    if len(pat.findall(s)) != 1: sys.exit('PREVIEWFIX: expected exactly one APP_JS line in portal.html')
    s = pat.sub(NEW, s)
    open(PAGE, 'w', encoding='utf-8').write(s)
    print('PREVIEWFIX: patched portal.html → ' + NEW)
if __name__ == '__main__':
    main()
