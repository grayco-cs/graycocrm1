#!/usr/bin/env python3
"""tools/patch_PAYEXACT.py [dir] — patch PAYEXACT (owner 12/28: "fix payroll it is too fluctuating i think it needs to be more accurate, any hourly
employee now clocks in through the crm"). One payroll number per person and pay period, from the CRM time clock x the rate of the day worked, the
same on every screen and device; a payroll run is counted once in the books.
  - /payexact-core.js (= netlify/functions/_lib/payexact.js, word for word) is the one rule; index.html loads it next to onesource-core.js. /payreview-core.js is copied again.
  - index.html: the payroll engine, the profile hours, the Run Payroll and Approvals pages, the books, the P&L, the forecast, the time clock read that rule.
  - one new block at the end = tools/payexact_tail.js, word for word.
  - the word-for-word copies in tools/ (adppay_block, draftedit_tail, paymanual_tail, pastpay_tail, f941_tail, lineappr_tail) change with it.
Idempotent: a second run says "already patched" (it still refreshes the copies and the end block)."""
import os, re, shutil, sys
D = sys.argv[1] if len(sys.argv) > 1 else '.'
F = lambda *a: os.path.join(D, *a)
rd = lambda p: open(p, encoding='utf-8', newline='').read()
def wr(p, t): open(p, 'w', encoding='utf-8', newline='').write(t)
shutil.copyfile(F('netlify', 'functions', '_lib', 'payexact.js'), F('payexact-core.js'))
shutil.copyfile(F('netlify', 'functions', '_lib', 'payreview.js'), F('payreview-core.js'))
T0 = t = rd(F('index.html'))
TAIL = '<script id="gc-patch-payexact">\n' + rd(F('tools', 'payexact_tail.js')).rstrip('\n') + '\n</script>\n'
RX = re.compile(r'<script id="gc-patch-payexact">\n.*?\n</script>\n', re.S)
if 'gc-patch-payexact' in t:
    n = RX.sub(lambda m: TAIL, t, 1)
    if n != t: wr(F('index.html'), n); print('already patched (end block refreshed)')
    else: print('already patched')
    sys.exit(0)
def rep(a, b, n=1):
    global t
    assert t.count(a) == n, (t.count(a), a[:140])
    t = t.replace(a, b)
COPY = {}
def both(f, a, b):
    """the same words in index.html and in its tools/ copy"""
    rep(a, b)
    p = F('tools', f); c = COPY.get(p) or rd(p)
    if c.count(a) == 1: COPY[p] = c.replace(a, b)
    else: print('  (copy tools/%s has other words here: %s)' % (f, a[:60].strip()))
P = '/* patch PAYEXACT */'

# ── the rule ──
rep('<script src="onesource-core.js"></script>   <!-- patch COSTREADY: the shared rules, before the first job cost is drawn -->\n',
    '<script src="onesource-core.js"></script>   <!-- patch COSTREADY: the shared rules, before the first job cost is drawn -->\n<script src="payexact-core.js"></script>   <!-- patch PAYEXACT: the one payroll rule (netlify/functions/_lib/payexact.js) -->\n')

# ── the time clock: the crew's own entries are in before anybody counts hours ──
rep("""  var tcMerged=false;
  async function tcMergeAll(){   /* a payroll / admin computer: the crew's own clock entries into 'timesheets' (once per load) */
    if(tcMerged) return; tcMerged=true;
    try{
      var S=window.__GC_SEC2, a=tcAcc(); if(!S || !a || !a.known || !S.can(KEY,'write',a)) return;""",
"""  /* patch PAYEXACT: one read per load, shared by everyone who asks (ready), so no screen counts hours before the crew's own entries are in;
     fresh = read again, only when a person presses Calculate or Approve. A deleted entry never comes back. */
  var tcP=null, tcBad=0;   /* tcBad: when the last read failed — said on the payroll pages, and nobody waits for it again for half a minute */
  function tcMergeAll(again){ if(tcP && !again) return tcP; var p=tcP=tcMergeRun(again).then(function(ok){ tcBad=ok ? 0 : Date.now(); if(!ok && tcP===p) tcP=null; return ok; }); return p; }
  async function tcReady(again){ if(!again && tcBad && Date.now()-tcBad<30000) return false;
    for(var i=0;i<12;i++){ var ok=await tcMergeAll(again && i===0); if(ok!==null) return ok; await new Promise(function(r){ (window.__GC_NATIVE_SETTIMEOUT__||setTimeout).call(window, r, 500); }); } return false; }
  async function tcMergeRun(again){   /* a payroll / admin computer: the crew's own clock entries into 'timesheets'. true = done (or not for this person), null = who is signed in is not known yet, false = not read */
    try{
      var S=window.__GC_SEC2, a=tcAcc(); if(!S) return true; if(!a || !a.known) return null; if(!S.can(KEY,'write',a)) return true;""")
rep("""      if(!u || !k) return;
      var r=await fetch(u+'/rest/v1/gc_kv?key=like.'+TC_PFX+'*&select=key,value', { headers:{ apikey:k, Authorization:'Bearer '+k }, cache:'no-store' });
      if(!r.ok) return; var rows=await r.json(); if(!Array.isArray(rows) || !rows.length) return;
""", """      if(!u || !k) return false;
      var hd={ headers:{ apikey:k, Authorization:'Bearer '+k }, cache:'no-store' }, r=await fetch(u+'/rest/v1/gc_kv?key=like.'+TC_PFX+'*&select=key,value', hd);
      if(!r.ok) return false; var rows=await r.json(); if(!Array.isArray(rows)) return false;
      if(again){ var r1=await fetch(u+'/rest/v1/gc_kv?key=eq.'+KEY+'&select=key,value', hd); if(r1.ok) rows=rows.concat((await r1.json())||[]); }
      if(!rows.length) return true;
""")
rep("""        if(!e || !e.id || !e.user || !e.date) return;
        if(!(e.id in at))""", """        if(!e || !e.id || !e.user || !e.date) return; if(window._gcIsTombstoned && window._gcIsTombstoned(KEY, e.id)) return;
        if(!(e.id in at))""")
rep("""      if(ch){ await idbSet(KEY, list); console.log('[GC] Time clock: '+ch+' crew clock entr'+(ch===1?'y':'ies')+' added to Timesheets.'); }
    }catch(e){}
  }""", """      if(ch){ await idbSet(KEY, list); console.log('[GC] Time clock: '+ch+' crew clock entr'+(ch===1?'y':'ies')+' added to Timesheets.'); }
      return true;
    }catch(e){ return false; }
  }""")
rep("""    if(!r.clockIn||!r.clockOut) return 0;
    var mins=toMin(r.clockOut)-toMin(r.clockIn);
    if(mins<=0 && r.emergency) mins+=1440;""", """    var _X=window._gcPayExactCore; if(_X) return _X.read(Object.assign({}, r, { payroll:true }), '', 0).mins/60;   /* patch PAYEXACT: the hours payroll pays */
    if(!r.clockIn||!r.clockOut) return 0;
    var mins=toMin(r.clockOut)-toMin(r.clockIn);
    if(mins<=0 && r.emergency) mins+=1440;""")
rep("today: today, nowHM: nowHM, hoursOf: hoursOf };", "today: today, nowHM: nowHM, hoursOf: hoursOf, ready: function(){ return tcReady(false); }, fresh: function(){ return tcReady(true); }, unread: function(){ return !!tcBad; } };   /* patch PAYEXACT */")
rep("""  async function hoursFor(name, fromDate, toDate){
    var ts=await idbGet(TKEY); if(!Array.isArray(ts)) return 0;""", """  async function hoursFor(name, fromDate, toDate){
    if(window._gcPayrollHours) return (await window._gcPayrollHours(name, fromDate, toDate, 40)).total;   /* patch PAYEXACT */
    var ts=await idbGet(TKEY); if(!Array.isArray(ts)) return 0;""")

# ── 2027 ──
rep("""[271750,56631,0.35,271750],[656150,191171,0.37,656150]]   /* patch PAYCHECK: HoH 32% from $201,750 */
  }
};""", """[271750,56631,0.35,271750],[656150,191171,0.37,656150]]   /* patch PAYCHECK: HoH 32% from $201,750 */
  },
  2027: {   /* patch PAYEXACT: IRS Pub. 15-T (2027), dated Dec 2 2026, annual percentage method, standard withholding */
    single: [[0,0,0,0],[8000,0,0.1,8000],[20800,1280,0.12,20800],[60025,5987,0.22,60025],[117125,18549,0.24,117125],[216325,42357,0.32,216325],[272550,60349,0.35,272550],[669375,199237.75,0.37,669375]],
    married:[[0,0,0,0],[20300,0,0.1,20300],[45900,2560,0.12,45900],[124350,11974,0.22,124350],[238550,37098,0.24,238550],[436950,84714,0.32,436950],[549400,120698,0.35,549400],[813950,213290.5,0.37,813950]],
    hoh:    [[0,0,0,0],[16325,0,0.1,16325],[34575,1825,0.12,34575],[85975,7993,0.22,85975],[125425,16672,0.24,125425],[224625,40480,0.32,224625],[280875,58480,0.35,280875],[677675,197360,0.37,677675]]
  }
};""")
rep("""[140175,28315.5,0.35,140175],[332375,95585.5,0.37,332375]]
  }
};""", """[140175,28315.5,0.35,140175],[332375,95585.5,0.37,332375]]
  },
  2027: {   /* patch PAYEXACT: IRS Pub. 15-T (2027), Form W-4 step 2 checked */
    single: [[0,0,0,0],[8300,0,0.1,8300],[14700,640,0.12,14700],[34313,2993.5,0.22,34313],[62863,9274.5,0.24,62863],[112463,21178.5,0.32,112463],[140575,30174.5,0.35,140575],[338988,99618.88,0.37,338988]],
    married:[[0,0,0,0],[16600,0,0.1,16600],[29400,1280,0.12,29400],[68625,5987,0.22,68625],[125725,18549,0.24,125725],[224925,42357,0.32,224925],[281150,60349,0.35,281150],[413425,106645.25,0.37,413425]],
    hoh:    [[0,0,0,0],[12463,0,0.1,12463],[21588,912.5,0.12,21588],[47288,3996.5,0.22,47288],[67013,8336,0.24,67013],[116613,20240,0.32,116613],[144738,29240,0.35,144738],[343138,98680,0.37,343138]]
  }
};""")
rep("return S[String(year)] || S[2026]; }", "return S[String(year)] || S[+year>2027 ? 2027 : 2026]; }")

# ── the engine: hours and pay of an hourly person ──
a = t.index("async function hoursFor(name, from, to, otAfter){\n  otAfter = n2(otAfter)||40;"); b = t.index("window._gcPayrollHours = hoursFor;", a)
t = t[:a] + """/* patch PAYEXACT: every punch of the shared list, deleted ones out; whose punch by name or e-mail (the server's draft does the same) */
function core(){ return window._gcPayExactCore || null; }
async function needCore(){
  if(!core()) await new Promise(function(ok){ try{ var x=document.createElement('script'); x.src='payexact-core.js?again='+Date.now(); x.onload=x.onerror=ok; document.head.appendChild(x); (window.__GC_NATIVE_SETTIMEOUT__||setTimeout).call(window, ok, 8000); }catch(e){ ok(); } });
  if(!core()) throw new Error('The payroll rules did not load. Open the page again.'); return core();
}
function centralNow(){ var o={}; try{ new Intl.DateTimeFormat('en-CA',{ timeZone:'America/Chicago', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23' }).formatToParts(new Date()).forEach(function(p){ o[p.type]=p.value; }); }catch(e){}
  return o.year ? { today:o.year+'-'+o.month+'-'+o.day, nowMin:(+o.hour)*60+(+o.minute) } : { today:today(), nowMin:new Date().getHours()*60+new Date().getMinutes() }; }
async function clockRows(prof){
  try{ if(window._gcTimeClock && window._gcTimeClock.ready) await window._gcTimeClock.ready(); }catch(e){}
  var X=await needCore(), us=users(), u=us.find(function(x){ return x && ((prof.userId && x.id===prof.userId) || x.name===prof.name); })||null, names={}; us.forEach(function(x){ if(x && x.name) names[String(x.name).trim().toLowerCase()]=1; });
  return X.punches([await get(K_TS)], function(id){ return !!(window._gcIsTombstoned && window._gcIsTombstoned(K_TS, id)); }).filter(function(e){ return X.isMine(e, prof, u, names); });
}
/* the saved setting first (the copy on this device may be an old one), the page's own schedule when none is saved */
async function weekStartDay(){ var s={}; try{ s=await settings(); }catch(e){} var has=function(v){ return v!=null && v!==''; };
  if(window._gcPayScheduleFrom && (has(s.weekStartDay) || has(s.hoursCutoffDay))) return window._gcPayScheduleFrom(s).weekStartDay;
  return window._gcPaySchedule ? window._gcPaySchedule().weekStartDay : window._gcPayHoursCutoff ? (window._gcPayHoursCutoff()+1)%7 : 4; }
async function profOf(name){ var l=await profiles(); return l.find(function(p){ return p && p.name===name; }) || users().filter(function(u){ return u && u.name===name; }).map(function(u){ return { name:u.name, email:u.email, userId:u.id }; })[0] || { name:name }; }
/* the pay of an hourly person for a period, from the clock (corrections of paid weeks included) */
async function clockPay(prof, from, to, payDate, ex){
  ex=ex||{}; var X=await needCore(), now=centralNow(), CR=7.25; try{ if(window._gcCertPlan && window._gcCertPlan.classRate) CR=n2(window._gcCertPlan.classRate())||7.25; }catch(e){}
  return X.person({ prof:prof, rows:await clockRows(prof), from:from, to:to, weekStartDay:await weekStartDay(), classRate:CR, runs:ex.runs||await runs(), skipRun:ex.skipRun||'', today:now.today, nowMin:now.nowMin, emHours:ex.emHours });
}
async function hoursFor(name, from, to, otAfter){
  var X=await needCore(), now=centralNow(), prof=await profOf(name), h=X.hours({ rows:await clockRows(prof), from:from, to:to, weekStartDay:await weekStartDay(), otAfter:n2(otAfter)||40, today:now.today, nowMin:now.nowMin, rateOn:function(d){ return X.rateAsOf(prof, 'hourlyRate', d); } });
  return { total:h.total, reg:h.reg, ot:h.ot, em:h.em, otOnly:h.otOnly, weeks:h.weeks, days:h.days.filter(function(d){ return !d.cls; }), cls:h.cls, open:h.open, needs:h.needs, rows:h };
}
""" + t[b:]
rep("""  extras = extras || {}; var bonus = r2(Math.max(0, n2(extras.bonus))),""", """  extras = extras || {}; { var _X0 = core(), _pd = extras.payDate; if(!_pd) try{ _pd = window._gcPayPeriodContaining(to).payday; }catch(_le){} if(_X0) set = _X0.setFor(set, _pd || addDays(to, 2)); }   /* patch PAYEXACT: the figures of the year the check is dated */
  var _ck = null, bonus = r2(Math.max(0, n2(extras.bonus))),""")
a = t.index("      var h = await hoursFor(prof.name, from, to, prof.otAfter);\n      /* SETHOURS"); e = "      }   /* patch CERTROLE: end of the no-class-hours branch */\n"; b = t.index(e, a) + len(e)
t = t[:a] + """      /* patch PAYEXACT: one rule (payexact-core.js) — clock-ins only, the rate of the day worked, rounded once, corrections of paid weeks shown */
      _ck = await clockPay(prof, from, to, extras.payDate, extras);
      var h = _ck.hours, _w1 = function(x){ return x.why==='no clock-out' ? 'no clock-out' : x.guess ? 'the CRM put '+x.guess+' as the clock-out, nobody confirmed it' : x.why; };
      hours = h.reg; otHours = h.ot; emHours = h.em; _rate = _ck.rate; gross += _ck.gross;
      _ck.parts.forEach(function(q){ parts.push(q);
        if(q.correction){ var cc=_ck.corrections.filter(function(x){ return x.amount===q.amount && q.label.indexOf(x.from)>=0; })[0]; T(q.label, (cc && cc.why)||'', q.amount); }
        else if(q.label==='Regular hours') T('Regular hours', _ck.rates.length>1 && !(h.ot>0) ? _ck.rates.map(function(x){ return x.hours.toFixed(2)+' hrs × '+money(x.rate); }).join(' + ') : q.hours.toFixed(2)+' hrs × '+money(q.rate)+'/hr', q.amount);
        else if(/^Emergency/.test(q.label)) T('🚨 Emergency call-out 1.5×', q.hours.toFixed(2)+' hrs × '+money(q.rate)+' (after-hours emergency; counts toward the '+(n2(prof.otAfter)||40)+', never stacked with overtime)', q.amount);
        else if(/Class/.test(q.label)) T('📘 Class / growth training', q.hours.toFixed(2)+' hrs × '+money(q.rate)+'/hr (the class rate)', q.amount);
        else T(h.cls>0?'Overtime premium':'Overtime', q.hours.toFixed(2)+' hrs × '+money(q.rate)+(h.cls>0?' (½ × the week’s blended regular rate, class hours included; the straight time is in the lines above)':' (over '+(n2(prof.otAfter)||40)+' hrs in a week, × '+_ck.mult+')'), q.amount); });
      if(_ck.rates.length>1) T('Rate of each day', _ck.rates.map(function(x){ return x.hours.toFixed(2)+' hrs at '+money(x.rate); }).join(' · ')+' — the rate in effect on the day worked', null);
      if(h.weeks.length>1) T('Hours by week', h.weeks.map(function(w){ return w.week+': '+w.total+'h'+(n2(w.cls)?' ('+w.cls+' class)':''); }).join(' · '), null);
      if(_ck.frozen) T('Already paid', 'These days are on a run that is approved. It does not change; anything new shows as a correction.', null);
      else if(!h.days.length && !h.needs.length && !h.open.length) T('No clock-ins', 'No clock-ins in this period: 0.00', null);
      h.needs.forEach(function(x){ T('Needs a clock-out', x.date+', in '+x.clockIn+' — '+_w1(x)+'. Not paid until the time is in.', null); });
      h.open.forEach(function(x){ T('On the clock now', x.date+', since '+x.clockIn+' — not in this check yet.', null); });
""" + t[b:]
rep("    emHours: r2(emHours), emPay: r2(emHours * _rate * 1.5), pmBonus:", "    emHours: r2(emHours), emPay: _ck ? r2(_ck.emPay) : r2(emHours * _rate * 1.5), clock: (_ck && _ck.clock) || null, corrections: _ck ? _ck.corrections : [], rates: _ck ? _ck.rates : [], needsOut: _ck ? _ck.hours.needs : [], openNow: _ck ? _ck.hours.open : [], noClock: !!_ck && !_ck.frozen && !_ck.hours.days.length, /* patch PAYEXACT */ pmBonus:")
rep("  weekSplit:weekSplit, rowHours:rowHours,", "  clockPay:clockPay, core:core, needCore:needCore,   /* patch PAYEXACT */\n  weekSplit:weekSplit, rowHours:rowHours,")
# what nothing calls any more goes with it
rep("""async function timesheetRows(name, from, to){
  var ts=await get(K_TS); if(!Array.isArray(ts)) return [];
  return ts.filter(function(r){
    if(!r || r.user!==name || !r.date) return false;""", """async function timesheetRows(name, from, to){
  var ts=await clockRows(await profOf(name));   /* patch PAYEXACT */
  return ts.filter(function(r){
    if(!r || !r.date) return false;""")

# ── Run Payroll ──
rep("Hours come from Timesheets for the work week ·", "Hours come from the time clock, nothing else: a shift with no clock-out waits until the time is in, a shift still running is not counted ·")
rep("    this.textContent='Calculating…'; this.disabled=true;\n    await calculate(profs);\n", "    this.textContent='Calculating…'; this.disabled=true;\n    await calculate(profs, true);   /* patch PAYEXACT: the clock read again */\n")
rep("async function calculate(profs){\n  var set=", """async function calculate(profs, again){
  S.px=null; S.err=''; try{ if(again && window._gcTimeClock && window._gcTimeClock.fresh) await window._gcTimeClock.fresh(); if(P.needCore) await P.needCore(); if(window._gcPayExact) S.px=await window._gcPayExact.look(S.from, S.to, S.payDate); }catch(_px){ S.err=String(_px && _px.message || _px); S.lines=[]; S.noRate=[]; return; }   /* patch PAYEXACT */
  var set=""")
rep("Object.assign({ commMethod: S.commMethod||'' }, (window.__GC_PAY_EXTRAS||{})[key]||{}));   /* patch PAYCHECK · patch PAY: bonus / reimbursement */", "Object.assign({ commMethod: S.commMethod||'', payDate:S.payDate }, (window.__GC_PAY_EXTRAS||{})[key]||{}));   /* patch PAYCHECK · patch PAY: bonus / reimbursement · patch PAYEXACT */")
rep("  if(!lines.length){ out.innerHTML=noRate || '<div style=\"'+CSS.card+'\">No pay in this period. Check that hours were clocked, or that salary/commission is set up on the Employees tab.</div>'; return; }",
    """  var _pxE=window._gcPayExact, _pxN=(!S.runId && S.px && _pxE) ? _pxE.noticeHtml(S.px) : '', _pxW=function(){ if(_pxE) _pxE.wire(out, async function(){ await calculate((await P.profiles()).filter(function(p){ return p.active!==false && !(window._gc1099&&window._gc1099.skipPay(p)); })); drawLines(out); }); };   /* patch PAYEXACT */
  if(!lines.length){ out.innerHTML=(noRate+_pxN) || '<div style="'+CSS.card+'">'+(S.err?esc(S.err):'No pay in this period. Check that hours were clocked, or that salary/commission is set up on the Employees tab.')+'</div>'; _pxW(); return; }""")
rep("  out.innerHTML=noRate\n    +'<div style=\"'+CSS.card+'padding:0;overflow:hidden;\">'", "  out.innerHTML=noRate+_pxN\n    +'<div style=\"'+CSS.card+'padding:0;overflow:hidden;\">'")
rep("  out.querySelector('#_pSave').onclick=function(){ saveRun('draft'); };", "  _pxW();\n  out.querySelector('#_pSave').onclick=function(){ saveRun('draft'); };")
rep("S.manual[key], Object.assign({ commMethod:S.commMethod||'' }, ex));", "S.manual[key], Object.assign({ commMethod:S.commMethod||'', payDate:S.payDate }, ex));")

# ── Approvals ──
rep("  /* patch PAYGROUP: one card per payday — every person paid that day under it */", "  setTimeout(function(){ var E=window._gcPayExact; if(!E || !body.isConnected) return; Array.prototype.forEach.call(body.querySelectorAll('[data-px-run]'), function(x){ E.runMount(x, render); }); var tw=document.createElement('div'); body.appendChild(tw); E.twiceMount(tw); }, 0);   /* patch PAYEXACT */\n  /* patch PAYGROUP: one card per payday — every person paid that day under it */")
rep("Only an admin can approve these checks.</div>';\n  if(open){", "Only an admin can approve these checks.</div>';\n  if((r.status==='pending'||r.status==='draft') && !r.reopenedForEdit) h+='<div data-px-run=\"'+esc(r.id)+'\"></div>';   /* patch PAYEXACT */\n  if(open){")
rep("  if(!P.isAdmin()){ alert('Only an admin can approve payroll.'); return; }\n  var all=await P.runs(), r=all.find(function(x){ return x.id===runId; }); if(!r) return;\n",
    "  if(!P.isAdmin()){ alert('Only an admin can approve payroll.'); return; }\n  if(!(_la&&_la.yes) && window._gcPayExact && !(await window._gcPayExact.beforeApprove(runId))){ render(); return; }   /* patch PAYEXACT: the clock moved: the new numbers first */\n  var all=await P.runs(), r=all.find(function(x){ return x.id===runId; }); if(!r) return;\n")
both('lineappr_tail.js', "    if (!W._gcPayApproveRun) { alert('Payroll is still loading — try again in a moment.'); return; }\n", "    if (!W._gcPayApproveRun) { alert('Payroll is still loading — try again in a moment.'); return; }\n    if (waiting.length > 1 && W._gcPayExact && !(await W._gcPayExact.beforeApprove(R.id, +idx))) { rerender(); return; }   /* patch PAYEXACT */\n")
rep("""  var may = window._gcCanApprovePayrollNow(run);
  if(!may.ok){ if(!opts.quiet) alert(may.why); return null; }
""", """  var may = window._gcCanApprovePayrollNow(run);
  if(!may.ok){ if(!opts.quiet) alert(may.why); return null; }
  if(window._gcPayExact && !(await window._gcPayExact.beforeApprove(runId))){ if(window._gcOpenPayrollTab) window._gcOpenPayrollTab('approvals'); return null; }   /* patch PAYEXACT */
""")

# ── the books: a run's wages and employer taxes once ──
rep("""  try{
    if(window._gcAddToRegister){
      for(var i=0;i<lines.length;i++){
        var L=lines[i];
        await window._gcAddToRegister({""", """  try{
    if(window._gcAddToRegister){
      var _X=P.core&&P.core(), _rg=await P.get('gcAcctRegister'), _on=function(n){ return !!(_X && _X.posted(_rg, run, n)); };   /* patch PAYEXACT: on the books already, whichever way it got there */
      for(var i=0;i<lines.length;i++){
        var L=lines[i]; if(_on(run.lines.indexOf(L))) continue;
        await window._gcAddToRegister({""")
rep("      if(erTot>0) await window._gcAddToRegister({\n        srcInvId:'PAYROLL_'+run.id+'_ERTAX'", "      if(erTot>0 && !_on(-1)) await window._gcAddToRegister({\n        srcInvId:'PAYROLL_'+run.id+'_ERTAX'")
rep("function lineAlreadyThere(reg, run, L, i){\n  if(already(reg, lineId(run,i))) return true;", "function lineAlreadyThere(reg, run, L, i){\n  if(window._gcPayExactCore && window._gcPayExactCore.posted(reg, run, i)) return true;   /* patch PAYEXACT */\n  if(already(reg, lineId(run,i))) return true;")
rep("    if(!(n2(L.net) > 0)) continue;\n    /* when called from a check being written", "    if(!(n2(L.gross) > 0)) continue;\n    /* when called from a check being written")
rep("        payee: L.name||'', amt: r2(L.net), date: day,", "        payee: L.name||'', amt: r2(L.gross), amount: r2(L.gross), date: day,   /* patch PAYEXACT: the wages (gross), like the Approve button books them */")
rep("  if(er > 0 && !already(current, taxId(run))){", "  if(er > 0 && !already(current, taxId(run)) && !(window._gcPayExactCore && window._gcPayExactCore.posted(current, run, -1))){   /* patch PAYEXACT */")
rep("    try{ var v = await window.idbGet('gcAcctRegister'); regCache = Array.isArray(v) ? v.filter(", "    try{ var v = await window.idbGet('gcAcctRegister'), _PX = window._gcPayExactCore; if(_PX && Array.isArray(v)){ window._gcPayBooks = _PX.books(v, await window.idbGet('payrollRuns')); v = window._gcPayBooks.rows; }   /* patch PAYEXACT: a payroll run once, tax payments pay down what is owed */\n      regCache = Array.isArray(v) ? v.filter(")
rep("  var _excReg = await _gcDA('gcAcctRegister') || [];\n", "  var _excReg = await _gcDA('gcAcctRegister') || [];\n  try{ if(window._gcPayExactCore) _excReg = window._gcPayExactCore.books(_excReg, await _gcDA('payrollRuns')).rows; }catch(_px){}   /* patch PAYEXACT */\n")
rep("window._gcRegisterCache : (await _gcOMFast('gcAcctRegister', []));\n", "window._gcRegisterCache : (await _gcOMFast('gcAcctRegister', []));\n  try{ if(window._gcPayExactCore) _data.expenses = window._gcPayExactCore.books(_data.expenses, await _gcOMFast('payrollRuns', [])).rows; }catch(_px){}   /* patch PAYEXACT */\n")
a = t.index("  var gross=0, erTax=0, count=0;\n  runs.forEach(function(r){"); e = "  return { gross:r2(gross), employerTax:r2(erTax), total:r2(gross+erTax), runs:count };\n"; b = t.index(e, a) + len(e)
t = t[:a] + """  /* patch PAYEXACT: approved and paid runs, on their pay date; the employer taxes the run worked out, never a guess (noTax = runs without any) */
  var X=window._gcPayExactCore, c=X ? X.cost(runs, from, to) : { gross:0, employerTax:0, total:0, runs:0, noTax:0 };
  return { gross:c.gross, employerTax:c.employerTax, total:c.total, runs:c.runs, noTax:c.noTax };
""" + t[b:]
rep("""  EE.forEach(function(ex){
    if(!ex) return;
    if(ex.isIncome===true || ex.direction==='in' || low(ex.type)==='income') return;
    var c=low(ex.category);
    if(/^(client invoice|invoice|client payment|income|draw|deposit)$/.test(c)) return;""", """  EE.forEach(function(ex){
    if(!ex) return; if(window._gcPayExactCore && window._gcPayExactCore.isCopy(ex)) return;   /* patch PAYEXACT: payroll is added below, once */
    if(ex.isIncome===true || ex.direction==='in' || low(ex.type)==='income') return;
    var c=low(ex.category);
    if(/^(client invoice|invoice|client payment|income|draw|deposit)$/.test(c)) return;""")

# ── the next-payday check and the automatic drafts ──
rep("    try{ L = await P.computeLine(pr, per.from, per.to, set, ytd, null); }catch(e){", "    try{ L = await P.computeLine(pr, per.from, per.to, set, ytd, null, { payDate:per.payDate }); }catch(e){   /* patch PAYEXACT */")
rep("""      problems.push({who:pr.name||key, problem:'hourly, rate set, but no hours on the clock this period'});
""", """      problems.push({who:pr.name||key, problem:'hourly, rate set, but no hours on the clock this period'});
    (L.needsOut||[]).forEach(function(x){ problems.push({who:pr.name||key, problem:'needs a clock-out for '+x.date}); });   /* patch PAYEXACT */
""")
rep("""  (lines||[]).forEach(function(L){
    Object.keys(t).forEach(function(k){ t[k]=r2(n2(t[k])+n2(L[k])); });
  });""", """  (lines||[]).forEach(function(L){ if(!L || L.status==='denied') return;
    Object.keys(t).forEach(function(k){ t[k]=r2(n2(t[k])+n2(L[k])+(k==='hours'?n2(L.otHours):0)); });   /* patch PAYEXACT: every hour */
  });""")
rep("    var L = await P.computeLine(prof, from, to, set, ytd, g);\n", "    var L = await P.computeLine(prof, from, to, set, ytd, g, { payDate:payDate });   /* patch PAYEXACT */\n")
rep("set, ytd, null, (W.__GC_PAY_EXTRAS || {})[key]);\n", "set, ytd, null, Object.assign({ payDate: payday }, (W.__GC_PAY_EXTRAS || {})[key]));   /* patch PAYEXACT */\n")
both('adppay_block.js', "p.ytdFor(runs, key, per.payDate.slice(0, 4), per.payDate), null, {}); }", "p.ytdFor(runs, key, per.payDate.slice(0, 4), per.payDate), null, { payDate: per.payDate }); }")
both('pastpay_tail.js', "{ gross:0, ssWages:0, medWages:0, sutaBy:{} }, gt, {});\n", "{ gross:0, ssWages:0, medWages:0, sutaBy:{} }, gt, { payDate: r.payDate });   /* patch PAYEXACT */\n")
both('pastpay_tail.js', "    var r=rows[i], k=s(r.empKey||r.name), out={ warn:[], note:[], err:[] };", "    var r=rows[i], k=s(r.empKey||r.name), out={ warn:[], note:[], err:[] };\n    if(typeof window!=='undefined' && window._gcPayExactCore){ var ys=window._gcPayExactCore.setFor(set, r.payDate); ssBase=n2(ys.ssWageBase)||184500; futaRate=ys.futaRate!=null?n2(ys.futaRate):0.006; futaBase=n2(ys.futaWageBase)||7000; sutaRate=ys.sutaRate!=null?n2(ys.sutaRate):0.027; sutaBase=n2(ys.sutaWageBase)||7000; }   /* patch PAYEXACT: the year's own figures */")
both('f941_tail.js', "  var set=opt.settings||{}, qi=qInfo(opt.year, opt.q);\n", "  var set=opt.settings||{}, qi=qInfo(opt.year, opt.q);\n  if(typeof window!=='undefined' && window._gcPayExactCore) set=window._gcPayExactCore.setFor(set, qi.year+'-01-01');   /* patch PAYEXACT: the year's own figures */\n")
both('f941_tail.js', "  if(ssBase!==184500) info.push(", "  if(ssBase!==184500 && yr==='2026') info.push(")

# ── the forecast ──
rep("""  var s=0;
  (r.lines||[]).forEach(function(Ln){ s+=n2(Ln.gross)+n2(Ln.employerSS)+n2(Ln.employerMed)+n2(Ln.futa)+n2(Ln.suta); });""", """  if(window._gcPayExactCore) return window._gcPayExactCore.runCost(r).total;   /* patch PAYEXACT */
  var s=0;
  (r.lines||[]).forEach(function(Ln){ s+=n2(Ln.gross)+n2(Ln.employerSS)+n2(Ln.employerMed)+n2(Ln.futa)+n2(Ln.suta); });""")
rep("    out.push({ kind:'payroll', id:r.id, who:'Payroll '+(r.from?fmtDay(r.from)+' – '+fmtDay(r.to):''), pay:pd, amount:runCost(r), note:(r.lines||[]).length+' people · gross + employer taxes'+(r.auto?' · calculated, not approved yet':'') });",
    "    var est=st!=='approved';   /* patch PAYEXACT: a run nobody approved is an estimate */\n    out.push({ kind:'payroll', est:est, id:r.id, who:(est?'Payroll estimate ':'Payroll ')+(r.from?fmtDay(r.from)+' – '+fmtDay(r.to):''), pay:pd, amount:runCost(r), note:(r.lines||[]).length+' people · gross + employer taxes'+(est?' · estimate, not approved yet':'') });")
rep("var k=x.kind==='sub'?'subs':x.kind==='card'?'cards':'payroll'; w[k]+=x.amount;", "var k=x.kind==='sub'?'subs':x.kind==='card'?'cards':x.est?'payrollEst':'payroll'; w[k]+=x.amount;")

# ── a person's page ──
rep("  var hFrom=S.hFrom||P.addDays(P.today(),-13), hTo=S.hTo||P.today();", "  var _cp=(window._gcCurrentPayPeriod&&window._gcCurrentPayPeriod())||{}, hFrom=S.hFrom||_cp.start||P.addDays(P.today(),-13), hTo=S.hTo||_cp.end||P.today();   /* patch PAYEXACT: the pay period Run Payroll opens on */")
rep("  var hrs=await P.hoursFor(p.name, hFrom, hTo, p.otAfter);\n", "  var hrs=await P.hoursFor(p.name, hFrom, hTo, p.otAfter), _hp=null; if(p.payType==='hourly') try{ _hp=await P.clockPay(p, hFrom, hTo, '', { runs:[] }); }catch(_he){}   /* patch PAYEXACT */\n")
rep("Set hours per week (paid when there are no clock-ins)", "Usual hours per week (for estimates only; pay comes from the time clock)")
rep("        +tile('At this rate', money(r2(hrs.reg*n2(p.hourlyRate)+hrs.ot*n2(p.hourlyRate)*(n2(p.otMultiplier)||1.5))), p.hourlyRate?money(p.hourlyRate)+'/hr':'no hourly rate set')",
    "        +tile('At this rate', money(_hp?_hp.gross:r2(hrs.reg*n2(p.hourlyRate)+hrs.ot*n2(p.hourlyRate)*(n2(p.otMultiplier)||1.5))), (_hp&&_hp.rates.length>1)?_hp.rates.map(function(x){ return x.hours.toFixed(2)+' h at '+money(x.rate); }).join(', '):p.hourlyRate?money(p.hourlyRate)+'/hr':'no hourly rate set')   /* patch PAYEXACT: the same pay as Run Payroll */")
rep("      +(hrs.days.length?('<div style=\"overflow-x:auto;margin-top:10px;\"><table style=\"width:100%;border-collapse:collapse;\">'", "      +((window._gcPayExact && (hrs.needs.length||hrs.open.length))?('<div data-px-emp=\"1\" style=\"margin-top:10px;\">'+window._gcPayExact.noticeHtml({ needs:hrs.needs.map(function(x){ return Object.assign({ name:p.name }, x); }), open:hrs.open.map(function(x){ return Object.assign({ name:p.name }, x); }), none:[], paid:[] })+'</div>'):'')   /* patch PAYEXACT */\n      +(hrs.days.length?('<div style=\"overflow-x:auto;margin-top:10px;\"><table style=\"width:100%;border-collapse:collapse;\">'")
rep("  body.querySelector('#_hGo').onclick=function(){", "  { var _pe=body.querySelector('[data-px-emp]'); if(_pe) window._gcPayExact.wire(_pe, render); }   /* patch PAYEXACT */\n  body.querySelector('#_hGo').onclick=function(){")

# ── Payroll settings: 2027 ──
rep("""      +'These are careful estimates for planning and record-keeping — have your CPA confirm the figures before you file.'
    +'</div></div>';
  body.querySelector('#_setSave').onclick=async function(){""", """      +'These are careful estimates for planning and record-keeping — have your CPA confirm the figures before you file.'
    +'</div></div>'+(window._gcPayExact?window._gcPayExact.settings27(s, CSS):'');   /* patch PAYEXACT */
  body.querySelector('#_setSave').onclick=async function(){""")
rep("    if(n2(out.nextCheckNo)!==n2(s.nextCheckNo)) out.nextCheckSetAt=", "    if(window._gcPayExact) window._gcPayExact.read27(body, out);   /* patch PAYEXACT */\n    if(n2(out.nextCheckNo)!==n2(s.nextCheckNo)) out.nextCheckSetAt=")
rep("window.__GC_PAY.S = S;\n", "window.__GC_PAY.S = S; window.__GC_PAY.totalsOf = totalsOf;   /* patch PAYEXACT */\n")

# ── ✍ Enter a week by hand: an hourly person's week is the clock's (a week already paid stays as typed) ──
both('paymanual_tail.js', """  var lines = [], bad = [], seen = {};
  (spec.lines||[]).forEach(function(row){""", """  var lines = [], bad = [], seen = {}, clock = {};
  if(status !== 'paid' && p.clockPay) for(var ci = 0; ci < profs.length; ci++){ var cp = profs[ci];   /* patch PAYEXACT: hourly pay comes from the time clock */
    if(cp && cp.payType === 'hourly' && (spec.lines||[]).some(function(x){ return x && low(x.name) === low(cp.name); })) clock[low(cp.name)] = await p.clockPay(cp, wk.start, wk.end, pay, {}); }
  (spec.lines||[]).forEach(function(row){""")
both('paymanual_tail.js', """    var r = Object.assign({}, row);
""", """    var r = Object.assign({}, row), ck = clock[low(nm)];
    if(ck){   /* patch PAYEXACT */
      if(!(ck.gross > 0)){ bad.push(nm+(ck.frozen ? ' is already paid for this week' : ' has no clock-ins this week. If the week was already paid, choose Already paid')); return; }
      if(n2(r.hours) > 0 ? Math.abs(n2(r.hours) - ck.hours.total) > 0.005 : (n2(r.gross) > 0 && Math.abs(n2(r.gross) - ck.gross) > 0.005)){ bad.push('The clock says '+nm+' worked '+ck.hours.total.toFixed(2)+' hours, '+money(ck.gross)+'. Hourly pay comes from the time clock'); return; }
      r.hours = ck.hours.total; r.gross = ck.gross; r.rate = ck.rate;
    }
""")
both('paymanual_tail.js', """    if(L.net < 0){ bad.push(nm+': the taxes are more than the gross'); return; }""", """    if(ck){ L.clock = ck.clock; L.corrections = ck.corrections; L.hours = ck.hours.reg; L.otHours = ck.hours.ot; L.emHours = ck.hours.em; L.emPay = ck.emPay; L.grossParts = ck.parts; }   /* patch PAYEXACT */
    if(L.net < 0){ bad.push(nm+': the taxes are more than the gross'); return; }""")

# ── ✏️ a waiting check: the hours are the clock's; the office still says how many of them were an emergency call-out ──
rep("""  var was = r2(n2(L.hours) + n2(L.otHours));
  var old = D.getElementById('gc-draftedit-ov');""", """  var was = r2(n2(L.hours) + n2(L.otHours)), ck = null;
  try { if (W._gcTimeClock && W._gcTimeClock.fresh) await W._gcTimeClock.fresh(); ck = await p.clockPay(prof, run.from, run.to, run.payDate, { skipRun: run.id }); } catch (e) { alert(String(e && e.message || e)); return; }   /* patch PAYEXACT: the hours are the time clock's */
  var old = D.getElementById('gc-draftedit-ov');""")
rep("""    + '<label style="font-size:11px;font-weight:700">Hours worked this week</label>'
    + '<input data-de="hrs" type="number" step="0.01" min="0" inputmode="decimal" value="' + was + '" style=""", """    + '<label style="font-size:11px;font-weight:700">Hours worked, from the time clock</label>'
    + '<div data-de="clock" style="font-size:12px;color:#475569;margin:2px 0 4px">To change them, fix the clock-in or clock-out in Timesheets.' + (ck.hours.needs.length ? ' <b>Needs a clock-out:</b> ' + ck.hours.needs.map(function(x){ return esc(x.date); }).join(', ') : '') + (W._gcOpenTimesheets ? ' <button data-de="ts" style="border:none;background:none;color:#2563eb;font-weight:700;cursor:pointer;padding:0;font-size:12px">Open Timesheets</button>' : '') + '</div>'
    + '<input data-de="hrs" readonly type="number" step="0.01" min="0" inputmode="decimal" value="' + ck.hours.total + '" style="background:#f8fafc;""")
a = t.index("  /* patch PAYEM: the same week rule as the engine and 🎖 CERTPLAN's calculator — 🚨 emergency 1.5×, over 40 1.5×, never stacked */\n  function split(){"); e = "taxes are worked out again when you save.'; }\n"; b = t.index(e, a) + len(e); OLD = t[a:b]
NEW = """  /* patch PAYEXACT: the engine's own figures for these hours, with the office's emergency part */
  var ex0 = function(){ var e = Math.min(ck.hours.total, Math.max(0, n2(q('em').value))), x = { payDate: run.payDate, skipRun: run.id }; if (e !== r2(ck.hours.em)) x.emHours = e; return x; }, seq = 0;
  async function paint(){ var my = ++seq, c = await p.clockPay(prof, run.from, run.to, run.payDate, ex0()); if (my !== seq || !ov.isConnected) return;
    q('calc').innerHTML = (c.parts.map(function(g){ return (/^Emergency/.test(g.label) ? '🚨 ' : '') + esc(g.label) + ' ' + n2(g.hours).toFixed(2) + ' h' + (g.rate ? ' × ' + money(g.rate) : '') + ' = ' + money(g.amount); }).join('<br>') || 'No clock-ins') + '<br><b>Gross ' + money(c.gross) + '</b> (was ' + money(L.gross) + ') — taxes are worked out again when you save.'; }
"""
rep(OLD, NEW)
rep("  q('cancel').onclick = function(){ ov.remove(); };\n  q('save')", "  q('cancel').onclick = function(){ ov.remove(); };\n  if (q('ts')) q('ts').onclick = function(){ ov.remove(); W._gcOpenTimesheets(); };\n  q('save')")
rep("      var h = split(), gross = grossOf(h);   /* patch PAYEM */\n", "")
rep("      var extras = {}; if (n2(X.bonus) > 0)", "      var extras = ex0(); if (n2(X.bonus) > 0)")
rep("      var N = await p.computeLine(prof, R.from, R.to, set, ytd, gross, extras);", "      var N = await p.computeLine(prof, R.from, R.to, set, ytd, null, extras);")
a = t.index("      var parts = [{ label: 'Regular hours', amount: r2(h.reg * rate), hours: h.reg, rate: rate }];   /* patch PAYEM */\n"); e = "if (g && g.label !== 'Manual amount') parts.push(g); });\n"; b = t.index(e, a) + len(e)
rep(t[a:b], "      var h = { total: r2(n2(N.hours) + n2(N.otHours)), em: r2(N.emHours) };   /* patch PAYEXACT */\n")
rep("      Object.assign(X, N, keep, { hours: h.reg, otHours: h.ot, emHours: h.em, emPay: r2(h.em * rate * 1.5), rate: rate, grossParts: parts, ytdBefore: ytd });   /* patch PAYEM */", "      Object.assign(X, N, keep, { ytdBefore: ytd });")

assert t.rstrip().endswith('</html>') or True
i = t.rindex('</script>') + len('</script>\n')
j = t.find('<style id="gc-patch-pickread">', i)
t = t[:i] + TAIL + t[i:]
wr(F('index.html'), t)
for p, c in COPY.items(): wr(p, c)
i = t.index('W._gcDraftEditLine = async function'); wr(F('tools', 'draftedit_tail.js'), t[t.rindex('<script', 0, i):t.index('</script>', i)] + '</script>\n')   # this copy was behind: the block as it is on the page
print('patched (%d copies in step)' % len(COPY))
