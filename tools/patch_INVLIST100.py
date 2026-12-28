#!/usr/bin/env python3
"""patch INVLIST100 (12/28): with 1,200 invoices the Invoices tab drew every one at once (31,500 parts); opening it and every single key typed anywhere on that screen took most
of a second and more. The customer and the sub list now draw the first 100 (newest first, as before) with "Show more" and "Show all" under them, like the Projects list (OWN1209).
The numbers on the tabs, the cards and the totals still count ALL of them. Idempotent. usage: python3 tools/patch_INVLIST100.py [index.html | dir]"""
import os, sys
p = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch INVLIST100' in t: print('index.html: already patched'); sys.exit(0)
def once(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:80]); t = t.replace(a, b)
BLOCK = r"""<script id="gc-patch-invlist100">
/* patch INVLIST100: ▥ Invoices draws the first 100 rows of a list; "Show more" adds 100, "Show all" draws the rest. The row being edited is always drawn.
   Leaving the tab starts again at 100. window._gcIL100 = { cut(kind, list, editing), more(e, kind, list, redraw) } */
(function(W){
'use strict';
if (W._gcIL100) return;
var STEP = 100, N = {};
function n(k){ return N[k] || STEP; }
function cut(k, list, ed){
  if (!Array.isArray(list)) return list;
  if (N[k] && !document.querySelector('tbody[data-gc-il="' + k + '"]')) delete N[k];   /* the list was not on the screen: opened anew */
  if (list.length <= n(k)) return list;
  var out = list.slice(0, n(k));
  if (ed && ed.id != null && !out.some(function(r){ return r && r.id === ed.id; })) { var x = list.filter(function(r){ return r && r.id === ed.id; })[0]; if (x) out.push(x); }
  return out;
}
function more(e, k, list, redraw){
  if (!e || !Array.isArray(list) || list.length <= n(k)) return null;
  var left = list.length - n(k), next = Math.min(STEP, left), st = { padding: '8px 18px', margin: '0 4px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#334155', fontSize: 13, fontWeight: 700, cursor: 'pointer' };
  function go(to){ return function(){ N[k] = to; try { redraw(); } catch (x) {} }; }
  return e.jsxs('div', { 'data-gc-il-more': k, style: { textAlign: 'center', padding: '10px 0' }, children: [
    e.jsx('button', { type: 'button', 'data-gc-il-btn': 'more', onClick: go(n(k) + STEP), style: st, children: 'Show more (' + next + ' more · ' + n(k) + ' of ' + list.length + ' shown)' }, 'm'),
    e.jsx('button', { type: 'button', 'data-gc-il-btn': 'all', onClick: go(1e9), style: st, children: 'Show all ' + list.length }, 'a'),
    e.jsx('div', { style: { fontSize: 12, color: '#64748b', marginTop: 6 }, children: 'Newest first. An older one is quicker to find in the search at the top.' }, 't')] }, 'il-more');
}
W._gcIL100 = { cut: cut, more: more, step: STEP, reset: function(){ N = {}; }, state: function(){ return Object.assign({}, N); } };
})(window);
</script>
"""
A = '<script id="gc-patch-lsguard">\n'
once(A, BLOCK + A)
# the customer list
once('e.jsx("tbody",{children:De.map(W=>{var xe;return Q&&Q.id===W.id?', 'e.jsx("tbody",{"data-gc-il":"client",children:(window._gcIL100?window._gcIL100.cut("client",De,Q):De).map(W=>{var xe;return Q&&Q.id===W.id?')
# the sub list
once('e.jsx("tbody",{children:z.map(W=>{const F=U(W),xe=kn.find(Re=>Re.name===W.sub&&Re.isSub)', 'e.jsx("tbody",{"data-gc-il":"sub",children:(window._gcIL100?window._gcIL100.cut("sub",z,Q):z).map(W=>{const F=U(W),xe=kn.find(Re=>Re.name===W.sub&&Re.isSub)')
# the buttons under the lists: in front of the folded PO list
once(',(function(){var _poN=Wt.filter(W=>W.autoPO&&', ',window._gcIL100&&(H==="client"?window._gcIL100.more(e,"client",De,()=>Y(_a=>({..._a}))):H==="sub"?window._gcIL100.more(e,"sub",z,()=>Y(_a=>({..._a}))):null)/* patch INVLIST100 */,(function(){var _poN=Wt.filter(W=>W.autoPO&&')
open(p, 'w', encoding='utf-8', newline='').write(t); print('index.html: patched')
