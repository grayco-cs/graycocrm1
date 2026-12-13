#!/usr/bin/env python3
"""patch FEATURES — feature switches (owner 12/13: sell the CRM later as a base plan + add-on modules; step 1 = every module can be
switched on / off per company, GrayCo keeps EVERYTHING ON).

  python3 tools/patch_FEATURES.py [index.html]

What it changes in index.html (every step guarded by its own marker; a re-run prints "already patched"):
  1. loads /features-core.js (the module registry + the on/off rule, shared with netlify/functions/_lib/features.js) and
     /gc-features.js (gcFeature(id), the hiding, ⚙ Admin → 🧩 Plan & modules) at the end of the page;
  2. (the left menu is handled in gc-features.js: the buttons of a module that is off are hidden as they are drawn);
  3. the app's screen guard: a link straight to a screen whose module is off goes to the Dashboard with a note (window.gcFeatureViewOk);
  4. a job's tabs: the tabs of a module that is off are left out where they are drawn (window.gcFeatureJobTabs) — e.g. COs,
     Inspections, Warranties.
With no plan record (docs/features.sql not run) every module is on: nothing changes.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

def rep(old, new, mark):
    global src
    if mark in src:
        return
    assert src.count(old) == 1, (mark, src.count(old))
    src = src.replace(old, new)

# 1. the two files, at the end of the page (after every screen guard is in place, so gc-features.js wraps the final one)
TAGS = ('\n<script src="features-core.js"></script>   <!-- patch FEATURES: the module registry + the on/off rule (the server requires the same file) -->\n'
        '<script src="gc-features.js"></script>   <!-- patch FEATURES: gcFeature(id), hiding what is off, ⚙ Admin → 🧩 Plan & modules -->\n')
if 'src="gc-features.js"' not in src:
    src = src.rstrip('\n') + '\n' + TAGS

# 2. the left menu: NOT filtered inside the app (a module switched back on must come back without a redraw) — gc-features.js hides
#    the app's own menu buttons (React key = the screen id) the moment they are drawn, the way TABVIS hides patch-tail tabs.

# 3. the screen guard (before the role guard: a module that is off is off for everyone, owners included)
rep('try{if(window._gcViewAllowed&&!window._gcViewAllowed(P)){window._gcViewRefused&&window._gcViewRefused(P);D("dashboard");return;}}catch(_g){}',
    'try{if(P!=="dashboard"&&window.gcFeatureViewOk&&!window.gcFeatureViewOk(P)){window.gcFeatureRefused&&window.gcFeatureRefused(P);D("dashboard");return;}}catch(_gf){}/*FEATURES view*/'
    'try{if(window._gcViewAllowed&&!window._gcViewAllowed(P)){window._gcViewRefused&&window._gcViewRefused(P);D("dashboard");return;}}catch(_g){}',
    '/*FEATURES view*/')

# 4. a job's tabs, where they are drawn (Ar is a const in a declaration chain, so the list is filtered at the draw and at the drag)
rep('(_tabOrd||Ar).map(function(G,_gi){return e.jsx("button",{draggable:true',
    '((window.gcFeatureJobTabs&&window.gcFeatureJobTabs(_tabOrd||Ar))||_tabOrd||Ar)/*FEATURES jobtabs*/.map(function(G,_gi){return e.jsx("button",{draggable:true',
    '/*FEATURES jobtabs*/')
rep('var _arr=[].concat(_tabOrd||Ar);',
    'var _arr=[].concat((window.gcFeatureJobTabs&&window.gcFeatureJobTabs(_tabOrd||Ar))||_tabOrd||Ar);/*FEATURES jobdrag*/',
    '/*FEATURES jobdrag*/')

if src == orig:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched FEATURES')
