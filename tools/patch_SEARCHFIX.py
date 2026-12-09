#!/usr/bin/env python3
"""patch SEARCHFIX (owner 12/9, desktop, live r172 33.497): "Search bar isn't working to search for jobs and click them to open".
  The top search bar (#_masterSearch, "Search jobs, subs, invoices, customers, POs, addresses...") found the job, but a
  result could not open it:
    1. The app-wide name autocomplete (createAC, "_ac-list", z-index 2147483000) latched onto the box because its
       placeholder has "sub" / "customer" in it. Its own "📁 Projects" dropdown opened on top of the results, so a
       click on a result landed on that dropdown, which only typed the job's name back into the box.
    2. The result's click handler itself was stale: it clicked a left-menu button whose text *starts with*
       "Projects" (the menu says "◫ Projects" now) and then looked for a <tr> containing the label up to " — "
       (the label is "PO C202 · <job> · <address>" now), so it never reached the job page.
    3. No keyboard: ↓ / ↑ / Enter did nothing. And every job was listed whoever was signed in.
  Now:
    · the box never gets the name autocomplete (data-gc-noac on the bar, _acInit on the box).
    · a result opens with a click (pressing it keeps the cursor in the box, nothing is redrawn under the press) or with
      ↓ / ↑ / Enter (Enter alone opens the first result). A job (and an invoice / change order / expense / sub on a job)
      opens that job page through window._navToJob; the others open their tab through window._setView.
    · the jobs it searches (name, customer, address, PO, PM ...) follow the existing role scope (window._gcProjScope):
      Owner / admin / office see every job, a PM only the jobs they may open; invoices, change orders and expenses
      only on those jobs.

  python3 tools/patch_SEARCHFIX.py [index.html]

Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* patch SEARCHFIX */'
if MARK in src:
    print('already patched')
    sys.exit(0)


def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, (n, old[:160])
    src = src.replace(old, new)


# 1. the bar never gets the app-wide name autocomplete
rep('bar.id="_masterSearch";\n',
    'bar.id="_masterSearch";\nbar.setAttribute("data-gc-noac","1");   ' + MARK + '   /* never the name autocomplete over the results */\n')
rep('bar.appendChild(inp);\n\nvar results=document.createElement("div");',
    'bar.appendChild(inp);\ninp._acInit=true;inp.setAttribute("autocomplete","off");inp.setAttribute("aria-label","Search jobs");   /* patch SEARCHFIX */\n\nvar results=document.createElement("div");\nresults.id="_masterSearchResults";results.setAttribute("role","listbox");   /* patch SEARCHFIX */')

# 2. the keys: ↓ / ↑ move, Enter opens (the first result when none is picked), Esc closes
rep('inp.addEventListener("keydown",function(ev){if(ev.key==="Escape"){results.style.display="none";inp.blur()}});',
    'inp.addEventListener("keydown",function(ev){if(ev.key==="Escape"){results.style.display="none";inp.blur()}});\n'
    'inp.addEventListener("keydown",function(ev){   /* patch SEARCHFIX */\n'
    '  var k=ev.key; if(ev.isComposing||ev.altKey||ev.ctrlKey||ev.metaKey) return;\n'
    '  if(k!=="ArrowDown"&&k!=="ArrowUp"&&k!=="Enter") return;\n'
    '  if(k==="Enter"&&(results.style.display==="none"||!results.querySelector("[data-idx]"))){ clearTimeout(debounce); doSearch(); }\n'
    '  var its=[].slice.call(results.querySelectorAll("[data-idx]")); if(!its.length||results.style.display==="none") return;\n'
    '  ev.preventDefault(); ev.stopPropagation();\n'
    '  var cur=-1; its.forEach(function(el,i){ if(el.getAttribute("data-gc-sel")==="1") cur=i; });\n'
    '  if(k==="Enter"){ openHit(its[cur>=0?cur:0]); return; }\n'
    '  cur=k==="ArrowDown"?Math.min(cur+1,its.length-1):Math.max(cur-1,0);\n'
    '  its.forEach(function(el,i){ var on=i===cur; el.setAttribute("data-gc-sel",on?"1":"0"); el.setAttribute("aria-selected",on?"true":"false"); el.style.background=on?"#ffffff14":"transparent"; });\n'
    '  try{ its[cur].scrollIntoView({block:"nearest"}); }catch(e){}\n'
    '});\n'
    '/* a press on a result keeps the cursor in the box (no blur, nothing redrawn under it); the click opens it */\n'
    'results.addEventListener("mousedown",function(ev){ if(ev.button===0&&ev.target.closest&&ev.target.closest("[data-idx]")) ev.preventDefault(); });\n'
    'results.addEventListener("click",function(ev){ var el=ev.target&&ev.target.closest?ev.target.closest("[data-idx]"):null; if(!el) return; ev.preventDefault(); ev.stopPropagation(); openHit(el); });\n'
    'function openHit(el){   /* patch SEARCHFIX: a job → its job page; anything else → its tab */\n'
    '  var h=(results._gcHits||[])[parseInt(el&&el.getAttribute("data-idx"),10)]; if(!h) return;\n'
    '  results.style.display="none"; inp.value=""; try{ inp.blur(); }catch(e){}\n'
    '  if(h.pid&&typeof window._navToJob==="function"){ window._navToJob(h.pid); return; }\n'
    '  var v=h.tab||({customer:"customers",invoice:"invoices",co:"changeorders",expense:"expenses"})[h.type];\n'
    '  if(v&&typeof window._setView==="function") window._setView(v);\n'
    '}\n'
    'window._gcMasterSearch={search:function(q){ inp.value=String(q||""); doSearch(); return [].map.call(results.querySelectorAll("[data-idx]"),function(x){ var h=(results._gcHits||[])[+x.getAttribute("data-idx")]; return h?{type:h.type,pid:h.pid||"",label:h.label}:null; }).filter(Boolean); }};   /* patch SEARCHFIX */')

# 3. the jobs searched: the person's role scope (a PM: the jobs they may open); money rows only on those jobs
rep(" (no other company's contract amounts) */\n  var hits=[];\n\n  // 1. PROJECTS",
    " (no other company's contract amounts) */\n"
    '  var _scoped=false; try{ if(typeof window._gcProjScope==="function"&&!(window._gcProjSeesAll&&window._gcProjSeesAll())){ projects=window._gcProjScope(projects); _scoped=true; } }catch(_e){}   /* patch SEARCHFIX: a PM — the jobs they may open */\n'
    '  if(_scoped){ var _ok={}; projects.forEach(function(p){ if(p&&p.id) _ok[p.id]=1; }); ["invoices","changeOrders","expenses"].forEach(function(k){ db[k]=(db[k]||[]).filter(function(x){ return x&&_ok[x.pid]; }); }); }\n'
    "  var hits=[];\n\n  // 1. PROJECTS")
rep('var txt=[p.name,p.client,p.address,p.autoPO,p.po,p.pm,p.scope,p.phone,p.clientEmail,p.clientPhone,p.status,p.company,(p.contract||"").toString(),p.type].filter(Boolean).join(" ").toLowerCase();',
    'if(!p)return;var txt=[p.name,p.client,p.customer,p.address,p.city,p.autoPO,p.po,p.poNum,p.pm,p.scope,p.phone,p.clientEmail,p.clientPhone,p.status,p.company,(p.contract||"").toString(),p.type,(window._gcJobLabel?window._gcJobLabel(p):"")].filter(function(x){return typeof x==="string"||typeof x==="number"}).join(" ").toLowerCase();   /* patch SEARCHFIX */')

# 4. the result click: the handler above (the old one pressed a "Projects" menu button and hunted for a table row)
i = src.index('  results.onclick=function(ev){\n    var el=ev.target.closest("[data-idx]");')
j = src.index('\n})();\n</script>', i)
old = src[i:j]
assert old.endswith('  };\n}\n') and old.count('results.onclick=') == 1 and 'btns.forEach' in old, old[-200:]
rep(old, '  results._gcHits=hits; results.onclick=null;   /* patch SEARCHFIX: opened by openHit (click / Enter) */\n}\n')

open(path, 'w', encoding='utf-8').write(src)
print('patched SEARCHFIX')
