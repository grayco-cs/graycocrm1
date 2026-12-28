#!/usr/bin/env python3
"""RUNTYPE: Sub check run: the list is drawn again when a payment is saved (a second or more after "Mark paid"). A check number typed for the next bill in that
time was wiped, and that bill was then saved as paid with no check number. What is typed or picked in a line now stays until that line is paid.
Changes index.html and its copy tools/adppay_block.js. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
R = [("""  Array.prototype.forEach.call(body.querySelectorAll('[data-sr]'), function(b){ b.onclick = function(){ srAct(""",
"""  /* patch RUNTYPE: a number typed for the next bill while this one is being saved stays in its line */
  Array.prototype.forEach.call(body.querySelectorAll('[data-srref],[data-srvia]'), function(x){
    var v = x.hasAttribute('data-srvia'), id = x.getAttribute(v ? 'data-srvia' : 'data-srref'), was = TYPED[id];
    if (was && was[v ? 'via' : 'ref']) x.value = was[v ? 'via' : 'ref'];
    x.addEventListener(v ? 'change' : 'input', function(){ (TYPED[id] = TYPED[id] || {})[v ? 'via' : 'ref'] = x.value; });
    if (!v && was && was.on) { was.on = false; try { x.focus(); x.setSelectionRange(was.at, was.at); } catch (e) {} }
  });
  Array.prototype.forEach.call(body.querySelectorAll('[data-sr]'), function(b){ b.onclick = function(){ srAct("""),
("var SR = { msg: '', bad: false, payNow: '' };\n", "var SR = { msg: '', bad: false, payNow: '' }, TYPED = {};\n"),
("""  body.innerHTML = (SR.msg ? '<div id="_srMsg\"""", """  try { var foc = document.activeElement, fid = foc && body.contains(foc) && foc.getAttribute('data-srref'); if (fid) { TYPED[fid] = TYPED[fid] || {}; TYPED[fid].on = true; TYPED[fid].at = foc.selectionStart; } } catch (e) {}   /* patch RUNTYPE */
  body.innerHTML = (SR.msg ? '<div id="_srMsg\""""),
("      SR.msg = !rp.ok ? rp.error : rp.left > 0.004 ?", "      if (rp.ok) delete TYPED[id];   /* patch RUNTYPE */\n      SR.msg = !rp.ok ? rp.error : rp.left > 0.004 ?")]
for f in (p, os.path.join(os.path.dirname(os.path.abspath(p)), 'tools', 'adppay_block.js')):
    t = open(f, encoding='utf-8', newline='').read()
    if 'patch RUNTYPE' in t: print(f + ' already patched'); continue
    n = 0
    for a, b in R:
        c = t.count(a)
        if f != p and c == 0: continue   # the copy is older in places: only the lines it has
        assert c == 1, (f, c, a[:80])
        t = t.replace(a, b); n += 1
    if 'patch RUNTYPE' in t: open(f, 'w', encoding='utf-8', newline='').write(t)
    print(f + ' patched, %d places' % n)
