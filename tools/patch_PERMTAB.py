# PERMTAB2 (owner 12/1: "the permitted jobs tab needs to be in the leads tab in those buttons").
# The Leads toolbar already had "🏗 Permits" (PERMTAB 11/19) — the same screen as the left menu's 🏗️ Permitted jobs (window._gcPermitJobs.mount).
# So the two are merged into ONE button:
#   1. the Leads toolbar button is named "🏗 Permitted jobs" (same row, same style as Board / List / Calendar … — it is drawn by the hub
#      itself, so it survives every chip click / redraw, with or without LEADSLAG); it shows for exactly the people who could see the tab
#      (window._gcPermitJobs.canSee: admins, the office, estimators, the Marketing Manager) — estimators had the tab but not the button;
#   2. the left-menu item is gone: not added to the menu, not in the app's tab list, not pinnable ("📌 Add to my tabs");
#   3. old links to the "permitjobs" screen (window._setView('permitjobs') from any in-app link / saved screen, or the app drawing that
#      screen) open Leads → 🏗 Permitted jobs instead (window._gcPermTab.go()); a reload always starts on the Dashboard (PRE-INIT);
#   4. the marketing role: the menu showed it (the users-list role "Marketing Manager", not the marketing profile) but the app never
#      opened it for them (not one of their screens: a click gave the Dashboard) and they have no Leads screen — so no change in what
#      they can open.
# The Permitted jobs screen itself is unchanged.
# Usage: python3 tools/patch_PERMTAB.py   (from the repo root; each anchor must occur exactly once)
p = 'index.html'; s = open(p, encoding='utf-8').read()
assert '__GC_PATCH_PERMTAB2__' not in s, 'PERMTAB2 is applied already'

def once(a, b):
    global s
    n = s.count(a)
    assert n == 1, (n, a[:90])
    s = s.replace(a, b)

# 1. the app's tab list: no "Permitted jobs" tab
once(',{id:"permitjobs",l:"Permitted jobs",ic:"🏗️"}]', ']')
# 1b. the app drawing the old screen: open Leads → Permitted jobs instead (never a blank page)
once('case"permitjobs":return e.jsx("div",{key:"gc-view-permitjobs",id:"gc-pj-mount",ref:function(el){try{if(el&&window._gcPermitJobs)window._gcPermitJobs.mount(el)}catch(_x){}}});',
     'case"permitjobs":return e.jsx("div",{key:"gc-view-permitjobs",id:"gc-pj-mount",ref:function(el){try{if(el&&window._gcPermTab)window._gcPermTab.go()}catch(_x){}}});')

# 2. PERMITS: the left menu no longer gets the tab (it is the Leads button)
once("""      r = arr(r).filter(function(g){ return g && g.id !== VIEW; });
      if (canSee()) {""",
     """      r = arr(r).filter(function(g){ return g && g.id !== VIEW; });
      if (false) {   /* PERMTAB2 (owner 12/1): no left-menu tab — 🏗 Permitted jobs is a button on Leads (window._gcPermTab) */""")
# 2b. PERMITS2: not pinnable to the menu any more (an old pin is dropped)
once("  ['integrations', 'Integrations', '⊕', function(){ return admin() || office(); }],\n  ['permitjobs', 'Permitted jobs', '🏗️', function(){ var p = PJ(); return !!(p && p.canSee && p.canSee()); }]\n",
     "  ['integrations', 'Integrations', '⊕', function(){ return admin() || office(); }]   /* PERMTAB2: Permitted jobs is a button on Leads, not a tab */\n")
# 2c. the owner-setup hint points at where it is now
once("how: '🏗️ Permitted jobs → ⚙ Filters: permit types, minimum value, ZIP codes.' },",
     "how: 'Leads → 🏗 Permitted jobs → ⚙ Filters: permit types, minimum value, ZIP codes.' },")

# 3. the Leads toolbar: one button "🏗 Permitted jobs", for exactly the people who could see the tab
once("VIEWS.push(['permits', '🏗 Permits']);",
     "VIEWS.push(['permits', '🏗 Permitted jobs']);   /* PERMTAB2 (owner 12/1): the left menu's 🏗️ Permitted jobs lives here now — one button */")
once("""function pjOk(){ try { if (!W._gcPermitJobs || typeof W._gcPermitJobs.mount !== 'function') return false; if (W.__GC_AUTH__""",
     """function pjOk(){ try { var P = W._gcPermitJobs; if (!P || typeof P.mount !== 'function') return false; if (typeof P.canSee === 'function') return !!P.canSee();   /* PERMTAB2: whoever could see the tab (admins, the office, estimators, marketing) */
  if (W.__GC_AUTH__""")
# 3b. an old link asked for Permitted jobs: the hub opens on it (once the person is known)
once("  syncUI();   /* patch HOT2: whose view (and View as) */\n",
     "  syncUI();   /* patch HOT2: whose view (and View as) */\n"
     "  if (W.__GC_PJ_WANT__) { if (Date.now() - W.__GC_PJ_WANT__ > 20000) W.__GC_PJ_WANT__ = 0; else if (pjOk()) { W.__GC_PJ_WANT__ = 0; UI.v = 'permits'; } }   /* PERMTAB2: an old Permitted jobs link (just now) */\n")

# 5. old links: window._setView('permitjobs') → Leads → 🏗 Permitted jobs
once('<script id="gc-patch-permits2">',
r"""<script id="gc-patch-permtab2">
/* __GC_PATCH_PERMTAB2__ (tools/patch_PERMTAB.py, owner 12/1): 🏗️ Permitted jobs is a button on Leads. Anything that still asks for the
   old "permitjobs" screen — window._setView('permitjobs'), a saved screen, the app drawing it — opens Leads → 🏗 Permitted jobs.
   window._gcPermTab = { go } */
(function(W){
'use strict';
if (W._gcPermTab) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
var busy = 0;
function go(){
  W.__GC_PJ_WANT__ = Date.now();
  var now = Date.now(); if (now - busy < 300) return; busy = now;
  try { if (typeof W._setView === 'function') W._setView('leads'); else localStorage.setItem('grayco_view', 'leads'); } catch (e) {}
  ST.call(W, function(){ try { if (W._gcLeadsHub && W._gcLeadsHub.redraw) W._gcLeadsHub.redraw(); } catch (e) {} }, 60);
}
function wrap(){
  var f = W._setView; if (typeof f !== 'function' || f.__gcPermTab) return;
  var g = function(v){ if (v === 'permitjobs') return go(); return f.apply(this, arguments); };
  try { for (var k in f) if (!(k in g)) g[k] = f[k]; } catch (e) {}
  g.__gcPermTab = true; W._setView = g;
}
wrap(); SI.call(W, wrap, 1000);
W._gcPermTab = { go: go };
})(window);
</script>
<script id="gc-patch-permits2">""")

open(p, 'w', encoding='utf-8').write(s); print('PERMTAB2 applied')
