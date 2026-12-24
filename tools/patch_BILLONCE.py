#!/usr/bin/env python3
"""patch BILLONCE (12/24): one bill, one check. A check drafted at approval belongs to its bill (by the bill's id): the bill stands once on every pay list; writing the check
   from any list closes the bill by the amount written, voiding it opens the bill again; a second list, computer or old page says "Already paid on ..., check ...".
   The rules are in tools/partpaid_block.js (needs patch_PARTPAID.py first; that block is renewed here); this script makes the lists and buttons ask them:
   index.html, its copies tools/adppay_block.js and tools/paydetail_tail.js, and moneyreview.js (what the bank file paid).
   Usage: patch_BILLONCE.py [repo]. A second run says "already patched"; it renews the block when its file changed."""
import os, sys
ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(f): return open(os.path.join(ROOT, f), encoding='utf-8', newline='').read()
def wr(f, t): open(os.path.join(ROOT, f), 'w', encoding='utf-8', newline='').write(t)
BLOCK = '<script id="gc-patch-partpaid">' + rd('tools/partpaid_block.js') + '</script>\n'; I = 'index.html'; ADP = 'tools/adppay_block.js'; PD = 'tools/paydetail_tail.js'; MR = 'moneyreview.js'
names = (I, ADP, PD, MR); files = {f: rd(f) for f in names}; AD = (I, ADP); PP = 'window._gcPartPaid'; NOTE = '   /* patch BILLONCE */'
if 'id="gc-patch-partpaid"' not in files[I]: sys.exit('BILLONCE: run patch_PARTPAID.py first')
a = files[I].index('<script id="gc-patch-partpaid">'); b = files[I].index('</script>\n', a) + 10; new = files[I][a:b] != BLOCK; files[I] = files[I][:a] + BLOCK + files[I][b:]
if 'patch BILLONCE */' in files[I].replace(BLOCK, ''):
    if new: wr(I, files[I])
    print('patched: the block is renewed' if new else 'already patched'); sys.exit()
bad = []
def swap(fs, a, b, n=1):
    for f in ([fs] if isinstance(fs, str) else fs):
        if files[f].count(a) != n: bad.append('BILLONCE: %s: %d places instead of %d: %s' % (f, files[f].count(a), n, a[:140]))
        files[f] = files[f].replace(a, b)

# 1. a drafted check: "Mark Written", void, and the Checks window
swap(I, """    var part=window._gcPartPaid.check(chk);   /* patch PARTPAID: a drafted check writes what is still owed */
    if(part.done){ window._gcPartPaid.say('This bill is already paid. Nothing was recorded. Void this check.'); return; }
    if(part.part) chk=Object.assign({}, chk, { amount:part.amount });
""", "    if(" + PP + ".forBill(chk)) return " + PP + ".write(chk, opt);   /* patch BILLONCE: the check of a bill closes that bill, once */\n")
swap(I, "  window._gcMarkCheckWritten = function(checkId){\n", "  window._gcMarkCheckWritten = function(checkId, opt){\n")
swap(I, "Object.assign({},x,part.part?{amount:part.amount}:{},{status:'written', writtenBy:by, writtenAt:new Date().toISOString()}) : x; });", "Object.assign({},x,{status:'written', writtenBy:by, writtenAt:new Date().toISOString(), updatedAt:new Date().toISOString()}) : x; });" + NOTE)
swap(I, "    q=q.map(function(x){ return x.id===checkId ? Object.assign({},x,{status:'voided', voidNote:(note||x.voidNote||'')}) : x; });\n    try{ localStorage.setItem('gc_check_queue', JSON.stringify(q)); }catch(e){}\n",
     "    var was=q.find(function(x){return x.id===checkId;});" + NOTE + "\n    q=q.map(function(x){ return x.id===checkId ? Object.assign({},x,{status:'voided', voidNote:(note||x.voidNote||''), updatedAt:new Date().toISOString()}) : x; });\n    try{ localStorage.setItem('gc_check_queue', JSON.stringify(q)); }catch(e){}\n    if(was) " + PP + ".voided(was, note);   // its bill is open again\n")
swap(I, "{status:'signed', signedBy:signer, signedAt:new Date().toISOString()}", "{status:'signed', signedBy:signer, signedAt:new Date().toISOString(), updatedAt:new Date().toISOString()}")
swap(I, "      var active=all.filter(function(x){return x.status==='entered'||x.status==='written';});\n", "      var two={}; " + PP + ".asks().forEach(function(x){ if(x.two) two[x.id]=x; });" + NOTE + "\n      all=(JSON.parse(localStorage.getItem('gc_check_queue')||'[]'));\n      var active=all.filter(function(x){return (x.status==='entered'&&!" + PP + ".check(x).done)||x.status==='written';});\n")
swap(I, "'<div style=\"display:grid;grid-template-columns:2fr 1fr;gap:8px;\"><button class=\"_caWritten\" style=\"padding:12px;",
     "(" + PP + ".check(chk).ask ? '<div style=\"margin-bottom:8px;\">'+" + PP + ".askBtn(chk.id)+'</div>' : " + PP + ".forBill(chk) ? '<input class=\"_caNo\" placeholder=\"Check number\" style=\"width:100%;box-sizing:border-box;padding:10px;border-radius:9px;border:1px solid #1e3a5f;background:#0f2440;color:#fff;font-size:14px;margin-bottom:8px;\">' : '')+'<div style=\"display:grid;grid-template-columns:2fr 1fr;gap:8px;\"><button class=\"_caWritten\" style=\"padding:12px;")
swap(I, "            : (isOwner()\n                ? '<button class=\"_caSign\"", "            : (chk.billPay ? (two[chk.billPay] ? '<div style=\"color:#fca5a5;font-size:13px;font-weight:700;margin-bottom:8px;\">'+two[chk.billPay].why+' '+" + PP + ".askBtn(chk.billPay)+'</div>' : '')+(chk.checkNo?'<div style=\"color:#94a3b8;font-size:12px;margin-bottom:8px;\">Check '+String(chk.checkNo).replace(/[&<>\"]/g,'')+'</div>':'')+'<button class=\"_caVoid\" style=\"width:100%;padding:9px;border-radius:9px;border:1px solid #7f1d1d;background:transparent;color:#fca5a5;font-weight:700;font-size:13px;cursor:pointer;margin-bottom:8px;\">Void this check</button>' : '')+(isOwner()\n                ? '<button class=\"_caSign\"")
swap(I, "w.onclick=function(){ window._gcMarkCheckWritten(id); render(); };", "w.onclick=function(){ var no=row.querySelector('._caNo'), ck=(JSON.parse(localStorage.getItem('gc_check_queue')||'[]')).find(function(x){return x.id===id;}); w.disabled=true; Promise.resolve(window._gcMarkCheckWritten(id, { checkNo:no?no.value:'', seen:ck&&" + PP + ".forBill(ck)?+w.getAttribute('data-amt'):null })).then(function(){ render(); }); };" + NOTE)
swap(I, "<button class=\"_caWritten\" style=\"padding:12px;", "<button class=\"_caWritten\" data-amt=\"'+" + PP + ".check(chk).amount+'\" style=\"padding:12px;")
swap(I, "vd.onclick=function(){ var _vn=prompt('Reason for voiding/denying this check? (goes back to the PM)',''); if(_vn===null) return; window._gcVoidCheck(id, _vn); render(); };", "vd.onclick=function(){ " + PP + ".askVoid(id, render); };" + NOTE)
swap(I, "      var _entered=_cq.filter(function(x){return x&&x.status==='entered';});\n", "      var _entered=_cq.filter(function(x){return x&&x.status==='entered'&&!" + PP + ".check(x).done;});" + NOTE + "\n")
swap(I, "    _toWrite.forEach(function(ck){\n", "    " + PP + ".asks().forEach(function(x){ if(x.two) items.push({priority:'high', icon:'\\u270D\\uFE0F', text:x.why+' '+x.who+', '+x.what, sub:'The bill is paid once. Say which check went out.', tag:'Checks', action:\"window._gcPartPaid.pick('\"+String(x.id).replace(/[^\\w-]/g,'')+\"')\"}); });" + NOTE + "\n    _toWrite.forEach(function(ck){\n")
swap(I, "text:'Write check: '+fmt$(", "text:(" + PP + ".check(ck).ask?'Which bill is this check for? ':" + PP + ".check(ck).hold?'Look at this drafted check: ':'Write check: ')+fmt$(")
swap(I, "ck.isSub && !window._gcPartPaid.check(ck).done; }).map(", "ck.isSub && !window._gcPartPaid.check(ck).done && !window._gcPartPaid.check(ck).ask && !window._gcPartPaid.check(ck).hold; }).map(")
swap(I, "          if(a.status!=='pm_approved') return false;\n          // no check drafted for this sub invoice yet\n", "          if(a.status!=='pm_approved' || " + PP + ".paid(a.invId)) return false;" + NOTE + "\n          // no check drafted for this sub invoice yet\n")

# 2. Everyone we owe
swap(I, """      if(window._gcPartPaid.check(c).part) return;   /* patch PARTPAID: a partly paid bill has its own line, with what is left */
""", "      if(" + PP + ".forBill(c)) return;   /* patch BILLONCE: the bill has its own line; what has to be asked is held back below */\n")
swap(I, "      else { out.due.push(row); out.dueTotal+=amt; }\n    });\n  }catch(e){}\n\n  function srt(a,b)", "      else { out.due.push(row); out.dueTotal+=amt; }\n    });\n    " + PP + ".asks().forEach(function(x){ out.held.push({ kind:'other', id:x.id, who:x.who, what:x.what, job:projName(x.jobId,pj), po:'', amt:x.amt, payDate:'', ref:x.id, why:x.why, ask:x.ask }); out.heldTotal+=x.amt; });" + NOTE + "\n  }catch(e){}\n\n  function srt(a,b)")
swap(I, "            : '<span style=\"font-size:11px;color:#94a3b8\">not payable yet</span>')\n", "            : r.ask ? " + PP + ".askBtn(r.id) : '<span style=\"font-size:11px;color:#94a3b8\">not payable yet</span>')\n")
i = files[I].find("    if(row.kind==='sub'){\n      for(var ki=0;ki<2;ki++){"); j = files[I].find("    if(row.kind==='supplier'){\n      if(window._gcPaySupplierBill)", i)
if i < 0 or j < 0: bad.append('BILLONCE: the sub part of _gcWriteCheckFor')
else: files[I] = files[I][:i] + """    if(row.kind==='sub'){   /* patch BILLONCE: the check drafted for this bill is the one that is written; none = a new one. The bill, its check and the books are saved in one place */
      var dq=(ls('gc_check_queue','[]')||[]).filter(function(c){ return c && c.status==='entered' && window._gcPartPaid.billOf(c)===String(row.id); })[0];
      var dr=dq || (window._gcDraftCheck ? window._gcDraftCheck({ dir:'out', isSub:true, subInvId:row.id, emp:row.who, amount:row.amt, type:'sub invoice', ref:(row.po?('PO '+row.po+' '):'')+(row.what||''), payDate:today() }) : null);
      if(!dr || !window._gcMarkCheckWritten){ row.err='The page is still loading. Nothing was recorded.'; return false; }
      var wr=await window._gcMarkCheckWritten(dr.id, { checkNo:checkNo, shown:row.amt, whole:true });
      if(wr && wr.ok) return true;
      row.err=wr ? wr.error : 'Not recorded yet: look at the window that opened.'; return false;
    }

""" + files[I][j:]
swap(I, "      if(window._gcPaySupplierBill) return await window._gcPaySupplierBill(row.id, checkNo);\n", "      if(window._gcPaySupplierBill){ var sok=await window._gcPaySupplierBill(row.id, checkNo, row.amt); if(!sok) row.err=" + PP + ".err; return sok; }\n")

# 3. supplier bills
i = files[I].find("  var list=await invs();\n  var hit=null, left=0;\n"); j = files[I].find("  try{ if(window._gcSupplierTask) setTimeout(window._gcSupplierTask, 400); }catch(e){}\n  return true;\n};\n", i)
if i < 0 or j < 0: bad.append('BILLONCE: _gcPaySupplierBill')
else: files[I] = files[I][:i] + "  var r=await window._gcPartPaid.pay(id, { shown:shown, checkNo:String(checkNo||'').trim(), book:true });   /* patch BILLONCE: one place pays a bill */\n  if(!r.ok){ window._gcPartPaid.say(r.error); return false; }\n" + files[I][j:]

# 4. Checks to write
swap(I, "  if(num===null) return;\n  var at=new Date().toISOString();\n  if(window._setInvoices){\n", "  if(num===null) return;\n  return window._gcPartPaid.pay(invId, { shown:shown, checkNo:String(num||'').trim() }).then(function(r){ if(!r.ok) window._gcPartPaid.say(r.error); return r; });   /* patch BILLONCE: one place pays a bill */\n}\nfunction markPaidOld(){\n")
i = files[I].find("function markPaidOld(){\n"); j = files[I].find("function printList(due){\n", i)
if i < 0 or j < 0: bad.append('BILLONCE: markPaid')
else: files[I] = files[I][:i] + files[I][j:]
swap(I, "markPaid(id, (due.subs.filter(function(r){ return r.id===id; })[0]||{}).amt); ov.remove(); setTimeout(function(){ window._gcOpenCheckRun(d); }, 400); };", "var go=Promise.resolve(markPaid(id, (due.subs.filter(function(r){ return r.id===id; })[0]||{}).amt)); ov.remove(); go.then(function(){ setTimeout(function(){ window._gcOpenCheckRun(d); }, 400); }); };" + NOTE)
swap(I, "    if(c.isSub) return false;                            // sub checks are already on the list\n", "    if(c.isSub || " + PP + ".forBill(c)) return false;   // the bill itself is on the list (patch BILLONCE)\n")
swap(I, "  out.subs.sort(function(a,b){ return (a.payDate+a.sub).localeCompare(b.payDate+b.sub); });\n  return out;\n", "  try{ " + PP + ".asks().forEach(function(x){ var p=projects().find(function(q){ return q.id===x.jobId; }); out.blocked.push({ id:x.id, sub:x.who+(x.what?' ('+x.what+')':''), job:p?p.name:'', amt:x.amt, why:x.why, ask:x.ask, drafted:true }); }); }catch(e){}" + NOTE + "\n  out.subs.sort(function(a,b){ return (a.payDate+a.sub).localeCompare(b.payDate+b.sub); });\n  return out;\n")
swap(I, "              +'<td style=\"'+td+'\">'+(isAdmin?('<button data-pd=\"'+esc(r.id)+'\" style=\"background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:5px 9px;font-size:11px;cursor:pointer;font-family:inherit;\">Change date</button>'):'')+'</td></tr>';", "              +'<td style=\"'+td+'\">'+(r.drafted?(r.ask?" + PP + ".askBtn(r.id):''):isAdmin?('<button data-pd=\"'+esc(r.id)+'\" style=\"background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:5px 9px;font-size:11px;cursor:pointer;font-family:inherit;\">Change date</button>'):'')+'</td></tr>';")

# 5. Sub check run (index.html and its copy): one place pays a bill; "Bank file ref" closes what the file paid
swap(MR, "  var subs = {}, order = [], left = [];\n", "  var subs = {}, order = [], left = [], paid = {};\n")
swap(MR, "    var r = subs[key]; if (!r.id && s(iv.subId)) r.id = s(iv.subId); r.amount = r2(r.amount + net);", "    paid[s(iv.id)] = net;   /* patch BILLONCE: what the file pays on each bill */\n    var r = subs[key]; if (!r.id && s(iv.subId)) r.id = s(iv.subId); r.amount = r2(r.amount + net);")
swap(MR, "payees: order.length, total: total, left: left };", "payees: order.length, total: total, left: left, paid: paid };")
swap(I, "    download('bank-payments-' + run.date + '.csv', bf.csv);\n", "    download('bank-payments-' + run.date + '.csv', bf.csv);\n    if (bf.paid) crsSave({ bankFiles: (Array.isArray(crs.bankFiles) ? crs.bankFiles : []).concat([{ date: run.date, at: new Date().toISOString(), by: me(), paid: bf.paid }]).slice(-12) });" + NOTE + "\n")
swap(AD, "    var pp = ppOf(), b0 = pp && pp.find(id), old = !pp ? '' : pp.stale(b0, (run.lines", """    if (ppOf() && ppOf().pay) {   /* patch BILLONCE: one place pays a bill; the bank file closes only what it paid, the retainage stays held back */
      var sh = (run.lines.filter(function(l){ return l.id === id; })[0] || {}).amt, amt = null;
      if (via === 'bank') { var bfs = (Array.isArray(crs.bankFiles) ? crs.bankFiles : []).filter(function(f){ return f && f.date === run.date && f.paid && f.paid[id] != null; }), nf = bfs.length ? null : W._gcMoneyReview && W._gcMoneyReview.bankFile ? W._gcMoneyReview.bankFile(run, invs()) : null; amt = bfs.length ? bfs[bfs.length - 1].paid[id] : nf && nf.paid && nf.paid[id] != null ? nf.paid[id] : null; if (nf && nf.paid && nf.paid[id] == null) { SR.msg = 'The bank file does not pay this bill. Nothing was recorded.'; SR.bad = true; return renderSubs(body); } }
      var rp = await ppOf().pay(id, { shown: via === 'bank' ? null : sh, amount: amt, checkNo: ref, method: via, by: me(), more: { paidRun: run.date } });
      SR.msg = !rp.ok ? rp.error : rp.left > 0.004 ? 'Paid ' + money(rp.amount) + '. ' + money(rp.left) + ' is still owed' + (ppOf()(ppOf().find(id)).retOnly ? ': the retainage stays held back.' : '.') : 'Marked paid.'; SR.bad = !rp.ok; return renderSubs(body);
    }
    var pp = ppOf(), b0 = pp && pp.find(id), old = !pp ? '' : pp.stale(b0, (run.lines""")
swap(AD, "    var pn = ppOf(), po = body.querySelector('#_pnInv').selectedOptions[0],", """    if (ppOf() && ppOf().pay) {   /* patch BILLONCE */
      var o1 = body.querySelector('#_pnInv').selectedOptions[0], rn = await ppOf().pay(iid, { shown: o1 && o1.getAttribute('data-left'), checkNo: rf, method: 'check', by: me(), anyway: true /* outside the run on purpose, with a reason */, more: { paidVia: 'pay-now', payNow: { at: at, by: me(), reason: why } } });
      if (!rn.ok) { SR.msg = rn.error; SR.bad = true; return renderSubs(body); }
      crsSave({ payNowLog: crs.payNowLog.concat([{ at: at, by: me(), invId: iid, sub: s(iv.sub), amt: rn.amount, reason: why, ref: rf }]) }); SR.msg = 'Paid now — logged with the reason.'; return renderSubs(body);
    }
    var pn = ppOf(), po = body.querySelector('#_pnInv').selectedOptions[0],""")
swap(AD, "(iv.invNum ? ' · inv ' + iv.invNum : '')) + '</option>'; }).join('') + '</select>'\n    + '<input id=\"_pnReason\"", "(iv.invNum ? ' · inv ' + iv.invNum : '') + (ppOf() && ppOf().cleared && !ppOf().cleared(iv) ? ' · not approved yet' : '')) + '</option>'; }).join('') + '</select>'\n    + '<input id=\"_pnReason\"")

# 5b. a check number typed for one bill never comes back in the box of the next one (the page puts typed text back by the place of the box)
swap(I, "    var t=el.tagName;\n    if(t==='TEXTAREA') return true;\n    if(t==='INPUT'){ var ty=(el.type||'text')", "    if(el.matches && el.matches('._peChk,._caNo,[data-srref]')) return false;" + NOTE + "\n    var t=el.tagName;\n    if(t==='TEXTAREA') return true;\n    if(t==='INPUT'){ var ty=(el.type||'text')")

# 6. payment details and lump-sum payments: the other computers are asked first
pdnew = "  f = f || {};\n  if (isBill(r) && !isPaid(r) && !f.asked && W._gcPartPaid && W._gcPartPaid.look) return W._gcPartPaid.look(r.id, W._gcPartPaid(r).left).then(function(x){ return x.error ? { ok: false, error: x.error } : save(id, Object.assign({}, f, { asked: true })); });" + NOTE + "\n  var A = amtOf(r), before = get(r), pays = arr(r.payments).map(clone), amt = r2(f.amount)"
swap((I, PD), "  f = f || {};\n  var A = amtOf(r), before = get(r), pays = arr(r.payments).map(clone), amt = r2(f.amount)", pdnew)
swap(I, "  var go = function(file){\n    var r = save({ side: u.side,", """  var go = function(file){   /* patch BILLONCE: a bill another computer paid is not paid again */
    if (u.side !== 'pay' || !W._gcPartPaid || !W._gcPartPaid.look) return go2(file);
    Promise.all(lines.map(function(l){ var b = W._gcPartPaid.find(l.invId); return b ? W._gcPartPaid.look(l.invId, W._gcPartPaid(b).left).then(function(x){ return x.error ? (s(b.invNum) || s(l.invId)) + ': ' + x.error : ''; }) : ''; })).then(function(E){
      E = E.filter(Boolean); if (UI !== u) return; if (E.length) { u.msg = E.join(' '); repaintSum(); return; } go2(file); });
  };
  var go2 = function(file){
    var r = save({ side: u.side,""")

# 7. "owed to subs" on the overviews: what is left, not the whole bill
swap(I, "i.status!==\"rejected\"&&i.status!==\"void\"}).reduce(function(a,i){return a+(parseFloat(i.amt)||0)},0);\nvar _subPaid=", "i.status!==\"rejected\"&&i.status!==\"void\"}).reduce(function(a,i){return a+(window._gcPartPaid?window._gcPartPaid(i).left:(parseFloat(i.amt)||0))/* patch BILLONCE */},0);\nvar _subPaid=")
swap(I, "i.status!=='rejected'&&i.status!=='void';}).reduce(function(a,i){return a+(parseFloat(i.amt)||0);},0);\n  var exp = ", "i.status!=='rejected'&&i.status!=='void';}).reduce(function(a,i){return a+(window._gcPartPaid?window._gcPartPaid(i).left:(parseFloat(i.amt)||0));},0);" + NOTE + "\n  var exp = ")
swap(I, "      if(iv.type==='sub'){ ap+=amt; }        // we owe subs\n", "      if(iv.type==='sub'){ ap+=window._gcPartPaid?window._gcPartPaid(iv).left:amt; }        // we owe subs: what is left (patch BILLONCE)\n")
if bad: sys.exit('\n'.join(bad))
for f in names: wr(f, files[f])
print('patched')
