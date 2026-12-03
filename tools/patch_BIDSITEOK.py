#!/usr/bin/env python3
"""patch BIDSITEOK (owner 12/3) — the CRM's 📨 Sub bids list (bids e-mailed to bids@):
   · an unmatched bid's one-tap job picker reads "Put on bid job →" (picking a job puts the bid on that job's bid site — the
     bid site reads the e-mailed bid at load time; nothing is copied)
   · a bid forwarded to bids@ by GrayCo staff shows who forwarded it ("✉ forwarded by …"); the bidder is the original sender
   Idempotent: each anchor must be there exactly once; a second run changes nothing.
   Usage: python3 tools/patch_BIDSITEOK.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch BIDSITEOK */'

EDITS = [
    ("(x.jobId ? 'Change job…' : 'Pick the bid job…')",
     "(x.jobId ? 'Change job…' : 'Put on bid job →')"),
    ("  var who = x.sub ? (x.sub.company ? esc(x.sub.company) + ' · ' : '') + esc(x.sub.name) + ' <span class=\"em\">' + esc(x.sub.email) + '</span>' : '';\n",
     "  var who = x.sub ? (x.sub.company ? esc(x.sub.company) + ' · ' : '') + esc(x.sub.name) + ' <span class=\"em\">' + esc(x.sub.email) + '</span>' : '';\n"
     "  if (x.fwdBy && x.fwdBy.email) who += ' <span class=\"em\" data-sb-fwd=\"' + esc(x.id) + '\">· ✉ forwarded by ' + esc(x.fwdBy.name || x.fwdBy.email) + '</span>';   " + MARK + "\n"),
]

if MARK in src:
    for old, new in EDITS:
        assert src.count(new) == 1, ('patched text not found once', new[:60])
    print('already patched'); sys.exit(0)
for old, new in EDITS:
    assert src.count(old) == 1, ('anchor count != 1', old[:60], src.count(old))
for old, new in EDITS:
    src = src.replace(old, new)
open(path, 'w', encoding='utf-8').write(src)
print('patched', len(EDITS), 'places')
