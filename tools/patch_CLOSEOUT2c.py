#!/usr/bin/env python3
"""patch CLOSEOUT2c — owner 12/17 "drafts automatic, a person sends, no approval", on the 🚚 PO paper screen too:
  · a draft PO shows "📨 Send to <supplier>" (office, PMs, estimators — the server checks the role): the server e-mails the supplier now
    (netlify/functions/popaper.js 'send' — the same send as 📨 Send on Proposals → Supplier orders; no ✅ Approvals card).
  · ＋ New PO makes a draft only (no ✅ Approvals card); the words say so.
  · supplier_po cards already waiting in ✅ Approvals keep working.
Needs patch CLOSEOUT2b. Idempotent: marker __GC_PATCH_CLOSEOUT2c__; prints "already patched" on rerun.
Usage: python3 tools/patch_CLOSEOUT2c.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_CLOSEOUT2c__'
if MARK in src:
    print('CLOSEOUT2c: already patched'); sys.exit(0)
if '__GC_PATCH_CLOSEOUT2b__' not in src:
    print('CLOSEOUT2c: run tools/patch_CLOSEOUT2b.py first'); sys.exit(1)

def rep(old, new):
    global src
    n = src.count(old)
    if n != 1:
        print('CLOSEOUT2c: anchor found %d times: %r' % (n, old[:90])); sys.exit(1)
    src = src.replace(old, new)

rep("""    if (can.edit && st !== 'closed' && st !== 'void') h += '<button class="b" data-po="edit">✎ Edit</button>';""",
    """    if (can.edit && st !== 'closed' && st !== 'void') h += '<button class="b" data-po="edit">✎ Edit</button>';
    if (can.edit && st === 'draft') h += '<button class="b go" data-po="send">📨 Send to ' + esc(m.supplier.name) + '</button>';   /* patch CLOSEOUT2c __GC_PATCH_CLOSEOUT2c__ */""")
rep("""Draft — the supplier gets this copy as a PDF when it is approved in ✅ Approvals'""",
    """Draft — nothing goes to the supplier until someone taps 📨 Send; then they get this copy as a PDF right away (no approval)'""")
rep("""  if (a === 'move') { var to = t.getAttribute('data-v');""",
    """  if (a === 'send') { t.disabled = true; return call({ action: 'send', poId: V.d.po.id }).then(function(j){ after(j, (j && j.msg) || ('✅ Sent to ' + s(V.d.po.supplier))); }); }   /* patch CLOSEOUT2c */
  if (a === 'move') { var to = t.getAttribute('data-v');""")
rep("""'<div style="font-weight:800;margin-top:6px">＋ New PO (a draft — it waits in ✅ Approvals)</div>""",
    """'<div style="font-weight:800;margin-top:6px">＋ New PO (a draft — nothing is sent until you tap 📨 Send)</div>""")
rep("""(j.noEmail ? ' — the supplier has no order e-mail (Vendors)' : ' — it waits in ✅ Approvals')""",
    """(j.noEmail ? ' — the supplier has no order e-mail (Vendors)' : ' — tap 📨 Send when it is ready')""")

open(path, 'w', encoding='utf-8').write(src)
print('CLOSEOUT2c: patched')
