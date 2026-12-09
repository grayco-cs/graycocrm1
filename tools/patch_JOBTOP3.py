#!/usr/bin/env python3
"""patch JOBTOP3 (r159, test_JOBTOP): two desk job-page cards broke the owner's JOBTOP layout (11/02: the job header, the
  summary strip and the tab bar are the first blocks; every other card is in "Job tools" (#gc-job-widgets, window._gcJobBox)
  under the tab content, and nothing is inserted above the tab bar):
    · OWNRULES' "Margin and costs to confirm" card (#gc-ownrules-job) went right after the money tiles, between the summary
      strip and the tab bar;
    · BIGPLANS' plan-set card (#gc-bp-card) sat loose between the tab content and Job tools (BPLOWER, 12/3).
  Both now go into Job tools, like ROOFTOP's roof-measure card. When the page has no "← All Projects" button to anchor that
  container, each card goes where it went before. Nothing else changes (contents, when they show, their clicks).
  #gc-jf-why (the "why is this tab empty" line) stays right under the tab bar on purpose: it explains the open tab, and JOBTOP
  allows it there (after the tab bar, before Job tools).
Keeps tools/ownrules_tail.js and tools/bigplans_block.js in sync (the same anchors).
Idempotent: each anchor once; "already patched" on a re-run.   Usage: python3 tools/patch_JOBTOP3.py [index.html]"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
MARK = '/* JOBTOP3: this desk card goes into Job tools (#gc-job-widgets), never between the summary strip and the tab bar */'
BACK = ("var back = null; Array.prototype.forEach.call(D.querySelectorAll('main button'), function(b){ if (!back && /^\\s*←\\s*All Projects\\s*$/.test(b.textContent || '')) back = b; }); "
        "var jbox = back && typeof W._gcJobBox === 'function' ? W._gcJobBox(back) : null;")
OWN = [  # OWNRULES: the margin / costs-to-confirm card
  ("""  var p = proj(JOB.pid); if (!p) return;
  if (!el || el.previousElementSibling !== g) {
    if (el) el.remove(); css();""",
   """  var p = proj(JOB.pid); if (!p) return;
  """ + MARK + """
  """ + BACK + """
  if (jbox && el && el.parentNode !== jbox) jbox.appendChild(el);
  if (!el || (jbox ? el.parentNode !== jbox : el.previousElementSibling !== g)) {
    if (el) el.remove(); css();"""),
  ("""    g.parentNode.insertBefore(el, g.nextSibling); el.addEventListener('click', onClick); JOB.sig = '';""",
   """    if (jbox) jbox.appendChild(el); else g.parentNode.insertBefore(el, g.nextSibling); el.addEventListener('click', onClick); JOB.sig = '';"""),
]
BP = [  # BIGPLANS: the plan-set card
  ("""    var placed = a.before ? el.nextElementSibling === a.before : el.previousElementSibling === a.after;
    if (!placed) { if (a.before) a.before.parentNode.insertBefore(el, a.before); else a.after.parentNode.insertBefore(el, a.after.nextSibling); }""",
   """    """ + MARK + """
    """ + BACK + """
    var placed = jbox ? el.parentNode === jbox : a.before ? el.nextElementSibling === a.before : el.previousElementSibling === a.after;
    if (!placed) { if (jbox) jbox.appendChild(el); else if (a.before) a.before.parentNode.insertBefore(el, a.before); else a.after.parentNode.insertBefore(el, a.after.nextSibling); }"""),
]

def apply(p, items, marks):
    t = open(p, encoding='utf-8').read()
    if MARK in t:
        assert t.count(MARK) == marks, ('marker count', os.path.basename(p), t.count(MARK))
        return 'already patched'
    for old, new in items:
        assert t.count(old) == 1, ('anchor', os.path.basename(p), t.count(old), old[:80])
        t = t.replace(old, new)
    assert t.count(MARK) == marks, ('marker count after', os.path.basename(p), t.count(MARK))
    open(p, 'w', encoding='utf-8').write(t)
    return 'patched'

for p, items, marks in [(path, OWN + BP, 2), (os.path.join(HERE, 'ownrules_tail.js'), OWN, 1), (os.path.join(HERE, 'bigplans_block.js'), BP, 1)]:
    print('JOBTOP3: %s: %s' % (os.path.basename(p), apply(p, items, marks)))
