#!/usr/bin/env python3
"""patch PAIDNEXT + COWAITPC (night test 12/28).
PAIDNEXT: a job the customer had paid in full still said "Next payment $100 at Deposit" on its tiles when the money came in on another invoice. Paid in full = no next payment.
COWAITPC: on a computer a change order saved without a reason or photo said only "PENDING" for ever; nothing told the PM that the customer never got it (the phone does).
The job's COs list now says so and opens the same "reason + photo" window.
index.html and its copy tools/payterms_tail.js.   python3 tools/patch_PAIDNEXT.py [index.html]     a second run says "already patched" """
import sys, os
H = os.path.dirname(os.path.abspath(__file__)); F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, '..', 'index.html')
A = "function nextOf(p){ var L ="
B = "function nextOf(p){ if (num(p.contract) > 0 && W._gcJobCollected && W._gcJobCollected(p.id) >= num(p.contract) + coNet(p) - 1) return null;   /* patch PAIDNEXT: paid in full */ var L ="
C = 'e.jsx(Wa,{s:G.status})},{k:"files",l:"Files"'
D = ('e.jsxs("div",{children:[e.jsx(Wa,{s:G.status}),window._gcCoWaits&&window._gcCoProof&&window._gcCoWaits(G)?e.jsxs("div",{"data-co-wait":G.id,style:{marginTop:4,fontSize:11,color:"#9a3412"},children:["Not with the customer yet",e.jsx("br",{}),'
     'e.jsx("button",{type:"button",style:{marginTop:3,minHeight:28,padding:"3px 10px",background:"#fff",color:"#1c1917",border:"1px solid #d6d3d1",borderRadius:6,fontSize:11,fontWeight:700,cursor:"pointer"},'
     'onClick:function(ev){ev.stopPropagation();window._gcCoProof.open(G.id)},children:G.proofReason||G.reason?"📷 Add a photo to send it":"📷 Say why and add a photo to send it"})]}):null]})}/* patch COWAITPC */,{k:"files",l:"Files"')
n = 0
for f, prs in ((F, [(A, B), (C, D)]), (os.path.join(H, 'payterms_tail.js'), [(A, B)])):
    s = open(f, encoding='utf-8').read()
    if 'patch PAIDNEXT' in s: continue
    for a, b in prs:
        if s.count(a) != 1: sys.exit('PAIDNEXT: found ' + str(s.count(a)) + ' times in ' + f + ': ' + a[:60])
        s = s.replace(a, b)
    open(f, 'w', encoding='utf-8').write(s); n += 1
print('patched' if n else 'already patched')
