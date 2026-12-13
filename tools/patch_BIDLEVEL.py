#!/usr/bin/env python3
"""patch BIDLEVEL — SUB BID LEVELING (staff only).

  python3 tools/patch_BIDLEVEL.py [index.html]

For one bid job + one trade: every sub's bid side by side against the scope checklist (the bid package / plans reading / takeoff, or a
staff-editable list), each cell Included / Excluded / Not mentioned / Allowance / Alternate, MISSING SCOPE in red, staff-entered plugs
(blank until typed — never invented), the leveled total, the low leveled bid, spread %, outliers, each sub's qualifications / exclusions,
a printable owner-review sheet, and 🏆 Award through the existing 📊 All bids award flow.

  · loads /bidlevel-core.js (shared with the server) and /bidlevel-ui.js (window._gcBidLevel) next to the other shared files;
  · 📊 All bids (patch BIDEST draw): each trade's header gets "⚖ Level bids".
Server: netlify/functions/bid-hub.js (GET ?level= / POST op 'level' → netlify/functions/_lib/bidlevel.js). Staff only: bid-hub answers
GrayCo staff only; the leveling is kept in sp_rows collection 'bidlevels' (server-only table). No SQL to run.
Every step is guarded by its own marker; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

def rep(old, new, mark):
    global src
    if mark in src:
        return
    assert src.count(old) == 1, ('BIDLEVEL anchor', src.count(old), old[:80])
    src = src.replace(old, new)

# 1. the shared core + the page (next to the other shared files)
rep('<script src="trades-core.js"></script>',
    '<script src="bidlevel-core.js"></script>   <!-- patch BIDLEVEL: ⚖ sub bid leveling — the shared rules (the server uses the same file) -->'
    '\n<script src="bidlevel-ui.js"></script>   <!-- patch BIDLEVEL: ⚖ Level bids (staff only) — window._gcBidLevel -->'
    '\n<script src="trades-core.js"></script>',
    'src="bidlevel-ui.js"')

# 2. 📊 All bids: ⚖ Level bids on each trade
rep("(g.awarded ? ' · 🏆 awarded' : '') + '</span></div>'",
    "(g.awarded ? ' · 🏆 awarded' : '') + '</span>'"
    " + '<button type=\"button\" class=\"b\" data-lvl-open=\"1\" data-job=\"' + esc(UI.jobId) + '\" data-trade=\"' + esc(g.key === '~none' ? '' : g.trade) + '\" title=\"Every bid side by side against the scope checklist, plugs for missing scope, the leveled totals (staff only)\">⚖ Level bids</button>' /*BIDLEVEL*/"
    " + '</div>'",
    '/*BIDLEVEL*/')

if src == orig:
    print('BIDLEVEL: already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('BIDLEVEL: patched')
