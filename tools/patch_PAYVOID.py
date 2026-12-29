#!/usr/bin/env python3
"""tools/patch_PAYVOID.py [dir] — patch PAYVOID: a voided payroll run (run after tools/patch_PAYEXACT2.py). In index.html:
  - ⊘ Void asks for the word on the page (the page's own sheet), and the runs are read again after the answer;
  - a voided run stays voided: when it is saved, and when two computers' copies are put together;
  - its lines do not count as paid when payroll for the same week is entered or approved again, and they stay on the voided run;
  - Run Payroll makes a new run for the week, never the voided one again;
  - its pay stub says VOID (the saved ones: netlify/functions/paystubs.js).
tools/paymanual_tail.js holds the void word for word. Idempotent: a second run says "already patched"."""
import os, sys
D = sys.argv[1] if len(sys.argv) > 1 else '.'
F = lambda *a: os.path.join(D, *a)
rd = lambda p: open(p, encoding='utf-8', newline='').read()
def wr(p, t): open(p, 'w', encoding='utf-8', newline='').write(t)
t = rd(F('index.html'))
if 'patch PAYVOID' in t: print('already patched'); sys.exit(0)
def rep(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:140]); t = t.replace(a, b)

# ── the question (index.html and tools/paymanual_tail.js) ──
A = """  var typed = opts.typed != null ? opts.typed : prompt('Type VOID to void the PAID payroll run for the week '+runWeekLabel(r)+'.\\n\\n'
    + n+' check'+(n===1?'':'s')+' · total '+money(t.net)+' net ('+money(t.gross)+' gross).\\n\\n'
    + 'It stays on record marked VOIDED and stops counting in totals, year-to-date, the tax figures and the checks due; its wages come back out of the books.');
"""
B = """  var typed = opts.typed != null ? opts.typed : await W._gcSheet({ title:'Type VOID to void the PAID payroll run for the week '+runWeekLabel(r)+'.',
    text:n+' check'+(n===1?'':'s')+' · total '+money(t.net)+' net ('+money(t.gross)+' gross).\\n\\n'
    + 'It stays on record marked VOIDED and stops counting in totals, year-to-date, the tax figures and the checks due; its wages come back out of the books. Its hours can be paid on a new run.',
    input:{ placeholder:'VOID' }, choices:[{ label:'Void this run', value:true, danger:true }] });   /* patch PAYVOID: asked on the page */
"""
A2 = """alert('Not voided — type the word VOID to void a paid run.'); return { ok:false, why:'not confirmed' }; }
"""
B2 = A2 + """  all = await allRuns(); r = all.filter(function(x){ return x && String(x.id) === String(runId); })[0];   /* read again after the answer */
  if(!r || !W._gcPayRunCan(r).voidIt || runTotals(r).net !== t.net){ if(!opts.quiet) alert('Not voided: this run was changed while you were typing. Look at it again.'); rerender(); return { ok:false, why:'changed meanwhile' }; }
"""
rep(A, B); rep(A2, B2)
p = F('tools', 'paymanual_tail.js'); c = rd(p)
for a, b in ((A, B), (A2, B2)):
    assert c.count(a) == 1, a[:80]; c = c.replace(a, b)

# ── voided stays voided ──
rep("if(done(o) && /^(draft|pending)?$/.test(String(r.status||''))",
    "if(o.status==='voided' && r.status!=='voided'){ l[i]=o; return; }   /* patch PAYVOID: the last word on a run */\n        if(done(o) && /^(draft|pending)?$/.test(String(r.status||''))")
rep("        else if(key==='payrollProfiles'){ byId[id]=ppMerge(byId[id], rec); }   /* W4SAFE */\n",
    "        else if(key==='payrollProfiles'){ byId[id]=ppMerge(byId[id], rec); }   /* W4SAFE */\n"
    "        else if(key==='payrollRuns' && (rec.status==='voided')!==(byId[id].status==='voided')){   /* patch PAYVOID: a voided run stays voided whichever copy was saved last, and is the newer one from now on */\n"
    "          var _pvV = rec.status==='voided' ? rec : byId[id], _pvO = String((_pvV===rec ? byId[id] : rec).updatedAt||'');\n"
    "          byId[id] = _pvO>=String(_pvV.updatedAt||'') && Date.parse(_pvO) ? Object.assign({}, _pvV, { voidOver:_pvO, updatedAt:new Date(Date.parse(_pvO)+1).toISOString() }) : _pvV; }\n")

# ── its hours can be paid again ──
rep("function _prLineDone(L){", "function _prVoid(r){ return /^void(ed)?$/.test(_prLow(r&&r.status)); }   /* patch PAYVOID: kept as it is, and pays nobody */\nfunction _prLineDone(L){")
rep("if(!r || _prRunDone(r) || !Array.isArray(r.lines) || r.reopenedForEdit){ res.push(r); return; }", "if(!r || _prRunDone(r) || _prVoid(r) || !Array.isArray(r.lines) || r.reopenedForEdit){ res.push(r); return; }")
rep("(list||[]).forEach(function(r){ if(!r) return; (r.lines||[]).forEach(function(L){\n    if(!L || L.status==='denied' || !(_prRunDone(r)", "(list||[]).forEach(function(r){ if(!r || _prVoid(r)) return; (r.lines||[]).forEach(function(L){\n    if(!L || L.status==='denied' || !(_prRunDone(r)")
rep(".filter(function(x){ return x.r && Array.isArray(x.r.lines); })\n    .sort(function(a, b){ return rank", ".filter(function(x){ return x.r && !_prVoid(x.r) && Array.isArray(x.r.lines); })\n    .sort(function(a, b){ return rank")
rep("  var run = S.runId ? all.find(function(r){ return r.id===S.runId; }) : null;\n", "  var run = S.runId ? all.find(function(r){ return r.id===S.runId && r.status!=='voided'; }) : null;   /* patch PAYVOID */\n")

rep("        if(!r || r.id!==row.runId) return;\n        var L=(r.lines||[])[row.idx];\n        if(!L) return;\n        L.checkNo=checkNo; L.status='paid';", "        if(!r || r.id!==row.runId || r.status==='voided') return;   /* patch PAYVOID */\n        var L=(r.lines||[])[row.idx];\n        if(!L) return;\n        L.checkNo=checkNo; L.status='paid';")
A3 = "x.source==='paystub-entry' && !x.tombstoned && "; B3 = "x.source==='paystub-entry' && x.status!=='voided' && !x.tombstoned && "   # a voided one is not opened again and replaced
rep(A3, B3); p3 = F('tools', 'pastpay_tail.js'); c3 = rd(p3); assert c3.count(A3) == 1; c3 = c3.replace(A3, B3)

# ── the pay stub ──
rep("""<div style="font-size:15px;font-weight:800;">PAY STUB</div>'""", """<div style="font-size:15px;font-weight:800;">PAY STUB'+(r.status==='voided'?' <span style="color:#b91c1c">VOID</span>':'')+'</div>'   /* patch PAYVOID */""")
rep("PAY STUB' + (st.adjusts ? ' — ADJUSTED' : '') + '</div>'", "PAY STUB' + (st.adjusts ? ' — ADJUSTED' : '') + (st.voided ? ' <span style=\"color:#b91c1c\">VOID</span>' : '') + '</div>'")
rep("(st.adjusts ? ' <b style=\"color:#b45309\">ADJ</b>' : '')", "(st.adjusts ? ' <b style=\"color:#b45309\">ADJ</b>' : '') + (st.voided ? ' <b style=\"color:#b91c1c\">VOID</b>' : '')")
rep("return post({ op: 'issue', stubs: stubs }).then(", "return post({ op: 'issue', stubs: stubs, voided: (runsList || []).filter(function(x){ return x && x.status === 'voided'; }).map(function(x){ return x.id; }).slice(-200) }).then(")

wr(p, c); wr(p3, c3); wr(F('index.html'), t); print('patched')
