#!/usr/bin/env python3
"""patch ACCTSEC (owner 12/28: "Running accounts should be a section of active projects not its own tab"): the 🏢 Running accounts tab leaves every menu; the
accounts stand as one section in Projects → Active (and on top of the phone's Jobs list), each once. The tab search, links and saved pages still work: they open that
section, or the account that was named. Blocks kept word for word: tools/acctboard.js, tools/menutidy.js. Test: tools/tests/test_ACCTSEC.mjs. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = os.path.join(R, 'index.html'); n = []
t = t0 = open(P, encoding='utf-8', errors='surrogateescape', newline='').read()
def one(a, b, w):
    global t
    if b in t: return
    if t.count(a) != 1: sys.exit('ACCTSEC: anchor %s found %d times' % (w, t.count(a)))
    t = t.replace(a, b); n.append(w)
def body(tag, f):
    global t
    if t.count(tag) != 1: sys.exit('ACCTSEC: block ' + f)
    new = open(os.path.join(R, 'tools', f), encoding='utf-8', newline='').read(); i = t.index(tag) + len(tag); j = t.index('</script>', i)
    if t[i:j] != new: t = t[:i] + new + t[j:]; n.append(f)
body('<script id="gc-patch-acctboard">\n', 'acctboard.js')
body('<script id="gc-patch-menutidy">\n', 'menutidy.js')
# the Projects page: the section, and the other active jobs under it (the tiles and tabs count every job as before)
one('const J=ye.filter(j=>(j.created||j.startDate||"2025-01-01").slice(0,4)===Ve);return e.jsxs("div",{children:[', 'const _ax=Ee==="active"&&window._gcAcctBoard&&window._gcAcctBoard.rows?window._gcAcctBoard.rows(de):null/* patch ACCTSEC */,_yr=_ax?ye.filter(j=>!_ax[j.id]):ye,J=_yr.filter(j=>(j.created||j.startDate||"2025-01-01").slice(0,4)===Ve);return e.jsxs("div",{children:[', 'jobs')
one('de.length===0?e.jsx(Zn,{t:M==="mine"?"No projects assigned to you"', '_ax?e.jsx("div",{"data-gc-acctsec":"1"/* patch ACCTSEC */,ref:function(el){if(el)window._gcAcctBoard.sec(el,de)}},"gc-acctsec"):null,de.length===0?e.jsx(Zn,{t:M==="mine"?"No projects assigned to you"', 'section')
one('(ye.length===0/*PJ*/)?e.jsx(Zn,{t:`No ${Ee} projects`', '(_yr.length===0/*PJ*/)?ye.length?e.jsx("div",{style:{color:u.tx2,fontSize:12,padding:"8px 2px"},children:"No other active projects."}):e.jsx(Zn,{t:`No ${Ee} projects`', 'none left')
one('[...ye/*PJ*/]:[...J]', '[..._yr/*PJ*/]:[...J]', 'rows')
# the left menu: Projects is lit while an account is open
one('xl.map((g,te)=>{const H=P===g.id;', 'xl.map((g,te)=>{const H=P===g.id||P==="accts"&&g.id==="projects"/* patch ACCTSEC */;', 'lit')
# the phone's Jobs list
one("ac-bc; });   /* patch FIELDPORTAL */\n      if(!f.length){", "ac-bc; });   /* patch FIELDPORTAL */\n      list.__acs=null; if(window._gcAcctBoard && window._gcAcctBoard.pickSec) f=window._gcAcctBoard.pickSec(list,f,q);   /* patch ACCTSEC: the running accounts stand on top */\n      if(!f.length && !list.__acs){", 'phone list')
one("      Array.prototype.forEach.call(list.querySelectorAll('._jpItem'),function(b){ b.onclick", "      if(list.__acs) list.insertBefore(list.__acs,list.firstChild);\n      Array.prototype.forEach.call(list.querySelectorAll('._jpItem'),function(b){ b.onclick", 'phone section')
one("'money', 'match', 'accts', 'maint'];", "'money', 'match', 'maint'];", 'phone buttons') if "'money', 'match', 'accts', 'maint'];" in t else None
one("run: function(){ go('accts'); } },   /* patch ACCTBOARD */", "run: function(){ go('accts'); } },   /* patch ACCTBOARD; on no menu since ACCTSEC: an old button opens Projects → Active at the section */", 'old button')
# the browser's Back and Forward: the account page is an account, or nothing to stop at (its list is the Projects page)
one('  function clickTab(key){\n', '  function clickTab(key,fwd){\n    if(/^accts(?![a-z])/.test(key)){ if(!(window._gcAcctBoard&&window._gcAcctBoard.again&&window._gcAcctBoard.again())){ if(fwd)goForward();else goBack(); } return; }   /* patch ACCTSEC */\n', 'browser Back')
one('    h.current=next;\n    clickTab(next);\n', '    h.current=next;\n    clickTab(next,true);\n', 'browser Forward')
if t != t0: open(P + '.new', 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t); os.replace(P + '.new', P)
print('ACCTSEC: ' + ('patched ' + ', '.join(n) if n else 'already patched'))
