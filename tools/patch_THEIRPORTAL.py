#!/usr/bin/env python3
"""THEIRPORTAL (owner 12/23): a GC's, commercial customer's or TPA's own portal link and requirements on the job — never on a residential job.
Block: tools/theirportal.js, after patch JOBMORE; painted with the job header's other buttons. A changed block is written again. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
t = open(p, encoding='utf-8', newline='').read(); blk = open(os.path.join(here, 'theirportal.js'), encoding='utf-8', newline='').read().strip(); n = 0
HEAD = '<script id="gc-patch-theirportal">'
if HEAD in t:
    i = t.find(HEAD); e = t.find('</script>', i) + 9
    if t[i:e] != blk: t = t[:i] + blk + t[e:]; n += 1
else:
    # the last block of the page (it wraps the phone's job page after every other patch); '</body>' also stands inside strings
    i = t.rfind('</script>')
    if i < 0 or len(t) - i > 4000: sys.exit('THEIRPORTAL: end of the page not found')
    i += 9; t = t[:i] + '\n' + blk + t[i:]; n += 1
a = "  var c = p ? ctxOf({ pid: p.id }) : null;\n  if (!ed || !canPost(c)) { if (hb) hb.remove();"
b = "  try { if (W._gcTheirPortal) W._gcTheirPortal.paint(p, ed); } catch (e) {}   /* patch THEIRPORTAL */\n" + a
if b not in t:
    if t.count(a) != 1: sys.exit('THEIRPORTAL: %d of the header paint' % t.count(a))
    t = t.replace(a, b); n += 1
# the phone's newer job page (tools/fieldsimple.js is its word-for-word copy): the button is the first thing under More for this job
FS_A = """<span>Customer portal</span></button><button type="button" data-fs-j="auto">"""
FS_B = """<span>Customer portal</span></button>' + (W._gcTheirPortal ? W._gcTheirPortal.btn(p) : '') /* patch THEIRPORTAL */ + '<button type="button" data-fs-j="auto">"""
MORE_A = """aria-expanded="false">➕ More for this job</button></div>';"""
MORE_B = """aria-expanded="false">➕ More for this job</button>' + (W._gcTheirPortal ? W._gcTheirPortal.btn(p) : '') /* patch THEIRPORTAL: first under More */ + '</div>';"""
def fs(x, what):
    if MORE_B in x and FS_B not in x: return x, 0
    x = x.replace(FS_B, FS_A)   # it stood beside Customer portal for a day (r307)
    if x.count(MORE_A) != 1: sys.exit('THEIRPORTAL: the phone More button found %d times in %s' % (x.count(MORE_A), what))
    return x.replace(MORE_A, MORE_B), 1
t, k = fs(t, 'index.html'); n += k
fp = os.path.join(here, 'fieldsimple.js'); ft, k = fs(open(fp, encoding='utf-8', newline='').read(), 'fieldsimple.js')
if k: open(fp, 'w', encoding='utf-8', newline='').write(ft); n += k
if n: open(p, 'w', encoding='utf-8', newline='').write(t)
print('THEIRPORTAL patched (%d)' % n if n else 'THEIRPORTAL already patched')
