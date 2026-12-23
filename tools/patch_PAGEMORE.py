#!/usr/bin/env python3
"""PAGEMORE (owner 12/22): one size and one plain look for the page buttons; the everyday ones stay out, the rest are in ⋯ More beside them —
Leads, Estimates, Schedule, Invoices, Customers, Vendors, Subs, Expenses, Insurance, To-Do. Nothing is removed. Block: tools/pagemore.js,
right after patch JOBMORE (it uses its menu). A changed block is written again in place. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
t = open(p, encoding='utf-8', newline='').read(); blk = open(os.path.join(here, 'pagemore.js'), encoding='utf-8', newline='').read().strip(); n = 0
HEAD = '<script id="gc-patch-pagemore">'
if HEAD in t:
    i = t.find(HEAD); e = t.find('</script>', i) + 9
    if t[i:e] != blk: t = t[:i] + blk + t[e:]; n += 1
else:
    i = t.find('<script id="gc-patch-jobmore">'); e = t.find('</script>', i)
    if i < 0 or e < 0: sys.exit('PAGEMORE: patch JOBMORE not found')
    e += 9; t = t[:e] + '\n' + blk + t[e:]; n += 1
def more(k, tip): return 'e.jsx("button",{type:"button","data-pgm":"%s","aria-haspopup":"menu",title:"%s",children:"⋯ More"})' % (k, tip)
B = 'e.jsx("button",{'
def tag(b, a):   # (start of a button, its attribute)
    return (B + b, B + a + ',' + b)
R = [
 # Estimates: + Manual Estimate · Estimate Builder · Inbound Bids · Import Estimate · ⋯ More
 tag('onClick:()=>{try{window.gcEstBuilder&&window.gcEstBuilder.open()}catch(_e){}},style:{padding:"6px 12px",background:"#e67e22"', '"data-pgk":"1"'),
 tag('onClick:()=>{try{window._setView&&window._setView("templates")}catch(_e){}},style:{padding:"6px 12px",background:"#16a34a"', '"data-pgh":"est"'),
 tag('onClick:()=>{try{window.gcInboundBids&&window.gcInboundBids.open()}catch(_e){}},style:{padding:"6px 12px",background:"#9b59b6"', '"data-pgk":"1"'),
 tag('onClick:()=>{try{window._setView&&window._setView("changeorders")}catch(_e){}},style:{padding:"6px 12px",background:"#7c3aed"', '"data-pgh":"est"'),
 tag('onClick:()=>window._preBidDocs&&window._preBidDocs(),style:{padding:"6px 12px",background:"#1e3a5f"', '"data-pgh":"est"'),
 tag('onClick:()=>window._importEstimate&&window._importEstimate(),style:{padding:"6px 12px",background:"#0f1d2f"', '"data-pgk":"1"'),
 tag('onClick:()=>window._estHub&&window._estHub(),style:{padding:"6px 12px",background:"#c4a469"', '"data-pgh":"est"'),
 tag('onClick:()=>window._subPricing&&window._subPricing(),style:{padding:"6px 12px",background:"#1e3a5f"', '"data-pgh":"est"'),
 (B + 'style:ht,onClick:()=>te(!g),children:"+ Manual Estimate"})', B + '"data-pgk":"main",style:ht,onClick:()=>te(!g),children:"+ Manual Estimate"})'),
 tag('style:{...ht,background:"#4285f4",color:"#fff"},onClick:()=>{const T=prompt("Paste Google Docs URL', '"data-pgh":"est"'),
 tag('style:{...ht,background:"#ff6b00",color:"#fff"},onClick:()=>{const T=prompt("Paste CompanyCam project', '"data-pgh":"est"'),
 tag('style:{...ht,background:"#1a73e8",color:"#fff"},onClick:()=>{const T=document.createElement("input");T.type="file",T.accept=".pdf,.csv,.xlsx,.xls,.jpg,.jpeg,.png,.doc,.docx",T.multiple=!0', '"data-pgh":"est"'),
 ('"📎 Import Doc"})]})]})', '"📎 Import Doc"}),' + more('est', 'More for estimates') + ']})]})'),
 # Schedule: ✅ Complete & Invoice · + Add · ⋯ More (Delete this job, Import)
 tag('style:{...ot,padding:"6px 14px",fontSize:12,fontWeight:700,borderRadius:6,background:"#22c55e",color:"#fff",border:"none",marginRight:6},onClick:function(){if(!H){se("Open a schedule item', '"data-pgk":"1"'),
 tag('style:{...ot,cursor:"pointer",padding:"6px 12px",fontSize:12,fontWeight:600,borderRadius:6,border:`1px solid ${u.bdr}`,color:u.red},onClick:()=>{/* patch SCHEDDEL */', '"data-pgh":"sch"'),
 tag('style:ht,onClick:()=>{_(null),T({...Q,schedFor:w||""}),te(!g)},children:"+ Add"', '"data-pgk":"main"'),
 ('e.jsx("label",{style:{...ht,cursor:"pointer",marginLeft:4},title:"Import schedule from Excel or CSV"', 'e.jsx("label",{"data-pgh":"sch",style:{...ht,cursor:"pointer",marginLeft:4},title:"Import schedule from Excel or CSV"'),
 ('e.jsxs("label",{style:{...ht,cursor:"pointer",marginLeft:4},title:"Import schedule from Excel or CSV"', 'e.jsxs("label",{"data-pgh":"sch",style:{...ht,cursor:"pointer",marginLeft:4},title:"Import schedule from Excel or CSV"'),
 ('e.jsx("span",{children:"📂 Import"})]})]})', 'e.jsx("span",{children:"📂 Import"})]}),' + more('sch', 'More for the schedule') + ']})'),
 # Invoices: + New Invoice · 📎 Upload Invoice · ⋯ More (Check Gmail)
 (B + 'style:ht,onClick:()=>{Y({...T,po:"",type:H,recvDate:Lt()}),te(!0)},children:"+ New Invoice"}),e.jsx("button",{', B + '"data-pgk":"main",style:ht,onClick:()=>{Y({...T,po:"",type:H,recvDate:Lt()}),te(!0)},children:"+ New Invoice"}),e.jsx("button",{"data-pgk":"1",'),
 tag('style:{...ht,background:"#ea4335",color:"#fff"},onClick:async()=>{var W,F;se("Checking office', '"data-pgh":"inv"'),
 ('children:"📧 Check Gmail"})]})]})', 'children:"📧 Check Gmail"}),' + more('inv', 'More for invoices') + ']})]})'),
 # Customers: + New Customer · ⋯ More (Add every missing customer)
 (B + 'style:{...ht,background:u.acc,color:"#fff"},onClick:()=>_({...Z}),children:"+ New Customer"})]})]})', B + '"data-pgk":"main",style:{...ht,background:u.acc,color:"#fff"},onClick:()=>_({...Z}),children:"+ New Customer"}),window._gcCustAllOpen&&window._gcCustAllCan&&window._gcCustAllCan()?' + more('cus', 'More for customers') + ':null]})]})'),
 # Vendors: + Add Vendor · ⋯ More (Import PDF); the store links: the first 8, the rest in ⋯ More stores
 (B + 'style:ht,onClick:()=>te(!g),children:"+ Add Vendor"}),e.jsx("button",{', B + '"data-pgk":"main",style:ht,onClick:()=>te(!g),children:"+ Add Vendor"}),e.jsx("button",{"data-pgh":"ven",'),
 ('children:"📄 Import PDF"})]})]}),Y.length>0&&', 'children:"📄 Import PDF"}),' + more('ven', 'More for vendors') + ']})]}),Y.length>0&&'),
 ('gap:6},children:Y.map(B=>e.jsxs("a",{href:B.web,target:"_blank",rel:"noreferrer",style:', 'gap:6},children:Y.map((B,_pi)=>e.jsxs("a",{"data-pgh":_pi>7?"venl":void 0,href:B.web,target:"_blank",rel:"noreferrer",style:'),
 ('children:["🌐 ",B.name]},B.id))})]})', 'children:["🌐 ",B.name]},B.id)).concat(Y.length>8?[e.jsx("button",{type:"button","data-pgm":"venl","aria-haspopup":"menu",title:"The other stores",children:"⋯ More stores ("+(Y.length-8)+")"},"_pgvl")]:[])})]})'),
 # Subs: + Add Sub · 💲 Sub prices · 🧰 Trades · ⋯ More (Bring in portal subs, Import PDF)
 ('e.jsxs("div",{style:{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14},children:[e.jsxs("div",{children:[e.jsx("h1",{style:{fontSize:18,fontWeight:700,margin:0},children:"Sub Compliance"})', 'e.jsxs("div",{"data-pgrow":"subs",style:{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14},children:[e.jsxs("div",{children:[e.jsx("h1",{style:{fontSize:18,fontWeight:700,margin:0},children:"Sub Compliance"})'),
 (B + 'style:ht,onClick:()=>te(!g),children:"+ Add Sub"})', B + '"data-pgk":"main",style:ht,onClick:()=>te(!g),children:"+ Add Sub"})'),
 ('/* patch PORTALSUBS */,e.jsx("button",{style:', '/* patch PORTALSUBS */,e.jsx("button",{"data-pgh":"subs",style:'),
 ('children:"📄 Import PDF"})]}),window._gcSubBlock?', 'children:"📄 Import PDF"}),' + more('subs', 'More for subs') + ']}),window._gcSubBlock?'),
 # Expenses: + Add · ⋯ More (CC Statement, Import Expenses, Update Prices)
 (B + 'style:{...ht,background:"#7c3aed",color:"#fff",fontSize:11},onClick:()=>te(!g),children:"📊 CC Statement"})', B + '"data-pgh":"exp",style:{...ht,background:"#7c3aed",color:"#fff",fontSize:11},onClick:()=>te(!g),children:"📊 CC Statement"})'),
 tag('onClick:()=>window._openExpenseImport&&window._openExpenseImport(),style:', '"data-pgh":"exp"'),
 tag('onClick:()=>window._openPriceUpdate&&window._openPriceUpdate(),style:', '"data-pgh":"exp"'),
 (B + 'style:ht,onClick:()=>{q(null),De(ke),w(!Z)},children:"+ Add"})]})]})', B + '"data-pgk":g==="Expenses"?"main":void 0,style:ht,onClick:()=>{q(null),De(ke),w(!Z)},children:"+ Add"}),g==="Expenses"?' + more('exp', 'More for expenses') + ':null]})]})'),
 # Insurance
 ("<button class=\"gcbb-btn pri\" data-a=\"new\">+ New claim</button>';\n", "<button class=\"gcbb-btn pri\" data-a=\"new\">+ New claim</button>' + (window._gcPageMore && A.opts.mode !== 'mitigation' && A.S.screen === 'board' ? '<button type=\"button\" class=\"gcbb-btn\" data-pgm=\"ins\" aria-haspopup=\"menu\" title=\"More for insurance\">⋯ More</button>' : '');   /* patch PAGEMORE */\n"),
 # To-Do
 ("<button type=\"button\" class=\"td2-add\" data-td2=\"add\">Add</button></div>", "<button type=\"button\" class=\"td2-add\" data-td2=\"add\">Add</button>' + (W._gcPageMore ? '<button type=\"button\" data-pgm=\"todo\" aria-haspopup=\"menu\" title=\"More for the To-Do\">⋯ More</button>' : '') + '</div>"),
 ("'<button type=\"button\" data-pp-b=\"sel\" style=\"'", "'<button type=\"button\" data-pp-b=\"sel\"' + (SEL.on ? ' data-on=\"1\"' : '') + ' style=\"'"),
 ("'<button type=\"button\" data-pp-b=\"arch\" style=\"'", "'<button type=\"button\" data-pp-b=\"arch\"' + (SEL.arch ? ' data-on=\"1\"' : '') + ' style=\"'"),
 # Leads
 ("    + '<span class=\"gclu-mw\"><button type=\"button\" class=\"gclu-btn\" data-gclu-more", "    + (out || !W._gcPageMore ? '' : '<button type=\"button\" class=\"gclu-btn\" data-gclu-fil aria-expanded=\"' + !!LU.fil + '\" title=\"Bids, residential, insurance, prime, sub, source, distance …\">🔎 Filter</button>')   /* patch PAGEMORE */\n    + (W._gcPageMore && (rsoOk() || rsLeadsOk() || pjOk() || plOk()) ? '<button type=\"button\" class=\"gclu-btn\" data-pgm=\"find\" aria-haspopup=\"menu\" title=\"Outreach, RoofScout, permits, planning, plan rooms\">🧲 Find work</button>' : '')\n    + '<span class=\"gclu-mw\"><button type=\"button\" class=\"gclu-btn\" data-gclu-more"),
 ("'<div class=\"gclu-chips gcl-hide-rso\" role=\"group\" aria-label=\"Show\">'", "'<div class=\"gclu-chips gcl-hide-rso\"' + (LU.fil || !W._gcPageMore ? ' data-open=\"1\"' : '') + ' role=\"group\" aria-label=\"Show\">'"),
 ("  return '<div class=\"gclu-menu\" role=\"menu\" aria-label=\"More\">'\n", "  return '<div class=\"gclu-menu\" role=\"menu\" aria-label=\"More\">' + (W._gcPageMore ? W._gcPageMore.menuHtml('leads') : '')   /* patch PAGEMORE */\n"),
 ("[data-gclu-clear],[data-gclu-more],[data-gclu-from],[data-gcl-v],[data-gclu-tab],", "[data-gclu-clear],[data-gclu-more],[data-gclu-fil],[data-gclu-from],[data-gcl-v],[data-gclu-tab],"),
 ("  if (b.hasAttribute('data-gclu-more')) { LU.more = !LU.more; return redraw(); }\n", "  if (b.hasAttribute('data-gclu-more')) { LU.more = !LU.more; return redraw(); }\n  if (b.hasAttribute('data-gclu-fil')) { LU.fil = !LU.fil; return redraw(); }   /* patch PAGEMORE */\n"),
 ("    + '<button type=\"button\" class=\"gclu-nb\" data-gclu-note=\"' + id + '\" title=\"Add a quick note\" aria-label=\"Add a quick note\">📝</button>'\n    + (function(){ try { return W._gcSendPm", "    + (W._gcPageMore ? '<button type=\"button\" class=\"gclu-nb gclu-rm\" data-pgm=\"row\" aria-haspopup=\"menu\" title=\"More for this lead\" aria-label=\"More for this lead\">⋯</button>' : '')   /* patch PAGEMORE */\n    + '<button type=\"button\" class=\"gclu-nb\" data-gclu-note=\"' + id + '\" title=\"Add a quick note\" aria-label=\"Add a quick note\">📝</button>'\n    + (function(){ try { return W._gcSendPm"),
 ("  var h = '<button type=\"button\" data-lq-a=\"toggle\" style=", "  var h = '<button type=\"button\" data-lq-a=\"toggle\" data-pgh=\"leads\" style="),
]
miss = []
R += [("    var r=el.getBoundingClientRect();\n    if(r.left > 220) return;                    // the nav rail, not merely \"left-ish\"",
       "    var r=el.getBoundingClientRect();\n    if(!r.width || el.closest('main,#gc-leads-hub')) return;   /* patch PAGEMORE: a hidden button, or one on the page itself (the \"Bids\" lead filter on a phone), is not the menu */\n    if(r.left > 220) return;                    // the nav rail, not merely \"left-ish\"")]
for a, b in R:
    if b in t: continue
    c = t.count(a)
    if c == 0 and 'Import schedule from Excel' in a: continue   # one of the two forms
    if c != 1: miss.append('%d of: %s' % (c, a[:110])); continue
    t = t.replace(a, b); n += 1
if miss: sys.exit('PAGEMORE:\n' + '\n'.join(miss))
if n: open(p, 'w', encoding='utf-8', newline='').write(t)
print('PAGEMORE patched (%d)' % n if n else 'PAGEMORE already patched')
