#!/usr/bin/env python3
"""patch INVVOID (owner 12/28: two identical invoices, "need an edit void or delete"): Edit and Void on every invoice row (job page, the phone's money
sheet), a voided one stays in the list and is in no total, no doubles by a second press or by typing it again. The panel is /invvoid.js. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); n = 0
def rd(p): return open(os.path.join(R, p), encoding='utf-8', newline='').read()
def wr(p, t): open(os.path.join(R, p), 'w', encoding='utf-8', newline='').write(t)
def once(t, a, b, what, k=1):
    global n
    if t.count(b) >= k: return t
    if t.count(a) != k: sys.exit('INVVOID: %s found %d times (wanted %d)' % (what, t.count(a), k))
    n += 1; return t.replace(a, b)
def cut(t, a, z, b, what):
    """everything from a up to (not with) z becomes b"""
    global n
    if b in t: return t
    if t.count(a) != 1: sys.exit('INVVOID: %s found %d times' % (what, t.count(a)))
    i = t.index(a); j = t.index(z, i + len(a)); n += 1; return t[:i] + b + t[j:]
t0 = t = rd('index.html')

# ── 1 · one word for "this invoice does not count", there before anything reads it ──
t = once(t, "W._gcDay = function(add, from){", "/* patch INVVOID: voided, archived or deleted: in no total */ W._gcInvOff = function(i){ return !!i && (i.deleted === true || i.archived === true || /void|deleted|declined|denied|cancel|rejected/.test(String(i.status || '').toLowerCase())); };\nW._gcDay = function(add, from){", 'the first helpers')

# ── 2 · every place that adds up customer invoices without looking if they are voided ──
O = '!window._gcInvOff(%s)&&'
F = [
 ('var _i=Ba.filter(function(i){return i.pid===p.id&&i.type==="client"});', 'var _i=Ba.filter(function(i){return i.pid===p.id&&i.type==="client"&&!window._gcInvOff(i)});', 1),
 ('var clientInvs=(crm.invoices||[]).filter(function(x){return x.type==="client"&&x.pid===inv.pid;})', 'var clientInvs=(crm.invoices||[]).filter(function(x){return x.type==="client"&&!window._gcInvOff(x)&&x.pid===inv.pid;})', 1),
 ("var overdueN=invoices.filter(function(i){var d=i.dueDate||i.due;", "var overdueN=invoices.filter(function(i){if(window._gcInvOff(i))return false;var d=i.dueDate||i.due;", 1),
 ("var unconfInv=invoices.filter(function(i){return i.confirmed!==true&&i.type==='client';}).length;", "var unconfInv=invoices.filter(function(i){return i.confirmed!==true&&!window._gcInvOff(i)&&i.type==='client';}).length;", 1),
 ("!invoices.some(function(i){return i.pid===p.id&&i.type==='client';});}).length;", "!invoices.some(function(i){return i.pid===p.id&&!window._gcInvOff(i)&&i.type==='client';});}).length;", 1),
 ("invoices.forEach(function(_iv){if(_iv&&_iv.pid===_p.id){_has=true;", "invoices.forEach(function(_iv){if(_iv&&!window._gcInvOff(_iv)&&_iv.pid===_p.id){_has=true;", 1),
 ("      if(inv.type&&inv.type!==\"client\")return;\n", "      if(inv.type&&inv.type!==\"client\"||window._gcInvOff(inv))return;\n", 1),
 ('var hasInv=invoices.some(function(x){return x.type==="client"&&x.pid===p.id;});', 'var hasInv=invoices.some(function(x){return x.type==="client"&&!window._gcInvOff(x)&&x.pid===p.id;});', 1),
 ('      if(i.type&&i.type!=="client")return;\n', '      if(i.type&&i.type!=="client"||window._gcInvOff(i))return;\n', 1),
 ("var invTotal = invoices.filter(function(i){return i.pid===p.id && i.type==='client';})", "var invTotal = invoices.filter(function(i){return i.pid===p.id && !window._gcInvOff(i) && i.type==='client';})", 1),
 ("var allProjInvs = invoices.filter(function(i){return i.pid===p.id && i.type==='client';});", "var allProjInvs = invoices.filter(function(i){return i.pid===p.id && !window._gcInvOff(i) && i.type==='client';});", 1),
 ("if(inv.status === 'paid' || inv.type !== 'client') return;", "if(inv.status === 'paid' || inv.type !== 'client' || window._gcInvOff(inv)) return;", 1),
 ("      var projInvs = invoices.filter(function(i){return i.pid===p.id && i.type==='client';});", "      var projInvs = invoices.filter(function(i){return i.pid===p.id && !window._gcInvOff(i) && i.type==='client';});", 1),
 ("var _wBilled = invoices.filter(function(i){return (i.date||'')>=_wStr2&&i.type==='client';})", "var _wBilled = invoices.filter(function(i){return (i.date||'')>=_wStr2&&!window._gcInvOff(i)&&i.type==='client';})", 1),
 ("i.status!=='paid'&&i.due&&i.due<_nowISO&&i.type==='client';}).length;", "i.status!=='paid'&&!window._gcInvOff(i)&&i.due&&i.due<_nowISO&&i.type==='client';}).length;", 1),
 ("var periodClientInv = periodInv.filter(function(i){return i.type==='client';});", "var periodClientInv = periodInv.filter(function(i){return !window._gcInvOff(i)&&i.type==='client';});", 1),
 ("var clientInv = DATA.invs.filter(function(i){return i.type==='client';});", "var clientInv = DATA.invs.filter(function(i){return !window._gcInvOff(i)&&i.type==='client';});", 2),
 ("var i = DATA.invs.filter(function(inv){return inv.pid===p.id&&inv.type==='client';});", "var i = DATA.invs.filter(function(inv){return inv.pid===p.id&&!window._gcInvOff(inv)&&inv.type==='client';});", 1),
 ("    return i.type==='client' && (i.date||i.recvDate||i.paidDate||'').startsWith(''+year);", "    return i.type==='client' && !window._gcInvOff(i) && (i.date||i.recvDate||i.paidDate||'').startsWith(''+year);", 1),
 ("var totalBilled = _data.invs.filter(function(i){return i.type==='client';})", "var totalBilled = _data.invs.filter(function(i){return !window._gcInvOff(i)&&i.type==='client';})", 1),
 ("var billed=_data.invs.filter(function(i){return i.pid===p.id&&i.type==='client';})", "var billed=_data.invs.filter(function(i){return i.pid===p.id&&!window._gcInvOff(i)&&i.type==='client';})", 1),
 ("var pInv = _data.invs.filter(function(i){return i.pid===p.id&&i.type==='client';});", "var pInv = _data.invs.filter(function(i){return i.pid===p.id&&!window._gcInvOff(i)&&i.type==='client';});", 1),
 ("return i.status !== 'paid' && i.due && i.due < today && i.type === 'client';", "return i.status !== 'paid' && !window._gcInvOff(i) && i.due && i.due < today && i.type === 'client';", 1),
 ("var lastInv = invs.filter(function(i){return i.pid===proj.id&&i.type==='client';})", "var lastInv = invs.filter(function(i){return i.pid===proj.id&&!window._gcInvOff(i)&&i.type==='client';})", 1),
 ("var hasInv=_iv.some(function(i){return i&&i.pid===pr.id&&i.type==='client';});", "var hasInv=_iv.some(function(i){return i&&!window._gcInvOff(i)&&i.pid===pr.id&&i.type==='client';});", 1),
 ("(window._crm.invoices||[]).filter(function(i){return i.pid===p?.id&&i.type==='client';}) : [];", "(window._crm.invoices||[]).filter(function(i){return i.pid===p?.id&&!window._gcInvOff(i)&&i.type==='client';}) : [];", 1),
 ("window._crm.invoices.filter(function(i){return i.pid===pid;}) : [];\n  var cos = (window._crm && window._crm.changeOrders)", "window._crm.invoices.filter(function(i){return i.pid===pid&&!window._gcInvOff(i);}) : [];\n  var cos = (window._crm && window._crm.changeOrders)", 1),
 ("var projInvs = j.id ? invs.filter(function(i){return i.pid===j.id && i.type==='client';}) : [];", "var projInvs = j.id ? invs.filter(function(i){return i.pid===j.id && !window._gcInvOff(i) && i.type==='client';}) : [];", 1),
 ("var jobInvs = j.id ? allInvs2.filter(function(i){return i.pid===j.id&&i.type==='client';}) : [];", "var jobInvs = j.id ? allInvs2.filter(function(i){return i.pid===j.id&&!window._gcInvOff(i)&&i.type==='client';}) : [];", 1),
 ("var jInvs=invs.filter(function(i){return i.pid===jid && i.type==='client';});", "var jInvs=invs.filter(function(i){return i.pid===jid && !window._gcInvOff(i) && i.type==='client';});", 1),
 ("function billedFor(pid){ return invs.filter(function(i){return i&&i.pid===pid&&i.type==='client';})", "function billedFor(pid){ return invs.filter(function(i){return i&&i.pid===pid&&!window._gcInvOff(i)&&i.type==='client';})", 1),
 ("var g=groups[k].slice().sort(function(a,b){ return ts(b)-ts(a); }); // newest first\n        var rep=Object.assign({}, g[0]);\n", "var g=groups[k].slice().sort(function(a,b){ return (window._gcInvOff(a)?1:0)-(window._gcInvOff(b)?1:0) || ts(b)-ts(a); }); // newest first, a voided one last (patch INVVOID)\n        var rep=Object.assign({}, g[0]);\n", 1),
 ("rep._invGroupTotal=g.reduce(function(s,x){ return s+(parseFloat(x.amt)||0); },0);", "rep._invGroupTotal=g.reduce(function(s,x){ return s+(window._gcInvOff(x)?0:parseFloat(x.amt)||0); },0);", 1),
 ("      var total=invs.reduce(function(s,x){ return s+(parseFloat(x.amt)||0); },0);\n      var rows=invs.map(function(iv,idx){", "      var total=invs.reduce(function(s,x){ return s+(window._gcInvOff(x)?0:parseFloat(x.amt)||0); },0);\n      var rows=invs.map(function(iv,idx){", 1),
 ("var jobInvoices=invoices.filter(function(iv){ return (iv.pid===p.id||iv.jobId===p.id) && (iv.type==='client'||!iv.type); });", "var jobInvoices=invoices.filter(function(iv){ return (iv.pid===p.id||iv.jobId===p.id) && !window._gcInvOff(iv) && (iv.type==='client'||!iv.type); });", 1),
 ("var myClientInv=invoices.filter(function(iv){return iv.type==='client'||!iv.type;});", "var myClientInv=invoices.filter(function(iv){return !window._gcInvOff(iv)&&(iv.type==='client'||!iv.type);});", 1),
 ("var clientInv=invoices.filter(function(iv){return iv.type==='client'||!iv.type;});", "var clientInv=invoices.filter(function(iv){return !window._gcInvOff(iv)&&(iv.type==='client'||!iv.type);});", 1),
 ("_cbp(p.id).forEach(function(iv){ if(iv&&iv.pid===p.id&&iv.type==='client'){ billed+=", "_cbp(p.id).forEach(function(iv){ if(iv&&!window._gcInvOff(iv)&&iv.pid===p.id&&iv.type==='client'){ billed+=", 1),
 ("if(filter==='overdue') return st!=='paid' && iv.due", "if(filter==='overdue') return st!=='paid' && !window._gcInvOff(iv) && iv.due", 1),
 ("invs.forEach(function(iv){ if(!iv) return; var a=parseFloat(iv.amt||iv.amount)||0; var st=(iv.status||'').toLowerCase();\n        if(iv.type==='client') totClient+=a;", "invs.forEach(function(iv){ if(!iv||window._gcInvOff(iv)) return; var a=parseFloat(iv.amt||iv.amount)||0; var st=(iv.status||'').toLowerCase();\n        if(iv.type==='client') totClient+=a;", 1),
 ("function invs(pid){ return arr(crm().invoices).filter(function(r){ return r && String(r.pid) === String(pid) && (r.type === 'client' || !r.type); }); }", "function invs(pid){ return arr(crm().invoices).filter(function(r){ return r && !window._gcInvOff(r) && String(r.pid) === String(pid) && (r.type === 'client' || !r.type); }); }", 1),
 ("function clientInvs(pid){ return arr(crm().invoices).filter(function(r){ return r && String(r.pid) === String(pid) && r.deleted !== true &&", "function clientInvs(pid){ return arr(crm().invoices).filter(function(r){ return r && String(r.pid) === String(pid) && !window._gcInvOff(r) &&", 1),
 ("var invs = invoices().filter(function(i){ return i && pids[i.pid] && (i.type === 'client' || !i.type) && !i.deleted; });", "var invs = invoices().filter(function(i){ return i && pids[i.pid] && (i.type === 'client' || !i.type) && !window._gcInvOff(i); });", 1),
 ("var hasInv=invoices.some(function(i){return i.pid===p.id&&i.type!==\"mpo\"&&i.type!==\"bill\";});", "var hasInv=invoices.some(function(i){return i.pid===p.id&&!window._gcInvOff(i)&&i.type!==\"mpo\"&&i.type!==\"bill\";});", 1),
 ("  invoices.forEach(function(i){\n    var pj=projects.find(function(p){return p.id===i.pid;});var jn=pj?pj.name:(i.client||\"job\");", "  invoices.forEach(function(i){\n    if(window._gcInvOff(i))return;\n    var pj=projects.find(function(p){return p.id===i.pid;});var jn=pj?pj.name:(i.client||\"job\");", 1),
 ("var inv = invs.find(function(i){return i.po===po && i.type==='client';});", "var inv = invs.find(function(i){return i.po===po && !window._gcInvOff(i) && i.type==='client';});", 1),
 ("i.type === 'client' && Math.abs((parseFloat(i.amt) || 0) - amt) < 1 && !invPaid(i); })[0];   /*LAGFIX2*/", "i.type === 'client' && !window._gcInvOff(i) && Math.abs((parseFloat(i.amt) || 0) - amt) < 1 && !invPaid(i); })[0];   /*LAGFIX2*/", 1),
 ("          return (i.po && i.po===po) || (i.type==='client' && Math.abs(", "          return !window._gcInvOff(i) && (i.po && i.po===po) || (i.type==='client' && !window._gcInvOff(i) && Math.abs(", 1),
]
for a, b, k in F: t = once(t, a, b, a[:70], k)
t = once(t, "    if(r.needsReview===true) return;\n    if(r.id && folded('invs', r.id)) return;\n    var k=invKey(r);", "    if(r.needsReview===true) return;\n    if(r.id && !window._gcInvKept(r) && folded('invs', r.id)) return;\n    if(window._gcInvOff(r)) return;   /* patch INVVOID: a voided copy never stands in for the good one with the same number */\n    var k=invKey(r);", 'countInvs')

# ── 3 · draws: a voided one is not billed; a deposit typed by hand is the first draw ──
t = once(t, "    if(iv && iv.pid === pid && iv.type === 'client' && String(iv.drawType||'').indexOf(tag) === 0) return iv;", "    if(!iv || iv.pid !== pid || iv.type !== 'client' || window._gcInvOff(iv)) continue;   /* patch INVVOID */\n    var _dt = String(iv.drawType||''); if((_dt.indexOf(tag) === 0 && !/^\\d/.test(_dt.slice(tag.length))) || (+drawNum === 1 && /^deposit\\b/i.test(_dt))) return iv;", '_gcDrawInvoiced')
t = once(t, "    if(iv.drawType === 'change_order') return;\n    sum += parseFloat(iv.amt) || 0;", "    if(iv.drawType === 'change_order' || window._gcInvOff(iv)) return;   /* patch INVVOID */\n    sum += parseFloat(iv.amt) || 0;", '_gcClientInvoiced')

# ── 4 · the job page's table: Edit, Void, and a voided one crossed out with Put it back ──
t = once(t, "          return '<tr>'+\n            '<td style=\"white-space:nowrap;font-size:11px;\">'+(inv.date||'—')+'</td>'+", "          var _iv = window._gcInvVoid, _off = window._gcInvOff(inv);   /* patch INVVOID */\n          if(_off) isOD = false;\n          return '<tr'+(_off?' class=\"gc-iv-off\"':'')+'>'+\n            '<td'+(_off?' class=\"x\"':'')+' style=\"white-space:nowrap;font-size:11px;\">'+(inv.date||'—')+'</td>'+", 'the invoice row')
t = once(t, "            '<td style=\"font-weight:600;\"><a href=\"#\" onclick=\"window._gcViewInvoicePDF(", "            '<td'+(_off?' class=\"x\"':'')+' style=\"font-weight:600;\"><a href=\"#\" onclick=\"window._gcViewInvoicePDF(", 'the type cell')
t = once(t, "            '<td style=\"font-weight:700;color:#3498db;\">'+fmt$(inv.amt)+'</td>'+\n            '<td style=\"color:#16a34a;font-size:11px;\">'+(paid>0?fmt$(paid):'—')+'</td>'+", "            '<td'+(_off?' class=\"x\"':'')+' style=\"font-weight:700;color:#3498db;\">'+fmt$(inv.amt)+'</td>'+\n            '<td'+(_off?' class=\"x\"':'')+' style=\"color:#16a34a;font-size:11px;\">'+(paid>0?fmt$(paid):'—')+'</td>'+", 'the amount cells')
t = once(t, "            '<td style=\"display:flex;gap:4px;\">'+\n              '<span data-apxd-line=\"inv|'", "            '<td style=\"display:flex;gap:4px;flex-wrap:wrap;\">'+\n              '<span data-apxd-line=\"inv|'", 'the button cell')
t = once(t, "              (status==='draft'&&window._gcInvSend&&window._gcInvSend.may(inv)?", "              (status==='draft'&&!_off&&window._gcInvSend&&window._gcInvSend.may(inv)?", 'Send')
t = once(t, "              (status!=='paid'?'<button onclick=\"window.gcProjInvoices.markPaid(", "              (status!=='paid'&&!_off?'<button onclick=\"window.gcProjInvoices.markPaid(", 'Mark Paid')
t = once(t, "              '<button onclick=\"window.gcPaymentLedger&&window.gcPaymentLedger.open(\\''+inv.id+'\\')\" style=\"background:none;border:1px solid #2a4a7f;color:#60a5fa;border-radius:4px;padding:3px 7px;cursor:pointer;font-size:10px;font-family:inherit;white-space:nowrap;\">💵 Payments</button>'+\n            '</td>'+\n          '</tr>';",
  "              (_off?'':'<button onclick=\"window.gcPaymentLedger&&window.gcPaymentLedger.open(\\''+inv.id+'\\')\" style=\"background:none;border:1px solid #2a4a7f;color:#60a5fa;border-radius:4px;padding:3px 7px;cursor:pointer;font-size:10px;font-family:inherit;white-space:nowrap;\">💵 Payments</button>')+\n              (_iv?_iv.buttons(inv):'')+\n            '</td>'+\n          '</tr>'+(_off&&_iv?_iv.noteRow(inv,7):'');", 'the end of the row')
t = once(t, "async function renderInvPayTab(mount){\n", "window._gcProjInvDraw = function(){ var m = document.getElementById('gc-projinv-mount'); if(m && m.firstChild) return renderInvPayTab(m); };   /* patch INVVOID */\nasync function renderInvPayTab(mount){\n", 'renderInvPayTab')
t = once(t, "onclick=\"window.gcProjInvoices.createAndSend()\" style=\"padding:8px 18px;background:#1a3a5f;", "onclick=\"window.gcProjInvoices.createAndSend()\" style=\"padding:8px 18px;background:#2563eb;", 'Save and Send')

# ── 5 · Save Invoice / Save & Send / Mark Paid: one press is one, and a second equal one is asked about ──
t = once(t, "// Global hook the React \"Invoices & Payments\" mount div calls via its own ref", "(function(){ var P = window.gcProjInvoices, f = P.create; P.create = function(a){ var V = window._gcInvVoid, go = function(){ return f.call(P, a); }; return V ? V.once('job', go) : go(); }; })();   /* patch INVVOID: Save pressed twice = one invoice */\n\n// Global hook the React \"Invoices & Payments\" mount div calls via its own ref", 'create')
t = once(t, "    if(errEl) errEl.textContent='';\n    var invs = await idb('invs')||[];\n", "    if(errEl) errEl.textContent='';\n    if(window._gcInvVoid && proj && !(await window._gcInvVoid.fresh({pid:proj.id, type:'client', drawType:type, amt:amt}))) return;   /* patch INVVOID: there is already one */\n    var invs = await idb('invs')||[];\n", 'create: the question')
t = once(t, "        type:'invoice', amount:amt, uploaded:window._gcDay(), by:'Invoices', note:desc });\n      await idbSet('projectDocs', _docs);", "        type:'invoice', invId:_newInvId /* patch INVVOID */, amount:amt, uploaded:window._gcDay(), by:'Invoices', note:desc });\n      await idbSet('projectDocs', _docs);", 'the filed paper')
t = once(t, "    invs = invs.map(function(i){return i.id===invId?Object.assign({},i,{status:'paid',paidDate:today()}):i;});\n    await idbSet('invs',invs);", "    var _mp = invs.filter(function(i){ return i && i.id===invId; })[0]; if(!_mp || String(_mp.status||'').toLowerCase()==='paid' || window._gcInvOff(_mp)) return;   /* patch INVVOID: already paid, or voided meanwhile */\n    invs = invs.map(function(i){return i.id===invId?Object.assign({},i,{status:'paid',paidDate:today(),updatedAt:window._gcInvVoid?window._gcInvVoid.after(i):new Date().toISOString()}):i;});\n    await idbSet('invs',invs);", 'markPaid')

# ── 6 · the invoice window: Void instead of Delete, nothing in a pop-up box, what is recorded on it counts ──
ED_A = "    var paid = window._gcInvoicePaid(pays, inv.id);\n\n    var ov=document.createElement('div');\n    ov.id='_gcInvEditOv';"
ED_B = """    var _V=window._gcInvVoid, _mOne=window.GCOneSrc&&window.GCOneSrc.inv&&window.GCOneSrc.inv.mergeLive?window.GCOneSrc.inv:null;   /* patch INVVOID */
    if(!isNew && !(inv.type==='client'||!inv.type)) _V=null;   /* a sub's bill opened here: as before, without the customer rules */
    if(_V && window._gcNoCustMoney && window._gcNoCustMoney()) return;
    var paid = (_mOne&&!isNew)?_mOne.got(_mOne.withLedger(inv, pays[inv.id]||[])):window._gcInvoicePaid(pays, inv.id), _voided=!isNew&&!!_V&&_V.isOff(inv), _may=!_V||(isNew?true:_V.may(inv));
    var _isPaid=!!(!isNew&&_mOne&&_mOne.paid(inv)), _saidIt=isNew?'':_voided?((_V?_V.said(inv):'Voided')+'. It is in no total. Put it back to change it.')
      :[_V&&_V.out(inv)?'The customer has this one. A change shows on their page; no message goes out.':'', _isPaid?'It is paid'+(inv.paidDate?' ('+inv.paidDate+')':'')+'.':'', !_may?(_isPaid?'The office changes a paid invoice.':'The office or the PM of this job changes it.'):''].filter(Boolean).join(' ');

    if(_V && !_V.books()){ var _own=projects.filter(function(p){ return p && (p.id===inv.pid || _V.mayNew(p.id)); }); if(_own.length) projects=_own; }   /* a PM: only his own jobs */
    var _ed0=document.getElementById('_gcInvEditOv'); if(_ed0) _ed0.remove();
    var ov=document.createElement('div');
    ov.id='_gcInvEditOv';"""
t = once(t, ED_A, ED_B, 'the invoice window')
t = once(t, "      +'<div style=\"font-size:17px;font-weight:800;margin-bottom:14px\">'+(isNew?'New invoice':'Edit invoice')+'</div>'\n", "      +'<div style=\"font-size:17px;font-weight:800;margin-bottom:'+(_saidIt?6:14)+'px\">'+(isNew?'New invoice':_voided?'Voided invoice':'Edit invoice')+'</div>'\n      +(_saidIt?'<div data-ie-said style=\"background:#fffbeb;border:1px solid #fcd34d;color:#78350f;border-radius:8px;padding:9px;font-size:13px;margin-bottom:12px\">'+esc(_saidIt)+'</div>':'')\n", 'its title')
t = once(t, "(['draft','sent','partial','paid','void'],String(inv.status||'draft'))", "(['draft','sent','partial','paid'],String(inv.status||'draft'))", 'its status list')
t = once(t, "        +'<button id=\"_ie_save\" style=\"flex:1;background:#0f2440;color:#fff;border:none;border-radius:8px;padding:11px;font-weight:800;cursor:pointer;font-size:14px\">Save invoice</button>'\n        +(isNew?'':'<button id=\"_ie_del\" style=\"background:#b91c1c;color:#fff;border:none;border-radius:8px;padding:11px 16px;font-weight:800;cursor:pointer\">Delete</button>')\n        +'<button id=\"_ie_cancel\"",
  "        +(_voided||!_may?'':'<button id=\"_ie_save\" style=\"flex:1;background:#15803d;color:#fff;border:none;border-radius:8px;padding:11px;min-height:44px;font-weight:800;cursor:pointer;font-size:14px\">Save invoice</button>')\n        +(isNew||!_V||!_V.may(inv)?'':_voided?'<button id=\"_ie_back\" style=\"background:#15803d;color:#fff;border:none;border-radius:8px;padding:11px 16px;font-weight:800;cursor:pointer\">Put it back</button>':'<button id=\"_ie_void\" style=\"background:#fff;color:#b91c1c;border:1px solid #fca5a5;border-radius:8px;padding:11px 16px;font-weight:800;cursor:pointer\">Void</button>')   /* patch INVVOID: never deleted */\n        +'<button id=\"_ie_cancel\"", 'its buttons')
t = once(t, "    document.getElementById('_ie_save').onclick=async function(){\n      var msg=document.getElementById('_ie_msg');\n", "    var _vb=document.getElementById('_ie_void'), _bb=document.getElementById('_ie_back'), _sb=document.getElementById('_ie_save'), _ieBusy=false;   /* patch INVVOID */\n    if(_vb) _vb.onclick=function(){ ov.remove(); _V.ask(inv.id); };\n    if(_bb) _bb.onclick=function(){ ov.remove(); _V.back(inv.id); };\n    if(_sb) _sb.onclick=async function(){ if(_ieBusy) return; _ieBusy=true; try{ await _ieSave(); }catch(e){ var m0=document.getElementById('_ie_msg'); if(m0){ m0.style.color='#b91c1c'; m0.textContent='It did not save. Press Save again.'; } } _ieBusy=false; };\n    var _ieSave=async function(){\n      var msg=document.getElementById('_ie_msg');\n", 'its Save')
t = once(t, "      var pid=document.getElementById('_ie_pid').value;\n      var proj=projects.find(function(p){ return p&&p.id===pid; });\n      var sent=sentEl.value||'';", "      var pid=document.getElementById('_ie_pid').value;\n      var proj=projects.find(function(p){ return p&&p.id===pid; });\n      if(_V && isNew && !(await _V.fresh({id:inv.id, pid:pid, type:'client', drawType:'', amt:amt}))) return;   /* patch INVVOID: there is already one */\n      var sent=sentEl.value||'';", 'its question')
t = once(t, "      Object.assign(inv, window._gcSaidSent(inv, _was, _typed));   /* patch SENTPROOF */\n\n      var list=await getInvs();\n      var i=list.findIndex(function(x){ return x && x.id===inv.id; });\n      if(i>=0) list[i]=inv; else list.push(inv);",
"""      Object.assign(inv, window._gcSaidSent(inv, _was, _typed));   /* patch SENTPROOF */
      if(!isNew && _mOne && _V && Math.abs(amt-(parseFloat(_was.amt)||0))>0.004){   /* patch INVVOID: a new amount: the payments stay, what is open follows */
        var _pw=_mOne.withLedger(_was, pays[inv.id]||[]), _rows=(_pw.payments||[]), _gt=_mOne.rows(_pw).length?_mOne.rows(_pw).reduce(function(a,p){ return a+(parseFloat(p.amount!=null&&p.amount!==''?p.amount:p.amt)||0); },0):(_mOne.paid(_was)&&!(await _V.real(_was, pays)).length?0:_mOne.got(_was));
        if(_gt>0.004){ if(!_mOne.rows(_pw).length) _rows=_rows.concat([{id:'PRIOR-'+inv.id, type:'Payment', amount:Math.round(_gt*100)/100, date:_was.paidDate||_was.date||today(), method:_was.payMethod||'earlier', checkNo:_was.checkNo||'', note:'Received before the amount was changed'}]);
          var _sf=_mOne.settle(Object.assign({}, inv), _rows, _was.paidDate||_was.lastPaidDate||''); Object.assign(inv, _sf); document.getElementById('_ie_status').value=inv.status; }
        else if(_mOne.paid(inv)){ /* only marked paid: it stays marked paid */ if(inv.amountPaid) inv.amountPaid=amt; inv.openBalance=0; }
        else if(inv.openBalance!=null&&inv.openBalance!=='') inv.openBalance=amt;
      }
      if(_V && (isNew || Math.abs(amt-(parseFloat(_was.amt)||0))>0.004)) _V.apart(inv);
      inv.updatedAt=_V?_V.after(_was):inv.updatedAt;

      var list=await getInvs();
      var i=list.findIndex(function(x){ return x && x.id===inv.id; });
      if(i>=0){ if(_V && window._gcInvOff(list[i])){ msg.style.color='#b91c1c'; msg.textContent='Somebody voided this one meanwhile. Close it and look at the list.'; return; } list[i]=inv; } else list.push(inv);""", 'its amounts')
t = cut(t, "      alert('✅ Invoice saved: '+desc+", "    };\n\n    var delBtn=", "      try{ if(_V){ _V.toast('Invoice saved: '+desc+', '+money(amt)+(proj?', on '+proj.name:'')+'.'); _V.redraw(); _V.recon(); } }catch(e){}   /* patch INVVOID: said in the page */\n", 'its done message')
t = cut(t, "    var delBtn=document.getElementById('_ie_del');", "  };\n\n  // ── RECORD A CUSTOMER PAYMENT ACROSS SEVERAL INVOICES", "    /* patch INVVOID: an invoice is never deleted here; Void keeps it in the list */\n", 'its Delete')
t = once(t, "mk('_gcInvNew','＋ New invoice','#0f2440',", "mk('_gcInvNew','＋ New invoice','#2563eb',", 'New invoice')
t = once(t, "mk('_gcProjInvNew','＋ New invoice for this job','#0f2440',", "mk('_gcProjInvNew','＋ New invoice for this job','#2563eb',", 'New invoice for this job')

# ── 7 · the other places a person makes one ──
t = once(t, "    if(buildAndSave.busy) return; buildAndSave.busy=true;\n", "    if(buildAndSave.busy) return; buildAndSave.busy=true;\n    if(window._gcInvVoid && !(await window._gcInvVoid.fresh({pid:jid, type:'client', drawType:'Draw #'+draw, amt:amt}))){ buildAndSave.busy=false; return; }   /* patch INVVOID */\n", 'gcCreateInvoice')
t = once(t, "        if(famt<=0){ alert('Enter a valid amount.'); return; }\n", "        if(famt<=0){ if(window._gcInvVoid) window._gcInvVoid.toast('Type an amount first.', true); return; }\n        if(btn.__busy) return; btn.__busy=true;   /* patch INVVOID: pressed twice = one */\n        if(window._gcInvVoid && !(await window._gcInvVoid.fresh({pid:pid, type:'client', drawType:'', amt:famt}))){ btn.__busy=false; return; }\n", 'Jobs to Invoice')
t = once(t, "          status:'received',\n          by:(window._crm&&window._crm.currentUser", "          status:'received', updatedAt:new Date().toISOString(),\n          by:(window._crm&&window._crm.currentUser", 'Jobs to Invoice stamp') if "          status:'received',\n          by:(window._crm&&window._crm.currentUser" in t else t
t = once(t, "        }catch(e){ alert('Could not save invoice: '+e.message); }", "        }catch(e){ btn.__busy=false; if(window._gcInvVoid) window._gcInvVoid.toast('It did not save. Press it again.', true); }", 'Jobs to Invoice error')
t = once(t, "  O.body.querySelector('[data-mk]').onclick = function(){\n    var amt = num(O.body.querySelector('[data-a]').value); if (!(amt > 0)) { toast('Enter an amount.', true); return; }\n    var inv = mkDraftInv(", "  O.body.querySelector('[data-mk]').onclick = async function(){\n    var amt = num(O.body.querySelector('[data-a]').value); if (!(amt > 0)) { toast('Enter an amount.', true); return; }\n    if (this.__made || (W._gcInvVoid && !(await W._gcInvVoid.fresh({ pid: p.id, type: 'client', drawType: s(n.desc), amt: amt })))) return; if (this.__made) return; this.__made = 1;   /* patch INVVOID */\n    var inv = mkDraftInv(", 'Next invoice')
DS_A = "  o.querySelector('[data-pj-save]').addEventListener('click', function(){\n    var amt = num(o.querySelector('[data-f=\"amt\"]').value), desc ="
DS_B = "  o.querySelector('[data-pj-save]').addEventListener('click', async function(){\n    var amt = num(o.querySelector('[data-f=\"amt\"]').value), desc ="
DS2A = "    var inv = null; try { inv = X.draftInvoice(pid, {"
DS2B = "    if (o.__made || (W._gcInvVoid && !(await W._gcInvVoid.fresh({ pid: pid, type: 'client', drawType: desc.split(' — ')[0], amt: amt })))) return; if (o.__made) return; o.__made = 1;   /* patch INVVOID: two taps are one, and an equal one is asked about */\n    var inv = null; try { inv = X.draftInvoice(pid, {"
DS3A = "    if (!inv) { stat(o, 'Not saved — try again in a moment.', true); return; }\n    ST.saves.push('draw');"
DS3B = "    if (!inv) { o.__made = 0; stat(o, 'Not saved — try again in a moment.', true); return; }\n    ST.saves.push('draw');"
t = once(t, DS_A, DS_B, 'Ask for a draw'); t = once(t, DS2A, DS2B, 'Ask for a draw 2'); t = once(t, DS3A, DS3B, 'Ask for a draw 3')
t = cut(t, "    var msg='This looks like an invoice that is already in the CRM:", "  }catch(e){ return true; }\n};\n\n/* ═══════════════════════════ 6. TOTALS", """    window._gcLastDupBlock={ at:Date.now(), existing:hit.id };
    if(isSubInv(n)){ showExisting(hit); return false; }   /* patch INVVOID: shown in the page; a sub's bill is never saved twice */
    var V=window._gcInvVoid; if(!V){ showExisting(hit); return false; }
    if(window._gcDupGuardOk===key){ window._gcDupGuardOk=''; return pass(); }
    var b=null; try{ b=window.event&&window.event.target&&window.event.target.closest&&window.event.target.closest('button'); }catch(e){}
    V.fresh(Object.assign({}, n, { type:'client', pid:hit.pid||n.pid, amt:amtOf(hit), drawType:hit.drawType })).then(function(go){ if(!go) return; window._gcDupGuardOk=key; if(b&&b.isConnected) b.click(); });
    return false;
""", 'the old form')
t = once(t, "    if(isSubInv(n) && !n.recvDate) n.recvDate=today();\n    var hit=list.filter(function(r){ return r && !(r.id && folded('invs', r.id)) && looksLikeInvoice(n, r); })[0];\n    if(!hit) return true;\n", "    if(isSubInv(n) && !n.recvDate) n.recvDate=today();\n    var key=[n.pid,cents(amtOf(n)),invNo(n),nk(n.desc)].join('|'), last=window._gcDupGuardLast||{}, pass=function(){ window._gcDupGuardLast={ k:key, t:Date.now() }; return true; };   /* patch INVVOID: a second press in the same moment is the same invoice */\n    if(last.k===key && Date.now()-last.t<1500) return false;\n    var hit=list.filter(function(r){ return r && !(r.id && folded('invs', r.id)) && !window._gcInvOff(r) && looksLikeInvoice(n, r); })[0];\n    if(!hit && isClientLike(n) && window._gcInvVoid) hit=window._gcInvVoid.twin(n);   /* patch INVVOID: the same job and amount on another day too */\n    if(!hit) return pass();   /* patch INVVOID */\n", 'the old form finds')

# ── 8 · an online payment that comes in for one that was voided meanwhile goes to the other invoice, never onto the voided one ──
t = once(t, "      if (!inv || String(inv.pid || inv.projectId || '') !== String(e.pid)) return;   /* not on this computer yet", "      if (!inv || (window._gcInvOff(inv) /* patch INVVOID */ && !(window.GCOneSrc && window.GCOneSrc.inv && window.GCOneSrc.inv.onlineBooked && window.GCOneSrc.inv.onlineBooked(inv, e.id))) || String(inv.pid || inv.projectId || '') !== String(e.pid)) return;   /* not on this computer yet", 'the online payments')

# ── 9 · the phone's money sheet (and its copy in tools/fieldportal.js) ──
PH = [
 ("cli = invs.filter(function(iv){ return iv.type === 'client' || !iv.type; }), sub =", "cliAll = invs.filter(function(iv){ return iv.type === 'client' || !iv.type; }), cli = cliAll.filter(function(iv){ return !(W._gcInvOff && W._gcInvOff(iv)); }) /* patch INVVOID */, sub =", 'moneyOf'),
 ("costs: spent + subPaid,", "costs: spent + subPaid, invAll: cliAll,", 'moneyOf list'),
 ("'<div class=\"gcfp-k\">Money</div><div class=\"gcfp-cells\" data-m=\"sum\">'", "'<div class=\"gcfp-k\">Money</div><div class=\"gcfp-cells\" data-m=\"sum\" data-iv-sheet=\"' + esc(p.id) + '\">'", 'the sheet'),
 ("(m.invs.length ? m.invs.map(function(iv){ return '<button type=\"button\" class=\"gcfp-line\" data-inv=\"'", "(m.invAll.length ? m.invAll.map(function(iv){ var V = W._gcInvVoid, off = !!(W._gcInvOff && W._gcInvOff(iv)); return '<button type=\"button\" class=\"gcfp-line' + (off ? ' gc-iv-off' : '') + '\" data-inv=\"'", 'its lines'),
 ("+ usd(num(iv.amt || iv.amount)) + '</b></button>'; }).join('') : '<div class=\"gcfp-mut\">No invoices yet.</div>')", "+ usd(num(iv.amt || iv.amount)) + '</b></button>' + (V ? V.phone(iv) : ''); }).join('') : '<div class=\"gcfp-mut\">No invoices yet.</div>')", 'its buttons'),
 ("  var sh = sheet('💰 ' + s(p.name), h);\n", "  var sh = sheet('💰 ' + s(p.name), h); sh.o.setAttribute('data-iv-root', '1');   /* patch INVVOID */\n", 'its root'),
]
def part(x, name):
    i = x.index('function moneyOf(p){'); j = x.index("if (g === 'full') W._gcJobFinancials(p);", i); y = x[i:j]
    for a, b, w in PH: y = once(y, a, b, name + ': ' + w)
    return x[:i] + y + x[j:]
t = part(t, 'phone')
fp0 = fp = rd('tools/fieldportal.js'); fp = part(fp, 'fieldportal.js')
t = once(t, "shown: iv.needsReview !== true && !/draft/i.test(s(iv.status)), ref: s((arr(iv.files)[0] || {}).ref) });", "shown: iv.needsReview !== true && !(W._gcInvOff && W._gcInvOff(iv)) /* patch INVVOID */ && !/draft/i.test(s(iv.status)), ref: s((arr(iv.files)[0] || {}).ref) });", 'the shared list')
f20 = f2 = rd('tools/fieldportal2.js'); PM0 = pm = rd('tools/pmfield2_tail.js')
SH_A = "shown: iv.needsReview !== true && !/draft/i.test(s(iv.status)), ref: s((arr(iv.files)[0] || {}).ref) });"
if SH_A in f2: f2 = once(f2, SH_A, "shown: iv.needsReview !== true && !(W._gcInvOff && W._gcInvOff(iv)) /* patch INVVOID */ && !/draft/i.test(s(iv.status)), ref: s((arr(iv.files)[0] || {}).ref) });", 'fieldportal2.js')
if DS_A in pm: pm = once(pm, DS_A, DS_B, 'pmfield2'); pm = once(pm, DS2A, DS2B, 'pmfield2 b'); pm = once(pm, DS3A, DS3B, 'pmfield2 c')

# ── 9b · "Add another" really is another, and a voided one stays: the clean-ups that fold copies of one invoice (the save, the sync, the sweep,
#      the duplicate lists) leave both alone. The invoice carries it (notCopyOf), so every computer knows ──
_OFF = "/* patch INVVOID: voided, archived or deleted: in no total */"
t = once(t, _OFF, """/* patch INVVOID: a person said these two are two invoices (all: a voided one is no copy of anything either) */ W._gcInvApart = function(a, b, all){ if (!a || !b) return false; var h = function(x, y){ return Array.isArray(x.notCopyOf) && x.notCopyOf.indexOf(String(y.id)) >= 0; }; return h(a, b) || h(b, a) || !!(all && (a.voidedAt || b.voidedAt)); };
/* patch INVVOID: kept even when an older clean-up had folded it */ W._gcInvKept = function(r){ return !!r && (!!r.voidedAt || (Array.isArray(r.notCopyOf) && r.notCopyOf.length > 0)); };
""" + _OFF, 'the two-invoices helpers')
t = once(t, "    if(id && seenIds[id]){ out.push(r); return; }               // already on file: not new\n", "    if(id && seenIds[id]){ out.push(r); return; }               // already on file: not new\n    if((key==='invs'||key==='invoices') && (window._gcInvKept(r)||window._gcInvOff(r))){ out.push(r); return; }   /* patch INVVOID */\n", 'the save screen, new rows')
t = once(t, "  existing.forEach(function(r){\n    var sg=sigOfFor(key,r); if(!sg) return;\n", "  existing.forEach(function(r){\n    if((key==='invs'||key==='invoices') && window._gcInvOff(r)) return;   /* patch INVVOID: typed again after a void: it is new */\n    var sg=sigOfFor(key,r); if(!sg) return;\n", 'the save screen, rows on file')
t = once(t, "      if(!r) return;\n      var sig=(kind==='inv')? invSig(r) : expSig(r);", "      if(!r || (kind==='inv' && (window._gcInvKept(r)||window._gcInvOff(r)))) return;   /* patch INVVOID */\n      var sig=(kind==='inv')? invSig(r) : expSig(r);", 'the duplicate list')
t = once(t, "    if(!r) return;\n    var sig=(kind==='inv')? invSig(r) : expSig(r);", "    if(!r || (kind==='inv' && (window._gcInvKept(r)||window._gcInvOff(r)))) return;   /* patch INVVOID */\n    var sig=(kind==='inv')? invSig(r) : expSig(r);", 'the duplicate merge')
t = once(t, "  if(a.id && b.id && a.id===b.id) return true;\n  if(isClientLike(a)!==isClientLike(b)", "  if(a.id && b.id && a.id===b.id) return true;\n  if(window._gcInvApart(a, b)) return false;   /* patch INVVOID */\n  if(isClientLike(a)!==isClientLike(b)", 'sameInvoice')
t = once(t, "    if(r.id && folded(kl, String(kl==='gcAcctRegister'?(r._id||r.id):r.id))){ dropped.push(", "    if(r.id && !(kl==='invs' && window._gcInvKept(r)) && folded(kl, String(kl==='gcAcctRegister'?(r._id||r.id):r.id))){ /* patch INVVOID */ dropped.push(", 'the sync fold')
t = once(t, "!deadAS(r)) twin=apFind(r, function(x){ return x.id!==r.id && !deadAS(x) &&", "!deadAS(r)) twin=apFind(r, function(x){ return x.id!==r.id && !deadAS(x) && !window._gcInvApart(x, r, true) /* patch INVVOID */ &&", 'the sync twin')
t = once(t, "  invs=invs.filter(function(r){ return !rowDead('invs', r); });", "  invs=invs.filter(function(r){ return !rowDead('invs', r) && !window._gcInvOff(r); });   /* patch INVVOID */", 'the duplicate check')
t = once(t, "low(r.type)!=='client-review'; }), function(a,b){ return !sameInvoice(a,b) &&", "low(r.type)!=='client-review'; }), function(a,b){ return !window._gcInvApart(a,b) && !sameInvoice(a,b) &&", 'the look-alikes')
# the invoices a person makes carry it
MK = "window._gcInvVoid?window._gcInvVoid.apart(%s):%s"
t = once(t, "    invs[invs.length-1]=window._gcSaidSent(invs[invs.length-1],null);   /* patch SENTPROOF */", "    invs[invs.length-1]=window._gcSaidSent(invs[invs.length-1],null);   /* patch SENTPROOF */\n    if(window._gcInvVoid) window._gcInvVoid.apart(invs[invs.length-1]);   /* patch INVVOID */", 'made on the job page')
t = once(t, "freshInvs.push(invRec); await _gcIDBput(", "if(window._gcInvVoid) window._gcInvVoid.apart(invRec); /* patch INVVOID */ freshInvs.push(invRec); await _gcIDBput(", 'made as a draw')
t = once(t, "          var cur=await getInvs(); cur.unshift(inv);\n", "          if(window._gcInvVoid) window._gcInvVoid.apart(inv);   /* patch INVVOID */\n          var cur=await getInvs(); cur.unshift(inv);\n", 'made from Jobs to invoice')
t = once(t, "source: s(o.source) || 'smart-default' };\n  W._setInvoices(function(list){ return arr(list).concat([inv]); }); return inv; }", "source: s(o.source) || 'smart-default' };\n  if (W._gcInvVoid) W._gcInvVoid.apart(inv);   /* patch INVVOID */\n  W._setInvoices(function(list){ return arr(list).concat([inv]); }); return inv; }", 'the next draft')
t = once(t, 'status:L.type==="client"&&(!L.status||L.status==="received")?"draft":L.status,amt:parseFloat(L.amt)||0,date:Lt(),by:n.name,', 'status:L.type==="client"&&(!L.status||L.status==="received")?"draft":L.status,amt:parseFloat(L.amt)||0,date:Lt(),by:n.name,...(L.type==="client"&&window._gcInvVoid?{notCopyOf:window._gcInvVoid.others({...L,pid:_pidFix||L.pid})}:{}),', 'made on the Invoices page')
_l = t.index("window._gcSweepAllows = function(a, b){"); _e = t.index("\n", _l)
if "_gcInvApart" not in t[_l:_l + 260]: t = t[:_e] + "\n  if(a && b && window._gcInvApart(a, b, true)) return false;   /* patch INVVOID */" + t[_e:]; n += 1
dc0 = dc = rd('dupes-core.js')
dc = once(dc, "function moneyRule(a, b, kind){\n", "function moneyRule(a, b, kind){\n  if (kind === 'invoice' && (arr0(a.notCopyOf).indexOf(s(b.id)) >= 0 || arr0(b.notCopyOf).indexOf(s(a.id)) >= 0)) return res('none');   /* patch INVVOID: a person said these are two invoices */\n", 'dupes-core')

# ── 10 · an online payment that names a voided invoice (acctans-ui.js), and the panel's own file ──
ac0 = ac = rd('acctans-ui.js')
ac = once(ac, "    if (s(e.invId) && (invs().some(function(v){ return s(v.id) === s(e.invId); }) ||", "    var vo = s(e.invId) && invs().some(function(v){ return s(v.id) === s(e.invId) && I.isDead(v); });   /* patch INVVOID: it was voided meanwhile: the money goes to the open one, or gets its own */\n    if (s(e.invId) && !vo && (invs().some(function(v){ return s(v.id) === s(e.invId); }) ||", 'acctans online')
_i = t.index('<script src="invsend.js" id="gc-patch-invrule"></script>'); _l = t[_i:t.index('\n', _i)]   # with its own comment
_x = '\n<script src="invvoid.js" id="gc-patch-invvoid"></script>'
if _x not in t: t = t.replace(_l, _l + _x + '   <!-- patch INVVOID (owner 12/28): Edit and Void on every invoice row; nothing is deleted, nothing made twice -->'); n += 1

# ── 11 · the second look (12/28 night) ──
# a voided invoice stays voided, whatever an older page saves; only "Put it back" (putBackAt) brings it back
def stick(t):
    t = once(t, "function record(L, list){\n", "/* patch INVVOID: a voided invoice saved as normal by a page that did not know it: nobody's decision. Only Put it back (putBackAt) opens it */\nvar VOIDF = /^(status|paid|paidDate|archived|archivedAt|archivedBy|archivedWhy|statusBeforeArchive|voided\\w+|voidW\\w+|voidMoved|voidReg|voidSame|putBackAt|putBackBy)$/;\nfunction unvoids(a, b){ return !!s(a.voidedAt) && !(s(b.voidedAt) && b.archived === true && low(b.status) === 'void') && !(s(b.putBackAt) > s(a.voidedAt)); }\nfunction record(L, list){\n", 'the decisions: voided')
    t = once(t, "    if (L === 'invs') { var np = payDiff(id, a, b, at, by); if (np) { n += np; hit[id] = 1; } }   /* patch PAYJOIN */\n", "    if (L === 'invs') { var np = payDiff(id, a, b, at, by); if (np) { n += np; hit[id] = 1; } }   /* patch PAYJOIN */\n    var vd = L === 'invs' && unvoids(a, b);   /* patch INVVOID */\n", 'the decisions: voided 2')
    t = once(t, "      var bv = b[f]; if (canon(a[f]) === canon(bv)) return;\n", "      var bv = b[f]; if (canon(a[f]) === canon(bv)) return; if (vd && VOIDF.test(f)) return;   /* patch INVVOID */\n", 'the decisions: voided 3')
    t = once(t, "function fixRec0(L, r, pay){\n  var id = rid(L, r); if (!id) return null; var M = DL[L] && DL[L][id]; if (!M) return null;\n", "function fixRec0(L, r, pay){\n  var id = rid(L, r); if (!id) return null; var M = DL[L] && DL[L][id]; if (!M) return null;\n  var vz = M.voidedAt, vd = L === 'invs' && !!s(r.voidedAt) && r.archived === true && !(vz && (vz.del || !s(vz.v)));   /* patch INVVOID: voided: its status is not a payment's */\n  var vb = L === 'invs' && !vd && low(r.status) === 'void' && !!M.putBackAt && !!s(M.putBackAt.v) && !!M.status && low(M.status.v) !== 'void';   /* put back: an older voided copy takes the status it came back with */\n", 'the correction: voided')
    t = once(t, "    var E = M[f]; if (!E) return;\n    if (kn && s(E.h) === kn", "    var E = M[f]; if (!E || (vd && (f === 'status' || f === 'paid'))) return;\n    if (vb && f === 'status') { o = o || Object.assign({}, r); o[f] = clone(E.v); if (s(E.at) > top) top = s(E.at); return; }\n    if (kn && s(E.h) === kn", 'the correction: voided 2')
    t = once(t, "  var I = IV(); if (I && I.rows && I.paid(r)) return paidOff(r, M);", "  var I = IV(); if (I && s(r.voidedAt) && r.archived === true) return r;   /* patch INVVOID */ if (I && I.rows && I.paid(r)) return paidOff(r, M);", 'the totals: voided')
    t = once(t, "  var z = IV().payFit ? IV().payFit(y) : y; if (z !== y) return z;   /* patch PAYFIT */\n", "  if (s(y.voidedAt) && s(y.voidWhy) && y.archived === true && (low(y.status) !== 'void' || y.paid === true)) return Object.assign({}, y, { status: 'void', paid: false, updatedAt: new Date((Date.parse(s(y.updatedAt)) || Date.now()) + 1).toISOString() });   /* patch INVVOID: an older page's status on it */\n  var z = IV().payFit ? IV().payFit(y) : y; if (z !== y) return z;   /* patch PAYFIT */\n", 'the correction: voided 3')
    return t
t = stick(t); st0 = st = rd('tools/acctstick_tail.js'); st = stick(st)   # and its word-for-word copy
# the invoice window: what was paid while it was open stays; Paid by mistake can be taken back
t = once(t, "      Object.assign(inv, {\n        desc:desc, amt:amt, pid:pid,", """      var _stN='';   /* patch INVVOID */
      if(!isNew && _V && _mOne){ var _nw=(await getInvs()).find(function(x){ return x && x.id===inv.id; }), _ss=document.getElementById('_ie_status');
        if(_nw && _V.isOff(_nw)){ msg.style.color='#b91c1c'; msg.textContent='This invoice was voided while the window was open, so nothing was saved. Close this. Put it back to change it.'; return; }
        if(_nw){ if(_ss.value===_st0 && String(_nw.status||'').toLowerCase()!==String(_was.status||'').toLowerCase()) _stN=_nw.status;   /* marked paid, or a payment came in, while this window was open */
          ['status','payments','voidedPayments','onlinePays','paid','paidInFull','paidDate','lastPaidDate','amountPaid','partialPaid','openBalance','checkNo','payMethod','payInfo','payHistory'].forEach(function(k){ [inv,_was].forEach(function(o){ if(_nw[k]===undefined) delete o[k]; else o[k]=_nw[k]; }); }); }
        pays=await getPays(); }
      Object.assign(inv, {
        desc:desc, amt:amt, pid:pid,""", 'what was paid meanwhile')
t = once(t, "        type:inv.type||'client',\n        updatedAt:new Date().toISOString()\n      });\n      Object.assign(inv, window._gcSaidSent(inv, _was, _typed));", """        type:inv.type||'client',
        updatedAt:new Date().toISOString()
      });
      if(_stN) inv.status=_stN;   /* patch INVVOID */
      else if(!isNew && _V && _mOne && document.getElementById('_ie_status').value!==_st0){
        var _to=String(inv.status).toLowerCase(), _lr=_mOne.rows(_mOne.withLedger(_was, pays[inv.id]||[]));
        if(_to==='paid'){ if(!inv.paidDate) inv.paidDate=today(); }
        else if(_mOne.paid(_was)){ if(_lr.length || (await _V.real(_was, pays)).length){ msg.style.color='#b91c1c'; msg.textContent='A payment is recorded on it, so it stays paid. Take the payment off in 💵 Payments first.'; document.getElementById('_ie_status').value=_st0; Object.assign(inv, _was); return; }
          Object.assign(inv, {paid:false, paidDate:'', lastPaidDate:'', amountPaid:0, partialPaid:0, openBalance:amt}); if(inv.paidInFull) inv.paidInFull=false; }
      }
      Object.assign(inv, window._gcSaidSent(inv, _was, _typed));""", 'paid by mistake')
# the Invoices page: a voided one says so and is never deleted; Void in the place of the bin
t = once(t, "    if(!inv) return \"sent\";\n    // A person's click is FINAL.", "    if(!inv) return \"sent\";\n    if((inv.type===\"client\"||!inv.type)&&window._gcInvOff(inv)) return \"void\";   /* patch INVVOID */\n    // A person's click is FINAL.", 'the status word')
_a = 'children:[e.jsx("button",{style:{background:u.acc+"15"'; _s = t.index(',H==="client"&&e.jsx("div",{children:De.length===0'); _z = 'title:"Delete",children:"🗑"})]})]},W.id)'
if 'window._gcInvVoid.pageOff(W)' not in t:
    i = t.index(_a, _s); t = t[:i] + 'children:window._gcInvVoid&&window._gcInvOff(W)?e.jsx("div",{style:{whiteSpace:"normal",minWidth:180,fontSize:11},dangerouslySetInnerHTML:{__html:window._gcInvVoid.pageOff(W)}}):' + t[i + 9:]
    j = t.index(_z, i); k = t.rindex('e.jsx("button",{style:{background:"none",border:"none",color:u.red', i, j); t = t[:k] + 'window._gcInvVoid?e.jsx("span",{style:{marginLeft:4},dangerouslySetInnerHTML:{__html:window._gcInvVoid.pageVoid(W)}}):' + t[k:]; n += 1
t = once(t, 'var _ov=(!_isDraft&&_st!=="paid"&&new Date(', 'var _ov=(!_isDraft&&_st!=="paid"&&!window._gcInvOff(W)&&new Date(', 'past due')
# Next invoice pressed twice in one moment: the list on the screen does not have the first one yet
t = once(t, "  if(!contract) return null;\n  if(window._gcDrawInvoiced(proj.id, m.n)) return null;\n", "  if(!contract) return null;\n  if(window._gcDrawInvoiced(proj.id, m.n)) return null;\n  var _mk=window._gcDrawMade=window._gcDrawMade||{}, _k0=proj.id+'|'+m.n, _z=_mk[_k0]; if(_z && _z.l===(window._crm&&window._crm.invoices) && Date.now()-_z.t<15000) return null;   /* patch INVVOID: pressed twice in one moment */\n", 'one draw at a time')
t = once(t, "  if(window._setInvoices) window._setInvoices(function(list){ return (list||[]).concat([inv]); });\n  if(window._setProjects){\n    window._setProjects(function(list){\n      return list.map(function(p){\n        if(p.id !== proj.id) return p;\n        var b = Array.isArray(p.billedDraws)", "  _mk[_k0]={l:window._crm&&window._crm.invoices,t:Date.now()};   /* patch INVVOID */\n  if(window._setInvoices) window._setInvoices(function(list){ return (list||[]).concat([inv]); });\n  if(window._setProjects){\n    window._setProjects(function(list){\n      return list.map(function(p){\n        if(p.id !== proj.id) return p;\n        var b = Array.isArray(p.billedDraws)", 'one draw at a time 2')
# a payment that landed on a voided invoice: the Data check says so (onesource-core.js)
oc0 = oc = rd('onesource-core.js')
oc = once(oc, "function offAt(x, at){", """/* patch INVVOID: money that came in on a voided invoice (another computer typed the check in the same moment): it is in no total until a person puts the invoice back.
   voidSame = the payments the person said are the same money as on the other copy */
function voidMoney(r){ if (!r || !s(r.voidedAt) || !s(r.voidWhy) || !isDeadInv(r)) return []; var ok = Array.isArray(r.voidSame) ? r.voidSame.map(String) : []; return payRows(r).filter(function(x){ return Math.abs(payAmt(x)) > 0.004 && ok.indexOf(s(x.id)) < 0; }); }
function offAt(x, at){""", 'core: money on a voided one')
oc = once(oc, "withLedger: withLedger, jobReceipts:", "withLedger: withLedger, voidMoney: voidMoney /* patch INVVOID */, jobReceipts:", 'core: its name')
oc = once(oc, "  /* patch MONEYFLOW: a payment that is in the CRM's payment list but not on its invoice", """  D.invs.filter(function(r){ return isDeadInv(r) && s(r.voidedAt); }).forEach(function(r){   /* patch INVVOID */
    var L = voidMoney(withLedger(Object.assign({}, r, { paid: false, status: 'void' }), D.ledger[s(r.id)])), a = money(sumRows(L)); if (!L.length) return;
    out.push(flag('high', 'ar', 'void_money', 'Invoice ' + invNumber(r) + ' is voided, but ' + usd(a) + ' came in on it. That money is in no total. Open the job, press “Put it back” on it, then void it again and move the payment.', W0(r, 'invoice'), { label: 'Open the job', act: 'job', pid: pidOf(r), id: s(r.id) }, s(r.id)));
  });
  /* patch MONEYFLOW: a payment that is in the CRM's payment list but not on its invoice""", 'core: the check')

if n:
    if t != t0: wr('index.html', t)
    if fp != fp0: wr('tools/fieldportal.js', fp)
    if f2 != f20: wr('tools/fieldportal2.js', f2)
    if pm != PM0: wr('tools/pmfield2_tail.js', pm)
    if ac != ac0: wr('acctans-ui.js', ac)
    if dc != dc0: wr('dupes-core.js', dc)
    if oc != oc0: wr('onesource-core.js', oc)
    if st != st0: wr('tools/acctstick_tail.js', st)
    print('INVVOID patched (%d)' % n)
else: print('INVVOID already patched')
