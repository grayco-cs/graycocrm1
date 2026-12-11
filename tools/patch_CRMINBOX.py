#!/usr/bin/env python3
"""Idempotent patch CRMINBOX: 📥 Sent to CRM (crm@) — the review queue for everything e-mailed / forwarded to crm@grayco-cs.com.

1. tools/crminbox_tail.js goes in as <script id="gc-patch-crminbox"> right AFTER the gc-patch-invmail block (✅ Approvals:
   the cards above the tab's list and in the APPROVE list, the badge count, admins and the office only — by role);
2. patch MONEY's office read of the e-mailed invoices (bid-inbox?moneymail=1, already read every few minutes for admins and the
   office) hands the crm@ list it now carries to window._gcCrmInbox — so the badge needs no new poll.
Every find-string must occur exactly once. Usage: python3 tools/patch_CRMINBOX.py [index.html]
"""
import sys, os
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
HERE = os.path.dirname(os.path.abspath(__file__))
TAIL = open(os.path.join(HERE, 'crminbox_tail.js'), encoding='utf-8').read().rstrip('\n')
MARK = '__GC_PATCH_CRMINBOX__'
if MARK in src:
    print('already patched'); sys.exit(0)
assert '</script>' not in TAIL
INV_END = "try { console.log('[GC] 📥 Possible invoices from e-mail + 📭 Owner 1/Owner 2/office mail connection (patch INVMAIL)'); } catch (e) {}\n})();\n</script>\n"
EDITS = [
  (INV_END, INV_END + '<script id="gc-patch-crminbox">\n' + TAIL + '\n</script>\n'),
  ("""W._gcMoneyMailFetch = function(kvGetFallback){
  return fnJson().then(function(j){
""",
   """W._gcMoneyMailFetch = function(kvGetFallback){
  return fnJson().then(function(j){
    try { if (j && j.crm) { if (W._gcCrmInbox) W._gcCrmInbox.feed(j.crm); else W.__gcCrmFeed = j.crm; } } catch (e) {}   /* patch CRMINBOX: 📥 Sent to CRM (crm@) rides on this read */
"""),
]
for a, b in EDITS:
    assert src.count(a) == 1, ('find-string count != 1', a[:80], src.count(a))
    src = src.replace(a, b)
open(path, 'w', encoding='utf-8').write(src)
print('patched', path)
