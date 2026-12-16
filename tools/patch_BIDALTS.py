#!/usr/bin/env python3
"""patch BIDALTS (owner 12/16: "when people are putting in bids on bid site, they can put in their base bid and have a section for
alternates ... I can see base bids as the price on my bids but I need to click their bid and see alternates too and all the PDFs").
index.html: (1) loads /bidalts-ui.js after subtakeoff-ui.js; (2) 📊 All bids (W._gcBidEst draw) calls W._gcBidAlts.wire(box, bids, jobId,
keyOf) after its other decorators: the base bid stays the Amount, a "+N alts" chip, 🔍 Bid details (alternates, base ± each, every file with
Open / Download, notes, revisions) and "Include chosen alternates in totals". Idempotent: a second run prints "already patched"."""
import os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = os.path.join(ROOT, 'index.html')
MARK = 'patch BIDALTS'
TAG_AFTER = '<script src="subtakeoff-ui.js"></script>   <!-- patch SUBTKVIEW: 📐 Their takeoff on 📊 All bids (staff by role, read only) — window._gcSubTk -->'
TAG = '\n<script src="bidalts-ui.js"></script>   <!-- patch BIDALTS: base bid + "+N alts" chip + 🔍 Bid details on 📊 All bids (staff only) — window._gcBidAlts -->'
HOOK_AFTER = "  try { if (W._gcSubTk && UI.jobId) W._gcSubTk.paint(box, UI.jobId); } catch (e) {}"
HOOK = "\n  try { if (W._gcBidAlts && UI.bids) W._gcBidAlts.wire(box, UI.bids, UI.jobId, keyOf); } catch (e) {}   /* patch BIDALTS: \"+N alts\" chip, 🔍 Bid details (alternates, files, notes), alternates in totals */"


def main():
    s = open(PAGE, encoding='utf-8').read()
    if MARK in s:
        print('BIDALTS: already patched'); return
    if s.count(TAG_AFTER) != 1:
        sys.exit('BIDALTS: the subtakeoff-ui.js script tag was not found exactly once')
    if s.count(HOOK_AFTER) != 1:
        sys.exit('BIDALTS: the 📊 All bids SUBTKVIEW decorator line was not found exactly once')
    i = s.find(HOOK_AFTER)
    j = s.index('\n', i)   # the hook goes on its own line after that whole line
    s = s[:j] + HOOK + s[j:]
    s = s.replace(TAG_AFTER, TAG_AFTER + TAG, 1)
    open(PAGE, 'w', encoding='utf-8').write(s)
    print('BIDALTS: patched index.html')


if __name__ == '__main__':
    main()
