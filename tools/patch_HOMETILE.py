#!/usr/bin/env python3
"""patch_HOMETILE.py [index.html] — __GC_PATCH_HOMETILE__ — a superintendent's (Assistant PM's) phone home, opened before the CRM knew who he is, was drawn with a
"Customer portal" tile on every job; the tile stayed and did nothing when pressed. The moment the position is known the home is drawn again when such a tile is there.
Word-for-word copy: tools/moneyflash.js. Test: tools/tests/test_MONEYFLASH_fn.mjs (G). A second run prints "already patched"."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
OLD = "if (state() === 'no') try { W._gcPMPostAll.paint(); } catch (e) {} }   /* same moment: no frame in between */"
NEW = """if (state() === 'no') try { W._gcPMPostAll.paint(); } catch (e) {}   /* same moment: no frame in between */
  try { if (state() === 'no' && D.querySelector('#_gcJobPick [data-fa="fp-cust"]')) W._gcField.render(); } catch (e) {} }   /* __GC_PATCH_HOMETILE__: the phone home drawn before this was known */"""
def do(f):
    s = open(f, encoding='utf-8').read()
    if '__GC_PATCH_HOMETILE__' in s: return False
    assert s.count(OLD) == 1, (f, s.count(OLD)); open(f, 'w', encoding='utf-8').write(s.replace(OLD, NEW)); return True
r = do(path)
if len(sys.argv) < 2: do(os.path.join(HERE, 'moneyflash.js'))
print('patched' if r else 'already patched')
