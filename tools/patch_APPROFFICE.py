#!/usr/bin/env python3
"""Idempotent patch APPROFFICE (owner 12/21: "admin definitely doesn't approve basic office type things like possible duplicates, that's
office"). index.html: a "Possible duplicate" card reads 🔗 Merge / nothing is sent (it said "Approve & send … to the customer").
Who sees it: apprslim-core.js officeBasic + tools/apprslim_block.js (tools/patch_APPRSLIM.py)."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
if 'patch APPROFFICE' in t:
    print('APPROFFICE: already patched'); sys.exit(0)
def once(a, b):
    global t
    assert t.count(a) == 1, ('APPROFFICE anchor', t.count(a), a[:90]); t = t.replace(a, b)
once("? { l: x.kind === 'portal_publish' ? ((W._gcSubSignLabel", "? { l: x.kind === 'dup_review' ? '🔗 Merge' /* patch APPROFFICE */ : x.kind === 'portal_publish' ? ((W._gcSubSignLabel")
once("mode: (x.kind === 'portal_publish' || realAdmin() || lastStep) ? 'confirm' : 'defer', what: x.kind === 'portal_publish' ?", "mode: (x.kind === 'portal_publish' || x.kind === 'dup_review' || realAdmin() || lastStep) ? 'confirm' : 'defer', what: x.kind === 'dup_review' ? 'The older one stays and the copy is archived. Nothing is sent to anyone.' : x.kind === 'portal_publish' ?")
once("  if (x.kind === 'bid_review') return 'Include: the bid counts", "  if (x.kind === 'dup_review') return 'Merge: the older one stays and the copy is archived. Deny: not a duplicate, both stay and it is never asked again. Nothing is sent to anyone.';   /* patch APPROFFICE */\n  if (x.kind === 'bid_review') return 'Include: the bid counts")
once("r.approve && !PEND[r.key] && r.kind !== 'portal_publish';", "r.approve && !PEND[r.key] && r.kind !== 'portal_publish' && r.kind !== 'dup_review';")
once("NO = /^(portal_publish|sub_contact|announcement|refcredit|refgift)$|^preq_|^mkt|social/;", "NO = /^(portal_publish|dup_review|sub_contact|announcement|refcredit|refgift)$|^preq_|^mkt|social/;")
once("  if ((r.src === 'queue' || x.kind) && !STAFF_ONLY.test(kind) && (CUST.test(kind)", "  if (kind === 'dup_review') return { t: 2, why: 'Records check' };   /* patch APPROFFICE */\n  if ((r.src === 'queue' || x.kind) && !STAFF_ONLY.test(kind) && (CUST.test(kind)")
open(p, 'w', encoding='utf-8').write(t)
print('APPROFFICE: patched')
