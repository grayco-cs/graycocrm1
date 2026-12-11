#!/usr/bin/env python3
"""patch CLIENTPICK — a job form's CLIENT box lists CLIENTS, not past jobs (owner 12/11: typing "Murphy and Sons" opened
"📁 PROJECTS — C249 Paint southaven Arena and Police station"; "I just want the client there so I can click it and it matches
them to other jobs we've done; if no client yet let me make one").

  python3 tools/patch_CLIENTPICK.py [index.html]

In SMART AUTOCOMPLETE (createAC), a client-NAME box that has Client Phone / Client Email beside it (the ✏️ Edit Project form,
＋ New Project) now shows "👤 Clients": the Customers list (the records CUSTALL / customerId use), one row per client (same id,
or the same name ignoring case and spaces), with "n jobs" and the last job in grey. No jobs, no subs in that dropdown.
A pick fills the name, and the phone / e-mail only when they are empty; on the job's next save it is linked to that customer
(customerId). No client by exactly that name → a last row "＋ Make new client "<typed>"": patch CUSTALL's add (the customer
profile's "＋ Add to Customers": same rule, same fields, the cloud's list must be in first), then the same link.
Arrow keys + Enter pick, Esc closes (the dropdown's own keys). Other boxes (Customer e-mail / phone, PM, sub…) are unchanged.
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/*CLIENTPICK*/'
if MARK in src:
    print('already patched')
    sys.exit(0)

def rep(text, old, new, what):
    assert text.count(old) == 1, (what, text.count(old))
    return text.replace(old, new)

PART = r'''/*CLIENTPICK*/ /* patch CLIENTPICK (owner 12/11): a job form's CLIENT box lists CLIENTS (the Customers list), one row per client, with
   "n jobs" and the last job; a pick links the job to that customer (customerId) on its next save; no client by that name →
   "＋ Make new client" (patch CUSTALL's add). Never jobs or subs in this dropdown. */
var CP=(function(){
  var W=window,PEND={},cache=null,cacheAt=0,STAT={picks:0,made:0,links:0};
  function s(v){return v==null?"":String(v).trim()}
  function arr(v){return Array.isArray(v)?v:[]}
  function esc(v){return s(v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
  function key(v){return s(v).toLowerCase().replace(/\s+/g,"")}   /* the same name ignoring case and spaces */
  function me(){var c=W._crm||{};return W._gcMeNow||c.currentUser||c.user||{}}
  /* staff only: a sub / supplier / customer login never sees the client list, and never adds to it */
  function staff(){var r=s(me().role).toLowerCase();return !/\b(sub|subcontractor|supplier|vendor|prime|customer|client|portal|guest)\b/.test(r)}
  function mayAdd(){var r=s(me().role).toLowerCase();return staff()&&r!=="none"&&r!=="unset"}
  function custs(){var c=W._crm||{};return arr(W._graycoCustomers).length?W._graycoCustomers:arr(c.customers)}
  function dead(c){if(!c||c.deleted||c._deleted||c.isDeleted||c.archived)return true;try{if(typeof W._gcIsTombstoned==="function"&&c.id!=null&&W._gcIsTombstoned("customers",c.id))return true}catch(e){}return false}
  function allJobs(){var c=W._crm||{};return arr(c.projects)}
  function jobs(){
    var ps=allJobs().filter(function(p){if(!p||p.deleted||p._deleted)return false;try{if(typeof W._gcIsProjectDeleted==="function"&&p.id&&W._gcIsProjectDeleted(p.id))return false}catch(e){}return true});
    try{if(typeof W._gcProjScope==="function"&&!(W._gcProjSeesAll&&W._gcProjSeesAll()))ps=arr(W._gcProjScope(ps))}catch(e){}   /* a PM: the jobs they may open */
    return ps;
  }
  function when(p){return s(p&&(p.startDate||p.created||p.createdAt||p.updatedAt||p.savedAt))}
  function label(p){try{if(typeof W._gcJobLabel==="function")return s(W._gcJobLabel(p))}catch(e){}return s(p&&p.name)}
  function clients(){
    if(cache&&Date.now()-cacheAt<3000)return cache;
    var byId={},byName={},out=[];
    custs().forEach(function(c){
      if(!c||dead(c))return;var n=s(c.name)||s(c.company);if(!n)return;
      var id=s(c.id),k=key(n),g=(id&&byId[id])||byName[k];
      if(!g){g={id:id,ids:[],name:n,key:k,phone:"",email:"",company:s(c.company),n:0,last:null};out.push(g)}
      if(id&&g.ids.indexOf(id)<0)g.ids.push(id);if(!g.id)g.id=id;
      if(!g.phone)g.phone=s(c.phone);if(!g.email)g.email=s(c.email);
      if(id)byId[id]=g;byName[k]=g;
    });
    jobs().forEach(function(p){var g=(s(p.customerId)&&byId[s(p.customerId)])||byName[key(p.client)];if(!g)return;g.n++;if(!g.last||when(p)>when(g.last))g.last=p});
    cache=out.filter(function(g){return g.id});cacheAt=Date.now();return cache;
  }
  function rows(q){
    var k=key(q);if(!k||!staff())return {rows:[],exact:false};
    var r=clients().filter(function(g){return g.key.indexOf(k)>=0||(g.company&&key(g.company).indexOf(k)>=0)});
    var exact=r.some(function(g){return g.key===k});
    r.sort(function(a,b){var sa=a.key.indexOf(k)===0?1:0,sb=b.key.indexOf(k)===0?1:0;return (sb-sa)||(b.n-a.n)||a.name.localeCompare(b.name)});
    return {rows:r.slice(0,8),exact:exact};
  }
  function html(q,R){
    var h="";
    if(R.rows.length)h+='<div class="_ac-cat _cp-cat">👤 Clients</div>'+R.rows.map(function(g,i){
      return '<div class="_ac-item _cp-row" data-type="client" data-cp="'+i+'" title="Pick this client: the job is matched with their other jobs"><span class="_cp-n">'+esc(g.name)+'</span><span class="_cp-c">'+g.n+' job'+(g.n===1?'':'s')+'</span>'+(g.last?'<span class="_cp-l">'+esc(label(g.last))+'</span>':'')+'</div>';
    }).join("");
    if(!R.exact&&mayAdd()&&key(q).length>=2)h+='<div class="_ac-item _cp-new" data-type="newclient" title="Add to the Customers list and link this job to it">＋ Make new client &quot;'+esc(q)+'&quot;</div>';
    return h;
  }
  /* "＋ Make new client": patch CUSTALL's add (match first; the cloud's customer list must be in) */
  function make(name,phone,email){
    name=s(name);if(key(name).length<2)return {why:"Type the client's name first."};
    if(!mayAdd())return {why:"Only staff can add a client."};
    if(typeof W._gcCustAllCloudOk==="function"&&!W._gcCustAllCloudOk())return {why:"The customer list is still coming in from the cloud. Try again in a moment."};
    if(typeof W._gcCustAllAdd!=="function")return {why:"Could not add the client here. Use Customers, + New Customer."};
    var c=null;try{c=W._gcCustAllAdd({name:name,phone:s(phone),email:s(email)})}catch(e){}
    if(!c||!c.id)return {why:"Could not add the client here. Use Customers, + New Customer."};
    cache=null;STAT.made++;return {c:c};
  }
  function sig(p){try{return JSON.stringify(p)}catch(e){return s(p&&p.client)+"|"+s(p&&p.updatedAt)}}
  /* the job the form is editing: read (never changed) from the form's own state */
  function formPid(input){
    try{
      var fk=Object.keys(input).filter(function(x){return x.indexOf("__reactFiber$")===0})[0],f=fk?input[fk]:null,n=0;
      for(;f&&n<60;f=f.return,n++){for(var h=f.memoizedState,m=0;h&&typeof h==="object"&&"next" in h&&m<80;h=h.next,m++){var v=h.memoizedState;
        if(v&&typeof v==="object"&&!Array.isArray(v)&&"client" in v&&v.id!=null){var id=s(v.id);return allJobs().some(function(p){return p&&s(p.id)===id})?id:""}}}
    }catch(e){}
    return "";
  }
  /* the CRM's save step (window._gcCustAllSaw, chained like the other patches; their flags carried over) */
  function hook(){
    var f=W._gcCustAllSaw;if(f&&f.__gcCp)return;
    var w=function(k,value){var r=typeof f==="function"?f.apply(this,arguments):undefined;try{if(k==="projects"&&Array.isArray(value))saw(value)}catch(e){}return r};
    try{if(f)Object.keys(f).forEach(function(x){w[x]=f[x]})}catch(e){}
    w.__gcCp=true;W._gcCustAllSaw=w;
  }
  function pend(g,pid){
    var k=key(g&&g.name);if(!k||!g.id)return;hook();
    var snap={};allJobs().forEach(function(p){if(p&&p.id!=null)snap[s(p.id)]=sig(p)});
    PEND[k]={id:s(g.id),key:k,name:s(g.name),phone:s(g.phone),email:s(g.email),at:Date.now(),snap:snap,pid:s(pid)};STAT.picks++;
  }
  /* a saved job list: the job of the form (or a job new / changed since the pick) whose client is the picked one → linked */
  function saw(list){
    var ks=Object.keys(PEND);if(!ks.length)return 0;
    var inJob=false;try{inJob=typeof W._gcInJobEntry==="function"&&W._gcInJobEntry()}catch(e){}
    var links={},now=Date.now();
    ks.forEach(function(k){var P=PEND[k];if(now-P.at>6*36e5){delete PEND[k];return}
      arr(list).forEach(function(p){
        if(!p||p.id==null||key(p.client)!==k||s(p.customerId)===P.id)return;var id=s(p.id);
        if(P.pid?id!==P.pid:(P.snap[id]!=null&&P.snap[id]===sig(p)))return;
        links[id]=P;
      });
    });
    var ids=Object.keys(links);if(!ids.length||inJob)return 0;   /* a job still being typed in: on its next save */
    ids.forEach(function(id){delete PEND[links[id].key]});
    if(typeof W._setProjects!=="function")return 0;
    Promise.resolve().then(function(){
      try{W._setProjects(function(prev){
        var ch=false,out=arr(prev).map(function(p){var P=p&&links[s(p.id)];if(!P||key(p.client)!==P.key||s(p.customerId)===P.id)return p;ch=true;
          var o=Object.assign({},p,{customerId:P.id});if(!s(p.clientPhone)&&P.phone)o.clientPhone=P.phone;if(!s(p.clientEmail)&&P.email)o.clientEmail=P.email;return o});
        if(ch)STAT.links++;return ch?out:prev;
      })}catch(e){}
    });
    cache=null;return ids.length;
  }
  function state(){return {pending:Object.keys(PEND).map(function(k){return {name:PEND[k].name,id:PEND[k].id,pid:PEND[k].pid}}),stat:STAT}}
  var api={rows:rows,html:html,clients:clients,make:make,pend:pend,saw:saw,formPid:formPid,staff:staff,key:key,state:state};
  try{W._gcClientPick=api}catch(e){}
  return api;
})();
try{var _cpCss=document.createElement("style");_cpCss.textContent="._cp-cat{color:#374151!important;background:#f9fafb!important;border-bottom-color:#e5e7eb!important}._ac-item._cp-row{flex-wrap:wrap;gap:1px 8px}._cp-n{font-weight:600;color:#111827}._cp-c{font-size:10.5px;color:#4b5563;background:#f3f4f6;border-radius:9px;padding:0 7px;white-space:nowrap}._cp-l{flex-basis:100%;font-size:11px;color:#9ca3af;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}._ac-item._cp-new{color:#15803d;font-weight:600;border-top:1px solid #e5e7eb}";document.head.appendChild(_cpCss)}catch(e){}
/* a client-NAME box of a job form: Client Phone / Client Email beside it */
function cpBox(input){try{if(afKind(input)!=="name")return false;var F=afFields(input);return !!(F.phone||F.email)}catch(e){return false}}
function cpPick(input,el,list,place){
  var F=afFields(input),typed=String(input.value||"").trim(),g=null;
  if(el.getAttribute("data-type")==="newclient"){
    var r=CP.make(typed,F.phone?F.phone.value:"",F.email?F.email.value:"");
    if(!r.c){list.innerHTML='<div class="_af-note">'+afEsc(r.why)+'</div>';place();list.classList.add("show");return}
    g={id:String(r.c.id),name:String(r.c.name||typed).trim()||typed,phone:"",email:""};
  }else g=(input._cpRows||[])[+el.getAttribute("data-cp")];
  list.classList.remove("show");if(!g)return;
  CP.pend(g,CP.formPid(input));
  var orig={phone:F.phone?F.phone.value:"",email:F.email?F.email.value:""},want={phone:String(orig.phone).trim()?orig.phone:g.phone,email:String(orig.email).trim()?orig.email:g.email};
  afSet(input,g.name);   /* the form's own customer lookup may fill the phone / e-mail: what was typed is put back */
  setTimeout(function(){["phone","email"].forEach(function(k){var i=F[k];if(i&&document.contains(i)&&want[k]&&i.value!==want[k])afSet(i,want[k])})},120);
}
/*CLIENTPICK-END*/
'''
assert '</script' not in PART.lower(), 'no </script> inside the patch'

# 1. the CP block, before createAC (it uses afKind / afFields / afSet / afEsc above it)
A1 = 'function createAC(input){\n  if(input._acInit)return;input._acInit=true;'
src = rep(src, A1, PART + A1, 'createAC')

# 2. show(): a job form's client-name box lists clients only (no jobs, no subs, no team)
A2 = '    if(_afK==="email"||_afK==="phone")filtered=[];\n'
B2 = A2 + '''    if(cpBox(input)){filtered=[];input._afRows=[];var _cpR=CP.rows(q);input._cpRows=_cpR.rows;var _cpH=CP.html(String(q||"").trim(),_cpR);if(!_cpH){list.classList.remove("show");return}   /* patch CLIENTPICK */
      list.innerHTML=_cpH;place();list.classList.add("show");selIdx=-1;list.querySelectorAll("._ac-item").forEach(function(el){el.addEventListener("mousedown",function(ev){ev.preventDefault();pick(el)})});return}
'''
src = rep(src, A2, B2, 'show client box')

# 3. pick(): a client row / "＋ Make new client"
A3 = '  function pick(el){\n'
B3 = A3 + '    var _cpT=el.getAttribute("data-type");if(_cpT==="client"||_cpT==="newclient"){cpPick(input,el,list,place);return}   /* patch CLIENTPICK */\n'
src = rep(src, A3, B3, 'pick')

assert src.count(MARK) == 1
open(path, 'w', encoding='utf-8').write(src)
print('CLIENTPICK ok')
