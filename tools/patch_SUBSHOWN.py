#!/usr/bin/env python3
"""patch SUBSHOWN (12/27): on a slow computer the first seconds after opening show the suppliers but not yet the subs. The "pick a sub" box of a new bill now says "Loading the subs" and fills
itself while the form is open, and the pay check says the list is still loading instead of "not on the Subs list". Idempotent."""
import os, sys
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = open(P, encoding='utf-8', newline='').read()
if 'patch SUBSHOWN' in t: print('already patched'); sys.exit(0)
def swap(a, b):
    global t
    if t.count(a) != 1: print('patch_SUBSHOWN: the place is there %d times: %s' % (t.count(a), a[:100])); sys.exit(1)
    t = t.replace(a, b)
swap("window._gcOneList = function(){ return run(true); };\n", """window._gcOneList = function(){ return run(true); };
/* patch SUBSHOWN */
/* have the shared lists come in at least once on this page? (offline: what is here is all there is) */
window._gcSubsReady = function(){ if(navigator.onLine === false || performance.now() > 120000) return true; var t = window.__gcPulledOkAt; return !!t && (Date.now() - t > 30000 || ((window._crm && window._crm.subs) || []).some(function(x){ return x && x.isSub === true; })); };   /* in, and on this page: a slow computer shows them some seconds later */
""")
swap("      var opts='<option value=\"\">\\u2014 pick a sub \\u2014</option>'+subs.map(function(s){ var n=s.name||s.company; return '<option value=\"'+n+'\">'+n+'</option>'; }).join('');\n",
"""      var _optsOf=function(){ var ready=!window._gcSubsReady||window._gcSubsReady(), l=(window._crm&&window._crm.subs)||[];   /* patch SUBSHOWN */
        return '<option value="">'+(ready?'\\u2014 pick a sub \\u2014':'Loading the subs\\u2026')+'</option>'+l.map(function(s){ var n=s.name||s.company; return '<option value="'+n+'">'+n+'</option>'; }).join(''); };
      var opts=_optsOf(), _optN=((window._crm&&window._crm.subs)||[]).length, _optR=!window._gcSubsReady||window._gcSubsReady();
      var _optT=setInterval(function(){ var el=ov.querySelector('#_ifSub'), n=((window._crm&&window._crm.subs)||[]).length, r=!window._gcSubsReady||window._gcSubsReady(); if(!el||!document.body.contains(ov)){ clearInterval(_optT); return; }
        if(document.activeElement===el||(n===_optN&&r===_optR)) return; _optN=n; _optR=r; var v=el.value; el.innerHTML=_optsOf(); if(v&&![].some.call(el.options,function(o){ return o.value===v; })) el.add(new Option(v,v)); el.value=v; },1000);   /* only looks at this page's own list, while the form is open */
""")
swap("  else if (!r) { out.notListed = true;", "  else if (!r && W._gcSubsReady && !W._gcSubsReady()) { out.loading = true; out.problems.push('The Subs list is still loading \\u2014 one moment.'); }   /* patch SUBSHOWN */\n  else if (!r) { out.notListed = true;")
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('patched SUBSHOWN')
