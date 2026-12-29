#!/usr/bin/env python3
"""patch YEARBACK (owner 12/28: "I also will be entering information into 2026 when I'm in 2027 ... make sure it accounts in the year we're adding
info in"): old work typed in later keeps its own date and counts in its own year.

  python3 tools/patch_YEARBACK.py [index.html]

  · the date boxes: invoice date on the invoice forms, "Paid on" where bills and invoices are marked paid, date on Record a check,
    "Signed on" / "Finished on" on a job, "Customer since"; the year tabs, the 1099 list and the closed year read them.
  · <script id="gc-patch-yearback"> after the last script = tools/yearback.js word for word.
  · the page's copy of netlify/functions/_lib/mktmath.js brought up to date.
Every anchor must occur exactly as often as said; a re-run prints "already patched". Marker: /* patch YEARBACK */
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
rd = lambda rel: open(os.path.join(ROOT, rel), encoding='utf-8').read()
OPEN = '<script id="gc-patch-yearback">\n'; js = rd('tools/yearback.js'); mkm = rd('netlify/functions/_lib/mktmath.js')
assert '</script' not in js and '</script' not in mkm

def block(t, op, body):
    assert t.count(op) == 1, op
    i = t.index(op) + len(op); j = t.index('</script>\n', i); return t[:i] + body + t[j:]

t0 = t = open(path, encoding='utf-8').read()
MKT = '<script id="gc-patch-mktmath-core">\n'
if OPEN in t:
    t = block(block(t, OPEN, js), MKT, mkm)
    if t != t0: open(path, 'w', encoding='utf-8').write(t)
    print('already patched' + ('' if t == t0 else ' (the word-for-word copies brought up to date)')); sys.exit(0)

def sub(a, b, n=1):
    global t
    assert t.count(a) == n, 'anchor found %d times (want %d): %r' % (t.count(a), n, a[:140]); t = t.replace(a, b)

YB = 'window._gcYB'
# ── invoices page (React) ──
sub('children:"+ New Invoice"}),e.jsx("button",{"data-pgk":"1"', 'children:"+ New Invoice"}),window._gcYB?window._gcYB.paidReact(e):null/* patch YEARBACK */,e.jsx("button",{"data-pgk":"1"')
sub('status:"approved",date:Lt(),by:n.name,poRef:W.po', 'status:"approved",date:W.date||W.recvDate||Lt(),by:n.name,poRef:W.po')
sub('xe.id===W.id?{...xe,status:"paid",paidDate:Lt()}:xe));W.type', 'xe.id===W.id?{...xe,status:"paid",paidDate:_ybD}:xe));W.type')
sub('Je=W=>{Oa(F=>F.map(xe=>xe.id===W.id?{...xe,status:"paid",paidDate:_ybD}', 'Je=W=>{const _ybD=window._gcYB?window._gcYB.paidOn():Lt();Oa(F=>F.map(xe=>xe.id===W.id?{...xe,status:"paid",paidDate:_ybD}')
sub('xe.status!=="rejected"?{...xe,status:"paid",paidDate:Lt()}:xe));try', 'xe.status!=="rejected"?{...xe,status:"paid",paidDate:_ybD}:xe));try')
sub('category:_cl?"Client Invoice":"Subcontractor",date:Lt(),source', 'category:_cl?"Client Invoice":"Subcontractor",date:_ybD,source')
sub('amt:parseFloat(L.amt)||0,date:Lt(),by:n.name,late', 'amt:parseFloat(L.amt)||0,date:(L.type==="client"?L.date:L.recvDate)||Lt(),by:n.name,late')
sub('l:"Date Received",children:e.jsx("input",{style:R,type:"date",value:L.recvDate', 'l:"Date Received",children:e.jsx("input",{style:R,type:"date","data-yb":"new:subinv",value:L.recvDate')
sub('L.type==="client"&&e.jsx(re,{l:"Due Date",', 'L.type==="client"&&e.jsx(re,{l:"Invoice Date",children:e.jsx("input",{style:R,type:"date","data-yb":"new:inv",value:L.date||Lt(),onChange:W=>Y({...L,date:W.target.value})})})/* patch YEARBACK */,L.type==="client"&&e.jsx(re,{l:"Due Date",')
sub('Oa(Re=>Re.map(K=>K.id===W.id?{...K,...Q,amt:parseFloat(Q.amt)||W.amt}:K)),y(null)', 'Oa(Re=>Re.map(K=>{if(K.id!==W.id)return K;const _n={...K,...Q,amt:parseFloat(Q.amt)||W.amt};return window._gcYB?window._gcYB.carry(_n,K):_n})),y(null)')
sub('style:{...R,padding:"2px 4px",fontSize:10,width:100},type:"date",value:Q.recvDate||""', 'style:{...R,padding:"2px 4px",fontSize:10,width:100},type:"date","data-yb":"edit",value:Q.recvDate||""')
sub('["paid","not paid","draw","sent","overdue"])].map(X=>e.jsx("option",{children:X},X))})}),' if False else '"paid","not paid","draw","sent","overdue"])].map(X=>e.jsx("option",{children:X},X))})}),', '"paid","not paid","draw","sent","overdue"])].map(X=>e.jsx("option",{children:X},X))})}),e.jsx("td",{style:{padding:"4px 6px"},children:e.jsx("input",{style:{...R,padding:"2px 4px",fontSize:10,width:100},type:"date","data-yb":"edit","aria-label":"Invoice date",title:"Invoice date",value:String(Q.date||"").slice(0,10),onChange:X=>{X.target.value&&y({...Q,date:X.target.value})}})}),')
# ── every list form with a day that starts today ──
sub('"input",{style:R,type:Ee.type||"text",', '"input",{style:R,"data-yb":Ee.k==="date"&&Ee.def?(E?"edit":"new:cost"):void 0,type:Ee.type||"text",')
# ── projects: the year tabs, the job page, Edit project ──
sub('(j.created||j.startDate||"2025-01-01").slice(0,4)', '(window._gcYB?window._gcYB.jobYear(j):(j.created||j.startDate||"2025-01-01").slice(0,4))', 2)
sub('(kt.created||kt.startDate||"2025-01-01").slice(0,4)', '(window._gcYB?window._gcYB.jobYear(kt):(kt.created||kt.startDate||"2025-01-01").slice(0,4))')
sub('children:` · End: ${Ut(j.endDate)}`})]})]}),', 'children:` · End: ${Ut(j.endDate)}`})]}),window._gcYB?window._gcYB.line(e,j):null/* patch YEARBACK */]}),')
sub('e.jsx(re,{l:"Completion Date (for 30-day tracking)"', 'window._gcYB?window._gcYB.fields(e,z,De,re,R):null/* patch YEARBACK */,e.jsx(re,{l:"Completion Date (for 30-day tracking)"')
# ── New customer ──
sub('value:z.company,onChange:Ve=>De({...z,company:Ve.target.value}),placeholder:"Company name (if applicable)"})})]}),', 'value:z.company,onChange:Ve=>De({...z,company:Ve.target.value}),placeholder:"Company name (if applicable)"})}),e.jsx(re,{l:"Customer since (optional)",children:e.jsx("input",{style:R,type:"date","data-yb-since":"1",value:z.customerSince||"",onChange:Ve=>De({...z,customerSince:Ve.target.value})})})/* patch YEARBACK */]}),')
# ── job page invoices ──
sub("""<option value="paid">Paid</option></select></div>',   /* patch SENTTRUTH""", """<option value="paid">Paid</option></select>'+(window._gcYB?'<span id="gc-pi-paid" style="display:none">'+window._gcYB.paidBox('color:#cbd5e1;margin-top:6px')+'</span>':'')+'</div>',   /* patch SENTTRUTH""")
sub('<select id="gc-pi-status" class="gc-pi-inp">', '<select id="gc-pi-status" class="gc-pi-inp" onchange="window._gcYB&&window._gcYB.paidShow(this,\\\'gc-pi-paid\\\',\\\'gc-pi-date\\\')">')
sub("paidDate:status==='paid'?date:undefined, created:today(),", "paidDate:status==='paid'?(window._gcYB&&document.querySelector('#gc-pi-paid [data-yb-paid]')?window._gcYB.past(document.querySelector('#gc-pi-paid [data-yb-paid]').value)||date:date):undefined, created:today(),")
sub("""'<div style="font-size:13px;font-weight:700;color:#fff;margin-bottom:10px;">Invoice & Payment History</div>'""", """'<div style="font-size:13px;font-weight:700;color:#fff;margin-bottom:10px;">Invoice & Payment History</div>'+(window._gcYB&&projInvs.some(function(x){return String(x.status||'').toLowerCase()!=='paid';})?'<div style="margin-bottom:8px">'+window._gcYB.paidBox('color:#cbd5e1')+'</div>':'')""")
sub("i.id===invId?Object.assign({},i,{status:'paid',paidDate:today()}):i", "i.id===invId?Object.assign({},i,{status:'paid',paidDate:_ybD}):i")
sub("  markPaid: async function(invId){\n", "  markPaid: async function(invId, day){\n    var _ybD = window._gcYB ? (window._gcYB.past(day) || window._gcYB.paidOn()) : today();   /* patch YEARBACK */\n")
# ── the invoice editor ──
sub("""+'<label style="font-size:11px;font-weight:700;color:#334">Description</label>'
      +'<input id="_ie_desc\"""", """+'<label style="font-size:11px;font-weight:700;color:#334">Invoice date</label>'
      +'<input id="_ie_date" type="date"'+(isNew?' data-yb-new="1"':'')+' value="'+esc(String(inv.date||'').slice(0,10))+'" style="display:block;width:100%;box-sizing:border-box;padding:9px;margin:3px 0 10px;border:1px solid #ccd;border-radius:7px;font-size:13px">'   /* patch YEARBACK */
      +'<label style="font-size:11px;font-weight:700;color:#334">Description</label>'
      +'<input id="_ie_desc\"""")
sub("""      +(paid>0?('<div style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;padding:9px;font-size:12px;margin-bottom:10px">'
          +'<b>'+money(paid)""", """      +(window._gcYB?'<div id="_ie_paid" style="display:none;margin-bottom:10px">'+window._gcYB.paidBox('color:#334')+'</div>':'')   /* patch YEARBACK */
      +(paid>0?('<div style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;padding:9px;font-size:12px;margin-bottom:10px">'
          +'<b>'+money(paid)""")
sub("    document.getElementById('_ie_cancel').onclick=function(){ ov.remove(); };\n", """    document.getElementById('_ie_cancel').onclick=function(){ ov.remove(); };
    /* patch YEARBACK: the invoice's own day; the sent and due day go with it until somebody types them */
    var ivD=document.getElementById('_ie_date'), stEl=document.getElementById('_ie_status'), _was0=sentEl.value;
    ivD.onchange=function(){ if(!ivD.value||_typed||(sentEl.value&&sentEl.value!==_was0&&sentEl.value!==ivD._p)) return; sentEl.value=ivD._p=ivD.value; if(!_dt&&!inv.dueTyped){ var d=new Date(ivD.value+'T12:00:00'); d.setDate(d.getDate()+_tm.days); dueEl.value=d.toISOString().slice(0,10); } };
    stEl.addEventListener('change',function(){ if(window._gcYB) window._gcYB.paidShow(stEl,'_ie_paid','_ie_date'); });
    if(window._gcYB&&/^paid$/i.test(stEl.value)&&inv.paidDate){ window._gcYB.paidShow(stEl,'_ie_paid','_ie_date'); var _pb=document.querySelector('#_ie_paid [data-yb-paid]'); _pb.value=_pb._was=String(inv.paidDate).slice(0,10); }
""")
sub("sentDate:sent, date:inv.date||sent||today(),", "sentDate:sent, date:ivD.value||inv.date||sent||today(),")
sub("      Object.assign(inv, window._gcSaidSent(inv, _was, _typed));   /* patch SENTPROOF */\n", """      Object.assign(inv, window._gcSaidSent(inv, _was, _typed));   /* patch SENTPROOF */
      if(window._gcYB&&/^paid$/i.test(inv.status)&&!(inv.payments||[]).length){ var _pv=(document.querySelector('#_ie_paid [data-yb-paid]')||{}); if(window._gcYB.past(_pv.value)&&_pv.value!==_pv._was) inv.paidDate=_pv.value; }   /* patch YEARBACK */
""")
sub("if(!inv.paidDate) inv.paidDate=today();", "if(!inv.paidDate) inv.paidDate=String(inv.lastPaidDate||'').slice(0,10)||today();")
# ── one place pays a bill ──
sub("date: today(), checkNo: x.checkNo, method: m, by: by, at: at }", "date: x.date || (W._gcYB ? W._gcYB.paidOn() : today()), checkNo: x.checkNo, method: m, by: by, at: at }")
sub("checkNo: s(x.checkNo) || s(c.checkNo), payDate: today(), writtenBy", "checkNo: s(x.checkNo) || s(c.checkNo), payDate: x.day || today(), writtenBy")
sub("var c = settle(id, { rowId: P.rowId, amount: a,", "var c = settle(id, { rowId: P.rowId, day: P.date, amount: a,")
sub("Money counts as paid when written. Only Owner 1/Owner 2 sign.</div>';", "Money counts as paid when written. Only Owner 1/Owner 2 sign.</div>'+(window._gcYB&&active.some(function(x){return x.status==='entered';})?'<div style=\"margin-bottom:12px\">'+window._gcYB.paidBox('color:#cbd5e1')+'</div>':'');   /* patch YEARBACK */")
sub("""+ '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;"><button data-sr="csv" """, """+ (W._gcYB ? '<div style="margin-top:8px">' + W._gcYB.paidBox('color:#374151') + '</div>' : '')   /* patch YEARBACK */
    + '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;"><button data-sr="csv" """)
sub("      + section('Subcontractor checks',", "      + (window._gcYB&&due.subs.length?'<div style=\"margin-bottom:10px\">'+window._gcYB.paidBox('color:#475569')+'</div>':'')   /* patch YEARBACK */\n      + section('Subcontractor checks',")
sub("""      +'<span id="_peMsg\"""", """      +(window._gcYB?window._gcYB.paidBox('color:#475569'):'')   /* patch YEARBACK */
      +'<span id="_peMsg\"""")
sub("""      +'<span style="font-size:12px;color:#64748b">Supplier bills are not payroll —""", """      +(window._gcYB?window._gcYB.paidBox('color:#475569'):'')   /* patch YEARBACK */
      +'<span style="font-size:12px;color:#64748b">Supplier bills are not payroll —""")
# ── Record a check: money in ──
sub("window._gcMarkJobPaid = function(jobId, isFinal, amt){\n    var today=window._gcDay(),", "window._gcMarkJobPaid = function(jobId, isFinal, amt, day){\n    var today=(window._gcYB&&window._gcYB.past(day))||window._gcDay(),")
sub("""        '<label style="display:flex;align-items:center;gap:8px;color:#e2e8f0;font-size:14px;margin-bottom:14px;cursor:pointer;"><input type="checkbox" id="_rcFinal\"""", """        '<div style="color:#f0c451;font-weight:700;font-size:13px;margin-bottom:6px;">Date on the check</div>'+   /* patch YEARBACK */
        '<input id="_rcDate" type="date" value="'+window._gcDay()+'" style="display:block;width:100%;padding:12px;border-radius:9px;border:1px solid #1e3a5f;background:#0a1628;color:#e2e8f0;font-size:15px;margin-bottom:14px;box-sizing:border-box;min-height:46px;">'+
        '<label style="display:flex;align-items:center;gap:8px;color:#e2e8f0;font-size:14px;margin-bottom:14px;cursor:pointer;"><input type="checkbox" id="_rcFinal\"""")
sub("        var isFinal=document.getElementById('_rcFinal').checked;\n", "        var isFinal=document.getElementById('_rcFinal').checked;\n        var _rcD=(window._gcYB&&window._gcYB.past(document.getElementById('_rcDate').value))||window._gcDay();   /* patch YEARBACK */\n")
sub("window._gcAcctAns.received(jobId,{amount:amt,ref:ref})", "window._gcAcctAns.received(jobId,{amount:amt,ref:ref,date:_rcD})")
sub("window._gcMarkJobPaid(jobId, true); ov.remove();", "window._gcMarkJobPaid(jobId, true, undefined, _rcD); ov.remove();")
sub("window._gcMarkJobPaid(jobId, isFinal, amt);   /* patch PAIDTRUE */", "window._gcMarkJobPaid(jobId, isFinal, amt, _rcD);   /* patch PAIDTRUE */")
a = "window._gcAddToRegister({ srcInvId:'PAYIN_'+Date.now(), pid:jobId,"; assert t.count(a) == 1; i = t.index(a); j = t.index('\n', i); L = t[i:j]
NOW = "new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10)"; assert L.count(NOW) >= 1; t = t[:i] + L.replace(NOW, '_rcD') + t[j:]
# ── pay applications ──
sub(""">Mark paid</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table>';""", """>Mark paid</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' + (W._gcYB && arr(p.payApps).some(function(a){ return a && a.status !== 'paid'; }) ? '<div style="margin-top:8px">' + W._gcYB.paidBox('color:#475569') + '</div>' : '');   /* patch YEARBACK */""")
sub("if (k === 'paid') { var id = b.getAttribute('data-app'); save(pid,", "if (k === 'paid') { var id = b.getAttribute('data-app'), _ybA = W._gcYB ? W._gcYB.paidAt() : nowIso(); save(pid,")
sub("status: 'paid', paidAt: nowIso(), paidBy: me() }) : a;", "status: 'paid', paidAt: _ybA, paidBy: me() }) : a;")
# ── 1099 list: every payment once, on its own day ──
sub("""      // 1) accounting register / expenses tagged as sub or vendor
      var exp=(crm.expenses||[]);""", """      // 1) accounting register / expenses tagged as sub or vendor
      var _yb=window._gcYB; if(_yb) _yb.subPaid(year, _scope==='mine'?_myJobIds:null).forEach(function(x){ add(x.name, x.amount, x.date); });   /* patch YEARBACK: it has 1), 2) and 3), each payment once */
      var exp=_yb?[]:(crm.expenses||[]);""")
sub("""      // 2) sub invoices that were paid
      var invs=(crm.invoices||crm.invs||[]);""", """      // 2) sub invoices that were paid
      var invs=_yb?[]:(crm.invoices||crm.invs||[]);""")
sub("ch && (ch.status==='written'||ch.status==='signed') && ch.isSub){ add(", "!_yb && ch && (ch.status==='written'||ch.status==='signed') && ch.isSub){ add(")
sub("var yr=new Date().getFullYear();\n      var paidTo={};", "var yr=new Date().getFullYear(), yr0=new Date().getMonth()<2?yr-1:yr;   /* patch YEARBACK: the 1099s of last year are made in January */\n      var paidTo={};")
sub("var y=(r.date||'').slice(0,4); if(String(yr)!==y) return;\n        var who=(r.payee||r.sub||'').trim()", "var y=(r.date||'').slice(0,4); if(String(yr)!==y&&String(yr0)!==y) return;\n        var who=(r.payee||r.sub||'').trim()")
# ── years ──
sub("return s(p.closedAt || p.completedAt || p.completionDate || p.endDate).slice(0, 4);", "return (W._gcYB ? W._gcYB.dayOf(p.completionDate || p.completedAt || p.closedAt || p._completedAt || p.endDate) : s(p.closedAt || p.completedAt || p.completionDate || p.endDate)).slice(0, 4);   /* patch YEARBACK */")
sub("function day(v){\n  if (v == null || v === '') return '';\n  if (typeof v === 'number' || /^\\d{12,13}$/.test(String(v))) { var d = new Date(Number(v)); return isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : ''; }\n  var s = String(v); return /^\\d{4}-\\d\\d-\\d\\d/.test(s) ? s.slice(0, 10) : '';", "function day(v){\n  if (v == null || v === '') return '';\n  if (W._gcYB) return W._gcYB.dayOf(v);   /* patch YEARBACK: the Memphis day */\n  if (typeof v === 'number' || /^\\d{12,13}$/.test(String(v))) { var d = new Date(Number(v)); return isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : ''; }\n  var s = String(v); return /^\\d{4}-\\d\\d-\\d\\d/.test(s) ? s.slice(0, 10) : '';")
sub("var c = [[o(p.contractSigned, 'at'), 'signed'],", "var c = [[p.contractSignedOn, 'signed'] /* patch YEARBACK: the day somebody typed */, [o(p.contractSigned, 'at'), 'signed'],")
sub("if (to === 'completed' && !s(p.completionDate)) patch.completionDate = today();", "if (to === 'completed' && !s(p.completionDate)) patch.completionDate = W._gcYB ? W._gcYB.doneDay(p) : today();")
sub("completionDate: x.completionDate || day, completedAt: x.completedAt || now", "completionDate: x.completionDate || (W._gcYB ? W._gcYB.doneDay(x) : day), completedAt: x.completedAt || now")
sub("if (/^\\d{1,2}\\/\\d{1,2}$/.test(d)) d = d + '/' + new Date().getFullYear();", "if (/^\\d{1,2}\\/\\d{1,2}$/.test(d)) d = d + '/' + (W._gcYB ? W._gcYB.yearFor(d.split('/')[0], d.split('/')[1]) : new Date().getFullYear());")
sub("var yr=p[2]? (p[2].length===2?('20'+p[2]):p[2]) : String(new Date().getFullYear());", "var yr=p[2]? (p[2].length===2?('20'+p[2]):p[2]) : window._gcYB ? window._gcYB.yearFor(p[0],p[1]) : String(new Date().getFullYear());")
# ── ➕ New project ──
sub("""      '<div data-np="dups" style="margin-top:12px"></div>' +""", """      (J && W._gcYB ? '<label style="' + L + ';display:flex;gap:8px;align-items:center;font-weight:600;margin-top:14px"><input type="checkbox" data-np="old" style="width:18px;height:18px">Old job, just adding it in</label>' +
        '<div data-np="oldbox" hidden><div style="font-size:12.5px;color:#475569;margin-top:4px" data-np="oldnote">Nothing goes out by itself for this job. Send still sends.</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:0 10px"><label style="' + L + '">Signed on<input data-np="signed" type="date" style="' + I + '"></label><label style="' + L + '">Finished on<input data-np="fin" type="date" style="' + I + '"></label></div></div>' : '') +   /* patch YEARBACK */
      '<div data-np="dups" style="margin-top:12px"></div>' +""")
sub("'notes'].forEach(function(k){ f[k] = s(q(k).value); }); return f; };", """'notes'].forEach(function(k){ f[k] = s(q(k).value); }); if (q('old')) { f.old = q('old').checked; f.signed = s(q('signed').value); f.fin = s(q('fin').value); } return f; };
      if (q('old')) {   /* patch YEARBACK: a day from before the start ticks the box; she can take it off again */
        var oldT = false, oldP = function(){ var on = q('old').checked; q('oldbox').hidden = !on && q('status').value !== 'completed'; q('oldnote').hidden = !on; };
        q('old').addEventListener('change', function(){ oldT = true; oldP(); }); q('status').addEventListener('change', oldP);
        ['start', 'end', 'signed', 'fin'].forEach(function(k){ q(k).addEventListener('change', function(){ var v = s(this.value); if (!oldT && W._gcYB.past(v) && v < W._gcYB.NEW && v < W._gcYB.today()) q('old').checked = true; oldP(); }); }); oldP();
      }""")
sub("if (f.status === 'completed') { extra.completedAt = at; if (o.date) extra.endDate = o.date; }", """if (f.status === 'completed') { extra.completedAt = at; if (o.date) extra.endDate = o.date;
      var fd = W._gcYB && W._gcYB.past(f.fin || f.end || o.date); if (fd) { extra.completionDate = fd; if (fd < W._gcYB.today()) extra.completedAt = fd + 'T18:00:00.000Z'; } }   /* patch YEARBACK */
    if (f.signed) extra.contractSignedOn = f.signed; if (f.fin && !extra.completionDate) extra.completionDate = f.fin;""")
sub("delete extra.dataEntry; extra.createdVia = 'new-project'; extra.companyIdBy = me;", "delete extra.dataEntry; if (f.old && W._gcYB) extra.dataEntry = W._gcYB.mark(true); extra.createdVia = 'new-project'; extra.companyIdBy = me;")
# ── ✏️ Job info (phone) ──
sub("fld('Target finish', inp('endDate', s(p.endDate).slice(0, 10), 'type=\"date\"', ro)) + '</div>' +", """fld('Target finish', inp('endDate', s(p.endDate).slice(0, 10), 'type="date"', ro)) + '</div>' +
    (W._gcYB ? '<div class="gcji-two">' + fld('Signed on', inp('contractSignedOn', s(p.contractSignedOn).slice(0, 10), 'type="date" data-yb="edit"', ro)) + fld('Finished on', inp('completionDate', s(p.completionDate).slice(0, 10), 'type="date" data-yb="edit"', ro)) + '</div>' +
      '<label style="display:flex;gap:10px;align-items:center;font-size:15px;margin:6px 0 4px"><input type="checkbox" data-yb-old="1" style="width:20px;height:20px;flex:none"' + (p.dataEntry ? ' checked' : '') + (ro ? ' disabled' : '') + '>Old job, just adding it in</label>' + (W._gcYB.why(p) ? '<div class="gcji-hint" data-yb-why="1">' + esc(W._gcYB.words(p)) + '</div>' : '') : '') +   /* patch YEARBACK */""")
sub("notes: 'notes' }; F[pf] = pf;", "notes: 'notes' }; F[pf] = pf; if (W._gcYB) { F.contractSignedOn = 'contractSignedOn'; F.completionDate = 'completionDate'; var _ob = box.querySelector('[data-yb-old]'); if (_ob && _ob.checked !== !!p.dataEntry) patch.dataEntry = W._gcYB.mark(_ob.checked); }   /* patch YEARBACK */")
sub("var cur = f === 'startDate' || f === 'endDate' ? s(p[f]).slice(0, 10)", "var cur = f === 'startDate' || f === 'endDate' || f === 'contractSignedOn' || f === 'completionDate' ? s(p[f]).slice(0, 10)")

# ── P&L: a moment counts on its Memphis day ──
sub("""  function ymd(d){ return String(d||'').slice(0,10); }
  function inRange(dateStr, from, to){
    var d=ymd(dateStr); if(!d) return false;
    if(from && d<from) return false;""", """  function ymd(d){ return window._gcYB ? (window._gcYB.dayOf(d) || String(d||'').slice(0,10)) : String(d||'').slice(0,10); }   /* patch YEARBACK */
  function inRange(dateStr, from, to){
    var d=ymd(dateStr); if(!d) return false;
    if(from && d<from) return false;""")

t = block(t, MKT, mkm)
k = t.rindex('</script>\n') + len('</script>\n'); t = t[:k] + OPEN + js + '</script>\n' + t[k:]
open(path, 'w', encoding='utf-8').write(t); print('patched')
