#!/usr/bin/env python3
"""patch BIDSHOW (owner 12/9: "i know we have bids that was sent here some to the bids@ email some manual, where are they") — the CRM side.
Leads -> 📨 Sub bids: an e-mailed bid the server now puts on a bid job because the e-mail names it EXACTLY (bid id / PO / full project name /
street address; netlify/functions/_lib/bidshow.js, read at load time) says so ("✓ on the bid site"); one still unsure keeps a one-tap
"Attach to bid…" picker (was "Put on bid job →"). Each anchor once; idempotent."""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch BIDSHOW */'
if MARK in src:
    print('already patched'); sys.exit(0)
EDITS = [
  ("'<select data-sbj=\"' + esc(x.id) + '\"><option value=\"\">' + (x.jobId ? 'Change job…' : 'Put on bid job →') + '</option>'",
   "'<select data-sbj=\"' + esc(x.id) + '\"><option value=\"\">' + (x.jobId ? 'Change job…' : 'Attach to bid…') + '</option>'   " + MARK),
  ("  var job = x.jobId ? '<b>' + esc(x.jobTitle || x.jobId) + '</b>' + (x.match ? ' <span class=\"em\">(' + esc(x.match) + ')</span>' : '')",
   "  var job = x.jobId ? '<b>' + esc(x.jobTitle || x.jobId) + '</b>' + (x.match ? ' <span class=\"em\">(' + esc(x.match) + ')</span>' : '') + (x.autoMatched ? ' <span class=\"em\" data-sb-auto=\"' + esc(x.id) + '\">✓ on the bid site</span>' : '')"),
]
for a, _ in EDITS:
    assert src.count(a) == 1, ('anchor count != 1', a[:70], src.count(a))
for a, b in EDITS:
    src = src.replace(a, b)
open(path, 'w', encoding='utf-8').write(src)
print('patched', len(EDITS))
