#!/usr/bin/env python3
"""patch LEADSRC-AUTO (owner 12/14, on a website "Commercial bid inquiry" lead-source card: "why is this a question, it's from our website").

  python3 tools/patch_LEADSRCAUTO.py [index.html]

A GrayCo lead is decided automatically — no ✅ Approvals card, logged "auto: company channel <name>", in money totals at once — when it
came in through a company channel (website form / website-intake / mkt-public, company phone / missed call / text, a company inbox such as
leads@ / bids@, plan room / bid board, ads / Google LSA, RoofScout, the Lead Inbox), no team member made it, and nothing ties it to a
person (no PM claim, no earlier lead / contact a team member brought in or typed in, not a team member's own mailbox or phone).
Anything else is still the Owner / Admin's question (the card now says why). Cards already waiting that meet the rule are closed from an
Owner / Admin's page through the normal card door (op lsdone, marked auto). ✏️ Edit Project gets an Owner / Admin "✏️ Change source" (logged).

The rule lives in netlify/functions/_lib/leadcheck.js and the page part in tools/leadsrc_tail.js; index.html carries both, word for word,
in <script id="gc-patch-leadsrc-check"> (patch LEADSRC). This patch re-syncs that block from the two files. A re-run prints
"already patched" (the block already holds the current files).
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_LEADSRC_AUTO__'
OPEN = '<script id="gc-patch-leadsrc-check">\n'

src = open(path, encoding='utf-8').read()
assert src.count(OPEN) == 1, 'run tools/patch_LEADSRC.py first (the lead-source block is missing)'
core = open(os.path.join(ROOT, 'netlify/functions/_lib/leadcheck.js'), encoding='utf-8').read().rstrip('\n')
tail = open(os.path.join(HERE, 'leadsrc_tail.js'), encoding='utf-8').read().rstrip('\n')
assert MARK in tail and 'patch LEADSRC-AUTO' in core, 'the rule files are not the LEADSRC-AUTO ones'
for x in (core, tail): assert '</script' not in x.lower(), 'no </script> inside the patch'
a = src.index(OPEN) + len(OPEN); b = src.index('\n</script>', a)
new = core + '\n' + tail
if src[a:b] == new:
    print('LEADSRCAUTO: already patched')
else:
    assert '__GC_PATCH_LEADSRC_CHECK__' in src[a:b], 'the lead-source block looks wrong'
    src = src[:a] + new + src[b:]
    assert src.count(MARK) == 1 and src.count(OPEN) == 1
    open(path, 'w', encoding='utf-8').write(src)
    print('LEADSRCAUTO: patched')
