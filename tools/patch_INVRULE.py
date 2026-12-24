#!/usr/bin/env python3
"""patch INVRULE — Send on an invoice is the send; an invoice the CRM made waits for an OK until the one date (owner 12/24).

  python3 tools/patch_INVRULE.py [index.html]

  "If pm sends invoice send invoice if pm has an automatic invoice then approve until Feb 1 then we can go live."
  index.html:
    · loads /invsend.js after acctans-ui.js (the window, the send, the old send buttons all go through it);
    · an approved "make this invoice" card: that OK is the Send (srvApplyOne);
    · the page's invoice check marks the CRM's own drafts sent from the date on; an invoice whose job is archived or not in the list is
      not asked for, and "not there" (404) stops after two tries a day;
    · the progress drag: the note says it waits for an OK until the date; it no longer counts as approved by the person who moved the bar;
    · APM / superintendent: never the one an invoice card waits on, not in their count;
    · "Invoices to Approve": Approve = Send for the job's PM too; no "Send ALL".
  The rest: invsend.js, acctans-core.js, apprtrust-core.js, netlify/functions/_lib/invsend.js and the files it names. tools/payterms2_tail.js and
  tools/apprtrust_block.js get the same words. A second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ipath = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.abspath(os.path.join(HERE, '..')), 'index.html')

def change(path, reps):
    src = open(path, encoding='utf-8').read()
    if 'patch INVRULE' in src:
        print('already patched: ' + os.path.basename(path)); return
    for old, new in reps:
        assert src.count(old) == 1, '%s: anchor found %d times, not 1: %s' % (os.path.basename(path), src.count(old), old[:90])
        src = src.replace(old, new)
    open(path, 'w', encoding='utf-8').write(src); print('patched: ' + os.path.basename(path))

DRAG = [
 ("' → customer portal in 2 min</span>", "' → ' + (goesNow() ? 'goes to the customer by itself' : 'waits for the PM’s OK in Approvals') + '</span>"),
 ("function visibleFields(now, p, from, to){\n", "/* patch INVRULE: until the one date (acctans-core.js send) an invoice the CRM makes waits on its card; moving the bar is not the OK */\nfunction goesNow(){ try { return !!W.GCAcctAns.send.on(); } catch (e) { return false; } }\nfunction visibleFields(now, p, from, to){\n"),
 ("sentDate: ymd(new Date(now)), _approvedBy: myName() + ' (progress drag)', _approvedAt: new Date(now).toISOString(), visibleAt:", "sentDate: ymd(new Date(now)), visibleAt:"),
]
CHAIN = [
 ("function inChain(x){ return !!x && arr(x.chain).some(isMe); }\nfunction holderMe(x){ return !!(x && x.holder && isMe(x.holder)); }\nfunction myRole(x){ var m = arr(x && x.chain).filter(isMe)[0]; return m ? s(m.role) : ''; }\n",
  "/* patch INVRULE: APMs and superintendents see no money — an invoice card is never theirs, also one made before this rule */\nfunction fits(x, p){ try { return !(p && /^(apm|super)$/.test(s(p.role)) && T() && T().noField && T().noField(x)); } catch (e) { return true; } }\nfunction inChain(x){ return !!x && arr(x.chain).some(function(p){ return isMe(p) && fits(x, p); }); }\nfunction holderMe(x){ return !!(x && x.holder && isMe(x.holder) && fits(x, x.holder)); }\nfunction myRole(x){ var m = arr(x && x.chain).filter(function(p){ return isMe(p) && fits(x, p); })[0]; return m ? s(m.role) : ''; }\n"),
]
AA = '<script src="acctans-ui.js" id="gc-patch-acctans"></script>'
src0 = open(ipath, encoding='utf-8').read(); i = src0.find(AA); assert src0.count(AA) == 1, 'acctans-ui tag'
AAL = src0[i:src0.index('\n', i) + 1]
INDEX = [
 (AAL, AAL + '<script src="invsend.js" id="gc-patch-invrule"></script>   <!-- patch INVRULE (owner 12/24): Send on an invoice is the send; what the CRM made waits for an OK until the one date in acctans-core.js -->\n'),
 ("    inv = Object.assign({}, inv, { updatedAt: at, approvedVia: by });\n    W._setInvoices(function(l){ l = Array.isArray(l) ? l : [];",
  "    inv = Object.assign({}, inv, { updatedAt: at, approvedVia: by });\n    if (W._gcInvSend) inv = W._gcInvSend.made(inv, a);   /* patch INVRULE: the OK on the card is the Send — no second card */\n    W._setInvoices(function(l){ l = Array.isArray(l) ? l : [];"),
 ("    T(function(){ try { if (W._gcQueueInvoiceApproval) W._gcQueueInvoiceApproval(inv); } catch (e) {} }, 400);   /* the customer send still waits for its own approval */",
  "    if (inv.status !== 'sent') T(function(){ try { if (W._gcQueueInvoiceApproval) W._gcQueueInvoiceApproval(inv); } catch (e) {} }, 400);   /* a draft (no amount yet, papers missing) waits for its Send */"),
 # the invoice check
 ("  if(invBusy || !signedIn() || document.hidden) return;\n  var invs = ((window._crm || {}).invoices) || []; if(!invs.length) return;\n",
  "  if(invBusy || !signedIn() || document.hidden) return;\n  try{ if(window._gcInvSend) window._gcInvSend.sweep(); }catch(e){}   /* patch INVRULE: the CRM's own drafts, from the one date on */\n  var invs = ((window._crm || {}).invoices) || []; if(!invs.length) return;\n  var jobs = {}; (((window._crm || {}).projects) || []).forEach(function(p){ if(p && !p.archived && !p.deleted) jobs[s(p.id)] = 1; });   /* patch INVRULE: an archived job, or one not in the list, is not asked for */\n"),
 ("var a = asked[r.id]; return invWanted(r) && !inQ[s(r.id)] && !(a && (a.done || (now - a.at < 120000) || a.n >= 12)); }).slice(0, 4);",
  "var a = asked[r.id]; return invWanted(r) && jobs[s(r.pid || r.projectId)] && !inQ[s(r.id)] && !(a && (a.done || (now - a.at < 120000) || a.n >= 12 || (a.goneOn === day && a.gone >= 2))); }).slice(0, 4);"),
 ("  var asked = askedGet(), now = Date.now();\n  var todo = invs", "  var asked = askedGet(), now = Date.now(), day = new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });\n  var todo = invs"),
 ("      a.at = Date.now(); a.n = (a.n || 0) + 1;\n      if(j.ok || j.noEmail",
  "      a.at = Date.now(); if(j.__status === 404){ a.gone = a.goneOn === day ? (a.gone || 0) + 1 : 1; a.goneOn = day; } else a.n = (a.n || 0) + 1;   /* patch INVRULE: the cloud does not have it (yet): two tries a day */\n      if(j.ok || j.noEmail"),
 # the due date a person typed, or the job's payment terms (net 15, on receipt), stays: the clean-up emptied it on a draft and gave every invoice 30 days
 ("/* \u2500\u2500 make one invoice tell a consistent story \u2500", """/* patch INVRULE: the invoice's own payment terms; without any it is Net 30, as before */
window._gcInvTerm = function(inv){
  var t=String((inv&&inv.payTerms)||'').toLowerCase().replace(/[^a-z0-9]/g,''), m=/^net(\\d{1,3})$/.exec(t), n=/receipt/.test(t)?0:m?+m[1]:TERMS;
  return { days:n, label:n?'Net '+n:'Due on receipt' };
};
/* \u2500\u2500 make one invoice tell a consistent story \u2500"""),
 ("      var wantP=ymd(plus(sp,TERMS));", "      var wantP=ymd(plus(sp,window._gcInvTerm(inv).days));"),
 ("      if(!haveP || String(haveP)<=ymd(sp)){ inv.due=inv.dueDate=wantP; }", "      if(!haveP || (String(haveP)<=ymd(sp) && !inv.dueTyped)){ inv.due=inv.dueDate=wantP; }"),
 ("    inv.due=''; inv.dueDate='';\n    return (inv.status+'|'+inv.due+'|'+inv.dueDate+'|'+inv.sentDate)!==before;\n  }\n\n  var s=window._gcInvSentDate(inv);",
  "    var _bs=before.split('|')[3], _bd=String(inv.due||inv.dueDate||'').slice(0,10);\n    if(/^\\d{4}-\\d{2}-\\d{2}/.test(_bs) && !inv.sentDate && !inv.dueTyped && _bd===ymd(plus(new Date(_bs.slice(0,10)+'T12:00:00'),window._gcInvTerm(inv).days))){ inv.due=''; inv.dueDate=''; }   /* patch INVRULE: only the date this check had counted from the sent date goes with it; one a person typed stays */\n    return (inv.status+'|'+inv.due+'|'+inv.dueDate+'|'+inv.sentDate)!==before;\n  }\n\n  var s=window._gcInvSentDate(inv);"),
 ("  // 4. never sent: it is a draft, whatever it used to say. No due date.\n  if(!s){\n    inv.status='draft';\n    inv.due=''; inv.dueDate='';", "  // 4. never sent: it is a draft, whatever it used to say. Its due date is left as it is (patch INVRULE).\n  if(!s){\n    inv.status='draft';"),
 ("  var want=ymd(plus(s,TERMS));\n  var have=inv.due||inv.dueDate||'';\n  if(!have || String(have)<=ymd(s)) {", "  var _tm=window._gcInvTerm(inv), want=ymd(plus(s,_tm.days));   /* patch INVRULE: its own payment terms */\n  var have=inv.due||inv.dueDate||'';\n  if(!have || (String(have)<=ymd(s) && !inv.dueTyped)) {"),
 ("  inv.terms=inv.terms||'Net 30';\n  if(!inv.created", "  inv.terms=inv.terms||_tm.label;\n  if(!inv.created"),
 # the invoice editor
 ("    var _typed=false, _was=Object.assign({},inv), _st0=document.getElementById('_ie_status').value;", "    var _typed=false, _was=Object.assign({},inv), _st0=document.getElementById('_ie_status').value, _dt=false, _tm=window._gcInvTerm(inv);   /* patch INVRULE: _dt = a person typed the due date */\n    dueEl.onchange=function(){ _dt=!!dueEl.value; };"),
 ("        var d=new Date(sentEl.value+'T12:00:00'); d.setDate(d.getDate()+30);\n        dueEl.value=", "        var d=new Date(sentEl.value+'T12:00:00'); d.setDate(d.getDate()+_tm.days);\n        if(!_dt && !inv.dueTyped) dueEl.value="),
 ("        var d2=new Date(sent+'T12:00:00'); d2.setDate(d2.getDate()+30); due=d2.toISOString().slice(0,10);\n      }\n", "        var d2=new Date(sent+'T12:00:00'); d2.setDate(d2.getDate()+_tm.days); due=d2.toISOString().slice(0,10);\n      }\n      if(_dt && due) inv.dueTyped=true; else if(!due) delete inv.dueTyped;\n"),
 ("        due:due, dueDate:due, terms:'Net 30',\n        type:inv.type||'client',", "        due:due, dueDate:due, terms:inv.terms||_tm.label,\n        type:inv.type||'client',"),
 # the old lists

 ('title:"Open the invoice, download the PDF to email, then mark it sent (logged)"', 'title:"Send it to the customer"'),
 ("""        '<div style="color:#8fa8c4;font-size:13px;margin-bottom:12px;">Approve to send now, or leave it \\u2014 it posts automatically after 1 day.</div>'+
        (_iAmAdmin && pending.length>1 ? '<button id="_iaSendAll" style="width:100%;padding:12px;border-radius:9px;border:none;background:#dc2626;color:#fff;font-weight:800;font-size:14px;cursor:pointer;margin-bottom:16px;">\\u26A1 Send ALL '+pending.length+' Now (override)</button>' : '');""",
  """        '<div style="color:#8fa8c4;font-size:13px;margin-bottom:12px;">Approve sends it to the customer.</div>';   /* patch INVRULE: one at a time, no "Send ALL" */"""),
 ("""'<div style="color:#94a3b8;font-size:12px;margin-bottom:10px;">Sends in ~'+hrsLeft+'h automatically, or when an admin approves</div>'+""",
  """'<div style="color:#94a3b8;font-size:12px;margin-bottom:10px;">Waits for the job\\u2019s PM, the office or an admin</div>'+"""),
 ("""+(_iAmAdmin?'\\u2713 Approve & Send':'\\u2713 Approve')+'</button>'+""", """+'\\u2713 Approve & Send</button>'+"""),
 ("""      var _sa=document.getElementById('_iaSendAll'); if(_sa){ _sa.onclick=function(){ if(window._gcSendAllInvoicesNow){ window._gcSendAllInvoicesNow(); ov.remove(); } }; }\n""", ""),
 ("""var r=window._gcApproveInvoice(id, me||(_iAmAdmin?'Admin':'PM'), _iAmAdmin); if(r&&!r.sent""", """var r=window._gcApproveInvoice(id, me||(_iAmAdmin?'Admin':'PM'), _iAmAdmin); if(r&&r.done){ this.textContent='Sending\\u2026'; this.disabled=true; r.done.then(render); return; } if(r&&!r.sent"""),
 ("""if(window._gcApproveInvoice) window._gcApproveInvoice(id, myName(), isAdminLike()); if(ov.__aps) phAgain(); else render(); };""",
  """var _r=window._gcApproveInvoice?window._gcApproveInvoice(id, myName(), isAdminLike()):null, _d=function(){ if(ov.__aps) phAgain(); else render(); }; if(_r&&_r.done){ this.textContent='Sending\\u2026'; this.disabled=true; _r.done.then(_d); } else _d(); };   /* patch INVRULE */"""),
 ("""waits: 'PM — ' + (s(p && p.pm) || 'no PM') + ', then Owner 1 or Owner 2', since: Date.parse(iv.created""", """waits: s(p && p.pm) ? 'PM — ' + s(p.pm) : 'The office or an admin' /* patch INVRULE */, since: Date.parse(iv.created"""),
 ("""what: adminLike() ? 'This sends invoice ' + (iv.invNum ? '#' + s(iv.invNum) + ' ' : '') + 'for ' + money(iv.amt || iv.amount) + ' to the customer.' : '', f:""",
  """what: 'This sends invoice ' + (iv.invNum ? '#' + s(iv.invNum) + ' ' : '') + 'for ' + money(iv.amt || iv.amount) + ' to the customer.', f:"""),
] + DRAG + CHAIN
change(ipath, INDEX)
if len(sys.argv) < 2:
    change(os.path.join(HERE, 'payterms2_tail.js'), DRAG)
    change(os.path.join(HERE, 'apprtrust_block.js'), CHAIN)
