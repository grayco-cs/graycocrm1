#!/usr/bin/env python3
"""patch BIDSURE: the staff bid portal's daily questions (Public / Private, Close bidding, Archive, take a file off, addendum, leads put on the
bid portal together) are asked on the page, not in a browser box. The words are the same. Changes index.html. Idempotent."""
import os, sys
p = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
O = '(W._gcOk||W.confirm)('
R = [(q, q.replace('W.confirm(', O)) for q in (
  "if (mode === 'public' && !W.confirm('Make this bid job PUBLIC?", "if (mode === 'public' && !W.confirm('Make \"' + j.title", "if (mode === 'private' && !quiet && !W.confirm('Make \"' + j.title",
  "if (a === 'closebid' && !W.confirm('⏸ Close bidding on \"'", "var oj = jobOf(job); if (!W.confirm('🗄 Archive \"' + oj.title", "if (a === 'rmplan') { if (!W.confirm('Take this file off the bid job?",
  "waits on ✅ Approvals.' : '');\n    if (!W.confirm(msg)) return;", "    if (!W.confirm('Save addendum #' + en")]
R += [
  ("  if (a === 'cleanup') {   /* patch BIDPOST */\n    return fn('bid-hub', { op: 'cleanup', dry: true }).then(function(r){", "  if (a === 'cleanup') {   /* patch BIDPOST; BIDSURE */\n    return fn('bid-hub', { op: 'cleanup', dry: true }).then(async function(r){"),
  ("      if (!W.confirm('Archive ' + r.count + ' auto-added", "      if (!await W._gcSure('Archive ' + r.count + ' auto-added"),
  ("function bulkPost(ids){\n", "async function bulkPost(ids){   /* patch BIDSURE: asked on the page */\n"),
  ("  if (!W.confirm('📢 Put ' + ok.length", "  if (!await W._gcSure('📢 Put ' + ok.length"),
]
t = open(p, encoding='utf-8', newline='').read(); n = 0
for a, b in R:
    if b in t: continue
    if t.count(a) != 1: sys.exit('BIDSURE: %d of: %s' % (t.count(a), a[:100]))
    t = t.replace(a, b); n += 1
if n: open(p, 'w', encoding='utf-8', newline='').write(t)
print('BIDSURE patched %d' % n if n else 'BIDSURE already patched')
