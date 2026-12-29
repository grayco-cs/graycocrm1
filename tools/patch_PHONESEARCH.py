#!/usr/bin/env python3
"""patch_PHONESEARCH.py [index.html] — __GC_PATCH_PHONESEARCH__ — the 🔍 search on the phone.
A second, white name list (the one the forms use) laid itself over the results. A tap in it only typed the name again and opened nothing; the real rows were
behind it. The search box now has its own results only, as the bar on the computer has had since patch SEARCHFIX.
And "receipt", "hours" find the page that is for them (⚡ Quick Add, Expenses, Timesheets): people look for the thing in their hand, not for our page's name.
tools/featsearch_block.js has the same two lines. Test: tools/tests/test_PHONESEARCH_fn.mjs and test_SEARCH20.mjs. A second run prints "already patched"."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_PHONESEARCH__' in src:
    print('already patched'); sys.exit(0)

def rep(t, old, new):
    assert t.count(old) == 1, (old[:90], t.count(old))
    return t.replace(old, new)

SYN_OLD = "var SYN = [\n"
SYN_NEW = SYN_OLD + "  [/^quick add|^(?:job )?expenses/, 'receipt receipts expense expenses cost scan'],\n  [/^timesheets?|^time clock/, 'hours time clock timesheet timesheets'],\n"
src = rep(src, SYN_OLD, SYN_NEW)
a = src.index('<input id="_usInput"'); k = "    ov.appendChild(head);\n"; i = src.index(k, a); assert i - a < 900
src = src[:i + len(k)] + "    var _usI=document.getElementById('_usInput'); if(_usI){ _usI._acInit=true; }   /* __GC_PATCH_PHONESEARCH__: its own results only, no second list of names over them */\n" + src[i + len(k):]
open(path, 'w', encoding='utf-8').write(src)
blk = os.path.join(HERE, 'featsearch_block.js')
if len(sys.argv) < 2 and os.path.exists(blk):
    t = open(blk, encoding='utf-8').read()
    if SYN_NEW not in t: open(blk, 'w', encoding='utf-8').write(rep(t, SYN_OLD, SYN_NEW))
print('patched')
