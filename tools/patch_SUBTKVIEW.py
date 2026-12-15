#!/usr/bin/env python3
"""patch SUBTKVIEW (owner 12/15): GrayCo staff see each sub's own takeoff on a bid job in the CRM — read only, by role.
index.html: (1) loads /planmeasure-core.js (the same math + PDF / CSV files the sub gets) and /subtakeoff-ui.js after bidlevel-ui.js;
(2) 📊 All bids (W._gcBidEst draw) calls W._gcSubTk.paint(box, jobId) after its other decorators: the "📐 Subs' takeoffs" bar and
"📐 Their takeoff" on each bid row. Idempotent: a second run prints "already patched"."""
import os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = os.path.join(ROOT, 'index.html')
MARK = 'patch SUBTKVIEW'
TAGS_AFTER = '<script src="bidlevel-ui.js"></script>   <!-- patch BIDLEVEL: ⚖ Level bids (staff only) — window._gcBidLevel -->'
TAGS = ('\n<script src="planmeasure-core.js"></script>   <!-- patch SUBTKVIEW: the plan-measure math + PDF / CSV (the bid site uses the same file) -->'
        '\n<script src="subtakeoff-ui.js"></script>   <!-- patch SUBTKVIEW: 📐 Their takeoff on 📊 All bids (staff by role, read only) — window._gcSubTk -->')
HOOK_AFTER = '  try { if (W._gcBidAmt && UI.bids) W._gcBidAmt.wire(box, UI.bids, UI.jobId); } catch (e) {}'
HOOK = '\n  try { if (W._gcSubTk && UI.jobId) W._gcSubTk.paint(box, UI.jobId); } catch (e) {}   /* patch SUBTKVIEW: 📐 the subs\' own takeoffs (staff by role, read only) */'


def main():
    s = open(PAGE, encoding='utf-8').read()
    if MARK in s:
        print('SUBTKVIEW: already patched'); return
    if s.count(TAGS_AFTER) != 1:
        sys.exit('SUBTKVIEW: the bidlevel-ui.js script tag was not found exactly once')
    i = s.find(HOOK_AFTER)
    if i < 0 or s.count(HOOK_AFTER) != 1:
        sys.exit('SUBTKVIEW: the 📊 All bids decorator line was not found exactly once')
    j = s.index('\n', i)   # the hook goes on its own line after that whole line
    s = s[:j] + HOOK + s[j:]
    s = s.replace(TAGS_AFTER, TAGS_AFTER + TAGS, 1)
    open(PAGE, 'w', encoding='utf-8').write(s)
    print('SUBTKVIEW: patched index.html')


if __name__ == '__main__':
    main()
