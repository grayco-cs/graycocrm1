#!/usr/bin/env python3
"""patch NUDGEPM — 🔔 Nudge the PM about a lead at risk (owner 12/14: "need to be able to nudge the PM a notification").

  python3 tools/patch_NUDGEPM.py [index.html]

What it does to index.html (each step guarded by its own marker; a second run prints "already patched"):
  1. loads /leadnudge.js (the buttons, the in-page sheet, the lead-page box, the PM's To-Do line; the server side is
     netlify/functions/lead-nudge.js + _lib/leadnudge.js);
  2. LEADWATCH's 🚨 Leads at risk rows ask window._gcNudgePM.rowBtn(lead, risk) for "🔔 Nudge <PM>" / "Nudged 2h ago" / "👤 Assign PM";
  3. the card header asks window._gcNudgePM.allBtn(list) for "🔔 Nudge all (N)" (next to Clear all).
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

def rep(old, new, mark):
    global src
    if mark in src:
        return
    assert src.count(old) == 1, (mark, src.count(old))
    src = src.replace(old, new)

A = '<script src="apprinbox.js" defer></script>   <!-- patch APPRINBOX: the Approvals inbox -->'
rep(A, A + '\n<script src="leadnudge.js" defer></script>   <!-- patch NUDGEPM: 🔔 Nudge the PM about a lead at risk -->', 'src="leadnudge.js"')

rep("+ actsHtml(l) + '</div>';",
    "+ (function(){ try { return W._gcNudgePM ? String(W._gcNudgePM.rowBtn(l, r) || '') : ''; } catch (e) { return ''; } })() /* NUDGEPM_ROW */ + actsHtml(l) + '</div>';",
    'NUDGEPM_ROW')

rep("+ clearAllHtml(L) + '</div>'",
    "+ '<span style=\"margin-left:auto;display:inline-flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:flex-end\">' + (function(){ try { return W._gcNudgePM ? String(W._gcNudgePM.allBtn(L) || '') : ''; } catch (e) { return ''; } })() /* NUDGEPM_ALL */ + clearAllHtml(L) + '</span></div>'",
    'NUDGEPM_ALL')

if src == orig:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched NUDGEPM')
