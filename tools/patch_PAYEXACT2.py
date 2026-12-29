#!/usr/bin/env python3
"""tools/patch_PAYEXACT2.py [dir] — patch PAYEXACT, second part (run after tools/patch_PAYEXACT.py). In index.html:
  - the time clock: which copy of an entry counts is the rule of payexact-core.js (newer), the same as on the server; a read of the time clock is
    only complete when the office list was read too;
  - the register, the job costs and the P&L: payroll money typed by hand or read from the bank a second time is left out (withoutPay);
    the register is read again soon when the payroll runs were not on the page yet;
  - the 8-week forecast: the estimate for a payday stays the same until the pay period is over, then the calculated run takes its place;
    the office's pay is only filled in when none was typed;
  - a payroll run that changed is stamped when it is saved, so the other computers take it;
  - Payroll → a person's pay: what "Pay change takes effect" means; the hours window of a waiting check: its box and its message.
Idempotent: a second run says "already patched"."""
import os, sys
D = sys.argv[1] if len(sys.argv) > 1 else '.'
F = lambda *a: os.path.join(D, *a)
rd = lambda p: open(p, encoding='utf-8', newline='').read()
def wr(p, t): open(p, 'w', encoding='utf-8', newline='').write(t)
t = rd(F('index.html'))
if 'patch PAYEXACT2' in t: print('already patched'); sys.exit(0)
def rep(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:140]); t = t.replace(a, b)

# ── the time clock ──
rep("else if(String(r.updatedAt||r.clockOut||'')>String(o.updatedAt||o.clockOut||'')) by[k]=r; });", "else by[k]=tcNewer(r, o); });")
rep("  function tcUnion(a, b){ var by={}, out=[];", "  function tcNewer(r, o){ var X=window._gcPayExactCore; return X && X.newer ? X.newer(r, o) : String(r.updatedAt||r.clockOut||'')>String(o.updatedAt||o.clockOut||'') ? r : o; }   /* patch PAYEXACT2: the payroll rule says which copy counts (the office's own first) */\n  function tcUnion(a, b){ var by={}, out=[];")
rep("if(r1.ok) rows=rows.concat((await r1.json())||[]); }", "if(!r1.ok) return false; rows=rows.concat((await r1.json())||[]); }   /* patch PAYEXACT2: the office list was not read = not read */")
rep("else if(String(e.updatedAt||'') > String((list[at[e.id]]||{}).updatedAt||'')){ list[at[e.id]]=e; ch++; }", "else { var o=list[at[e.id]]||{}, w=tcNewer(e, o); if(w!==o){ list[at[e.id]]=w; ch++; } }")

# ── the books ──
rep("window._gcPayBooks = _PX.books(v, await window.idbGet('payrollRuns')); v = window._gcPayBooks.rows; }", "var _pr = await window.idbGet('payrollRuns'); payRuns = Array.isArray(_pr) ? _pr : []; window._gcPayBooks = _PX.books(v, payRuns); v = window._gcPayBooks.rows;\n        if(window._gcPayBooks.partial && !payRuns.length && payTries++ < 20) setTimeout(refreshRegister, 1500); }   /* patch PAYEXACT2: the runs were not on this page yet */")
rep("  async function refreshRegister(){\n", "  var payRuns = [], payTries = 0;   /* patch PAYEXACT2 */\n  function noPay(l){ var X = window._gcPayExactCore; return X && X.withoutPay && payRuns.length ? X.withoutPay(l, payRuns, true) : l; }   /* patch PAYEXACT2: a run's own money typed or read from the bank again */\n  async function refreshRegister(){\n")
rep("    var live = (window._crm && window._crm.expenses) || [];\n    return live.concat(regCache);", "    var live = noPay((window._crm && window._crm.expenses) || []);\n    return live.concat(regCache);")
rep("    var r = K.rows({ expenses: c.expenses, register: regCache,", "    var r = K.rows({ expenses: noPay(c.expenses), register: regCache,")
rep("  // expenses\n  var unmapped=[];\n  EE.forEach(function(ex){\n    if(!ex) return; if(window._gcPayExactCore && window._gcPayExactCore.isCopy(ex)) return;   /* patch PAYEXACT: payroll is added below, once */\n",
    "  // expenses\n  var unmapped=[];\n  var _PX2=window._gcPayExactCore; if(_PX2 && _PX2.withoutPay) EE=_PX2.withoutPay(EE, await get('payrollRuns'));   /* patch PAYEXACT · PAYEXACT2: payroll is added below, once */\n  EE.forEach(function(ex){\n    if(!ex) return;\n")
rep("runs:c.runs, noTax:c.noTax };", "runs:c.runs, noTax:c.noTax, estTax:c.estTax||0 };")
rep("the employer taxes the run worked out, never a guess (noTax = runs without any) */", "the employer taxes the run worked out; a run that came without them counts 7.65% for Social Security and Medicare (noTax = how many, estTax = how much) */")

# ── a run of the whole company says so: hours that come in later for somebody without a check on it are on the next one ──
rep("  run.from=S.from; run.to=S.to; run.payDate=S.payDate; run.lines=S.lines; run.totals=t;\n", "  run.from=S.from; run.to=S.to; run.payDate=S.payDate; run.lines=S.lines; run.totals=t; run.clockRule=1;   /* patch PAYEXACT2 */\n")

# ── the forecast, and a pay that was typed ──
rep("    if(allPaid) return;\n    var est=st!=='approved';   /* patch PAYEXACT",
    "    if(allPaid) return;\n    if(r.auto===true && st==='draft' && day(r.to)>=t) return;   /* patch PAYEXACT2: the pay period still runs: the usual estimate stays until its hours are all in */\n    var est=st!=='approved';   /* patch PAYEXACT")
rep("(p.payType!=='hourly' || Number(p.hourlyRate)!==20)){",
    '!(n2(p.hourlyRate)>0) && !(n2(p.annualSalary)>0) && !(n2(p.dayRate)>0)){   /* patch PAYEXACT2: only when no pay was typed; a pay somebody typed stays */')

# ── a saved run ──
rep('async function saveRuns(l){ await put(K_RUNS, l); }\n',
    "/* patch PAYEXACT2: a run that changed is stamped, so every other computer takes it; an approved, paid or voided run never falls back to a waiting copy unless it was reopened */\nasync function saveRuns(l){\n  try{ var was=await get(K_RUNS), by={}, now=new Date().toISOString(), done=function(r){ return /^(approved|paid|void|voided)$/.test(String(r.status||'')); }, bare=function(r){ return JSON.stringify(Object.assign({}, r, { updatedAt:0 })); };\n    if(Array.isArray(l)){ (Array.isArray(was)?was:[]).forEach(function(r){ if(r && r.id!=null) by[r.id]=r; });\n      l.forEach(function(r, i){ if(!r || r.id==null) return; var o=by[r.id]; if(!o){ if(!r.updatedAt) r.updatedAt=now; return; }\n        if(done(o) && /^(draft|pending)?$/.test(String(r.status||'')) && String(r.reopenedForEdit||'')<=String(o.reopenedForEdit||'')){ l[i]=o; return; }\n        var a=String(o.updatedAt||''); if(bare(r)===bare(o) || String(r.updatedAt||'')>a) return;\n        r.updatedAt = now>a ? now : new Date(Date.parse(a)+1).toISOString(); }); }\n  }catch(e){}\n  await put(K_RUNS, l); }\n")

# ── words ──
rep('title="Leave blank to change the pay now. With a date, pay periods that end before it keep the old pay and tax type."', 'title="Leave blank: every day not paid yet gets the new pay. With a date, the days before it keep the old pay. Weeks already paid stay as they were paid."')

# ── the hours window of a waiting check (tools/draftedit_tail.js, word for word) ──
A = 'style="background:#f8fafc;"width:100%;'; B = 'style="background:#f8fafc;width:100%;'
A2 = "catch (e) { alert(String(e && e.message || e)); return; }   /* patch PAYEXACT: the hours are the time clock's */"
B2 = "catch (e) { if (W._gcStageNote) W._gcStageNote.alert('The time clock could not be read just now. Try again in a minute.'); return; }   /* patch PAYEXACT: the hours are the time clock's */"
rep(A, B); rep(A2, B2)
p = F('tools', 'draftedit_tail.js'); c = rd(p)
for a, b in ((A, B), (A2, B2)):
    assert c.count(a) == 1, a[:80]; c = c.replace(a, b)
wr(F('index.html'), t); wr(p, c); print('patched')
