#!/usr/bin/env python3
"""patch PARTPAID (12/24): a partly paid sub or supplier bill is listed and written with what is still owed, never with its whole amount again.
   The block tools/partpaid_block.js (before the first list that asks it; the one rule is onesource-core.js inv.balance) and the lists, checks and files that ask it:
   Checks to write, Sub check run (index.html and its copy tools/adppay_block.js), Everyone we owe, Money Out, supplier bills, drafted checks, moneyreview.js bank file.
   Usage: patch_PARTPAID.py [repo]. A second run says "already patched"; it renews the block when its file changed."""
import os, sys
ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(f): return open(os.path.join(ROOT, f), encoding='utf-8', newline='').read()
def wr(f, t): open(os.path.join(ROOT, f), 'w', encoding='utf-8', newline='').write(t)
BLOCK = '<script id="gc-patch-partpaid">' + rd('tools/partpaid_block.js') + '</script>\n'
names = ('index.html', 'tools/adppay_block.js', 'moneyreview.js'); files = {f: rd(f) for f in names}; I = 'index.html'; AD = (I, 'tools/adppay_block.js')
if 'id="gc-patch-partpaid"' in files[I]:
    t = files[I]; a = t.index('<script id="gc-patch-partpaid">'); b = t.index('</script>\n', a) + 10
    if t[a:b] == BLOCK: print('already patched')
    else: wr(I, t[:a] + BLOCK + t[b:]); print('patched: the block is renewed')
    sys.exit()
bad = []
def swap(fs, a, b, n=1):
    for f in ([fs] if isinstance(fs, str) else fs):
        if files[f].count(a) != n: bad.append('PARTPAID: %s: %d places instead of %d: %s' % (f, files[f].count(a), n, a[:140]))
        files[f] = files[f].replace(a, b)
PP = 'window._gcPartPaid'; NOTE = '   /* patch PARTPAID */'
u = files[I].index('  window._gcDraftCheck = function(check){'); u = files[I].rindex('<script>\n', 0, u); files[I] = files[I][:u] + BLOCK + files[I][u:]   # before its first user: a slow phone may ask while the page still loads

# 1. Checks to write
swap(I, "    var row = { id:iv.id, sub:iv.sub||'(no sub)', amt:n2(iv.amt), po:iv.po||'', invNum:iv.invNum||'',\n",
     "    var pp = " + PP + "(iv); if(pp.done) return;   /* patch PARTPAID: what is still owed; paid in full = not on the list */\n    var row = { id:iv.id, sub:iv.sub||'(no sub)', amt:pp.left, part:" + PP + ".line(iv), po:iv.po||'', invNum:iv.invNum||'',\n")
swap(I, "                approved: (st==='approved'), rule:iv.payDateRule||'' };\n", "                approved: " + PP + ".approved(iv), rule:iv.payDateRule||'' };\n")
swap(I, "    if((s.requireCompliance || c.davis) && !c.ok){ row.why=c.note;", "    if(pp.retOnly){ row.why=" + PP + ".RET; out.blocked.push(row); return; }\n    if((s.requireCompliance || c.davis) && !c.ok){ row.why=c.note;")
swap(I, "              +'<td style=\"'+td+'text-align:right;font-weight:800;\">'+money(r.amt)+'</td>'\n              +'<td style=\"'+td+'\">'+esc(r.payDate)+(r.overdue",
     "              +'<td style=\"'+td+'text-align:right;font-weight:800;\">'+money(r.amt)+" + PP + ".box(r.part)+'</td>'\n              +'<td style=\"'+td+'\">'+esc(r.payDate)+(r.overdue")
swap(I, "              +'<td style=\"'+td+'text-align:right;\">'+money(r.amt)+'</td>'\n              +'<td style=\"'+td+'color:#b45309;font-weight:600;\">'+esc(r.why||'')",
     "              +'<td style=\"'+td+'text-align:right;\">'+money(r.amt)+" + PP + ".box(r.part)+'</td>'\n              +'<td style=\"'+td+'color:#b45309;font-weight:600;\">'+esc(r.why||'')")
swap(I, "    b.onclick=function(){ markPaid(b.getAttribute('data-paid')); ov.remove();", "    b.onclick=function(){ var id=b.getAttribute('data-paid'); markPaid(id, (due.subs.filter(function(r){ return r.id===id; })[0]||{}).amt); ov.remove();")
swap(I, "function markPaid(invId){\n  var num=prompt('Check number", "function markPaid(invId, shown){\n  var old=" + PP + ".stale(" + PP + ".find(invId), shown); if(old){ " + PP + ".say(old); return; }" + NOTE + "\n  var num=prompt('Check number")
swap(I, "return p.id===invId ? Object.assign({},p,{status:'paid', paidDate:today(), checkNo:String(num||'').trim()}) : p;",
     "return p.id===invId ? Object.assign({},p," + PP + ".close(p,{date:today(),checkNo:num}),{status:'paid', paidDate:today(), checkNo:String(num||'').trim(), updatedAt:at}) : p;   /* patch PARTPAID: with its time, or an older copy of the bill opens it again */")
swap(I, "(leave blank if you are not tracking numbers)','');\n  if(num===null) return;\n", "(leave blank if you are not tracking numbers)','');\n  if(num===null) return;\n  var at=new Date().toISOString();\n")
swap(I, "<td>'+esc(r.po||'')+'</td><td style=\"text-align:right\">'+money(r.amt)+'</td><td></td></tr>';\n  }).concat(due.payroll", "<td>'+esc(r.po||'')+'</td><td style=\"text-align:right\">'+money(r.amt)+" + PP + ".box(r.part)+'</td><td></td></tr>';\n  }).concat(due.payroll")

# 2. Sub check run (index.html and its word-for-word copy)
swap(AD, "function subRun(runDate, invs, crs, cfg, today, termsOf){\n", "function ppOf(){ return typeof window !== 'undefined' && window._gcPartPaid || null; }   /* patch PARTPAID: what is still owed on a bill */\nfunction leftOf(iv){ return ppOf() ? ppOf()(iv).left : r2(iv.amt); }\nfunction subRun(runDate, invs, crs, cfg, today, termsOf){\n")
swap(AD, "sub: s(iv.sub || iv.vendor) || '(no sub)', amt: r2(iv.amt), invNum:", "sub: s(iv.sub || iv.vendor) || '(no sub)', amt: leftOf(iv), part: ppOf() ? ppOf().line(iv) : '', invNum:")
swap(AD, "    if (!rd) { out.manual.push(row); return; }\n", "    if (ppOf() && ppOf()(iv).done) return;" + NOTE + "\n    if (!rd) { out.manual.push(row); return; }\n")
swap(AD, "    if (crs.requireApproval && low(iv.status) !== 'approved') { row.why = 'not approved yet'; out.held.push(row); return; }\n",
     "    if (crs.requireApproval && low(iv.status) !== 'approved' && !(ppOf() && ppOf().approved(iv))) { row.why = 'not approved yet'; out.held.push(row); return; }\n    if (ppOf() && ppOf()(iv).retOnly) { row.why = ppOf().RET; out.held.push(row); return; }" + NOTE + "\n")
swap(AD, "'Sub invoice entered ' + l.entered]; }));", "'Sub invoice entered ' + l.entered + (l.part ? ' - ' + l.part : '')]; }));")
swap(AD, "'text-align:right;font-weight:700;\">' + money(l.amt) + '</td>", "'text-align:right;font-weight:700;\">' + money(l.amt) + (l.part ? ppOf().box(l.part) : '') + '</td>")
swap(AD, "'\">' + esc(l.entered) + '</td><td style=\"' + C.td + '\">' + money(l.amt) + '</td>", "'\">' + esc(l.entered) + '</td><td style=\"' + C.td + '\">' + money(l.amt) + (l.part ? ppOf().box(l.part) : '') + '</td>")
swap(AD, "return iv && iv.type === 'sub' && !isPaid(iv); });\n", "return iv && iv.type === 'sub' && !isPaid(iv) && !(ppOf() && ppOf()(iv).done); });\n")
swap(AD, "return '<option value=\"' + esc(iv.id) + '\">' + esc((iv.sub || '(no sub)') + ' · ' + money(iv.amt) + (iv.invNum", "return '<option value=\"' + esc(iv.id) + '\" data-left=\"' + leftOf(iv) + '\">' + esc((iv.sub || '(no sub)') + ' · ' + money(leftOf(iv)) + (ppOf() && ppOf()(iv).part ? ' left' : '') + (iv.invNum")
swap(AD, "    setInv(id, { status: 'paid', paid: true, paidDate: today(), checkNo: via === 'check' ? ref : '', payRef: ref, paidVia: via, paidBy: me(), paidRun: run.date });\n",
     "    var pp = ppOf(), b0 = pp && pp.find(id), old = !pp ? '' : pp.stale(b0, (run.lines.filter(function(l){ return l.id === id; })[0] || {}).amt); if (old) { SR.msg = old; SR.bad = true; return renderSubs(body); }" + NOTE + "\n    setInv(id, Object.assign(pp ? pp.close(b0, { date: today(), checkNo: ref, method: via, by: me() }) : {}, { status: 'paid', paid: true, paidDate: today(), checkNo: via === 'check' ? ref : '', payRef: ref, paidVia: via, paidBy: me(), paidRun: run.date, updatedAt: new Date().toISOString() }));\n")
swap(AD, "[0] || {}, at = new Date().toISOString();\n    setInv(iid, { status: 'paid',", "[0] || {}, at = new Date().toISOString(), left = leftOf(iv);\n    var pn = ppOf(), po = body.querySelector('#_pnInv').selectedOptions[0], od = !pn ? '' : pn.stale(iv, po && po.getAttribute('data-left')); if (od) { SR.msg = od; SR.bad = true; return renderSubs(body); }" + NOTE + "\n    setInv(iid, Object.assign(pn ? pn.close(iv, { date: today(), checkNo: rf, method: 'check', by: me() }) : {}, { status: 'paid',")
swap(AD, "payNow: { at: at, by: me(), reason: why } });\n", "payNow: { at: at, by: me(), reason: why }, updatedAt: at }));\n")
swap(AD, "invId: iid, sub: s(iv.sub), amt: r2(iv.amt), reason: why", "invId: iid, sub: s(iv.sub), amt: left, reason: why")
swap('moneyreview.js', " : r2(gross - ret);\n    if (!(net > 0))", " : r2(gross - ret), pp = W && W._gcPartPaid ? W._gcPartPaid(iv) : null;\n    if (pp && pp.part) { net = r2(net - pp.paid); gross = pp.left; }   /* patch PARTPAID: what was paid before is not paid again */\n    if (!(net > 0))")

# 3. Everyone we owe, and the check it records
swap(I, "                job:projName(iv.pid,pj), po:iv.po||'', amt:r2(iv.amt||iv.amount||0),\n                payDate:pd||'', ref:iv.id };\n",
     "                job:projName(iv.pid,pj), po:iv.po||'', amt:" + PP + "(iv).left, part:" + PP + ".line(iv),\n                payDate:pd||'', ref:iv.id };\n      if(" + PP + "(iv).done) return;" + NOTE + "\n")
swap(I, "        row.why='waiting on approval'; out.held.push(row); out.heldTotal+=row.amt; return;\n      }\n", "        row.why='waiting on approval'; out.held.push(row); out.heldTotal+=row.amt; return;\n      }\n      if(" + PP + "(iv).retOnly){ row.why=" + PP + ".RET; out.held.push(row); out.heldTotal+=row.amt; return; }\n")
swap(I, "      var amt=r2(iv.amt||iv.amount||0);\n      if(amt<=0) return;\n      var dd=iv.dueDate", "      var amt=" + PP + "(iv).left;" + NOTE + "\n      if(amt<=0) return;\n      var dd=iv.dueDate")
swap(I, "job:projName(iv.pid,pj), po:'', amt:amt, payDate:dd, ref:iv.id };", "job:projName(iv.pid,pj), po:'', amt:amt, part:" + PP + ".line(iv), payDate:dd, ref:iv.id };")
swap(I, "      if(c.dir==='in') return;                                 // money coming in, not out\n", "      if(c.dir==='in') return;                                 // money coming in, not out\n      if(" + PP + ".check(c).part) return;   /* patch PARTPAID: a partly paid bill has its own line, with what is left */\n")
swap(I, "'+esc(r.why)+'</div>'):'')\n        +'</td>'\n        +'<td style=\"padding:9px 10px;font-size:12px;color:#475569;white-space:nowrap\">'+esc(r.payDate||'—')", "'+esc(r.why)+'</div>'):'')+" + PP + ".box(r.part)\n        +'</td>'\n        +'<td style=\"padding:9px 10px;font-size:12px;color:#475569;white-space:nowrap\">'+esc(r.payDate||'—')")
swap(I, "<td>'+esc(r.what)\n        +'</td><td>'+esc(r.job||'')", "<td>'+esc(r.what)+" + PP + ".box(r.part)\n        +'</td><td>'+esc(r.job||'')")
swap(I, "  checkNo=String(checkNo||'').trim();\n  try{ if(window._gcManualNow) window._gcManualNow('check written'); }catch(e){}\n",
     "  checkNo=String(checkNo||'').trim();\n  if(row.kind==='sub' || row.kind==='supplier'){   /* patch PARTPAID: the list may be older than the bill */\n    var now0=((await idb('invs'))||[]).filter(function(x){ return x && x.id===row.id; })[0], old=" + PP + ".stale(" + PP + ".find(row.id), row.amt) || " + PP + ".stale(now0, row.amt);\n    if(old){ row.err=old; return false; }\n  }\n  try{ if(window._gcManualNow) window._gcManualNow('check written'); }catch(e){}\n")
swap(I, "          if(iv && iv.id===row.id){\n            iv.status='paid'; iv.paid=true;", "          if(iv && iv.id===row.id){\n            Object.assign(iv, " + PP + ".close(iv,{date:today(),checkNo:checkNo,by:me()}));" + NOTE + "\n            iv.status='paid'; iv.paid=true;")
swap(I, "msg.textContent='Could not record that one — tell Claude.';", "msg.textContent=row.err||'Could not record that one — tell Claude.';")

# 4. supplier bills
swap(I, "      a.owed=r2(a.owed+n(iv.amt));\n", "      var lf=" + PP + "(iv).left;" + NOTE + "\n      if(" + PP + "(iv).done) return;\n      a.owed=r2(a.owed+lf);\n")
swap(I, "a.overdue=r2(a.overdue+n(iv.amt));", "a.overdue=r2(a.overdue+lf);")
swap(I, "    if(!window._gcSupplierBillOpen(iv)) return;\n    var due=iv.dueDate||iv.due||'';\n", "    if(!window._gcSupplierBillOpen(iv) || " + PP + "(iv).done) return;" + NOTE + "\n    var due=iv.dueDate||iv.due||'';\n")
swap(I, "              amt:r2(iv.amt), due:due, ref:iv.invNum", "              amt:" + PP + "(iv).left, part:" + PP + ".line(iv), due:due, ref:iv.invNum")
swap(I, "font-weight:800;font-size:12.5px;white-space:nowrap\">'+money(r.amt)+'</td>'\n        +'<td style=\"padding:8px 10px;white-space:nowrap\">'\n          +'<button class=\"_sbEdit\"", "font-weight:800;font-size:12.5px;white-space:nowrap\">'+money(r.amt)+" + PP + ".box(r.part)+'</td>'\n        +'<td style=\"padding:8px 10px;white-space:nowrap\">'\n          +'<button class=\"_sbEdit\"")
swap(I, "      await window._gcPaySupplierBill(id, no);\n", "      await window._gcPaySupplierBill(id, no, row.amt);\n")
swap(I, "window._gcPaySupplierBill = async function(id, checkNo){\n  var list=await invs();\n  var hit=null;\n",
     "window._gcPaySupplierBill = async function(id, checkNo, shown){\n  var list=await invs();\n  var hit=null, left=0;\n  var cur=list.filter(function(x){ return x && x.id===id; })[0], old=" + PP + ".stale(cur, shown); if(old){ " + PP + ".say(old); return false; }" + NOTE + "\n  if(cur) left=" + PP + "(cur).left;\n")
swap(I, "    if(iv && iv.id===id){\n      iv.status='paid'; iv.paid=true; iv.paidDate=today();\n      iv.checkNo=String(checkNo||'').trim();\n", "    if(iv && iv.id===id){\n      Object.assign(iv, " + PP + ".close(iv,{date:today(),checkNo:checkNo}));\n      iv.status='paid'; iv.paid=true; iv.paidDate=today();\n      iv.checkNo=String(checkNo||'').trim();\n")
swap(I, "        amount:r2(hit.amt), type:'supplier bill',", "        amount:left, type:'supplier bill',")

# 5. Money Out and the next 8 weeks
swap(I, "    var a=amtOf(iv); if(!a) return;\n    var p=P[iv.pid];\n    var held='';", "    var a=amtOf(iv); if(!a) return;\n    var pp=" + PP + "(iv); if(pp.done) return; if(pp.part) a=pp.left;" + NOTE + "\n    var p=P[iv.pid];\n    var held='';")
swap(I, "held='waiting on approval'; }catch(e){}\n    out.push({ kind:'sub', id:iv.id,", "held='waiting on approval'; }catch(e){}\n    if(!held && pp.retOnly) held='only retainage is left';\n    out.push({ kind:'sub', part:" + PP + ".line(iv), id:iv.id,")
swap(I, "(window._gcAsap?window._gcAsap.btn(x):''); }},   /* patch AUTO-ASAP */", "(window._gcAsap?window._gcAsap.btn(x):'')+" + PP + ".box(x.part); }},   /* patch AUTO-ASAP */")
swap(I, "x.recv||'',x.amount,x.held||x.note||'']; })); };", "x.recv||'',x.amount,[x.held||x.note||'',x.part].filter(Boolean).join(' · ')]; })); };")

# 6. the check drafted when a bill is approved
swap(I, "type:'subcontractor', amount:appr.amt||0, ref:", "type:'subcontractor', amount:" + PP + ".draftAmount(invId, appr.amt||0), ref:")
swap(I, "type:'subcontractor', amount:appr.amt||(iv&&parseFloat(iv.amt||iv.amount))||0,", "type:'subcontractor', amount:" + PP + ".draftAmount(invId, appr.amt||(iv&&parseFloat(iv.amt||iv.amount))||0),")
swap(I, "    if(!chk || chk.status!=='entered') return;\n    var by=localStorage.getItem('grayco_user')||'office';\n",
     "    if(!chk || chk.status!=='entered') return;\n    var part=" + PP + ".check(chk);   /* patch PARTPAID: a drafted check writes what is still owed */\n    if(part.done){ " + PP + ".say('This bill is already paid. Nothing was recorded. Void this check.'); return; }\n    if(part.part) chk=Object.assign({}, chk, { amount:part.amount });\n    var by=localStorage.getItem('grayco_user')||'office';\n")
swap(I, "Object.assign({},x,{status:'written', writtenBy:by,", "Object.assign({},x,part.part?{amount:part.amount}:{},{status:'written', writtenBy:by,")
swap(I, "font-size:17px;\">'+money(chk.amount)+'</span>", "font-size:17px;\">'+money(" + PP + ".check(chk).amount)+'</span>")
swap(I, "          (chk.ref?('<div style=\"color:#94a3b8;font-size:12px;\">Ref: '+chk.ref+'</div>'):'')+\n", "          (chk.ref?('<div style=\"color:#94a3b8;font-size:12px;\">Ref: '+chk.ref+'</div>'):'')+\n          (" + PP + ".check(chk).line?('<div style=\"color:#f0c451;font-size:12px;\">'+" + PP + ".check(chk).line+'</div>'):'')+\n")
swap(I, "    var _toWrite=_cq2.filter(function(x){return x&&x.status==='entered';});\n", "    var _toWrite=_cq2.filter(function(x){return x&&x.status==='entered'&&!" + PP + ".check(x).done;});" + NOTE + "\n")
swap(I, "text:'Write check: '+fmt$(ck.amount)+' '", "text:'Write check: '+fmt$(" + PP + ".check(ck).amount)+' '")
swap(I, "        var subQueued=queued.filter(function(ck){ return ck.isSub; });\n", "        var subQueued=queued.filter(function(ck){ return ck.isSub && !" + PP + ".check(ck).done; }).map(function(ck){ return Object.assign({}, ck, { amount:" + PP + ".check(ck).amount }); });" + NOTE + "\n        subsToMake=subsToMake.map(function(a){ return Object.assign({}, a, { amt:" + PP + ".draftAmount(a.invId, a.amt) }); });\n")
if bad: sys.exit('\n'.join(bad))
for f in names: wr(f, files[f])
print('patched')
