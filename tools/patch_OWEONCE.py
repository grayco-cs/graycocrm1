#!/usr/bin/env python3
"""patch OWEONCE (owner 12/28): "Everyone we owe" and "Checks to write" say the same, each commission once, with the right pay day.

  · the block tools/oweonce_block.js goes into the page word for word (its head says what it does)
  · /paydays-core.js = netlify/functions/_lib/paydays.js and /payreview-core.js = netlify/functions/_lib/payreview.js (one file, two homes)
  · a commission check has an id of job + part + person; extra waiting copies are archived with the reason; written checks are never changed
  · "Everyone we owe" takes its bills and waiting checks from _gcChecksDue, the list of "Checks to write"
  · bills due more than 60 days ago: a closed button "Old, check these first"
  · on a commission: "Turned in on" (admins and the office) and "How this was worked out"
  · tools/leadsrc_tail.js is a word-for-word copy of one line changed here and is changed with it

Idempotent: marker __GC_OWEONCE__, "patched" or "already patched".   python3 tools/patch_OWEONCE.py [index.html]
Tests: tools/tests/test_OWEONCE_fn.mjs, tools/tests/test_OWEONCE.mjs
"""
import os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
root = os.path.dirname(os.path.abspath(path))
rd = lambda p: open(p, encoding='utf-8').read()
def wr(p, t): open(p, 'w', encoding='utf-8').write(t)
for name, page in (('payreview.js', 'payreview-core.js'), ('paydays.js', 'paydays-core.js')):   # one file, two homes
    src_f, dst = os.path.join(root, 'netlify', 'functions', '_lib', name), os.path.join(root, page)
    if os.path.exists(src_f) and (not os.path.exists(dst) or rd(dst) != rd(src_f)): wr(dst, rd(src_f)); print(page + ' refreshed')
BLK = rd(os.path.join(HERE, 'oweonce_block.js')).rstrip('\n')
OPEN, SHUT = '<script id="gc-patch-oweonce">\n', '\n</script>'
src = rd(path)
if '__GC_OWEONCE__' in src:
    a = src.index(OPEN) + len(OPEN); b = src.index(SHUT, a)
    if src[a:b] == BLK: print('already patched'); sys.exit(0)
    wr(path, src[:a] + BLK + src[b:]); print('patched (the block is refreshed)'); sys.exit(0)
def rep(old, new, n=1):
    global src
    c = src.count(old); assert c == n, ('anchor count', c, 'not', n, old[:110]); src = src.replace(old, new)
def span(a, b, new):   # from the anchor a up to (not with) the next b
    global src
    assert src.count(a) == 1, ('anchor count', src.count(a), a[:110]); i = src.index(a); j = src.index(b, i + len(a)); src = src[:i] + new + src[j:]

# 1 · the block and the payday rule
rep('<script src="payreview-core.js"></script>', '<script src="paydays-core.js"></script>   <!-- OWEONCE: the payday rule (the server has the same file) -->\n' + OPEN + BLK + SHUT + '\n<script src="payreview-core.js"></script>')

# 2 · writing a check: the extra copies are gone first
rep("""    var chk=q.find(function(x){return x.id===checkId;});
    if(!chk || chk.status!=='entered') return;
    if(window._gcPartPaid.forBill(chk))""", """    if(window._gcOweOnce && window._gcOweOnce.tidy()) try{ q=JSON.parse(localStorage.getItem('gc_check_queue')||'[]'); }catch(e){}   /* patch OWEONCE: a second copy of a commission is never written */
    var chk=q.find(function(x){return x.id===checkId;});
    if(!chk || chk.status!=='entered') return;
    if(window._gcPartPaid.forBill(chk))""")
rep("""    var two={}; window._gcPartPaid.asks()""".replace('    var', '      var'), """      if(window._gcOweOnce) window._gcOweOnce.tidy();   /* patch OWEONCE */
      var two={}; window._gcPartPaid.asks()""")

# 3 · "Checks to write": the one rule of what is due
rep("""  var out = { date:day, subs:[], payroll:[], blocked:[], total:0 };
  try { if (window._gcDavis""", """  var out = { date:day, subs:[], suppliers:[], payroll:[], blocked:[], old:[], total:0, supplierTotal:0, oldTotal:0 }, OO=window._gcOweOnce;   /* patch OWEONCE: both pay lists are made of this answer */
  try { if (window._gcDavis""")
rep("""    if(!iv || iv.type!=='sub') return;
    var st=String(iv.status||'').toLowerCase();
    if(st==='paid' || st==='rejected') return;
    var pd = iv.payDateOverride ||""", """    if(!iv || iv.type!=='sub') return;
    var st=String(iv.status||'').toLowerCase();
    if(st==='paid' || st==='rejected' || st==='void') return;
    var pd = iv.payDateOverride ||""")
rep("""                approved: window._gcPartPaid.approved(iv), rule:iv.payDateRule||'' };""", """                kind: OO&&OO.supplierOf(iv)?'supplier':'sub',
                approved: window._gcPartPaid.approved(iv) || !!(window._gcInvoiceApproved && !/deni|reject|question|disput|hold/.test(st) && window._gcInvoiceApproved(iv)), rule:iv.payDateRule||'' };   /* OWEONCE: a PM's or the office's approval counts, as when the check is written */""")
rep("""    if(s.requireApproval && !row.approved){ row.why='not approved yet'; out.blocked.push(row); return; }
    if(pp.retOnly){ row.why=window._gcPartPaid.RET; out.blocked.push(row); return; }
    if((s.requireCompliance || c.davis) && !c.ok){ row.why=c.note; row.davis=!!c.davis; out.blocked.push(row); return; }   /* patch DAVIS: + certified payroll, always */
    out.subs.push(row); out.total += row.amt;
  });
""", """    var put=OO ? function(w){ OO.place(out, row, w||''); } : function(w){ if(w){ row.why=w; out.blocked.push(row); } else { out.subs.push(row); out.total += row.amt; } };   /* OWEONCE: old bills go to their own list */
    if(s.requireApproval && !row.approved) return put('not approved yet');
    if(pp.retOnly) return put(window._gcPartPaid.RET);
    if((s.requireCompliance || c.davis) && !c.ok){ row.davis=!!c.davis; return put(c.note); }   /* patch DAVIS: + certified payroll, always */
    if(!iv.sub) return put('we do not know who to pay');
    if(proj && window._gcJobStatus && window._gcJobStatus(proj) && window._gcJobCounts && !window._gcJobCounts(proj)) return put('its job is not a won job');
    put('');
  });
  if(OO) OO.suppliers(out, day);
""")
rep("""out.blocked.push({ id:x.id, sub:x.who+(x.what?' ('+x.what+')':''), job:p?p.name:'', amt:x.amt, why:x.why, ask:x.ask, drafted:true });""",
    """out.blocked.push({ id:x.id, sub:x.who+(x.what?' ('+x.what+')':''), who:x.who, what:x.what, job:p?p.name:'', amt:x.amt, why:x.why, ask:x.ask, drafted:true });""")

# 4 · its panel
rep("""  var due = await window._gcChecksDue(d);
  var isAdmin=false;""", """  var due = await window._gcChecksDue(d), OO=window._gcOweOnce, SUM=OO.sum(due); OO.css();   /* patch OWEONCE */
  var isAdmin=false;""")
a = src.index("window._gcOpenCheckRun = async function(forDate){"); b = src.index("function markPaid(invId, shown){", a); P = src[a:b]
def pr(old, new, n=1):
    global P
    assert P.count(old) == n, ('panel', P.count(old), old[:100]); P = P.replace(old, new)
pr("max-width:920px;", "max-width:960px;")
pr("padding:16px 20px;background:#0f2440;color:#fff;", "padding:16px 20px;background:#0f766e;color:#fff;")
pr("background:#fff;color:#0f2440;border:none", "background:#fff;color:#0f766e;border:none")
pr("Checks to write — '+esc(d)+'</div>'", "Checks to write — '+esc(OO.nice(d))+'</div>'")
pr("'+(due.subs.length+due.payroll.length)+' checks · '+money(due.total)+' total</div></div>'", "'+SUM.n+' checks · '+money(SUM.total)+' total</div></div>'")
i = P.index("      + section('Subcontractor checks'"); j = P.index("      + section('Payroll checks'", i)
P = P[:i] + """      + section('Sub and supplier checks', due.subs.length+due.suppliers.length ? billTbl(due.subs.concat(due.suppliers), true) : empty('No sub or supplier checks due.'))
""" + P[j:]
pr("""'<td style="'+td+'text-align:right;font-weight:800;">'+money(r.amt)+'</td><td style="'+td+'">'+esc(r.payDate)+'</td></tr>';""", """'<td style="'+td+'text-align:right;font-weight:800;">'+money(r.amt)+'</td><td style="'+td+'">'+esc(OO.nice(r.payDate))+'</td></tr>';""")
i = P.index("      + (due.blocked.length ? section('Held back — not ready to pay'"); j = P.index("""      +'<div style="margin-top:8px;font-size:11px;color:#64748b;">Invoices in by""", i)
P = P[:i] + """      + (due.blocked.length ? section('Held back — not ready to pay', billTbl(due.blocked, false)) : '')
      + OO.oldBox(due.old, billTbl(due.old, true))
""" + P[j:]
pr("""  function section(title, inner){""", """  /* one table for the bills to pay, held back and old: a bill that is held (r.why) has no button to pay it */
  function kindOf(r){ return r.kind==='supplier'?'Supplier':r.kind==='commission'?'Commission':r.drafted?'Check':'Sub'; }
  function billTbl(rows, pay){
    return tbl(['Who','Job','PO','Amount','Pay date',''], rows.map(function(r){
      return '<tr'+(r.why?' style="background:#fffbeb;"':'')+'>'
        +'<td style="'+td+'"><b>'+esc(r.sub)+'</b><div style="font-size:11px;color:#64748b;">'+kindOf(r)+(r.invNum?(' · inv '+esc(r.invNum)):'')+'</div></td>'
        +'<td style="'+td+'">'+esc(r.job||'—')+'</td>'
        +'<td style="'+td+'font-family:monospace;">'+esc(r.po||'—')+'</td>'
        +'<td style="'+td+'text-align:right;font-weight:800;">'+money(r.amt)+window._gcPartPaid.box(r.part)+'</td>'
        +'<td style="'+td+'">'+esc(r.payDate?OO.nice(r.payDate):'—')+(r.overdue&&!r.why?' <b style="color:#dc2626;">late</b>':'')
          +(r.why?'<div style="color:#b45309;font-weight:600;">'+esc(r.why)+(r.davis?' <button data-db-stop="'+esc(r.id)+'" style="background:#fff;border:1px solid #b45309;color:#92400e;border-radius:6px;padding:3px 8px;font-size:11px;font-weight:700;cursor:pointer;font-family:inherit;">What is missing</button>':'')+'</div>':'')+'</td>'
        +'<td style="'+td+'white-space:nowrap;">'
          +(r.drafted?(r.ask?window._gcPartPaid.askBtn(r.id):'')
            :(pay&&!r.why?'<button data-paid="'+esc(r.id)+'" style="background:#16a34a;color:#fff;border:none;border-radius:6px;padding:5px 10px;font-size:11px;font-weight:700;cursor:pointer;font-family:inherit;">Check written</button>':'')
              +(isAdmin&&!r.bill?(' <button data-pd="'+esc(r.id)+'" style="background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:5px 9px;font-size:11px;cursor:pointer;font-family:inherit;">Change date</button>'):''))
        +'</td></tr>'; }).join(''));
  }
  function section(title, inner){""")
pr("""'<table style="width:100%;border-collapse:collapse;"><thead>""", """'<table class="oo-t" style="width:100%;border-collapse:collapse;"><thead>""")
pr("(due.subs.filter(function(r){ return r.id===id; })[0]||{}).amt)", "(due.subs.concat(due.suppliers,due.old).filter(function(r){ return r.id===id; })[0]||{}).amt)")
src = src[:a] + P + src[b:]
rep("""  var rows = due.subs.map(function(r){
    return '<tr><td>'+esc(r.sub)""", """  var rows = due.subs.concat(due.suppliers||[]).map(function(r){
    return '<tr><td>'+esc(r.sub)""")
rep("""'<h1 style="font-size:20px;margin:0 0 4px;">Checks to write — '+esc(due.date)+'</h1>'
    +'<div style="font-size:12px;color:#555;margin-bottom:14px;">'+(due.subs.length+due.payroll.length)+' checks · '+money(due.total)+' total</div>'""", """'<h1 style="font-size:20px;margin:0 0 4px;">Checks to write — '+esc(window._gcOweOnce.nice(due.date))+'</h1>'
    +'<div style="font-size:12px;color:#555;margin-bottom:14px;">'+window._gcOweOnce.sum(due).n+' checks · '+money(window._gcOweOnce.sum(due).total)+' total</div>'""")
# the to-do and the Payroll tab count the same
rep("""          var n=d.subs.length+d.payroll.length;
          if(n>0){""", """          var n=window._gcOweOnce.sum(d).n;
          if(n>0){""")
rep("""text:'Write '+n+' check'+(n>1?'s':'')+' today — '+money(d.total),
              sub:(d.subs.length?(d.subs.length+' sub check'+(d.subs.length>1?'s':'')):'')
                 +(d.subs.length&&d.payroll.length?' · ':'')""", """text:'Write '+n+' check'+(n>1?'s':'')+' today — '+money(window._gcOweOnce.sum(d).total),
              sub:(d.subs.length?(d.subs.length+' sub check'+(d.subs.length>1?'s':'')):'')
                 +(d.suppliers&&d.suppliers.length?((d.subs.length?' · ':'')+d.suppliers.length+' supplier check'+(d.suppliers.length>1?'s':'')):'')
                 +((d.subs.length||(d.suppliers||[]).length)&&d.payroll.length?' · ':'')""")
rep("""  var n=due.subs.length+due.payroll.length;
  return '<div style="background:#0f2440;""", """  var OS=window._gcOweOnce.sum(due), n=OS.n, sp=(due.suppliers||[]).length;   /* patch OWEONCE */
  return '<div style="background:#0f766e;""")
rep("""' due — '+money(due.total)+'</b>'""", """' due — '+money(OS.total)+'</b>'""")
rep("""      +(due.subs.length&&due.payroll.length?' · ':'')
      +(due.payroll.length?""", """      +(sp?((due.subs.length?' · ':'')+sp+' supplier check'+(sp>1?'s':'')):'')
      +((due.subs.length||sp)&&due.payroll.length?' · ':'')
      +(due.payroll.length?""")
rep("""(due && (due.subs.length||due.payroll.length) ? checksDueBar(due) : '')""", """(due && window._gcOweOnce.sum(due).n ? checksDueBar(due) : '')""")

# 5 · the waiting checks: once, with no date = due, held ones held on both lists
rep("""  var day=ymd(onDate||today());
  return queue().filter(function(c){
    if(!c) return false;""", """  var day=ymd(onDate||today()), OO=window._gcOweOnce; if(OO) OO.tidy();   /* patch OWEONCE */
  return queue().filter(function(c){
    if(!c || (OO && OO.hold(c))) return false;           // held: on "Held back", with the reason""")
rep("""    if(!pd) return false;
    return pd <= day;                                    // due by this Friday, or overdue""", """    if(!pd) return true;                                 // no date: somebody has to look at it (patch OWEONCE)
    return pd <= day;                                    // due by this Friday, or overdue""")
rep("""        out.queued=q;
        q.forEach(function(c){""", """        out.queued=q;
        if(window._gcOweOnce && Array.isArray(out.blocked)) window._gcOweOnce.heldChecks(day).forEach(function(c){ if(!out.blocked.some(function(b){ return b && b.id===c.id; })) out.blocked.push(c); });   /* patch OWEONCE */
        q.forEach(function(c){""")

# 6 · "Everyone we owe": the same answer
span("  /* 1. subs — from their invoices */", "  /* 2. wages — payroll lines not yet cut */", """  /* 1. the bills of subs and suppliers and the waiting checks: the answer of "Checks to write", with no end date (patch OWEONCE: one rule, both lists) */
  var OO=window._gcOweOnce, cd=await window._gcChecksDue(OO.far()), R=OO.rowsOf(cd); out.old=R.old; out.oldTotal=0;
  R.ready.forEach(function(r){ (r.payDate && r.payDate>day ? out.scheduled : out.due).push(r); });
  out.held=R.held;

""")
span("  /* 3. commissions and anything else already in the check queue */", "  function srt(a,b){", """  try{ OO.inRuns(out.due.concat(out.scheduled), await idb('payrollRuns')); }catch(e){}

""")
rep("""        if(row.payDate && row.payDate>day){ out.scheduled.push(row); out.schedTotal+=amt; }
        else { out.due.push(row); out.dueTotal+=amt; }
      });
    });
  }catch(e){}
""", """        (row.payDate && row.payDate>day ? out.scheduled : out.due).push(row);
      });
    });
  }catch(e){}
""")
rep("""  out.due.sort(srt); out.scheduled.sort(srt); out.held.sort(srt);
  out.dueTotal=r2(out.dueTotal); out.schedTotal=r2(out.schedTotal); out.heldTotal=r2(out.heldTotal);
  return out;""", """  out.due.sort(srt); out.scheduled.sort(srt); out.held.sort(srt); out.old.sort(srt);
  function tot(l){ return r2(l.reduce(function(t,r){ return t+n(r.amt); },0)); }
  out.dueTotal=tot(out.due); out.schedTotal=tot(out.scheduled); out.heldTotal=tot(out.held); out.oldTotal=tot(out.old);
  return out;""")
rep("""      d.due=keep(d.due); d.scheduled=keep(d.scheduled); d.held=keep(d.held);""", """      d.due=keep(d.due); d.scheduled=keep(d.scheduled); d.held=keep(d.held); d.old=keep(d.old);
      [['due','dueTotal'],['scheduled','schedTotal'],['held','heldTotal'],['old','oldTotal']].forEach(function(k){ d[k[1]]=Math.round(d[k[0]].reduce(function(t,r){ return t+(parseFloat(r.amt)||0); },0)*100)/100; });   /* patch OWEONCE: the totals count what is listed */""")
rep("""    if(row.queued){
      try{
        if(checkNo){""", """    if(row.queued){
      if(window._gcOweOnce){ window._gcOweOnce.tidy(); var _gone=window._gcOweOnce.gone(row.id); if(_gone){ row.err=_gone; return false; } }   /* patch OWEONCE: the list may be older than the check */
      try{
        if(checkNo){""")

# 7 · its screen
a = src.index("window._gcOpenPayEveryone = async function(){"); b = src.index("  var all=d.due.concat(d.scheduled);", a); P = src[a:b]
pr("  var d=await window._gcEveryoneWeOwe();", "  var d=await window._gcEveryoneWeOwe(), OO=window._gcOweOnce; OO.css();   /* patch OWEONCE */")
pr("var t=TAG[r.kind]||['#475569',r.kind];", "var t=TAG[r.label||r.kind]||['#475569',r.kind];")
pr("""(r.why?('<div style="font-size:11px;color:#b91c1c;font-weight:700">'+esc(r.why)+'</div>'):'')+window._gcPartPaid.box(r.part)""", """(r.why?('<div style="font-size:11px;color:#b91c1c;font-weight:700">'+esc(r.why)+'</div>'):'')+window._gcPartPaid.box(r.part)
          +(old&&(r.kind==='sub'||r.kind==='supplier')?('<div style="font-size:11px;color:#64748b">'+esc(OO.oldNote(r))+'</div>'):'')+OO.more(r)""")
pr("function rows(list, payable){", "function rows(list, payable, old){")
pr("esc(r.payDate||'—')+'</td>'", "esc(r.payDate?OO.nice(r.payDate):'—')+'</td>'")
pr("+(payable\n", "+(payable&&!r.why\n")
pr("background:#0f2440;color:#fff\">'", "background:#0f766e;color:#fff\">'")
pr("background:#0f2440;color:#fff;border:none", "background:#0f766e;color:#fff;border:none")
pr("""      +'</div>'
    +'</div>'
    +'<div style="max-height:74vh;overflow:auto">'""", """        +(d.old.length?(' · '+d.old.length+' old ('+money(d.oldTotal)+')'):'')
      +'</div>'
    +'</div>'
    +'<div data-oo-list style="max-height:74vh;overflow:auto">'""")
pr('<table style="width:100%;border-collapse:collapse">', '<table class="oo-t" style="width:100%;border-collapse:collapse">', 3)
pr("""rows(d.held,false)+'</tbody></table>'""", """rows(d.held,false)+'</tbody></table>'
      +OO.oldBox(d.old, '<table class="oo-t" style="width:100%;border-collapse:collapse"><tbody>'+rows(d.old,true,true)+'</tbody></table>')""")
src = src[:a] + P + src[b:]
rep("  var all=d.due.concat(d.scheduled);", "  var all=d.due.concat(d.scheduled,d.old);")

# 8 · working a commission out: one check for one job, person and part
rep("""  if(log[pid] && !opts.force && !window._gcCommRestOpen(log[pid])) return""", """  if(!log[pid] && !opts.force && window._gcOweOnce && window._gcOweOnce.has(pid)) return {ok:false, why:'commission already has its check'};   /* patch OWEONCE: worked out on another computer; the ledger is still on its way */
  if(log[pid] && !opts.force && !window._gcCommRestOpen(log[pid])) return""")
span("""  try{
    var _q=JSON.parse(localStorage.getItem('gc_check_queue')||'[]');
    if(Array.isArray(_q)){
      var _keep=""", "  var rec=null;\n", """  var _oo=window._gcOweOnce, _dr=_oo ? _oo.draft : function(f){ return window._gcDraftCheck(f); }, _dro={ turnedIn:opts.turnedIn, turnSrc:opts.turnSrc, was:[], collected:!!(col.ok && !col.provisional) };   /* patch OWEONCE: archived, not deleted (a deleted one came back from the cloud) */
  try{ if(_oo) _dro.was=_oo.clear(pid); }catch(e){}

""")
rep("if(amt>0) rec=window._gcDraftCheck({ dir:'out', emp:pm,", "if(amt>0) rec=_dr({ dir:'out', emp:pm,")
rep("""(_bring?' (handoff, running it)':'')+_hn, jobId:pid, payDate:payDate });""", """(_bring?' (handoff, running it)':'')+_hn, jobId:pid, payDate:payDate }, 1, _dro);""")
rep("rec2=window._gcDraftCheck({ dir:'out', emp:_bring.bringer,", "rec2=_dr({ dir:'out', emp:_bring.bringer,")
rep("""' — handoff, brought in'+_hn, jobId:pid, payDate:_pd2 });""", """' — handoff, brought in'+_hn, jobId:pid, payDate:_pd2 }, 2, _dro);""")
rep("""             structure:calc.structureUsed, collected:col.paid };""", """             structure:calc.structureUsed, collected:col.paid,
             costParts:{ materials:costs.materials, labor:costs.labor, subs:costs.subs, supplies:costs.supplies, other:costs.other } };   /* patch OWEONCE: + the parts, for "How this was worked out" */""")
rep("""  if(!quiet){
    console.log('%c[GC] commission sweep'""", """  if(window._gcOweOnce) window._gcOweOnce.tidy();   /* patch OWEONCE */
  if(!quiet){
    console.log('%c[GC] commission sweep'""")

# 9 · the pay date from the day it was turned in
rep("""  try{ if(window._gcNoPayFri) return window._gcNoPayFri.snap(_r, who); }catch(_np){}
  return _r;""", """  try{ if(window._gcNoPayFri) _r=window._gcNoPayFri.snap(_r, who); }catch(_np){}
  return window._gcOweOnce ? window._gcOweOnce.rule(_r, who) : _r;   /* patch OWEONCE: the 1st / 15th paydays */""")
rep("""  try{ if(window._gcNoPayFri) return who ? window._gcNoPayFri.snap(_r, who) : window._gcNoPayFri.forStaff(_r); }catch(_np){}
  return _r;""", """  try{ if(window._gcNoPayFri) _r=who ? window._gcNoPayFri.snap(_r, who) : window._gcNoPayFri.forStaff(_r); }catch(_np){}
  return window._gcOweOnce ? window._gcOweOnce.rule(_r, who) : _r;   /* patch OWEONCE */""")
rep("""return (j&&(j.pm||j.soldBy))||''; }catch(e){ return ''; } })());
      var out=await f.call(this, pid, opts);""", """return (j&&(j.pm||j.soldBy))||''; }catch(e){ return ''; } })());
      var _ti=window._gcOweOnce ? window._gcOweOnce.turnIn(pid, opts) : null;   /* patch OWEONCE: a typed day, else the PM's closeout, else the day given, else today */
      if(_ti){ opts=Object.assign({}, opts, { turnedIn:_ti.day, turnSrc:_ti.src }); var _tw=''; try{ var _tj=((window._crm&&window._crm.projects)||[]).find(function(x){ return x&&x.id===pid; }); _tw=(_tj&&(_tj.pm||_tj.soldBy))||''; }catch(e){} when=(window._gcStaffCommissionPayDate||window._gcCommissionPayDate)(_ti.day, _tw); }
      var out=await f.call(this, pid, opts);""")
rep("""            log[pid].turnedIn=when.turnedIn;
""", """            log[pid].turnedIn=when.turnedIn; if(_ti) log[pid].turnSrc=_ti.src;
""")

# 10 · what counts a commission's checks: not the archived copies
rep("""var chk=q.filter(function(x){ return x && x.jobId===p.id && /commission/i.test(String(x.type||'')); })[0]||null;""", """var chk=q.filter(function(x){ return x && !x.dupOf && x.jobId===p.id && /commission/i.test(String(x.type||'')); })[0]||null;   /* patch OWEONCE: not an archived copy */""")
rep("""var queuedAmt = chk ? q.filter(function(x){ return x && x.jobId===p.id &&""", """var queuedAmt = chk ? q.filter(function(x){ return x && !x.dupOf && x.jobId===p.id &&""")
rep("""      if(low(c.status)==='void') return;
      if(low(c.dir)!=='out') return;""", """      if(low(c.status)==='void' || c.dupOf) return;   /* patch OWEONCE */
      if(low(c.dir)!=='out') return;""")
rep("""      return c && c.jobId===pid && low(c.type)==='commission' && low(c.status)!=='void';""", """      return c && c.jobId===pid && low(c.type)==='commission' && low(c.status)!=='void' && !c.dupOf;   /* patch OWEONCE */""")

# 11 · a lead source decision: the waiting check is archived in its place (and in the word-for-word copy)
LO, LN = "    lsPut('gc_check_queue', arr(q).filter(function(c){ return old.indexOf(c) < 0; }));\n", "    lsPut('gc_check_queue', W._gcOweOnce ? W._gcOweOnce.archive(arr(q), old, 'Lead source confirmed: worked out again.') : arr(q).filter(function(c){ return old.indexOf(c) < 0; }));   /* patch OWEONCE: archived in place, or the cloud brings it back */\n"
rep(LO, LN)
tail = os.path.join(root, 'tools', 'leadsrc_tail.js')
if os.path.exists(tail):
    t = rd(tail)
    if LN not in t: assert t.count(LO) == 1; wr(tail, t.replace(LO, LN))

# 12 · the words of the terms (the stored words stay: an old page left open compares them)
rep("""+'<span style="font-weight:700;font-size:13px">'+TERMS[k]+'</span>'""", """+'<span style="font-weight:700;font-size:13px">'+(window._gcOweOnce?window._gcOweOnce.words(TERMS[k]):TERMS[k])+'</span>'   /* patch OWEONCE */""")
rep("""(lg.termsKey === k ? ' selected' : '') + '>' + TERMS[k] + '</option>';""", """(lg.termsKey === k ? ' selected' : '') + '>' + (W._gcOweOnce ? W._gcOweOnce.words(TERMS[k]) : TERMS[k]) + '</option>';""")
rep("""' + esc(t ? TERMS[t] : 'Sub rule (in by Wed → Friday)') + '""", """' + esc(t ? (W._gcOweOnce ? W._gcOweOnce.words(TERMS[t]) : TERMS[t]) : 'Sub rule (in by Wed → Friday)') + '""")
rep("""      terms:(function(){ try{ return window._gcSubTermsLabel(x)||''; }""", """      terms:(function(){ try{ return (window._gcOweOnce?window._gcOweOnce.words(window._gcSubTermsLabel(x)):window._gcSubTermsLabel(x))||''; }""")
wr(path, src); print('patched')
