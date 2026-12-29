#!/usr/bin/env python3
"""patch STAYBEHIND (owner 12/29, picture of Projects with the To-Do's "Also waiting" strip on top: "shouldnt be on every page"): the strip is
   hidden the moment the To-Do is not on the screen (it was taken away only every 2.5 s). The Google Drive box: drivepub-crm.js. Idempotent."""
import os
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
t = open(P, encoding='utf-8', newline='').read()
OLD = "> #gc-sl-todo{order:30;margin-top:10px}';"
NEW = "> #gc-sl-todo{order:30;margin-top:10px}.gc-main-in:not(:has(> #_todoMount)) > #gc-tt2{display:none!important}';   /* patch STAYBEHIND */"
if NEW in t: print('already patched')
else:
    assert t.count(OLD) == 1, t.count(OLD)
    open(P, 'w', encoding='utf-8', newline='').write(t.replace(OLD, NEW)); print('patched')
