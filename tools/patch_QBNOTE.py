#!/usr/bin/env python3
"""QBNOTE (owner 12/4, office page): the QuickBooks connect messages are a note on the page, never a blocking pop-up."""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(P, encoding='utf-8').read()
if '/*QBNOTE*/' in src: print('already patched'); sys.exit(0)
def rep(old, new):
    global src
    n = src.count(old); assert n == 1, (n, old[:80]); src = src.replace(old, new)
rep("var LINK = { want: 0, cb: null };\nfunction connect(cb){",
    "var LINK = { want: 0, cb: null };\n"
    "function qbNote(msg){ /*QBNOTE*/ try { var d = document, n = d.getElementById('gc-qb-note'); if (!n) { n = d.createElement('div'); n.id = 'gc-qb-note'; n.setAttribute('role', 'status');"
    " n.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:9000;max-width:min(420px,calc(100vw - 24px));background:#fff7ed;border:1px solid #fdba74;border-radius:10px;padding:10px 12px;font:13px/1.4 Inter,Arial,sans-serif;color:#7c2d12;box-shadow:0 4px 14px rgba(0,0,0,.12)'; (d.body || d.documentElement).appendChild(n); }"
    " n.innerHTML = ''; var t = d.createElement('div'); t.textContent = msg; var b = d.createElement('button'); b.type = 'button'; b.textContent = 'OK'; b.style.cssText = 'margin-top:6px;padding:4px 12px;border:1px solid #fdba74;border-radius:6px;background:#fff;color:#7c2d12;cursor:pointer'; b.onclick = function(){ n.remove(); }; n.appendChild(t); n.appendChild(b); } catch (e) {} }\n"
    "function connect(cb){")
rep("if (pop) pop.close(); W.alert('QuickBooks cannot be connected: the QuickBooks app keys (QB_CLIENT_ID / QB_CLIENT_SECRET) are not set on Netlify. Ask ' + (W._gcRD ? W._gcRD('owner1') : 'Owner 1') + '.'); return false; }",
    "if (pop) pop.close(); qbNote('QuickBooks is not connected yet: the QuickBooks app keys (QB_CLIENT_ID / QB_CLIENT_SECRET) are not set on Netlify. Ask ' + (W._gcRD ? W._gcRD('owner1') : 'Owner 1') + '. Importing a QuickBooks CSV still works without it.'); return false; }")
rep("function(){ if (pop) pop.close(); W.alert('Could not reach the QuickBooks sign-in. Try again.'); return false; });",
    "function(){ if (pop) pop.close(); qbNote('Could not reach the QuickBooks sign-in. Try again.'); return false; });")
open(P, 'w', encoding='utf-8').write(src); print('patched')
