#!/usr/bin/env python3
"""patch QETYPE (12/28): the quick estimate form (phone and computer) draws itself again when the Rate Book and the saved templates arrive, 1 to 3 seconds after it opens. A PM
who was already typing lost the box under his fingers: the keyboard closed (or the letters went nowhere) and the rest of the line was gone. Every redraw now puts the finger back
in the same box at the same place. tools/quickest_tail.js is updated word for word. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
A = "  o.querySelector('.in').innerHTML = h;\n  o.querySelector('.in').scrollTop = y;\n"
B = """  var fe = D.activeElement, fk = '', fs = null;   /* patch QETYPE: a redraw never takes the box away from under the fingers */
  if (fe && o.contains(fe) && /^(INPUT|TEXTAREA)$/.test(fe.tagName)) { Array.prototype.forEach.call(fe.attributes, function(x){ if (/^(id|data-qe[a-z-]*|data-k)$/.test(x.name)) fk += '[' + x.name + '="' + String(x.value).replace(/["\\\\]/g, '\\\\$&') + '"]'; }); try { fs = [fe.selectionStart, fe.selectionEnd]; } catch (e) {} }
  o.querySelector('.in').innerHTML = h;
  o.querySelector('.in').scrollTop = y;
  if (fk) try { var fn1 = o.querySelector(fe.tagName + fk); if (fn1) { fn1.focus({ preventScroll: true }); if (fs && fs[0] != null) fn1.setSelectionRange(fs[0], fs[1]); } } catch (e) {}
"""
def one(p):
    t = open(p, encoding='utf-8', newline='').read()
    if B in t: print('QETYPE: already patched', os.path.basename(p)); return
    if t.count(A) != 1: sys.exit('QETYPE: %d places in %s' % (t.count(A), os.path.basename(p)))
    open(p, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); print('QETYPE: patched', os.path.basename(p))
one(P)
if len(sys.argv) < 2: one(os.path.join(here, 'quickest_tail.js'))
