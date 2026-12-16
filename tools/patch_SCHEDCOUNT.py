#!/usr/bin/env python3
"""Idempotent patch SCHEDCOUNT — the 📦 ZIP import's schedule count tells the truth.

addSched() (patch ZIPSCHED, in <script id="gc-patch-zipimp">) answered add.length: the rows it MEANT to add, before put() dropped
the ones already on the schedule. A re-import of the same ZIP then said "📅 7 schedule items added" while 0 were added.
Now put() counts the rows it really appended, and addSched answers that number.

Edits index.html and tools/zipimport_tail.js (the word-for-word copy of that script) the same way.
Usage: python3 tools/patch_SCHEDCOUNT.py [index.html]
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
MARK = '/* patch SCHEDCOUNT */'

R = [
 ("""    personWrote(['schedule']);
    var put = function(base){
      var h = {}; base.forEach(function(e){ if (e && e.pid != null) h[schedKey(e)] = 1; });
      var out = base.concat(add.filter(function(m){ return !h[schedKey(m)]; }));""",
  """    personWrote(['schedule']);
    var added = 0;   /* patch SCHEDCOUNT */
    var put = function(base){
      var h = {}; base.forEach(function(e){ if (e && e.pid != null) h[schedKey(e)] = 1; });
      var fresh = add.filter(function(m){ return !h[schedKey(m)]; }); added = fresh.length;   /* the rows really appended (not the ones already there) */
      var out = base.concat(fresh);"""),
 ("""    else { var out = put(Array.isArray(cur) ? cur : []); try { if (W._crm) W._crm.schedule = out; } catch (e) {} }
    return add.length;""",
  """    else { var out = put(Array.isArray(cur) ? cur : []); try { if (W._crm) W._crm.schedule = out; } catch (e) {} }
    return added;   /* patch SCHEDCOUNT: what was added after the de-dupe, not what was asked for */"""),
]

def apply(text, label):
    if MARK in text:
        return text, False
    for old, new in R:
        n = text.count(old)
        assert n == 1, 'SCHEDCOUNT anchor in %s: found %d times: %s' % (label, n, old[:60])
        text = text.replace(old, new)
    assert text.count(MARK) == 1
    return text, True

src = open(path, encoding='utf-8').read()
src, ch1 = apply(src, 'index.html')
ch2 = False
if os.path.abspath(path) == os.path.abspath(os.path.join(root, 'index.html')):
    tp = os.path.join(here, 'zipimport_tail.js')
    tail = open(tp, encoding='utf-8').read()
    tail, ch2 = apply(tail, 'zipimport_tail.js')
    if ch2:
        open(tp, 'w', encoding='utf-8').write(tail)
if ch1:
    open(path, 'w', encoding='utf-8').write(src)
print('SCHEDCOUNT patched' if (ch1 or ch2) else 'SCHEDCOUNT already patched')
