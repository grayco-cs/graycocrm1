#!/usr/bin/env python3
"""patch MENUTIDY (owner 12/27, pick 7): the duplicate and old pages are hidden from menus; search and links still open them; a start page or a pinned page stays.
The block is tools/menutidy.js (word for word, last in the file); small edits let 📌 Add to my tabs work on the hidden pages and 🔍 Search tabs open them. Test: tools/tests/test_MENUTIDY.mjs. Idempotent."""
import os, re, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = os.path.join(root, 'index.html'); n = 0
t = open(p, encoding='utf-8', errors='surrogateescape', newline='').read()
R = [
 ("function pinDef(id){ for (var i = 0; i < PINNABLE.length; i++)", """[['payments', 'Payments', '💵'], ['forms', 'Forms & Docs', '📄'], ['mastercrm', 'Large Job CRMs', '🏗'], ['scopes', 'Scopes', '📋'], ['sitebook', 'Site Book', '📒'], ['quickadd', 'Quick Add', '⚡']].forEach(function(x){ PINNABLE.push([x[0], x[1], x[2], function(){ return !!(W._gcTidy && W._gcTidy.off(x[0])); }]); });   /* patch MENUTIDY: pages hidden from the menu can be pinned */
function pinDef(id){ for (var i = 0; i < PINNABLE.length; i++)"""),
 ("inBase = d && BASE.indexOf(v) > -1;", "inBase = d && BASE.indexOf(v) > -1 && !(W._gcTidy && W._gcTidy.off(v));   /* patch MENUTIDY */"),
 ("if (inp) inp.value = ''; if (res) res.style.display = 'none';\n  var b = domTab(id);", "if (inp) inp.value = ''; if (res) res.style.display = 'none';\n  if (/^dom:tidy:/.test(id)) return !!(W._gcTidy && W._gcTidy.open(id.slice(9)));   /* patch MENUTIDY: a page hidden from the menus */\n  var b = domTab(id);"),
 ('style:{padding:"8px 14px",background:"#d4a017",color:"#14202e",border:"none",borderRadius:7,fontSize:12,fontWeight:800,cursor:"pointer"},children:"📁 Company documents"}),', 'style:{padding:"8px 14px",background:"#d4a017",color:"#14202e",border:"none",borderRadius:7,fontSize:12,fontWeight:800,cursor:"pointer"},children:"📁 Company documents"}),e.jsx("button",{id:"gc-forms-lib-btn",onClick:()=>window.gcDocLib&&window.gcDocLib.open(""),style:{padding:"8px 14px",background:"#fff",color:"#1c1917",border:"1px solid #D6CFBF",borderRadius:7,fontSize:12,fontWeight:700,cursor:"pointer"},children:"📄 Forms & Documents"}),'),   # it was drawn only now and then by a watcher: always in the page now that the menu line is hidden
 ("_pk.id = id; _pk.at = n; _pk.n++; _pk.how = how || '';\n", "_pk.id = id; _pk.at = n; _pk.n++; _pk.how = how || '';\n    try{ inp.blur(); }catch(e){}   /* patch MENUTIDY: the box lets go: while a box has the cursor the CRM holds its drawing, and the page just opened stayed half drawn */\n"),
 ('ae.tagName==="TEXTAREA"||ae.tagName==="SELECT")&&ae!==t){\nae.blur();', 'ae.tagName==="TEXTAREA"||ae.tagName==="SELECT")&&ae!==t&&!(ae.id==="gc-navsearch"&&!ev.isTrusted)){   /* patch MENUTIDY: a notice that closes itself (its own x is pressed by code) took the cursor out of Search tabs: the words typed were lost */\nae.blur();'),
 # Search tabs opened its page again each second, 5 times, even when he had gone to another page since: he was pulled back (old fault, seen with Payments, Leads). Another page opened (code or menu) or a press on the page ends it.
 ("try{ localStorage.setItem('grayco_view', _v); }catch(e){} try{ if(window._gcDeskToDo)", "try{ localStorage.setItem('grayco_view', _v); }catch(e){} window.__GC_NAV_N__=(window.__GC_NAV_N__||0)+1;/* patch MENUTIDY */ try{ if(window._gcDeskToDo)"),
 ("Xi=g=>{document.activeElement&&document.activeElement.blur&&document.activeElement.blur();D(g)", "Xi=g=>{window.__GC_NAV_N__=(window.__GC_NAV_N__||0)+1;document.activeElement&&document.activeElement.blur&&document.activeElement.blur();D(g)"),
 ("    function setV(){ if(typeof window._setView === 'function'){ window._setView(id); } try{ localStorage.setItem('grayco_view', id); }catch(e){} }\n    setV();", "    var nav=0, prs=_pk.prs||0;\n    function setV(){ if(typeof window._setView === 'function'){ window._setView(id); } try{ localStorage.setItem('grayco_view', id); }catch(e){} nav=window.__GC_NAV_N__||0; }\n    setV();"),
 (" if(cur!==id) setV();\n", " if((window.__GC_NAV_N__||0)!==nav || (_pk.prs||0)!==prs){ clearInterval(iv); return; }   /* patch MENUTIDY: he has gone on to another page: never pulled back */\n      if(cur!==id) setV();\n"),
 ("    _pk.down = '';\n    if(e.button !== 0 || !e.isPrimary) return;", "    _pk.down = ''; _pk.prs = (_pk.prs||0) + 1;   /* patch MENUTIDY */\n    if(e.button !== 0 || !e.isPrimary) return;"),
]
for a, b in R:
    if b in t: continue
    if t.count(a) != 1: sys.exit('MENUTIDY: %d of: %s' % (t.count(a), a[:90]))
    t = t.replace(a, b); n += 1
js = open(os.path.join(root, 'tools', 'menutidy.js'), encoding='utf-8', newline='').read()
blk = '<script id="gc-patch-menutidy">\n' + js + '</script>\n'
if blk not in t:
    t = re.sub(r'<script id="gc-patch-menutidy">\n.*?</script>\n', '', t, flags=re.S)
    if not t.endswith('\n'): t += '\n'
    t += blk; n += 1
if n: open(p, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
print('MENUTIDY: %d edits' % n if n else 'MENUTIDY: already patched')
