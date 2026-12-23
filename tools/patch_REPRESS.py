#!/usr/bin/env python3
"""patch REPRESS: a question asked on the page (_gcOk / _gcIn) presses the same button again after "Yes". If the list was drawn again (or the
⋯ menu closed) while the question was open, that button is no longer on the page and nothing happened. Now its twin on the new list is pressed,
or the button itself from a hidden holder. Changes index.html and the word-for-word copy tools/pmjan_block.js. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
A = "W._gcOk = function(msg){\n"
B = """/* patch REPRESS: press the button again; a list drawn again / a closed menu took it off the page → its twin, else itself from a hidden holder */
function same(a, b){ var f = function(e){ return Array.prototype.filter.call(e.attributes, function(x){ return !/^(style|class|aria-|disabled|title)/.test(x.name); }).map(function(x){ return x.name + '=' + x.value; }).sort().join('|') + '#' + s(e.textContent).trim(); }; return f(a) === f(b); }
function press(el){
  if (el.isConnected) return el.click();
  var b = (el.closest && el.closest('button,a,label,[role=button],[data-a]')) || el, root = b, t = null;
  if (b.attributes.length > 1) t = Array.prototype.filter.call(D.getElementsByTagName(b.tagName), function(x){ return same(x, b); });
  if (t && t.length === 1) return t[0].click();
  while (root.parentNode && root.parentNode.nodeType === 1) root = root.parentNode;
  var h = D.createElement('div'); h.style.display = 'none'; h.setAttribute('data-gc-keep', '1'); h.appendChild(root); D.body.appendChild(h);
  try { el.click(); } finally { h.remove(); }
}
"""
R = [(A, B + A, 1), ("    try { el.click(); } catch (e) {} });\n  var o = D.getElementById('gc-sheet');", "    try { press(el); } catch (e) {} });\n  var o = D.getElementById('gc-sheet');", 2)]
n = 0
for f in (os.path.join(root, 'index.html'), os.path.join(here, 'pmjan_block.js')):
    t = open(f, encoding='utf-8', newline='').read()
    if 'patch REPRESS: press the button again' in t: continue
    for a, b, k in R:
        if t.count(a) != k: sys.exit('REPRESS %s: %d of %s' % (f, t.count(a), a[:70]))
        t = t.replace(a, b); n += 1
    open(f, 'w', encoding='utf-8', newline='').write(t)
print('REPRESS patched %d' % n if n else 'REPRESS already patched')
