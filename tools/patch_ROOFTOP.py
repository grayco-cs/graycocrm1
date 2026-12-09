#!/usr/bin/env python3
"""patch ROOFTOP (daily run 12/9, test_JOBTOP): on the desk job page the 📐 Roof measure card (ROOFMEASURE, 12/7) was put
  right under the job's header — above the summary strip and the tab bar — which broke the owner's JOBTOP layout (11/02: the
  header, the summary strip and the tab bar come first; every other card is in "Job tools" (#gc-job-widgets) under the tab
  content, and nothing is inserted above the strip): the strip moved down 80 px when the card painted. The card now goes into
  the one container (window._gcJobBox, the same as every other desk card). When the page has no "← All Projects" button to
  anchor that container, the card goes where it went before. Field (the phone's job screen) is unchanged.
Idempotent: one anchor; "already patched" on a re-run.   Usage: python3 tools/patch_ROOFTOP.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* ROOFTOP: the desk card goes into Job tools (#gc-job-widgets), never above the summary strip (JOBTOP) */'
if MARK in src:
    assert src.count(MARK) == 1, ('marker count', src.count(MARK))
    print('already patched'); sys.exit(0)
A = """    if (!head || !head.parentNode) return;
    var ef = D.querySelector('section.gcef[data-gcef]'), after = ef && ef.parentNode === head.parentNode ? ef :"""
assert src.count(A) == 1, ('roof card anchor', src.count(A))
src = src.replace(A, """    if (!head || !head.parentNode) return;
    """ + MARK + """
    var back = null; Array.prototype.forEach.call(head.parentNode.children, function(c){ if (!back && c.tagName === 'BUTTON' && /^\\s*←\\s*All Projects\\s*$/.test(c.textContent || '')) back = c; });
    var jbox = back && typeof W._gcJobBox === 'function' ? W._gcJobBox(back) : null;
    if (jbox) { if (old.parentNode !== jbox) jbox.appendChild(old); return; }
    var ef = D.querySelector('section.gcef[data-gcef]'), after = ef && ef.parentNode === head.parentNode ? ef :""")
open(path, 'w', encoding='utf-8').write(src)
print('ROOFTOP: patched')
