#!/usr/bin/env python3
"""patch NIGHTSCHED (overnight check 12/14 of the r233 schedule / approvals features).
1. 🧰 Schedule tools on the PHONE (field view) too. The owner asked for the schedule on top and the tools as a button row
   below it. r233 did that on the computer only: on a phone (where the PMs work) Weather day, Drive times, Sub schedules and
   Who's out still sat above the list, pushing the schedule half a screen down. The row (and its bottom-sheet drawer, which
   the SCHEDTOOLS CSS already has for phones) now works in the field view as well. tools/schedtools.js + its inlined copy.
   The 🏖 Who's out / 🚗 Drive times drawer was unusable on the real page (computer and phone): the card opened UNDER the dim
   backdrop (a tap on it closed it) and the ✕ Close bar was hidden under the search bar. Fixed (see SCHED below).
2. Two HTML comments in index.html closed early (`<!-- patch CARDSRC --> words -->`), so their words were printed as plain
   text at the very bottom of every CRM page. The words now sit inside their own comment (the patch markers are kept).
Idempotent: a second run prints "already patched"."""
import pathlib, sys
here = pathlib.Path(__file__).resolve().parent
idx = here.parent / 'index.html'
stj = here / 'schedtools.js'

OLD_FM = "  if (view() !== 'schedule' || ROOT.classList.contains('_fieldmode')) return null;\n  var main = D.querySelector('#root main') || D.querySelector('main'); if (!main) return null;"
NEW_FM = "  if (view() !== 'schedule') return null;   /* patch NIGHTSCHED: the phone (field view) gets the tools row below the schedule too */\n  var main = D.querySelector('#root main') || D.querySelector('main'); if (!main) return null;"
# the drawer: the page's own CSS (main{contain:…}) made <main> the frame of the "fixed" card, so the open card sat UNDER the dim
# backdrop (a tap on it closed it) and the ✕ Close bar sat under the search bar. While a card is open its holders (main and the boxes around it) drop
# the containment, the three layers go above the search bar, and the phone's page maker leaves the backdrop alone.
SCHED = [
    (OLD_FM, NEW_FM),
    ("+ '#gc-st-bd{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:9990}'",
     "+ '#gc-st-bd{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:10010}'"
     "\n    + 'html.gc-st-on #root:has(.gc-st-open),html.gc-st-on #root :has(.gc-st-open){contain:none!important}'   /* patch NIGHTSCHED: the open card is not framed by <main> or its holders */"),
    ("z-index:9992;font:800 16px Inter", "z-index:10012;font:800 16px Inter"),
    ("overflow:auto!important;z-index:9991!important;", "overflow:auto!important;z-index:10011!important;"),
    ("bd.id = 'gc-st-bd'; bd.setAttribute('data-gc-keep', '1');",
     "bd.id = 'gc-st-bd'; bd.setAttribute('data-gc-keep', '1'); bd.setAttribute('data-gc-pu-own', '1');   /* patch NIGHTSCHED: the phone's page maker leaves the backdrop alone */"),
]

CMT = [
    ('<!-- patch CARDSRC --> Made by on every approval card; hold words stop Approve &amp; send -->',
     '<!-- patch CARDSRC --> <!-- Made by on every approval card; hold words stop Approve &amp; send (patch NIGHTSCHED: comment closed properly) -->'),
    ('<!-- patch CARDSRC2 --> the Approvals viewer opens every file shape fresh; "File missing — upload again"; hold banner in the viewer -->',
     '<!-- patch CARDSRC2 --> <!-- the Approvals viewer opens every file shape fresh; "File missing — upload again"; hold banner in the viewer (patch NIGHTSCHED) -->'),
]

def fix_sched(text, where, block=None):
    """apply SCHED inside [block] (start, end) of text; returns (text, changed)"""
    a, b = block if block else (0, len(text))
    part, c = text[a:b], False
    for old, new in SCHED:
        if new in part:
            continue
        assert part.count(old) == 1, '%s: not found exactly once: %s' % (where, old[:50])
        part = part.replace(old, new); c = True
    return text[:a] + part + text[b:], c

changed = False
# tools/schedtools.js (the source the SCHEDTOOLS patch inlines)
j = stj.read_text(encoding='utf-8')
j2, c = fix_sched(j, 'tools/schedtools.js')
if c:
    stj.write_text(j2, encoding='utf-8'); changed = True

s = idx.read_text(encoding='utf-8')
start = s.find('<script id="gc-patch-schedtools">')
assert start > -1, 'the SCHEDTOOLS script is not in index.html'
end = s.find('</script>', start)
s, c = fix_sched(s, 'index.html', (start, end))
changed = changed or c
for old, new in CMT:
    if new in s:
        continue
    assert s.count(old) == 1, 'comment not found exactly once: ' + old[:40]
    s = s.replace(old, new); changed = True
if not changed:
    print('already patched'); sys.exit(0)
idx.write_text(s, encoding='utf-8')
print('patched')
