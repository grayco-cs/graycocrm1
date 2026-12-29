#!/usr/bin/env python3
"""patch ACCTSEC (owner 12/28: "It doesn't need its own section in projects", "it can be mixed in with projects and always most recent is up top"): the
🏢 Running accounts tab leaves every menu; an account is one ordinary row of Projects (and one card of the phone's Jobs list) with one grey line, a press opens
it, and what happens inside it counts for the order. Projects → Active opens with the most recent on top. A PM may show an account's open small jobs in the own
list. The tab search, links and saved pages still work: they open Projects → Active, or the account that was named. The first build of this patch (a section
on top, never live) is taken back first. Blocks kept word for word: tools/acctboard.js, tools/menutidy.js, tools/pmtabs_block.js. Tests: test_ACCTSEC.mjs, test_ACCTSEC2.mjs. Idempotent."""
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
def was(a, b):   # the first build of this patch: a section on top (never live)
    global t
    if b in t: t = t.replace(b, a); n.append('section taken back')
was('const J=ye.filter(j=>(j.created||j.startDate||"2025-01-01").slice(0,4)===Ve);return e.jsxs("div",{children:[', 'const _ax=Ee==="active"&&window._gcAcctBoard&&window._gcAcctBoard.rows?window._gcAcctBoard.rows(de):null/* patch ACCTSEC */,_yr=_ax?ye.filter(j=>!_ax[j.id]):ye,J=_yr.filter(j=>(j.created||j.startDate||"2025-01-01").slice(0,4)===Ve);return e.jsxs("div",{children:[')
was('de.length===0?e.jsx(Zn,{t:M==="mine"?"No projects assigned to you"', '_ax?e.jsx("div",{"data-gc-acctsec":"1"/* patch ACCTSEC */,ref:function(el){if(el)window._gcAcctBoard.sec(el,de)}},"gc-acctsec"):null,de.length===0?e.jsx(Zn,{t:M==="mine"?"No projects assigned to you"')
was('(ye.length===0/*PJ*/)?e.jsx(Zn,{t:`No ${Ee} projects`', '(_yr.length===0/*PJ*/)?ye.length?e.jsx("div",{style:{color:u.tx2,fontSize:12,padding:"8px 2px"},children:"No other active projects."}):e.jsx(Zn,{t:`No ${Ee} projects`')
was('[...ye/*PJ*/]:[...J]', '[..._yr/*PJ*/]:[...J]')
was("ac-bc; });   /* patch FIELDPORTAL */\n      if(!f.length){", "ac-bc; });   /* patch FIELDPORTAL */\n      list.__acs=null; if(window._gcAcctBoard && window._gcAcctBoard.pickSec) f=window._gcAcctBoard.pickSec(list,f,q);   /* patch ACCTSEC: the running accounts stand on top */\n      if(!f.length && !list.__acs){")
was("      Array.prototype.forEach.call(list.querySelectorAll('._jpItem'),function(b){ b.onclick", "      if(list.__acs) list.insertBefore(list.__acs,list.firstChild);\n      Array.prototype.forEach.call(list.querySelectorAll('._jpItem'),function(b){ b.onclick")
was("/* patch ACCTBOARD; on no menu since ACCTSEC: an old button opens Projects → Active */", "/* patch ACCTBOARD; on no menu since ACCTSEC: an old button opens Projects → Active at the section */")
body('<script id="gc-patch-acctboard">\n', 'acctboard.js')
body('<script id="gc-patch-menutidy">\n', 'menutidy.js')
body('<script id="gc-patch-pmtabs">\n', 'pmtabs_block.js')
# an account a person made of an imported customer row is a working one: Active, like any other
one("  return s(p.status) === 'Active' && (low(p.source) === 'quickbooks' ", "  return s(p.status) === 'Active' && p.acctJob !== true /* patch ACCTSEC */ && (low(p.source) === 'quickbooks' ", 'imported account')
# the Projects page: an account is a row like the others: its place in the order, its press, its grey line
AB = 'window._gcAcctBoard'
one(',[Ve,xt]=ce.useState(String(new Date().getFullYear())),[M,N]=ce.useState((sr.role==="Admin"', ',[Ve,xt]=ce.useState(' + AB + '&&' + AB + '.kept("y")||String(new Date().getFullYear())),[M,N]=ce.useState(' + AB + '&&' + AB + '.kept("m")/* patch ACCTSEC: back from an account, the same place */||(sr.role==="Admin"', 'tab and year kept')
one('Je=function(_v){try{if(typeof _v==="string")localStorage.setItem("gc_proj_subtab",_v);', 'Je=function(_v){try{if(_v==="active")X({k:"recent",d:"desc"});/* patch ACCTSEC: Active opens with the most recent on top */if(typeof _v==="string")localStorage.setItem("gc_proj_subtab",_v);', 'Active')
one('[xe,X]=ce.useState({k:"recent",d:"desc"})/* patch PMTABS: Recent activity */', '[_xe0,X]=ce.useState(' + AB + '&&' + AB + '.kept("s")||{k:"recent",d:"desc"})/* patch PMTABS: Recent activity */,xe=_xe0.n!==void 0&&_xe0.n!==(window.__GC_NAV_N__||0)?{k:"recent",d:"desc"}:_xe0/* patch ACCTSEC: a column sort is for the moment, gone when he comes to the page again */', 'order')
one('qe=jt=>X(at=>at.k===jt?{k:jt,d:at.d==="asc"?"desc":"asc"}:{k:jt,d:"asc"})', 'qe=jt=>X({k:jt,d:xe.k===jt&&xe.d==="asc"?"desc":"asc",n:window.__GC_NAV_N__||0})', 'column')
if '_abo={tab:Ee,keep:' not in t:   # patch YEARBACK changes the year in this line afterwards
    one('const J=ye.filter(j=>(j.created||j.startDate||"2025-01-01").slice(0,4)===Ve);return e.jsxs("div",{children:[', 'const J=ye.filter(j=>(j.created||j.startDate||"2025-01-01").slice(0,4)===Ve),_abo={tab:Ee,keep:()=>({m:M,y:Ve,s:xe}),redraw:()=>X(a=>({...a}))}/* patch ACCTSEC */,_ac=' + AB + '?(' + AB + '.invs(Ba),' + AB + '.carried(Ee,ye,J,Ve)):[];return e.jsxs("div",{children:[', 'jobs')
one('e.jsx("button",{style:ht,onClick:()=>te(!g),children:"+ New Project"})', AB + '&&' + AB + '.canSee()?e.jsx("button",{"data-abs":"new"/* patch ACCTSEC */,style:{...ot,fontSize:11},onClick:()=>' + AB + '.add(_abo.keep),children:"+ New account"}):null,e.jsx("button",{style:ht,onClick:()=>te(!g),children:"+ New Project"})', 'new')
one(':(()=>{const kt=((Ve==="all"||J.length===0)?[...ye/*PJ*/]:[...J]).sort((jt,at)=>{', ':(()=>{let _cmp;const kt=((Ve==="all"||J.length===0)?[...ye/*PJ*/]:[...J,..._ac]).sort(_cmp=(jt,at)=>{', 'rows')
one('e.jsx("tbody",{children:(window._gcPL100?window._gcPL100.cut(', 'e.jsx("tbody",{children:(' + AB + '?' + AB + '.mix:l=>l)((window._gcPL100?window._gcPL100.cut(', 'small jobs a')
one('(window._gcRowFix?window._gcRowFix.uniq(kt):kt))/* patch OWN1209: the first 100 */.map(jt=>{const at=ji(jt.id)', '(window._gcRowFix?window._gcRowFix.uniq(kt):kt))/* patch OWN1209: the first 100 */,kt,_cmp,Ee).map(jt=>{if(jt.__sj)return ' + AB + '.smallRow(jt,e,_abo,13);const _ar=(jt.acctJob===!0||jt.acctPid||jt.fromWorkOrder)&&' + AB + '?' + AB + '.row(jt,e,_abo):null/* patch ACCTSEC */,_ast=_ar&&/^active$/i.test(jt.status)?"active":jt.status/* an account saved as "Active" does not read BIDDING */,at=ji(jt.id)', 'small jobs b')
one('"data-gc-jo":(window._gcJOCls?window._gcJOCls(jt):""),style:{borderBottom:`1px solid ${u.bdr}`,background:jt.status==="lost"?"#fef2f210":""}', '"data-gc-jo":(window._gcJOCls?window._gcJOCls(jt):""),onClick:_ar&&_ar.press||void 0,"data-abs-row":_ar&&_ar.press?"1":void 0,style:{borderBottom:`1px solid ${u.bdr}`,cursor:_ar&&_ar.press?"pointer":"",background:jt.status==="lost"?"#fef2f210":""}', 'press')
one('onClick:()=>{Pe((window._gcRowFix&&window._gcRowFix.job(jt.id))||jt)/* patch ROWFIX: by id */', 'onClick:()=>{if(_ar&&_ar.press)return;/* patch ACCTSEC: the row opens the account */Pe((window._gcRowFix&&window._gcRowFix.job(jt.id))||jt)/* patch ROWFIX: by id */', 'name')
one('jt.customerNotes&&e.jsx("div",{style:{fontSize:9,color:u.tx2,marginTop:1},children:"📝 Has notes"})]})', 'jt.customerNotes&&e.jsx("div",{style:{fontSize:9,color:u.tx2,marginTop:1},children:"📝 Has notes"}),_ar?_ar.line:null]})', 'line')
one('style:{padding:"6px 10px"},children:[e.jsx("select",{value:jt.status,onClick:function(Mt){Mt.stopPropagation()},onChange:function __gcADrow(', 'style:{padding:"6px 10px"},children:[e.jsx("select",{value:_ast,onClick:function(Mt){Mt.stopPropagation()},onChange:function __gcADrow(', 'status')
one('},style:{background:(U5[jt.status]||"#888")+"15",color:U5[jt.status]||"#888",border:"1px solid "+(U5[jt.status]||"#888")+"44",borderRadius:3,padding:"2px 6px",fontSize:10,', '},style:{background:(U5[_ast]||"#888")+"15",color:U5[_ast]||"#888",border:"1px solid "+(U5[_ast]||"#888")+"44",borderRadius:3,padding:"2px 6px",fontSize:10,', 'status colour')
one("if(ev.target && ev.target.closest && ev.target.closest('a,button,input,select')) return;\n          try{\n            if(window._openJobDetail)", "if(ev.target && ev.target.closest && ev.target.closest('a,button,input,select')) return;\n          if(tr.hasAttribute('data-abs-row') || tr.hasAttribute('data-gc-sj')) return;   /* patch ACCTSEC: this row opens the account */\n          try{\n            if(window._openJobDetail)", 'row opener')
one("        if(id){ wasOpen=id; return; }\n        if(!wasOpen) return;\n        // The job closed. If that happened while typing, it was not deliberate.\n        if(enteringInfo()", "        if(id){ wasOpen=id; wasNav=window.__GC_NAV_N__||0; return; }\n        if(!wasOpen) return;\n        // The job closed. If that happened while typing, it was not deliberate.\n        if(wasNav===(window.__GC_NAV_N__||0) && !/^accts/.test(localStorage.getItem('grayco_view')||'') /* patch ACCTSEC: he went to another page himself, or types on the account page: not the job he left */ && enteringInfo()", 'left job')
one("  (function bounceBack(){\n    var wasOpen='';", "  (function bounceBack(){\n    var wasOpen='', wasNav=0;", 'left job nav')
# the left menu: Projects is lit while an account is open
one('xl.map((g,te)=>{const H=P===g.id;', 'xl.map((g,te)=>{const H=P===g.id||P==="accts"&&g.id==="projects"/* patch ACCTSEC */;', 'lit')
# the phone's Jobs list: the same rows, the same order
one("ac-bc; });   /* patch FIELDPORTAL */\n      if(!f.length){", "ac-bc; });   /* patch FIELDPORTAL */\n      var _ab=window._gcAcctBoard; if(_ab && _ab.phone) f=_ab.phone(f,q);   /* patch ACCTSEC: the same order as on the computer; an account is one card */\n      if(!f.length){", 'phone list')
one("var alerts=window._gcJobAlertCount?window._gcJobAlertCount(p):0;\n        return '<button class=\"_jpItem\"", "var alerts=window._gcJobAlertCount&&!p.__sj?window._gcJobAlertCount(p):0;\n        return '<button class=\"_jpItem\"", 'phone card')
one("      Array.prototype.forEach.call(list.querySelectorAll('._jpItem'),function(b){ b.onclick=function(){ window._gcJobDashboard(", "      if(_ab && _ab.phoneDone) _ab.phoneDone(list,f,function(){ draw(q); });   /* patch ACCTSEC */\n      Array.prototype.forEach.call(list.querySelectorAll('._jpItem'),function(b){ b.onclick=function(){ if(_ab && _ab.tap && _ab.tap(b)) return; window._gcJobDashboard(", 'phone tap')
one("'money', 'match', 'accts', 'maint'];", "'money', 'match', 'maint'];", 'phone buttons') if "'money', 'match', 'accts', 'maint'];" in t else None
one("run: function(){ go('accts'); } },   /* patch ACCTBOARD */", "run: function(){ go('accts'); } },   /* patch ACCTBOARD; on no menu since ACCTSEC: an old button opens Projects → Active */", 'old button')
# the browser's Back and Forward: the account page is an account, or nothing to stop at (its list is the Projects page)
one('  function clickTab(key){\n', '  function clickTab(key,fwd){\n    if(/^accts(?![a-z])/.test(key)){ if(!(window._gcAcctBoard&&window._gcAcctBoard.again&&window._gcAcctBoard.again())){ if(fwd)goForward();else goBack(); } return; }   /* patch ACCTSEC */\n', 'browser Back')
one('    h.current=next;\n    clickTab(next);\n', '    h.current=next;\n    clickTab(next,true);\n', 'browser Forward')
if t != t0: open(P + '.new', 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t); os.replace(P + '.new', P)
print('ACCTSEC: ' + ('patched ' + ', '.join(n) if n else 'already patched'))
