#!/usr/bin/env python3
"""Idempotent patch PROPMGR (owner 12/21: the apartment / property manager customer portal — profiles, properties, yearly budget
items, unit turns, easy work requests with photos, a message board, every project in one place).

  python3 tools/patch_PROPMGR.py [index.html]

  1. Loads /propmgr-crm.js: 👤 Customer 360 of a "Property Manager" customer → 🏢 Property manager portal card (properties, budget
     items, open requests / unit turns, jobs by property, the boards, ✏️ Properties & budget).
  2. 💬 Messages: the 🏢 Property boards section on top (W._gcPmBoardHtml — loads once when Messages is drawn, ↻ to look again).
The portal side is portal-pm.js + portal.html; the server is netlify/functions/portal-pm.js + _lib/propmgr.js (+ portalreq.js).
Every anchor must occur exactly once (else nothing is written). A second run prints "already patched".
"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_PROPMGR__'
src = open(path, encoding='utf-8').read()
if MARK in src:
    print('already patched'); sys.exit(0)
EDITS = []
def once(old, new, label):
    EDITS.append((old, new, label))
LB = '<script src="lowbid-ui.js"></script>'
once(LB, LB.replace('lowbid-ui.js', 'propmgr-crm.js') + '   <!-- patch PROPMGR (' + MARK + '): 🏢 property manager card on Customer 360 + 🏢 Property boards in Messages -->\n' + LB, 'script')
M1 = "  if (W._gcJobMsgForYouHtml && !q) html = W._gcJobMsgForYouHtml() + html;   /* patch JOBMENTION: 🔔 For you */"
once(M1, "  if (W._gcPmBoardHtml && !q) { try { html = W._gcPmBoardHtml() + html; } catch (e) {} }   /* patch PROPMGR: 🏢 Property boards */\n" + M1, 'messages')
for old, new, label in EDITS:
    n = src.count(old)
    assert n == 1, ('PROPMGR anchor count != 1', label, n)
for old, new, label in EDITS:
    src = src.replace(old, new, 1)
open(path, 'w', encoding='utf-8').write(src)
print('PROPMGR: patched', path, '|', len(EDITS), 'edits')
