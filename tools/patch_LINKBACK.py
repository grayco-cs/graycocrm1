#!/usr/bin/env python3
"""patch LINKBACK (12/28, after LINKOPEN): a tap on a link that names a screen is not the phone's Back button.
A new # in the address makes the browser tell the page about it in the same way as Back; the phone's Back code then said "Press Back again to
leave GrayCo", closed a page, or left the CRM when a second link came within 3 seconds. The link's own code now takes that message first.
Changes index.html and the block in tools/patch_LINKOPEN.py the same way. A second run says "already patched".
Usage: python3 tools/patch_LINKBACK.py [folder or index.html]"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(path): path = os.path.join(path, 'index.html')
OLD = "W.addEventListener('hashchange', go);\n"
NEW = "W.addEventListener('popstate', function(ev){ if (!ev.state && want()) ev.stopImmediatePropagation(); }, true);   /* __GC_PATCH_LINKBACK__: a new link in the address is not the phone's Back */\n" + OLD
done = 0
for f in (path, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'patch_LINKOPEN.py')):
    src = open(f, encoding='utf-8').read()
    if '__GC_PATCH_LINKBACK__' in src: continue
    assert src.count(OLD) == 1, f
    open(f, 'w', encoding='utf-8').write(src.replace(OLD, NEW)); done += 1
print('patched' if done else 'already patched')
