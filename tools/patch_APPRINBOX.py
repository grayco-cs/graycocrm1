#!/usr/bin/env python3
"""patch APPRINBOX — ONE Approvals inbox for every role (owner 12/13: "Everything automated; people only review and approve").

  python3 tools/patch_APPRINBOX.py [index.html]

What it does to index.html (each step guarded by its own marker; a second run prints "already patched"):
  1. copies netlify/functions/_lib/apprrisk.js (the one risk map, shared with the server) to /apprrisk-core.js and loads it, plus
     /apprinbox.js (the inbox screen: cards from netlify/functions/appr-inbox.js, one-tap approve + 5-second Undo, batch for Low risk,
     ⚙ Auto-approve rules, #inbox=<key> deep link from the phone push);
  2. AUTOAPPROVE's page copy of the Feb 1 rule (window._gcAutoAp.excluded) gets the same owner decision as _lib/autoappr.js: never
     anything customer-facing (allowlist: lead_good_text), subs / suppliers wait, High risk never (fail closed while the file loads);
  3. APOFFICE4's page copy of the office kinds gets lead_good_text and customer_welcome (same as _lib/office-kinds.js);
  4. the 📋 Approvals tab header gets a "📥 Open the Approvals inbox" button.
"""
import os, sys, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

# the shared file (always refreshed; identical copy checked by the test)
lib = os.path.join(ROOT, 'netlify', 'functions', '_lib', 'apprrisk.js')
dst = os.path.join(os.path.dirname(os.path.abspath(path)), 'apprrisk-core.js')
copied = False
if not os.path.exists(dst) or open(lib, encoding='utf-8').read() != open(dst, encoding='utf-8').read():
    shutil.copyfile(lib, dst); copied = True

def rep(old, new, mark):
    global src
    if mark in src:
        return
    assert src.count(old) == 1, (mark, src.count(old))
    src = src.replace(old, new)

# 1. load the shared risk map + the inbox
A = '<script src="statelic-core.js"></script>   <!-- patch STATELIC: shared with netlify/functions/_lib/statetax.js -->'
rep(A, A + '\n<script src="apprrisk-core.js"></script>   <!-- patch APPRINBOX: the one risk map, shared with netlify/functions/_lib/apprrisk.js -->\n<script src="apprinbox.js" defer></script>   <!-- patch APPRINBOX: the Approvals inbox -->',
    'src="apprinbox.js"')

# 2. the Feb 1 rule, page copy
rep("  if (k === 'bid_review') return 'estimator';   /* patch BIDPDF2: a bid with no PDF waits for the estimator */\n  if (x && x.autoFailed) return 'failed';\n  return '';",
    "  if (k === 'bid_review') return 'estimator';   /* patch BIDPDF2: a bid with no PDF waits for the estimator */\n  if (x && x.autoFailed) return 'failed';\n"
    "  if (!W._gcApprRisk) return 'customer';   /* APPRINBOX: fail closed until the shared risk map is loaded */\n"
    "  { var rkA = W._gcApprRisk.autoBlock(x, c); if (rkA) return rkA; }   /* APPRINBOX (owner 12/13): never customer-facing (allowlist lead_good_text), subs wait, High never */\n"
    "  return '';",
    "W._gcApprRisk.autoBlock(x, c)")

# 3. the office kinds, page copy
rep('"w9_reply"];', '"w9_reply","lead_good_text","customer_welcome"];', '"w9_reply","lead_good_text","customer_welcome"]')

# 4. the 📋 Approvals tab: the inbox button
rep("    + '<div class=\"apx-h\"><h2>📋 Approvals</h2><div class=\"apx-sub\">",
    "    + '<div class=\"apx-h\"><h2>📋 Approvals</h2><button type=\"button\" class=\"apx-b go\" data-gc-inbox-open=\"1\" style=\"margin:4px 0 6px\">📥 Open the Approvals inbox</button><div class=\"apx-sub\">",
    'data-gc-inbox-open="1"')

if src == orig:
    print('already patched' + (' (apprrisk-core.js refreshed)' if copied else ''))
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched APPRINBOX')
