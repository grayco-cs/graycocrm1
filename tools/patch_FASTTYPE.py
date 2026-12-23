#!/usr/bin/env python3
"""patch FASTTYPE (owner's photo 12/23: "Nick computer won't let him type into name or client"): in New Project, Edit Project and the customer
picker every letter redrew the whole Projects page (11,000 parts): 0.5–2 s a letter on a slower computer, so the boxes looked dead. Now the box
keeps what is typed by itself and hands it to the page when he leaves the box, presses Enter, clicks anything, pastes / picks from the list, or
stops for 1.2 s. A change that comes from the page (a picked customer, a cleared form) still shows at once. Idempotent."""
import os, re, sys
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
t = open(P, encoding='utf-8', newline='').read()
if '/* patch FASTTYPE' in t: print('FASTTYPE: already patched'); sys.exit(0)
FI = r'''_gcFI0=window.__GcFI||(window.__GcFI=(function(h){/* patch FASTTYPE (owner 12/23): a text box that keeps its own letters */
var ALL=new Set();document.addEventListener("pointerdown",function(){ALL.forEach(function(s){s.flush()})},true);
return function(p){var r=h.useRef(null),up=h.useState(0)[1],s=r.current;
if(!s)s=r.current={v:null,sent:null,seen:null,t:0,node:null,flush:function(){if(!s.t)return;clearTimeout(s.t);s.t=0;ALL.delete(s);if(s.v==null||!s.node)return;s.sent=s.v;s.p.onChange({target:s.node,currentTarget:s.node,type:"change",preventDefault:function(){},stopPropagation:function(){},persist:function(){}})}};
var pv=p.value==null?"":String(p.value);if(s.v!=null&&s.seen!==pv&&!(s.sent!=null&&(s.sent===pv||(p.type==="number"&&parseFloat(s.sent)===parseFloat(pv)))))s.v=null;s.seen=pv;s.p=p;
h.useEffect(function(){return function(){clearTimeout(s.t);s.t=0;ALL.delete(s)}},[]);
return h.createElement("input",Object.assign({},p,{value:s.v!=null?s.v:pv,
onChange:function(ev){var n=ev.nativeEvent,q=n&&n.isTrusted!==false&&/^(insertText|insertCompositionText|delete)/.test(n.inputType||"");s.node=ev.currentTarget||ev.target;s.v=ev.target.value;clearTimeout(s.t);s.t=0;
if(!q){ALL.delete(s);s.sent=s.v;p.onChange(ev)}else{ALL.add(s);s.t=setTimeout(s.flush,1200)}up(function(x){return x+1})},
onKeyDown:function(ev){if(ev.key==="Enter"||ev.key==="Escape")s.flush();p.onKeyDown&&p.onKeyDown(ev)},
onBlur:function(ev){s.flush();s.v=null;up(function(x){return x+1});p.onBlur&&p.onBlur(ev)}}))}})(ce)),'''
a = 'Po=(g,te,H,_)=>e.jsxs("div",{style:{position:"relative"},children:[e.jsx("input",{list:os,'
if t.count(a) != 1: sys.exit('FASTTYPE: customer picker not found (%d)' % t.count(a))
t = t.replace(a, FI.replace('\n', '') + a.replace('e.jsx("input",{list:os,', 'e.jsx(window.__GcFI,{list:os,'))
n = 0
for st, first in (('e.jsx(re,{l:"Name",s:2,children:e.jsx("input",{style:R,value:y.name,onChange:j=>T({...y,name:j.target.value})})})', 'y'), ('e.jsx("b",{style:{fontSize:14},children:"Edit Project"})', 'z')):
    if t.count(st) != 1: sys.exit('FASTTYPE: form %s found %d times' % (first, t.count(st)))
    i = t.index(st); j = t.index('\n', i); end = min(j, i + 16000); seg = t[i:end]
    seg2, k = re.subn(r'e\.jsx\("input",\{style:R,(?!type:"(?:date|time|checkbox))((?:type:"number",(?:step:"0\.01",)?)?value:' + first + r'\.)', r'e.jsx(window.__GcFI,{style:R,\1', seg)
    if k < 4: sys.exit('FASTTYPE: form %s has only %d boxes' % (first, k))
    n += k; t = t[:i] + seg2 + t[end:]
open(P + '.new', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.new', P)
print('FASTTYPE: patched, %d boxes + the customer picker' % n)
