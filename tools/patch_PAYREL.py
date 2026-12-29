#!/usr/bin/env python3
"""patch PAYREL (owner 12/28): the paydays are the 1st and the 15th (paydays-core.js). The page half.
   1. The page copies of payplan.js, payfull_tail.js, payexact_tail.js, adppay_block.js, oweonce_block.js, paymanual_tail.js, pmpaycheck_tail.js and
      nopayfriday_block.js are made equal to their files again.
   2. Run Payroll, Settings, the approval gates and every "every 2 weeks / payroll Friday" sentence ask or say the payday rule.
   Idempotent: a second run prints "already patched"."""
import os, re, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); os.chdir(R)
def rd(p): return open(p, encoding='utf-8', newline='').read()
def wr(p, t): open(p, 'w', encoding='utf-8', newline='').write(t)

# ── the words (the page, the block files and the server files say the same) ──
S1 = 'In by the Wednesday before a payday and approved by your project manager by 2 PM the next day, Thursday: paid that payday. Paydays are the 1st and the 15th; when a payday is a Thursday, both by 2 PM that Wednesday. Otherwise: the next payday'
S2 = 'by the Wednesday before a payday and approved by your project manager by 2 PM the next day, Thursday, are paid that payday; otherwise the next payday (paydays are the 1st and the 15th, or the business day before; when a payday is a Thursday, both by 2 PM that Wednesday)'
WORDS = [
  (r"([Ii])n by Wednesday of a payroll week and approved by your project manager by Thursday: paid that Friday\. Otherwise: the next payroll Friday", lambda m: ('I' if m.group(1) == 'I' else 'i') + S1[1:]),
  (r"by Wednesday of a payroll week and approved by your project manager by Thursday are paid that Friday; otherwise the next payroll Friday \(payroll Fridays are every 2 weeks(; Pay ASAP when GrayCo marks it)?\)", lambda m: S2[:-1] + (m.group(1) or '') + ')'),
  (r"by Wednesday of a payroll week and approved by your project manager by Thursday are paid that Friday\. Otherwise: the next payroll Friday\.( Payroll Fridays are every 2 weeks\.)?", lambda m: 'by the Wednesday before a payday and approved by your project manager by 2 PM the next day, Thursday, are paid that payday. Otherwise: the next payday. Paydays are the 1st and the 15th; when a payday is a Thursday, both by 2 PM that Wednesday.'),
  # the agreement texts
  (r"(<b>4\.3 When GrayCo pays\.</b> )GrayCo pays approved sub invoices on its payroll Fridays\. An invoice received by GrayCo on or before (<b>)?Wednesday \(11:59 p\.m\. Central\)(</b>)? of a payroll week is paid that Friday when the GrayCo project manager for the job approved it by Thursday \(11:59 p\.m\. Central\) of that week; an invoice received or approved later is paid on the next payroll Friday\. Payroll Fridays are every 2 weeks; when a payroll Friday is a bank holiday, payment is made the business day before and the approval is due the business day before that\.",
   lambda m: m.group(1) + 'GrayCo pays approved sub invoices on its paydays: the 1st and the 15th of the month, or the business day before when that is a weekend day or a bank holiday. An invoice received by GrayCo on or before the <b>Wednesday (11:59 p.m. Central)</b> before a payday is paid on that payday when the GrayCo project manager for the job approved it by 2:00 p.m. Central the next day (Thursday); when the payday is a Thursday, both are due by 2:00 p.m. Central that Wednesday. An invoice received or approved later is paid on the next payday.'),
  (r"An invoice GrayCo receives by (<b>)?Wednesday \(11:59 p\.m\. Central\)(</b>)? of a payroll week is paid that Friday when the GrayCo project manager for the job approved it by Thursday \(11:59 p\.m\. Central\) of that week; an invoice received or approved later is paid on the next payroll Friday\. Payroll Fridays are every 2 weeks; when a payroll Friday is a bank holiday, payment is made the business day before and the approval is due the business day before that\.",
   lambda m: "Paydays are the 1st and the 15th of the month, or the business day before when that is a weekend day or a bank holiday. An invoice GrayCo receives by the " + (m.group(1) or '') + 'Wednesday (11:59 p.m. Central)' + (m.group(2) or '') + ' before a payday is paid on that payday when the GrayCo project manager for the job approved it by 2:00 p.m. Central the next day (Thursday); when the payday is a Thursday, both are due by 2:00 p.m. Central that Wednesday. An invoice received or approved later is paid on the next payday.'),
  (r"In by Wednesday 11:59 p\.m\. Central of a payroll week and approved by the GrayCo project manager by Thursday → paid that Friday\. Otherwise → the next payroll Friday\.", lambda m: 'In by Wednesday 11:59 p.m. Central before a payday (the 1st and the 15th) and approved by the GrayCo project manager by 2 p.m. the next day, Thursday → paid that payday. When a payday is a Thursday, both by 2 p.m. that Wednesday. Otherwise → the next payday.'),
  (r"in by Wednesday of a payroll week and approved by the project manager by Thursday → paid that Friday, otherwise the next payroll Friday", lambda m: 'in by the Wednesday before a payday and approved by the project manager by 2 PM the next day, Thursday → paid that payday, otherwise the next one (paydays are the 1st and the 15th)'),
  (r"in by Wednesday of a payroll week, paid that Friday once approved", lambda m: 'in by the Wednesday before a payday, paid that payday (the 1st or the 15th) once approved'),
  (r"in by Wednesday and approved by Thursday of a payroll week: paid that Friday", lambda m: 'in by Wednesday and approved by Thursday 2 PM before a payday, the 1st or the 15th'),
  (r"Payment follows the GrayCo payroll Fridays", lambda m: 'Payment follows the GrayCo paydays'),
  (r"Approve by Thursday of a payroll week to pay that Friday", lambda m: 'Approve by 2 PM on the day payroll goes to ADP (Thursday, or Wednesday for a Thursday payday)'),
  (r"Approves the sub invoice for payroll Friday", lambda m: 'Approves the sub invoice for the next payday'),
  (r"LATE — in after Wednesday of a payroll week, it goes with the next payroll Friday", lambda m: 'LATE — in after the Wednesday before the payday, it goes with the next payday'),
  (r'" of a payroll week and approved by Thursday are paid that Friday — "', lambda m: '" before a payday and approved by Thursday 2 PM are paid that payday — "'),
  (r"missed the Wednesday cut-off — paid the next payroll Friday", lambda m: 'missed the Wednesday cut-off — paid the next payday'),
  (r"Paid on payroll Fridays · PO# require", lambda m: 'Paid on the 1st and the 15th · PO# require'),
  (r"Sub invoices in by Wednesday, approved by Thursday, paid on payroll Friday", lambda m: 'Sub invoices in by Wednesday, approved by Thursday 2 PM, paid on the payday (1st and 15th)'),
  (r"in by Wednesday, paid on payroll Friday", lambda m: 'in by Wednesday, paid on the payday'),
  (r'fontWeight:700\},children:"Payroll Friday"\}', lambda m: 'fontWeight:700},children:"The 1st and the 15th"}'),
  (r"on the payroll Friday rule", lambda m: 'on the payday rule'),
  (r"'payroll Friday rule'", lambda m: "'payday rule'"),
  (r"hasta el miércoles de una semana de nómina y aprobadas por su gerente de proyecto a más tardar el jueves se pagan ese viernes\. Las demás, el siguiente viernes de nómina\.( Los viernes de nómina son cada 2 semanas\.)?", lambda m: 'hasta el miércoles antes de un día de pago y aprobadas por su gerente de proyecto a más tardar a las 2 PM del día siguiente, jueves, se pagan ese día de pago. Las demás, el siguiente día de pago. Los días de pago son el 1 y el 15; si el día de pago cae en jueves, ambas cosas a más tardar a las 2 PM de ese miércoles.'),
  (r"Sub pay rule: payroll Fridays", lambda m: 'Sub pay rule: the paydays'),
]
def words(t):
    for a, b in WORDS: t = re.sub(a, b, t)
    return t

FILES = ['tools/adppay_block.js', 'tools/payfull_tail.js', 'netlify/functions/_lib/appr-order.js', 'netlify/functions/_lib/apprinbox.js', 'portal-app.js', 'subreview.js', 'bid.html']
changed = []
for f in FILES:
    if os.path.exists(f):
        t = rd(f); n = words(t)
        if f == 'tools/adppay_block.js': n = n.replace('__S1__.', S1 + '.')
        if n != t: wr(f, n); changed.append(f)

I = rd('index.html'); I0 = I
def one(a, b, n=1):
    """replace a by b; nothing when b is in already"""
    global I
    if I.count(b): return
    c = I.count(a)
    if c != n: sys.exit('patch PAYREL: %d of %d for %r' % (c, n, a[:140]))
    I = I.replace(a, b)

# ── 1. the page copies ──
def refresh(f, head=200, tail=60):
    global I
    b = rd(f).strip('\n')
    if I.count(b) == 1: return
    a = b[:head]
    if I.count(a) != 1: sys.exit('patch PAYREL: the copy of %s is not found (%d)' % (f, I.count(a)))
    i = I.index(a); n = b.count('</script>'); j = i
    for _ in range(max(1, n)): j = I.index('</script>', j) + 9
    if not n: j -= 9
    old = I[i:j]; e = old.rstrip('\n')
    if not e.endswith(b[-tail:]):   # the block is followed by other code in the same script
        k = e.find(b[-tail:]); 
        if k < 0 or e.count(b[-tail:]) != 1: sys.exit('patch PAYREL: the end of %s is not clear' % f)
        e = e[:k + tail]
    I = I[:i] + b + I[i + len(e):]
for f, h in [('netlify/functions/_lib/payplan.js', 200), ('tools/payfull_tail.js', 104), ('tools/payexact_tail.js', 200), ('tools/adppay_block.js', 120), ('tools/oweonce_block.js', 200), ('tools/paymanual_tail.js', 200), ('tools/nopayfriday_block.js', 200)]: refresh(f, h)

# ── 2. Run Payroll and the payroll engine ──
one("var ppy = (window._gcRunPPY && window._gcRunPPY(from, to)) || PERIODS[prof.period] || 26;   /* patch BUGV: a 7-day run is 1/52 of the year, 14 days 1/26 */",
    "var ppy = (window._gcRunPPY && window._gcRunPPY(from, to, extras && extras.payDate)) || PERIODS[prof.period] || 26, _commIs = null;   /* patch PAYREL: from the pay date (24 a year from Dec 31, 2026); the runs before by their length */")
one("W._gcRunPPY = function(from, to){\n  try {\n", "W._gcRunPPY = function(from, to, payDate, frequency){\n  try {\n    var C = W._gcPayReviewCore; if (C && C.perYearOf && (payDate || frequency)) { var py = C.perYearOf({ from: from, to: to, payDate: payDate, frequency: frequency }); if (py) return py; }   /* patch PAYREL */\n")
one("(window._gcCommissionWindow ? window._gcCommissionWindow(from, to) : { from:from, to:to });   /* patch AUTO-PAYWEEK */\n          var c = await window._gcCommissionForPM(prof.name, _cw.from, _cw.to);\n          comm = n2(c && c.total);",
    "(window._gcCommissionWindow ? window._gcCommissionWindow(from, to, extras.payDate) : { from:from, to:to });   /* patch AUTO-PAYWEEK */\n          var c = await window._gcCommissionForPM(prof.name, _cw.from, _cw.to, extras.payDate);\n          comm = n2(c && c.total); _commIs = { from:_cw.from, to:_cw.to, source:(c && c.source) || 'job', jobs:(c && c.jobs) || [] };   /* patch PAYREL: which jobs: the same commission is never on two payrolls, or on a payroll and a check */")
one("zeroFedReason: zeroFedReason, taxYear: set.taxYear,\n    status: 'pending', checkNo: ''", "zeroFedReason: zeroFedReason, taxYear: set.taxYear, comm: _commIs || undefined,\n    status: 'pending', checkNo: ''")
one("weekStartDay:await weekStartDay(), classRate:CR,", "weekStartDay:_cw ? _cw.weekStartDay : await weekStartDay(), clockFrom:_cw ? _cw.clockFrom : '', classRate:CR,")
one("ex=ex||{}; var X=await needCore(), now=centralNow(), CR=7.25;", "ex=ex||{}; var X=await needCore(), now=centralNow(), CR=7.25, _cw=window._gcPayClockWin && window._gcPayClockWin(from, to, payDate);   /* patch PAYREL: work weeks Sunday to Saturday; the first week read from its Sunday */")
one("async function hoursFor(name, from, to, otAfter){\n  var X=await needCore(), now=centralNow(), prof=await profOf(name), h=X.hours({ rows:await clockRows(prof), from:from, to:to, weekStartDay:await weekStartDay(),",
    "async function hoursFor(name, from, to, otAfter, payDate){\n  var X=await needCore(), now=centralNow(), prof=await profOf(name), _cw=window._gcPayClockWin && window._gcPayClockWin(from, to, payDate), h=X.hours({ rows:await clockRows(prof), from:from, to:to, clockFrom:_cw ? _cw.clockFrom : '', weekStartDay:_cw ? _cw.weekStartDay : await weekStartDay(),")
one("function weekKey(ds){ // the work week, for overtime:", "function weekKey(ds){ if(window._gcWorkWeekStart) return window._gcWorkWeekStart(ds);   /* patch PAYREL */ // the work week, for overtime:")
one("function defaultPeriod(){\n  if(!S.to){ var c=window._gcCurrentPayPeriod&&window._gcCurrentPayPeriod(); if(c&&c.start){",
    "function defaultPeriod(){\n  if(!S.to){ var c=window._gcCurrentPayPeriod&&window._gcCurrentPayPeriod(); if(c&&c.payday&&!c.start){ S.from=''; S.to=''; S.payDate=c.payday; } else if(c&&c.start){   /* patch PAYREL: no \"Paid through\", or no finished week: no days are guessed */")
one("""title="The work week that ended most recently, and the check date that pays it (Payroll → Settings → Pay schedule)">Week paid this Friday</button>'   /* patch PAYWEEK */
      + '<button id="_pQuick2" style="'+CSS.btn2+'">The week before</button>'""",
    """title="The next payday and the work weeks it pays (Payroll → Settings → Paydays)">'+esc(_nx0)+'</button>'   /* patch PAYWEEK · patch PAYREL */
      + '<button id="_pQuick2" style="'+CSS.btn2+'">The payday before</button>'""")
one("async function renderRun(body){\n  defaultPeriod();\n", "async function renderRun(body){\n  defaultPeriod();\n  var _c0=window._gcCurrentPayPeriod&&window._gcCurrentPayPeriod(), _pr0=window._gcPayReview, _nx0=_c0&&_c0.payday&&_pr0&&_pr0.nice ? 'Payday '+_pr0.nice(_c0.payday) : 'Next payday';   /* patch PAYREL */\n")
one("commission is the commission due that Friday by the Wednesday cut-off · salary follows the run’s length (every 2 weeks = 1/26). Nothing is paid until it is approved.</div>'",
    "a commission turned in by the approval Wednesday is paid that payday; one that has its own commission check is not paid here again · salary is the yearly salary ÷ 24. Nothing is paid until it is approved.</div>'\n      + (_c0&&(_c0.say||_c0.needs) ? '<div data-pay-needs=\"1\" style=\"margin-top:8px;background:#fffbeb;border:1px solid #fcd34d;color:#92400e;border-radius:8px;padding:9px 12px;font-size:13px;font-weight:700;\">'+esc(_c0.say||_c0.needs)+(_c0.needs?' '+(P.isAdmin()?'<button type=\"button\" id=\"_pNeedSet\" style=\"'+CSS.btn2+'margin-left:6px;\">Open Settings</button>':'An admin puts it in Payroll → Settings.'):'')+'</div>' : '')   /* patch PAYREL */\n      + (_c0&&_c0.flags&&_c0.flags.length ? '<div data-pay-flags=\"1\" style=\"margin-top:8px;font-size:12px;color:#334155;\">'+_c0.flags.map(function(f){ return esc(f.text||f); }).join('<br>')+'</div>' : '')")
one("||'Payroll is every 2 weeks')+'</b> (Payroll → Settings).", "||'Paydays are the 1st and the 15th')+'</b> (Payroll → Settings).")
one("if(c&&back) c=window._gcPayPeriodFor(P.addDays(c.payday,-14)); if(c&&c.start){", "if(c&&back) c=window._gcPrevPayPeriod?window._gcPrevPayPeriod(c):window._gcPayPeriodFor(P.addDays(c.payday,-14)); if(c&&!c.start&&c.payday){ S.from=''; S.to=''; S.payDate=c.payday; } if(c&&c.start){")
one("  body.querySelector('#_pQuick1').onclick=function(){ _wk(false); };\n", "  body.querySelector('#_pQuick1').onclick=function(){ _wk(false); };\n  var _ns=body.querySelector('#_pNeedSet'); if(_ns) _ns.onclick=function(){ S.tab='settings'; render(); };   /* patch PAYREL */\n")
one("run.from=S.from; run.to=S.to; run.payDate=S.payDate; run.lines=S.lines; run.totals=t; run.clockRule=1;   /* patch PAYEXACT2 */",
    "run.from=S.from; run.to=S.to; run.payDate=S.payDate; run.lines=S.lines; run.totals=t; run.clockRule=1;   /* patch PAYEXACT2 */\n  { var _pw=window._gcPayClockWin && window._gcPayClockWin(S.from, S.to, S.payDate), _pp=window._gcPayPeriodFor && window._gcPayPeriodFor(S.payDate); if(_pp && !_pp.old && _pp.payday===S.payDate){ run.frequency='semimonthly'; run.periodId=_pp.id||''; } if(_pw && String(S.payDate)>='2026-12-31'){ run.clockFrom=_pw.clockFrom; run.weekStartDay=_pw.weekStartDay; } }   /* patch PAYREL */")
a = I.find("      +(function(){ var sc=window._gcPayScheduleFrom(s), cur=sc.weekStartDay+'|'+sc.payLagDays;   /* patch PAYWEEK: one company pay schedule */")
if a >= 0:
    b = I.index("      +(window._gcPayReview ? window._gcPayReview.settingsRowHtml(s, CSS) : '')", a); I = I[:a] + I[b:]
one("""Update them here each January — every calculation follows these numbers.</div>'
    +'<table style="width:100%;border-collapse:collapse;margin-top:8px;">'
""", """Update them here each January — every calculation follows these numbers.</div>'
    +'<style>table[data-pr-set] td{white-space:normal!important;overflow-wrap:anywhere}table[data-pr-set] td:first-child{width:55%}</style>'   /* patch PAYREL: the whole row on one screen, nothing to scroll sideways */
    +'<table data-pr-set="1" style="width:100%;border-collapse:collapse;margin-top:8px;table-layout:fixed;">'
      +(window._gcPayReview ? window._gcPayReview.settingsRowHtml(s, CSS) : '')   /* patch PAYREL: the paydays and "Paid through" first (admin) */
""")
_old = """      +(window._gcPayReview ? window._gcPayReview.settingsRowHtml(s, CSS) : '')   /* patch PAYREVIEW: the first period start date (admin) */\n"""
if I.count(_old): I = I.replace(_old, '')
_old = """      +(window._gcPayReview ? window._gcPayReview.settingsRowHtml(s, CSS) : '')   /* patch PAYREL: the paydays and "Paid through" (admin) */\n"""
if I.count(_old): I = I.replace(_old, '')
I = I.replace("_tB.textContent=_tC.twiceText(_t2);", """_tB.textContent=_tC.twiceText(_t2).replace('Not approved:','Not sent:').replace('Deny this one, or void','Nothing was sent. If the other one is wrong, void');""")
one("async function saveRun(status){\n  var all=await P.runs();\n", """async function saveRun(status){
  var all=await P.runs();
  if(status==='pending'){   /* patch PAYREL: somebody of this payroll has the pay of this payday already: said at once, nothing is sent */
    var _tC=window._gcPayReviewCore, _t2=_tC&&_tC.twice ? _tC.twice({ id:S.runId||'', from:S.from, to:S.to, payDate:S.payDate, lines:S.lines }, all) : [];
    if(_t2.length){ var _tO=document.getElementById('_pOut'), _tB=_tO&&_tO.querySelector('[data-px-stop]'); if(_tO&&!_tB){ _tB=document.createElement('div'); _tB.setAttribute('data-px-stop','1'); _tB.style.cssText='background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;border-radius:10px;padding:12px 16px;margin-bottom:12px;font-size:13px;font-weight:700'; _tO.insertBefore(_tB, _tO.firstChild); }
      if(_tB){ _tB.textContent=_tC.twiceText(_t2).replace('Not approved:','Not sent:').replace('Deny this one, or void','Nothing was sent. If the other one is wrong, void'); try{ _tB.scrollIntoView({ block:'center' }); }catch(_e){} } return; } }
""")
one("    var _ps=body.querySelector('[data-paysched]'); if(_ps && window._gcPaySetSchedule){", "    var _ps=null; if(_ps && window._gcPaySetSchedule){")
one("    try{ if(window._gcPayReview) window._gcPayReview.readSettings(body, out); }catch(_prE){}   /* patch PAYREVIEW */",
    "    var _ptWhy=''; try{ if(window._gcPayReview) _ptWhy=await window._gcPayReview.readSettings(body, out); }catch(_prE){ _ptWhy='The payroll settings could not be checked just now. Nothing was saved.'; }   /* patch PAYREVIEW · patch PAYREL */\n    if(_ptWhy){ var _ptB=body.querySelector('[data-pr-pt-say]'); if(_ptB){ _ptB.style.color='#b91c1c'; _ptB.style.fontWeight='700'; _ptB.textContent=_ptWhy; try{ _ptB.scrollIntoView({ block:'center' }); }catch(_x){} } return; }")
one("hFrom=S.hFrom||_cp.start||P.addDays(P.today(),-13), hTo=S.hTo||_cp.end||P.today();", "hFrom=S.hFrom||_cp.start||P.addDays(P.today(),-13), hTo=S.hTo||(_cp.start&&_cp.end)||P.today();")

# ── 3. ledger commission: only what has no check of its own ──
one("async function earned(who, from, to){\n  var total=0, jobs=[];\n  var w = low(who);\n  try{\n    var ledger=JSON.parse(localStorage.getItem('gc_commission_paid')||'{}');",
    "/* patch PAYREL: by its payday: after the payday before, up to this one (the window of a contract commission ends on the approval Wednesday) */\nwindow._gcCommLedgerWin = function(from, to, payDate){ try{ var pd=ymd(payDate||''); if(pd && pd>='2026-12-31' && window._gcPrevPayPeriod){ var p=window._gcPayPeriodFor(pd), b=window._gcPrevPayPeriod(p); if(b && b.payday && p.payday===pd){ var x=new Date(b.payday+'T12:00:00Z'); x.setUTCDate(x.getUTCDate()+1); return { from:x.toISOString().slice(0,10), to:pd }; } } }catch(e){} return { from:from, to:to }; };\nasync function earned(who, from, to){\n  var total=0, jobs=[];\n  var w = low(who), C=window._gcPayReviewCore, Q=[]; try{ Q=JSON.parse(localStorage.getItem('gc_check_queue')||'[]')||[]; }catch(e){}\n  try{\n    var ledger=JSON.parse(localStorage.getItem('gc_commission_paid')||'{}');")
one("      total += n2(e.amount!=null?e.amount:e.amt);\n      jobs.push({job:e.job||pid, amount:n2(e.amount!=null?e.amount:e.amt), date:d});",
    "      if(C && C.commissionCheck && C.commissionCheck(pid, who, ledger, Q)) return;   /* patch PAYREL: it has its own commission check (waiting or written): never on a payroll too */\n      total += n2(e.amount!=null?e.amount:e.amt);\n      jobs.push({job:e.job||pid, pid:pid, amount:n2(e.amount!=null?e.amount:e.amt), date:d});")
one("window._gcCommissionForPM = async function(pmName, from, to){\n  try{\n    var got = await earned(pmName, from, to);\n    var paid = onACheck(pmName, from, to);\n    var owedHere = r2(Math.max(0, got.total - paid.total));\n    return {\n      total: owedHere,",
    "window._gcCommissionForPM = async function(pmName, from, to, payDate){\n  try{\n    var _lw = window._gcCommLedgerWin(from, to, payDate); from=_lw.from; to=_lw.to;   /* patch PAYREL */\n    var got = await earned(pmName, from, to);\n    var paid = onACheck(pmName, from, to);\n    var owedHere = got.total;   /* patch PAYREL: what has a check is out of \"got\" already */\n    return {\n      jobs: got.jobs.map(function(j){ return { job:j.pid, amount:j.amount }; }),\n      total: owedHere,")
one("? (money(got.total)+' of commission this period, '+money(paid.total)\n           +' of it already on a check — so '+money(owedHere)+' through payroll')",
    "? (money(paid.total)+' of commission has its own check, so '+money(owedHere)+' through payroll')")
one("  if(typeof window._gcCalcCommission!=='function') return {ok:false, why:'commission rules not loaded'};",
    "  if(typeof window._gcCalcCommission!=='function') return {ok:false, why:'commission rules not loaded'};\n  try{ var _prR=await window.idbGet('payrollRuns'), _prC=window._gcPayReviewCore&&window._gcPayReviewCore.commissionRun ? window._gcPayReviewCore.commissionRun(pid, pm, _prR||[]) : null; if(_prC) return {ok:false, why:'this commission is on the payroll of '+String(_prC.payDate||'').slice(0,10)+' already'}; }catch(e){}   /* patch PAYREL: paid once: on a payroll or on a check */")

# ── 4. the other places that stepped by 14 days or by a Friday ──
one("try{ var _nx=window._gcPayPeriodFor(plusDays(c.nominal||c.payday, 14));", "try{ var _nx=window._gcNextPayPeriod ? window._gcNextPayPeriod(c) : window._gcPayPeriodFor(plusDays(c.nominal||c.payday, 14));")
one("        return plusDays(c.payday, 14);            // pay runs are every 2 weeks (patch PAYREVIEW) (patch AUTO-PAYWEEK)", "        return plusDays(c.payday, 14);            // only when the calendar did not answer")
one("var prev=window._gcPayPeriodFor(ymd(prevEnd));", "var prev=window._gcPrevPayPeriod ? window._gcPrevPayPeriod(cur) : window._gcPayPeriodFor(ymd(prevEnd));   /* patch PAYREL */")
one("For a period that was run outside the CRM. Payroll is every 2 weeks (W-2).", "For a period that was run outside the CRM. Paydays are the 1st and the 15th.")
one("var prev=cur.end?window._gcPayPeriodFor(new Date(new Date(cur.end+'T12:00:00').getTime()-14*86400000).toISOString().slice(0,10)):cur;", "var prev=window._gcPrevPayPeriod?window._gcPrevPayPeriod(cur):cur;   /* patch PAYREL */")
one("var opts=[]; try{ var end=cur.end?new Date(cur.end+'T12:00:00'):new Date(); for(var i=1;i<=8;i++){ var pp=window._gcPayPeriodFor(new Date(end.getTime()-14*86400000*i).toISOString().slice(0,10)); if(pp&&pp.label)",
    "var opts=[]; try{ var pp=cur; for(var i=1;i<=8;i++){ pp=window._gcPrevPayPeriod(pp); if(pp&&pp.label)")
one("    var pd = payDateOf(run);\n    if(!pd) return { ok:true, as:'office', who:me() };   /* no date on it: payday is now */\n    if(pd <= today())",
    "    var pd = payDateOf(run), _ad='';\n    if(!pd) return { ok:true, as:'office', who:me() };   /* no date on it: payday is now */\n    try{ var _ap=window._gcPayPeriodFor && window._gcPayPeriodFor(pd); if(_ap && _ap.payday===pd && _ap.approveDay) _ad=_ap.approveDay; }catch(e){}   /* patch PAYREL: from the approval Wednesday of that payday on (ADP needs it before the payday) */\n    if(pd <= today() || (_ad && _ad <= today()))")
one("    return { ok:false, as:'office', why:'this payroll is dated '+pd\n      +'. The office can approve it from payday onwards — until then it is Owner 1 or Owner 2.' };",
    "    return { ok:false, as:'office', why:'this payroll is dated '+pd\n      +'. The office can approve it from '+(_ad||'the payday')+' on — until then it is Owner 1 or Owner 2.' };")
one("          var rwk = window._gcPayrollWeek ? window._gcPayrollWeek(d) : null;\n          if(wk && rwk && wk===rwk){",
    "          var rwk = window._gcPayrollWeek ? window._gcPayrollWeek(d) : null, _np=''; try{ if(!when && window._gcCurrentPayPeriod) _np=window._gcCurrentPayPeriod().payday; }catch(e){}   /* patch PAYREL: approved the week before a Monday payday */\n          if((wk && rwk && wk===rwk) || (_np && _np===d)){")
one("the server makes the payroll draft now (6 AM the day after the cut-off, every 2 weeks — patch PAYREVIEW)", "the server makes the payroll draft now (6 AM of the approval Wednesday — patch PAYREVIEW)")
one("  var _lag=2; try{ _lag=window._gcPaySchedule().payLagDays; }catch(e){}   /* patch PAYWEEK */\n  return { from: addDays(pay, -_lag-6), to: addDays(pay, -_lag), payDate: pay };", "  return { from:'', to:'', payDate: pay };   /* patch PAYREL: no days are guessed */")
one("    var step = per==='weekly'?7:14;\n    var d=anchor; while(d>fromMon) d=addDays(d,-step); while(d<fromMon) d=addDays(d,step);\n",
    "    var step = per==='weekly'?7:14;\n    if(per!=='weekly' && window._gcPayPeriodFor && window._gcPayReviewCore){   /* patch PAYREL: the paydays of the calendar; hourly pay by the work weeks in each check */\n      for(var _q=window._gcPayPeriodFor(fromMon), _z=0; _q && _q.payday && _q.payday<=end && _z<12; _q=window._gcNextPayPeriod(_q), _z++){ if(scheduled[_q.payday]) continue;\n        var _py=_q.old?26:24, _wn=_q.weeks&&_q.weeks.length?_q.weeks.length:2, _a=(pt==='salary'||pt==='salary_commission'||pt==='contractor_1099') ? amt*26/_py : amt/2*_wn; out.push({ date:_q.payday, amount:r2(_a), who:p.name||'' }); }\n      return; }\n    var d=anchor; while(d>fromMon) d=addDays(d,-step); while(d<fromMon) d=addDays(d,step);\n")
one("var _gBi=Math.round(_gSal/26);", "var _gBi=Math.round(_gSal/24);/* patch PAYREL */")
one("<span>= paid every 2 weeks</span><span>'+money(seg.salary/26)+' a check</span></div>';   /* PAYBIWEEKLY */", "<span>= paid on the 1st and the 15th</span><span>'+money(seg.salary/24)+' a check</span></div>';   /* patch PAYREL */")
one("money(baseSalary/26)+' bi-weekly'", "money(baseSalary/24)+' a payday (1st and 15th)'")
one("var PERIOD_LABEL = { weekly:'Weekly (52/yr)', biweekly:'Every 2 weeks (26/yr)',", "var PERIOD_LABEL = { weekly:'Weekly (52/yr)', biweekly:'1st and 15th (24 a year)',")
one("(f==='biweekly' ? 'paid every two weeks' : 'paid '+f)", "(f==='biweekly' ? 'paid on the 1st and the 15th' : 'paid '+f)")
one("(f.frequency==='biweekly'?' selected':'')+'>Every 2 weeks</option>'", "(f.frequency==='biweekly'?' selected':'')+'>1st and 15th</option>'")
one("+'W-2 pay goes out every 2 weeks, so staff are paid on the payday on or after that Friday.<br>'", "+'Paydays are the 1st and the 15th. A commission turned in by the approval Wednesday is paid that payday, a later one the next payday.<br>'")
one("' is a W-2 employee — paid every 2 weeks. Weekly is for 1099 contractors only.'", "' is a W-2 employee — paid on the 1st and the 15th. Weekly is for 1099 contractors only.'")
one("h('8. Pay schedule') + p('Payroll runs <b>every 2 weeks</b> (ADP direct deposit). Hours, mileage and expenses for the two work weeks are reviewed and <b>approved on Thursday</b>, and pay is deposited <b>on Friday</b> (if Friday is a weekend day or a bank holiday, the last business day before it — and the approval moves a day earlier too). Check your hours before Thursday.",
    "h('8. Pay schedule') + p('Paydays are <b>the 1st and the 15th</b> of the month (ADP direct deposit; the last business day before when that is a weekend day or a bank holiday). The work week is <b>Sunday to Saturday</b>. Hours, mileage and expenses are reviewed and <b>approved on the Wednesday after the work week</b>, and a check pays every finished work week up to that approval. Check your hours before Wednesday.")
one("'Payroll draft by the server (every 2 weeks)', 'At 6 AM Central the day after each pay-period cut-off the server figures the payroll draft", "'Payroll draft by the server (1st and 15th)', 'At 6 AM Central of the approval Wednesday before each payday the server figures the payroll draft")
one("salary, commission paid when the customer pays — gross pay", "salary, commission of a confirmed contract — gross pay")
one("var a = ymd(x.r.from), b = ymd(x.r.to); if(a && b && b >= a)", "var a = ymd(x.r.from), b = ymd(x.r.to), _pc = typeof window !== 'undefined' && window._gcPayReviewCore; if(_pc && _pc.perYearOf && d >= '2026-12-31'){ _rp = _pc.perYearOf({ from:a, to:b, frequency:x.r.frequency, payDate:d }); return; }   /* patch PAYREL */ if(a && b && b >= a)")
one("'Thursday payroll check', 'Is Friday’s payroll draft there? → staff.'", "'Payroll check on the approval day', 'Is the payroll draft of the next payday there? → staff.'")
one('v:ye.payFreq==="weekly"?"Weekly (1099 only — W-2 is every 2 weeks)":ye.payFreq==="biweekly"?"Bi-Weekly":ye.payFreq==="monthly"?"Monthly":"Bi-Weekly"', 'v:ye.payFreq==="weekly"?"Weekly (1099 only)":ye.payFreq==="monthly"?"Monthly":"1st and 15th (24 a year)"')
I = words(I)
if I != I0: wr('index.html', I); changed.append('index.html')
print('patched: ' + ', '.join(changed) if changed else 'already patched')
