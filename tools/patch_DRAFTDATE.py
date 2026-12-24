#!/usr/bin/env python3
"""patch DRAFTDATE + SENTPROOF — an invoice nobody sent stays unsent.
The "fill in client and PO" pass (some seconds after the page opens) gave every customer invoice without a sent date its invoice date as SENT date,
drafts and invoices waiting for approval included; the invoice check then turned them into Sent or Overdue. The older slider draw was even made with a
sent date. One rule now, "was this really sent?" (/sentproof-core.js), read by both passes: an unsent invoice gets no sent date and keeps its status.
A person who marks one sent (the small status buttons, the row editor, the invoice editor, the two "add invoice" forms) is written on it: who and when.
Idempotent; optional argument: another index.html."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); f = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
t = open(f, encoding='utf-8').read()
if 'patch SENTPROOF' in t: print('already patched'); sys.exit(0)
def rep(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:90]); t = t.replace(a, b)
UNS = "(window.GCSentProof?window.GCSentProof.unsent(%s):/^(draft|pending|pm_review)$/i.test(String(%s.status||'').trim()))"
u = lambda v: UNS % (v, v)
# 1 the "client and PO" pass
rep("    var needDates = !(iv.sentDate) || !(iv.due);\n", "    var needDates = (!(iv.sentDate) || !(iv.due)) && !iv.coWait && !" + u('iv') + ";   /* patch DRAFTDATE: not sent yet = no sent date, no due date */\n")
rep("    var _base=out.sentDate||out.date||out.recvDate;\n", "    var _base=needDates?(out.sentDate||out.date||out.recvDate):'';\n")
# 2 the invoice check
rep("  var s=window._gcInvSentDate(inv);\n\n  // 4. never sent: it is a draft, whatever it used to say. No due date.\n",
    "  var s=window._gcInvSentDate(inv);\n\n  /* patch SENTPROOF: waiting for approval, in review, a draft: nobody sent it, so a date on it does not make it Sent or Overdue */\n"
    "  if((s || st!=='draft') && " + u('inv') + ") return false;\n\n  // 4. never sent: it is a draft, whatever it used to say. No due date.\n")
# 3 the older slider draw
i = t.index("window._gcSetProjectPct"); a = "    date: today,\n    sentDate: today,\n    due: (function(){ var d=new Date(today); d.setDate(d.getDate()+30); return d.toISOString().slice(0,10); })(),\n    status: 'draft',\n    createdBy: 'auto-draw'\n"
rep(a, "    date: today,\n    due: '',   /* patch SENTPROOF: a draft: no sent date, no due date until somebody sends it */\n    status: 'draft',\n    createdBy: 'auto-draw'\n")
# 4 a person marks it sent: who and when
rep("Oa(de=>de.map(Oe=>Oe.id===W.id?{...Oe,status:X}:Oe))", "Oa(de=>de.map(Oe=>Oe.id===W.id?window._gcSaidSent({...Oe,status:X},Oe):Oe))")
rep("Oa(X=>{var _u=X.map(de=>de.id===W.id?{...de,...Q,amt:parseFloat(Q.amt)||W.amt}:de);", "Oa(X=>{var _u=X.map(de=>de.id===W.id?window._gcSaidSent({...de,...Q,amt:parseFloat(Q.amt)||W.amt},de):de);")
rep("      paidDate:status==='paid'?date:undefined, created:today()\n    });\n    try{ window._gcLastInvId = _newInvId; }catch(e){}\n",
    "      paidDate:status==='paid'?date:undefined, created:today()\n    });\n    invs[invs.length-1]=window._gcSaidSent(invs[invs.length-1],null);   /* patch SENTPROOF */\n    try{ window._gcLastInvId = _newInvId; }catch(e){}\n")
rep("client:p.client||'',by:'Invoices'};\n    var freshInvs=", "client:p.client||'',by:'Invoices'};\n    if(doEmail) invRec=window._gcSaidSent(invRec,null);   /* patch SENTPROOF: a look at the PDF is no send */\n    var freshInvs=")
rep("    sentEl.onchange=function(){\n      if(sentEl.value){\n        var d=new Date(sentEl.value+'T12:00:00');", "    var _typed=false, _was=Object.assign({},inv), _st0=document.getElementById('_ie_status').value;\n    sentEl.onchange=function(){\n      _typed=!!sentEl.value;\n      if(sentEl.value){\n        var d=new Date(sentEl.value+'T12:00:00');")
rep("      var sent=sentEl.value||'';\n      var due=dueEl.value||'';\n", "      var sent=sentEl.value||'';\n      var due=dueEl.value||'';\n"
    "      /* patch SENTPROOF: the box shows the invoice date when there is no sent date; a draft nobody dated does not get it, and one put back to draft loses it; its due date stays */\n"
    "      var _st1=document.getElementById('_ie_status').value; if(!_typed && ((!_was.sentDate && /^(draft|pending|pm_review)$/i.test(_st1)) || (_st1==='draft' && _st0!=='draft'))) sent='';\n")
rep("['draft','sent','partial','paid','void'].map(function(s){ return '<option value=\"'+s+'\"'+(String(inv.status||'draft')===s?' selected':'')+'>'+s.toUpperCase()+'</option>'; })",
    "(function(L,c){ return L.indexOf(c.toLowerCase())<0?[c].concat(L):L; })(['draft','sent','partial','paid','void'],String(inv.status||'draft')).map(function(s){ return '<option value=\"'+esc(s)+'\"'+(String(inv.status||'draft').toLowerCase()===s.toLowerCase()?' selected':'')+'>'+esc(s==='pm_review'?'IN REVIEW':s.toUpperCase())+'</option>'; })")   # overdue, pending, in review: the list shows them, so a save without a change keeps them
rep("        type:inv.type||'client',\n        updatedAt:new Date().toISOString()\n      });\n\n      var list=await getInvs();",
    "        type:inv.type||'client',\n        updatedAt:new Date().toISOString()\n      });\n      Object.assign(inv, window._gcSaidSent(inv, _was, _typed));   /* patch SENTPROOF */\n\n      var list=await getInvs();")
rep("/* ── make one invoice tell a consistent story ───────────────────────────── */\n", """/* patch SENTPROOF: a person says it is sent (status button, editor, "add invoice" form) → who and when on the invoice. x = the record as saved now,
   was = as it was (null = new), dated = the person typed the sent date. A bill from a sub or supplier is not touched. */
window._gcSaidSent = function(x, was, dated){
  try{
    var st=String(x&&x.status||'').trim().toLowerCase(), old=String(was&&was.status||'').trim().toLowerCase(), P=window.GCSentProof;
    if(!P || !x || /^(sub|supplier|vendor|bill|mpo)$/i.test(String(x.type||''))) return x;
    if(!((/^(sent|overdue)$/.test(st) && st!==old) || dated===true) || P.ofRecord(x)) return x;
    var n=''; try{ var u=window._gcMeUser&&window._gcMeUser(); n=(u&&u.name)||localStorage.getItem('grayco_user')||''; }catch(e){}
    return P.sentBy(x, n);
  }catch(e){ return x; }
};
/* ── make one invoice tell a consistent story ───────────────────────────── */
""")
rep('<script src="onesource-core.js"></script>\n', '<script src="onesource-core.js"></script>\n<script src="sentproof-core.js"></script>   <!-- patch SENTPROOF: "was this invoice really sent?" (the texts and the portal use the same file) -->\n')
open(f, 'w', encoding='utf-8').write(t); print('patched DRAFTDATE + SENTPROOF')
