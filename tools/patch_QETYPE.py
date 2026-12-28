#!/usr/bin/env python3
"""patch QETYPE (12/28): the quick estimate form (phone and computer) draws itself again when the Rate Book and the saved templates arrive, 1 to 3 seconds after it opens. A PM
who was already typing lost the box under his fingers: the keyboard closed (or the letters went nowhere) and the rest of the line was gone. Every redraw now puts the finger back
in the same box at the same place, and a new line that is half typed stays a box (a redraw showed it as a finished line). tools/quickest_tail.js is updated word for word. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
A = "  o.querySelector('.in').innerHTML = h;\n  o.querySelector('.in').scrollTop = y;\n"
B = """  var fe = D.activeElement, fk = '', fs = null;   /* patch QETYPE: a redraw never takes the box away from under the fingers */
  if (fe && o.contains(fe) && /^(INPUT|TEXTAREA)$/.test(fe.tagName)) { Array.prototype.forEach.call(fe.attributes, function(x){ if (/^(id|data-qe[a-z-]*|data-k)$/.test(x.name)) fk += '[' + x.name + '="' + String(x.value).replace(/["\\\\]/g, '\\\\$&') + '"]'; }); try { fs = [fe.selectionStart, fe.selectionEnd]; } catch (e) {} }
  o.querySelector('.in').innerHTML = h;
  o.querySelector('.in').scrollTop = y;
  if (fk) try { var fn1 = o.querySelector(fe.tagName + fk); if (fn1) { fn1.focus({ preventScroll: true }); if (fs && fs[0] != null) fn1.setSelectionRange(fs[0], fs[1]); } } catch (e) {}
"""
A2 = "  var dk = o.className === 'desk', y = o.querySelector('.in').scrollTop, pays = payList(), ps = papers(), stx = starters();\n"
B2 = """  var lk = D.activeElement && o.contains(D.activeElement) && D.activeElement.getAttribute('data-qe-lt'), was = lk ? st.editing[lk] : 1; if (W.event && W.event.type === 'click') lk = '';   /* patch QETYPE: the line someone is typing in stays a box */
  if (lk && !was) st.editing[lk] = true;
""" + A2
A3 = "  o.querySelector('.in').innerHTML = h;\n  o.querySelector('.in').scrollTop = y;\n  if (fk)"
B3 = A3.replace("  if (fk)", "  if (lk && !was) delete st.editing[lk];\n  if (fk)")
def one(p):
    t = open(p, encoding='utf-8', newline='').read()
    n = 0
    for a, b in ((A, B), (A2, B2), (A3, B3)):
        if b in t or (a == A and 'var fn1 = o.querySelector(fe.tagName + fk)' in t): continue
        if t.count(a) != 1: sys.exit('QETYPE: %d places in %s' % (t.count(a), os.path.basename(p)))
        t = t.replace(a, b); n += 1
    if not n: print('QETYPE: already patched', os.path.basename(p)); return
    open(p, 'w', encoding='utf-8', newline='').write(t); print('QETYPE: patched', os.path.basename(p))
one(P)
if len(sys.argv) < 2: one(os.path.join(here, 'quickest_tail.js'))
