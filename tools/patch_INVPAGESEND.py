#!/usr/bin/env python3
"""patch INVPAGESEND: the Invoices page. A customer invoice that is not paid gets a real Send button (the same window as everywhere, invsend.js; same
people). The small "sent" button only ever marked it: it says "Mark sent" now, with a title that says nothing goes out; what it does is unchanged.
Under the status one small grey word says what really happened (invsend.js word), or nothing when that is not certain. A second run prints "already
patched"."""
import os
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = open(p, encoding='utf-8', newline='').read()
E = [
 ('children:e.jsx(Wa,{s:window._invStatus?window._invStatus(W,window._crm||{}):W.status})}),e.jsx("td",{style:{padding:"6px 10px",whiteSpace:"nowrap"},children:(W.sentDate||W.date||W.recvDate)',
  'children:[e.jsx(Wa,{s:window._invStatus?window._invStatus(W,window._crm||{}):W.status},"s"),e.jsx("span",{"data-inv-word":W.id,ref:function(_n){_n&&window._gcInvSend&&window._gcInvSend.word&&window._gcInvSend.word(_n,W)}},"w")]/* patch INVPAGESEND */}),e.jsx("td",{style:{padding:"6px 10px",whiteSpace:"nowrap"},children:(W.sentDate||W.date||W.recvDate)'),
 ('title:"Edit all fields",children:"EDIT"}),W.status!=="paid"&&e.jsx("div",{style:{display:"inline-flex",gap:3}',
  'title:"Edit all fields",children:"EDIT"}),window._gcInvSend&&window._gcInvSend.can&&window._gcInvSend.can(W)&&e.jsx("button",{"data-inv-send":W.id,style:{background:"#15803d",border:"1px solid #15803d",color:"#fff",cursor:"pointer",fontSize:11,padding:"4px 10px",borderRadius:4,marginRight:4,fontWeight:700},onClick:()=>window._gcInvSend.ask(W.id),title:"Send it to the customer",children:"📧 Send"})/* patch INVPAGESEND */,W.status!=="paid"&&e.jsx("div",{style:{display:"inline-flex",gap:3}'),
 ('window._gcSaidSent({...Oe,status:X},Oe):Oe)),children:X},X))}),W.status==="paid"&&',
  'window._gcSaidSent({...Oe,status:X},Oe):Oe)),title:X==="sent"&&W.type==="client"?"Only marks it. Nothing goes to the customer.":void 0,children:X==="sent"&&W.type==="client"?"Mark sent":X},X))}),W.status==="paid"&&'),
]
n = 0
for a, b in E:
    if b in t: continue
    assert t.count(a) == 1, (t.count(a), a[:90]); t = t.replace(a, b); n += 1
if n: open(p, 'w', encoding='utf-8', newline='').write(t)
print('index.html: patched (%d)' % n if n else 'index.html: already patched')
