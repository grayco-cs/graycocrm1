#!/usr/bin/env python3
"""patch_SEARCHWORDS.py [index.html] — __GC_PATCH_SEARCHWORDS__ — the search box finds what people really type.
"901-555-1234" found nobody whose number is saved as 9015551234, "zed kitchen" and "PO T2001" found nothing, an invoice number was only found when it sat in
one of two fields, a file only on the phone, a lead or an invoice only on the computer.
1. One rule for both boxes (window._gcHit): the words may stand in different boxes of the same record; a phone number is compared by its digits; "PO", "invoice",
   "#" in front of a number are only words. What was found before is still found.
2. Computer: invoice numbers wherever the CRM keeps them, and the names of a job's files. A person who sees no money gets no contract, invoice or expense line.
3. Phone: + leads (the same ones as on the computer) and, for people who see money, the invoices of their jobs.
Test: tools/tests/test_SEARCHWORDS_fn.mjs. No cloud call, no timer. A second run prints "already patched"."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_SEARCHWORDS__' in src:
    print('already patched'); sys.exit(0)

def rep(t, old, new, n=1):
    assert t.count(old) == n, (old[:90], t.count(old))
    return t.replace(old, new)

def block(mark):
    a = src.index(mark); return a, src.index('</script>', a)

# ── the computer's bar (its script comes first in the page) ──
a, b = block('// Master Search Bar v2')
t = src[a:b]
t = rep(t, 'function doSearch(){\n', '''/* __GC_PATCH_SEARCHWORDS__ — every typed word somewhere on the record; a phone number by its digits; "PO", "invoice", "#" are only words */
window._gcHit=function(txt,q){
  txt=String(txt==null?"":txt).toLowerCase(); q=String(q==null?"":q).toLowerCase().trim(); if(!q) return false; if(txt.indexOf(q)>-1) return true;
  var d=q.replace(/\\D/g,"");
  if(d.length>=7&&/^[\\d\\s().+-]+$/.test(q)){ if(d.length===11&&d.charAt(0)==="1") d=d.slice(1); var m,rx=/(?:^|[^\\d])((?:1[\\s.-]*)?\\(?\\d{3}\\)?[\\s.-]*\\d{3}[\\s.-]*\\d{4})(?!\\d)/g; while((m=rx.exec(txt))){ if(m[1].replace(/\\D/g,"").indexOf(d)>-1) return true; rx.lastIndex=m.index+1; } return false; }
  var w=q.split(/[\\s,]+/).map(function(x){return x.replace(/^#+|[:#]+$/g,"")}).filter(Boolean), k=w.filter(function(x){return !/^(p\\.?o\\.?|invoice|inv|no\\.?|the)$/.test(x)}); if(!k.length) return false;
  return k.every(function(x){return txt.indexOf(x)>-1});
};
function noMoney(){ try{ return !!(window._gcSeesMoney&&window._gcSeesMoney.no()); }catch(e){ return false; } }

function doSearch(){
''')
t = rep(t, 'if(stxt.includes(q))', 'if(window._gcHit(stxt,q))')   # the sub on a job
t = rep(t, 'if(txt.includes(q)', 'if(window._gcHit(txt,q)', 6)
t = rep(t, 'p.status,p.company,(p.contract||"").toString(),', 'p.status,p.company,_nm?"":(p.contract||"").toString(),')
t = rep(t, 'p.contract?"Contract: $"', 'p.contract&&!_nm?"Contract: $"')
t = rep(t, '  var hits=[];\n', '  var hits=[],_nm=noMoney();\n  if(_nm){ db.invoices=[]; db.expenses=[]; }\n')
t = rep(t, 'inv.invNum,inv.qbNum]', 'inv.invNum,inv.qbNum,inv.num,inv.number]')
t = rep(t, 'prj?"Project: "+prj.name:"",\n        "PO: "+(inv.po||"—"),', 'prj?"Project: "+prj.name:"",\n        (inv.invNum||inv.num||inv.number)?"Invoice no. "+(inv.invNum||inv.num||inv.number):"",\n        "PO: "+(inv.po||"—"),')
t = rep(t, 'label:(co.desc||"CO")+" — $"+Number(co.amt||0).toLocaleString()', 'label:(co.desc||"CO")+(_nm?"":" — $"+Number(co.amt||0).toLocaleString())')
t = rep(t, 'var txt=[co.desc,(co.amt||"").toString(),', 'var txt=[co.desc,co.title,_nm?"":(co.amt||"").toString(),')
t = rep(t, '  hits=hits.slice(0,30);\n', '''  // 8. FILES of the jobs this person sees: opens the job
  var _fj={}; projects.forEach(function(p){ if(p&&p.id) _fj[p.id]=p; });
  ((window._crm||{}).projectDocs||[]).filter(function(d){ return d&&d.pid&&_fj[d.pid]&&!d.archived&&!d.deleted&&!(_nm&&/invoice|estimate|proposal|contract|pay ?app|statement|quote/i.test((d.cat||"")+" "+(d.name||"")+" "+(d.fileName||"")))&&window._gcHit([d.name,d.fileName].join(" "),q); }).slice(0,6).forEach(function(d){
    hits.push({type:"file",icon:"📄",label:d.fileName||d.name,detail:["Project: "+(_fj[d.pid].name||"")],pid:d.pid}) });

  hits=hits.slice(0,30);
''')
src = src[:a] + t + src[b:]

# ── the phone's 🔍 ──
a, b = block('GrayCo Universal Search + Customer Profiles (field)')
t = src[a:b]
t = rep(t, '''( norm(p.name).indexOf(q)>-1 || norm(p.address).indexOf(q)>-1 || norm(p.po).indexOf(q)>-1 || norm(p.autoPO).indexOf(q)>-1 || norm(p.client).indexOf(q)>-1 )''',
        '''window._gcHit([p.name,p.address,p.city,p.po,p.autoPO,p.client,p.clientPhone,p.phone,p.clientEmail,p.claimNumber].join(' '),q) /* patch SEARCHWORDS */''')
t = rep(t, '''( norm(n).indexOf(q)>-1 || norm(c.phone).indexOf(q)>-1 || norm(c.email).indexOf(q)>-1 || norm(c.address).indexOf(q)>-1 )''',
        '''window._gcHit([n,c.phone,c.email,c.address].join(' '),q)''')
t = rep(t, '''        if(n.indexOf(q)>-1) return true;               // name match (julio)\n''', '''        if(window._gcHit([n,s.phone,s.email,trStr].join(' '),q)) return true;   // name, phone, name + trade (julio)\n''')
t = rep(t, '''d&&(norm(d.fileName).indexOf(q)>-1 || norm(d.name).indexOf(q)>-1)''', '''d&&window._gcHit([d.fileName,d.name].join(' '),q)''')
t = rep(t, '''      results.innerHTML=html||''', '''      /* patch SEARCHWORDS: leads as on the computer; invoices of their jobs for people who see money */
      var lds=[]; try{ lds=(window._gcLeadSearch?window._gcLeadSearch.find(q):[]).slice(0,6); }catch(e){}
      if(lds.length){ html+=section('LEADS'); lds.forEach(function(x,i){ html+=row('\\uD83C\\uDFAF',norm2(x.title),norm2([x.status,x.l&&(x.l.client||x.l.owner||x.l.gc),x.l&&x.l.address].filter(Boolean).join('  \\u2022  ')),'_usLead',i); }); }
      var invs=[]; try{ if(!window._gcSeesMoney||window._gcSeesMoney.yes()) invs=(crm.invoices||crm.invs||[]).filter(function(v){ return v&&!v.archived&&!v.deleted&&_ptJ.some(function(p){ return p&&p.id===v.pid; })&&window._gcHit([v.invNum,v.num,v.number,v.qbNum].join(' '),q); }).slice(0,6); }catch(e){}
      if(invs.length){ html+=section('INVOICES'); invs.forEach(function(v){ var j=_ptJ.find(function(p){ return p&&p.id===v.pid; }); html+=row('\\uD83E\\uDDFE',norm2('Invoice '+(v.invNum||v.num||v.number||v.qbNum)+'  \\u2022  '+money(v.amt)),norm2([v.sub||v.client,j&&j.name,v.status].filter(Boolean).join('  \\u2022  ')),'_usJob',v.pid); }); }

      results.innerHTML=html||''')
t = rep(t, '''      // wire\n''', '''      // wire\n      Array.prototype.forEach.call(results.querySelectorAll('._usLead'),function(b){ b.onclick=function(){ var x=lds[+b.getAttribute('data-id')]; ov.remove(); if(x) window._gcLeadSearch.open({id:x.id,archived:x.archived,inbox:x.inbox,title:x.title}); }; });\n''')
t = rep(t, '''  function money(n){''', '''  function norm2(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;'); }   /* patch SEARCHWORDS */\n  function money(n){''')
src = src[:a] + t + src[b:]
open(path, 'w', encoding='utf-8').write(src)
print('patched')
