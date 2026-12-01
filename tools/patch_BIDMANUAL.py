#!/usr/bin/env python3
"""patch BIDMANUAL (owner 12/1) — the CRM side of "accept part of a bid / quote" and "bids we got outside the portal".
The CRM's 📨 Bids comparison (and the 🏗 Bid portal tab's bid list) read bid-hub.js subBids, which now gives a partly-accepted bid's
ACCEPTED amount (so the estimate line / 🏆 Award use only the accepted part) with partLabel "Partly accepted (2 of 3 · $X of $Y)", and
source 'manual' for a bid GrayCo entered from one that came in outside the portal. This shows both. Each anchor once; idempotent."""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch BIDMANUAL */'
if MARK in src:
    print('already patched'); sys.exit(0)
EDITS = [
  ("var SRC = { email: { ic: '✉️', l: 'bids@' }, portal: { ic: '🏗', l: 'Bid portal' }, subportal: { ic: '🔨', l: 'Sub portal' } };",
   "var SRC = { email: { ic: '✉️', l: 'bids@' }, portal: { ic: '🏗', l: 'Bid portal' }, subportal: { ic: '🔨', l: 'Sub portal' }, manual: { ic: '✍', l: 'Entered by GrayCo (not from portal)' } };   " + MARK),
  ("var SRC = { email: ['✉️', 'bids@'], portal: ['🏗', 'Bid portal'], subportal: ['🔨', 'Sub portal'] };",
   "var SRC = { email: ['✉️', 'bids@'], portal: ['🏗', 'Bid portal'], subportal: ['🔨', 'Sub portal'], manual: ['✍', 'Entered by GrayCo (not from portal)'] };   " + MARK),
  ("          + '<td class=\"num\">' + money(b.amount) + (b.isLow ? '<span class=\"lowtag\" data-be-low>⬇ Lowest</span>' : '') + readCell(b) + '</td>'",
   "          + '<td class=\"num\">' + money(b.amount) + (b.partial ? '<div class=\"mut\" data-be-part=\"' + esc(k) + '\">✂ accepted part of ' + money(b.bidAmount) + '</div>' : '') + (b.isLow ? '<span class=\"lowtag\" data-be-low>⬇ Lowest</span>' : '') + readCell(b) + '</td>'   " + MARK),
  ("'\" data-be-status=\"' + b.status + '\">' + { awarded: '🏆 Awarded', notselected: 'Not selected', pending: 'Pending' }[b.status] + '</span></td>'",
   "'\" data-be-status=\"' + b.status + '\">' + (b.partial && b.partLabel ? '✂ ' + esc(b.partLabel) : { awarded: '🏆 Awarded', notselected: 'Not selected', pending: 'Pending' }[b.status]) + '</span></td>'   " + MARK),
]
for a, _ in EDITS:
    assert src.count(a) == 1, ('anchor count != 1', a[:70], src.count(a))
for a, b in EDITS:
    src = src.replace(a, b)
open(path, 'w', encoding='utf-8').write(src)
print('patched', len(EDITS))
