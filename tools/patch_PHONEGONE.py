#!/usr/bin/env python3
"""patch PHONEGONE — the ⚙ Admin card "<a PM> (Project Manager) has no phone number" only when the number is really missing
(owner 12/10, after PEOPLEKEEP went live: the card came back for the Project Manager — "again wtf" — while the cloud's people list
had his number, typed and stamped).

  python3 tools/patch_PHONEGONE.py [repo-dir]

Cause (reproduced in tools/tests/test_PHONEGONE.mjs):
  • ⚙ Admin's data-quality card (patch ADM, warnings(): "PM with no phone") was worked out from this computer's own copy of the
    people list the moment Admin was drawn — before that copy had been checked against the cloud. A computer that opens with an
    older copy (closed or asleep while the number was typed elsewhere; its start-up sweeps re-stamp every row of it "now") showed
    the card until its first pull came in. The number was never gone from the cloud (the pull put it back; PEOPLEKEEP keeps it).
  • the card looked at the Phone field only; the 👤 Employees list (STAFFPHONE) shows the number from the 🔔 Cell for texts
    number, Phone, cell, mobile, … — the card could say "no phone number" next to a row that shows one.

What this changes in index.html:
  • a new block (tools/phonegone_block.js) right before ADM's (Admin draws its cards while the rest of the page still loads, so
    the rule must be there first): window._gcPmPhoneMissing(u) — true only once this page has checked
    its people list against the cloud (a pull got through), and when neither the Employees list's number (window._gcStaffPhone),
    the record's own number fields, nor the cloud's copy as last read by a pull has a number; window._gcPmPhoneSig();
  • ADM warnings(): the PM card asks window._gcPmPhoneMissing (fallback: the Phone field, as before);
  • ADM tick(): the cards are drawn again when _gcPmPhoneSig() changes (the first pull got through, the cloud copy was read, the
    🔔 numbers came in) — not only when the people list changes.
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, '..')
MARK = '__GC_PATCH_PHONEGONE__'
P_HTML = os.path.join(ROOT, 'index.html')
BLOCK = open(os.path.join(HERE, 'phonegone_block.js'), encoding='utf-8').read()
assert MARK in BLOCK

html = open(P_HTML, encoding='utf-8').read()
if MARK in html:
    print('already patched')
    sys.exit(0)


def rep(text, old, new, what):
    n = text.count(old)
    assert n == 1, (what, n)
    return text.replace(old, new)


# 1. the block, right before ADM's (defined before Admin's cards are first drawn while the page loads)
ADM = '<script id="gc-patch-adm">'
html = rep(html, ADM, BLOCK.rstrip('\n') + '\n' + ADM, 'before ADM')

# 2. ⚙ Admin → the "PM with no phone" card: only when the number is missing everywhere, once checked against the cloud
html = rep(html,
           "act.filter(function(u){ return /project manager|^pm$/i.test(s(u.role)) && !s(u.phone); }).forEach(function(u){",
           "act.filter(function(u){ return /project manager|^pm$/i.test(s(u.role)) && (typeof W._gcPmPhoneMissing === 'function' ? W._gcPmPhoneMissing(u) : !s(u.phone)); }).forEach(function(u){   /* patch PHONEGONE */",
           'pm card')

# 3. ⚙ Admin's tick: the cards are drawn again when what the PM card depends on changes
html = rep(html,
           "if (top && (!top.children.length || u !== lastUsers || D.getElementById('_gcCCRed') !== top.__red)) { lastUsers = u; top.__red = D.getElementById('_gcCCRed'); paintTop(); }",
           "var pgSig = typeof W._gcPmPhoneSig === 'function' ? W._gcPmPhoneSig() : '';   /* patch PHONEGONE */\n"
           "    if (top && (!top.children.length || u !== lastUsers || D.getElementById('_gcCCRed') !== top.__red || pgSig !== top.__pg)) { lastUsers = u; top.__red = D.getElementById('_gcCCRed'); top.__pg = pgSig; paintTop(); }",
           'adm tick')

open(P_HTML, 'w', encoding='utf-8').write(html)
print('patched PHONEGONE')
