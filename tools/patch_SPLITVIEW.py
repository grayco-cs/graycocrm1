#!/usr/bin/env python3
"""patch SPLITVIEW — 💎 → ⧉ Split screen (two panes in the one app), ↗ Open in new tab (deep links), one sync tab per browser
(owner 12/10: "Let's make a split-screen CRM too, in the diamond, as a tool. If someone wanted to see projects and estimates next
to each other, etc. Be able to open 2 separate tabs.")

  python3 tools/patch_SPLITVIEW.py [repo-dir]

What this changes in index.html (the rest is the block, tools/splitview_block.js, added at the end of the page):
  1. __gcStable's screen wrapper asks the split lens which pane it draws in (window._gcSplitLens.enterCtx) before the screen draws.
  2. The main component ($5): its first `const` list becomes `let` (the tab, the open item and the estimate mode can then be pointed
     at the right pane's state while that pane draws or handles a tap — nothing else is ever reassigned), it registers with the
     lens on every draw, and its content (`ch()`) is drawn through the lens's Root (one pane, or the split).
  3. The first tab comes from #tab=<tab> when the page is opened from a deep link (role gating as before: the main component
     sends a tab the person may not open back to the home screen).
  4. ↗ Open in new tab in the job header (next to ✏️ Edit Project), the estimate header (next to ← Back) and the lead drawer.
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, '..')
MARK = '__GC_PATCH_SPLITVIEW__'
P_HTML = os.path.join(ROOT, 'index.html')
BLOCK = open(os.path.join(HERE, 'splitview_block.js'), encoding='utf-8').read()
assert MARK in BLOCK

html = open(P_HTML, encoding='utf-8').read()
if MARK in html:
    print('already patched')
    sys.exit(0)


def rep(text, old, new, what):
    n = text.count(old)
    assert n == 1, (what, n)
    return text.replace(old, new)


# 1. the screen wrapper enters its pane
html = rep(html, "w=function(props){ var f=w.__inner; return f(props); };",
           "w=function(props){ var L=window._gcSplitLens; if(L&&L.on) L.enterCtx(); /* SPLITVIEW */ var f=w.__inner; return f(props); };",
           'gcStable wrapper')

# 2a. the main component's state list: const -> let (only the lens reassigns, and only P / D / ee / Ae / be / Pe)
html = rep(html, "function $5(){var cd,dd;const[t,a]=ce.useState(!0)",
           "function $5(){var cd,dd;let/* SPLITVIEW: the split lens points P/D/ee/Ae/be/Pe at a pane */[t,a]=ce.useState(!0)",
           'main component state list')

# 2b. register with the lens on every draw (right before the layout is returned)
html = rep(html, 'Qe(!1),mt(""),Kt(null)};return e.jsxs("div",{style:{display:"flex",height:"100vh",background:u.bg',
           'Qe(!1),mt(""),Kt(null)};try{window._gcSplitLens&&window._gcSplitLens.register({ch:ch,tabs:function(){return xl},ce:ce,e:e,'
           'get:function(){return{P:P,D:D,ee:ee,Ae:Ae,be:be,Pe:Pe}},set:function(o){P=o.P;D=o.D;ee=o.ee;Ae=o.Ae;be=o.be;Pe=o.Pe}})}catch(_sv){}/* SPLITVIEW */'
           'return e.jsxs("div",{style:{display:"flex",height:"100vh",background:u.bg',
           'register with the lens')

# 2c. the content: through the lens's Root (one pane, or the split)
html = rep(html, 'ch()]})})()})',
           '(window._gcSplitLens&&window._gcSplitLens.Root&&window._gcSplitLens.reg?e.jsx(window._gcSplitLens.Root,{}):ch())/* SPLITVIEW */]})})()})',
           'content call')

# 3. #tab=<tab> opens that tab first
html = rep(html, '[P,D]=ce.useState(function(){try{return localStorage.getItem("grayco_view")||"dashboard"}catch(e){return"dashboard"}})',
           '[P,D]=ce.useState(function(){try{var _dl=/[#&]tab=([a-z0-9_-]+)/i.exec(location.hash||"");/* SPLITVIEW: deep link */'
           'return(_dl&&_dl[1])||localStorage.getItem("grayco_view")||"dashboard"}catch(e){return"dashboard"}})',
           'first tab')

# 4. ↗ Open in new tab: job header, estimate header, lead drawer
html = rep(html, 'children:"✏️ Edit Project"})]})]})]}),q&&window._gcEditMix?',
           'children:"✏️ Edit Project"}),(window._gcSplit?window._gcSplit.tabBtn(e,"job",j):null)/* SPLITVIEW */]})]})]}),q&&window._gcEditMix?',
           'job header')
html = rep(html, 'onClick:()=>{us(),Pe(null),Ae(null)},children:"← Back"}),(!g.pid)&&',
           'onClick:()=>{us(),Pe(null),Ae(null)},children:"← Back"}),(window._gcSplit?window._gcSplit.tabBtn(e,"est",g):null)/* SPLITVIEW */,(!g.pid)&&',
           'estimate header')
html = rep(html, "held(function(){ d.innerHTML = html; try { if (W._gcLeadSrc2) W._gcLeadSrc2.paintDrawer(d, l); } catch (e) {} /*LEADSRC2*/",
           "held(function(){ d.innerHTML = html; try { if (W._gcLeadSrc2) W._gcLeadSrc2.paintDrawer(d, l); } catch (e) {} /*LEADSRC2*/ try { if (W._gcSplit) W._gcSplit.leadBtn(d, l); } catch (e) {} /* SPLITVIEW */",
           'lead drawer')
html = rep(html, "function paintBar(){\n  var b = D.getElementById('gc-est-bar'); if (!b || view() !== 'estbuilder') return;\n",
           "function paintBar(){\n  var b = D.getElementById('gc-est-bar'); if (!b || view() !== 'estbuilder') return;\n  try { if (W._gcSplit && W._gcSplit.estBarBtn) W._gcSplit.estBarBtn(b, curRec()); } catch (_sv) {} /* SPLITVIEW */\n",
           'estimates builder bar')

# 5. the block, at the very end of the page (its fetch wrapper is the outermost one)
assert html.count('\n<script id="gc-patch-splitview">') == 0
assert html.rstrip().endswith('</script>'), 'page end'
html = html.rstrip('\n') + '\n' + BLOCK.rstrip('\n') + '\n'

open(P_HTML, 'w', encoding='utf-8').write(html)
print('patched SPLITVIEW')
