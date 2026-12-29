#!/usr/bin/env python3
"""tools/patch_PAYFULL.py [dir] — patch PAYFULL (owner 12/28: subs are paid on payroll Fridays, in by Wednesday and approved by the project manager by
Thursday; checks we write ourselves; our own payroll math next to ADP's).
  - /subpay-core.js (= netlify/functions/_lib/subpay.js, word for word) is the one sub pay rule; /payreview-core.js and /payexact-core.js are copied again.
  - index.html: every place that worked out a sub's pay date asks that rule; the wording; the lists; the own check; the ADP check.
  - one new block at the end = tools/payfull_tail.js, word for word. tools/adppay_block.js (word-for-word copy) changes with it.
Idempotent: a second run says "already patched" (it still refreshes the copies and the end block)."""
import os, re, shutil, sys
D = sys.argv[1] if len(sys.argv) > 1 else '.'
F = lambda *a: os.path.join(D, *a)
rd = lambda p: open(p, encoding='utf-8', newline='').read()
def wr(p, t): open(p, 'w', encoding='utf-8', newline='').write(t)
for a, b in (('subpay.js', 'subpay-core.js'), ('payreview.js', 'payreview-core.js'), ('payexact.js', 'payexact-core.js')): shutil.copyfile(F('netlify', 'functions', '_lib', a), F(b))
t = rd(F('index.html'))
TAIL = '<script src="subpay-core.js"></script>   <!-- patch PAYFULL: the one sub pay rule (netlify/functions/_lib/subpay.js) -->\n<script id="gc-patch-payfull">\n' + rd(F('tools', 'payfull_tail.js')).rstrip('\n') + '\n</script>\n'
RX = re.compile(r'<script src="subpay-core\.js"></script>[^\n]*\n<script id="gc-patch-payfull">\n.*?\n</script>\n', re.S)
if 'gc-patch-payfull' in t:
    n = RX.sub(lambda m: TAIL, t, 1)
    if n != t: wr(F('index.html'), n); print('already patched (end block refreshed)')
    else: print('already patched')
    sys.exit(0)
def rep(a, b, n=1):
    global t
    assert t.count(a) == n, (t.count(a), a[:160])
    t = t.replace(a, b)
def between(a, e, b):
    """from the first words of a to the first e after it (e included)"""
    global t
    assert t.count(a) == 1, (t.count(a), a[:160]); i = t.index(a); j = t.index(e, i) + len(e); t = t[:i] + b + t[j:]
def both(f, a, b):
    """a change inside the Sub check run block: tools/adppay_block.js is written again from the page at the end (word for word)"""
    rep(a, b)
P = '/* patch PAYFULL */'
S = 'In by Wednesday of a payroll week and approved by your project manager by Thursday: paid that Friday. Otherwise: the next payroll Friday.'
SL = 'invoices in by Wednesday of a payroll week and approved by your project manager by Thursday are paid that Friday; otherwise the next payroll Friday (payroll Fridays are every 2 weeks)'

# ══ 1. the sub pay rule: every place asks window._gcSubPay ══
between("window._gcPayDateFor = function(recvDate){\n", "\n};\n", """window._gcPayDateFor = function(recvDate, o){   /* patch PAYFULL: the rule is /subpay-core.js (payroll Fridays), asked through window._gcSubPay */
  return window._gcSubPay ? window._gcSubPay.dateFor(recvDate, o) : { payDate:'', cutoff:'', approveBy:'', madeCutoff:false, rule:'The payroll calendar is still loading', ready:false };
};
""")
rep("""      if(iv.payDate) return;
      var r=window._gcPayDateFor(iv.recvDate||iv.date||today());
      iv.payDate=r.payDate;""", """      if(iv.payDate) return;
      var r=window._gcSubPay && window._gcSubPay.byRule(iv) ? window._gcSubPay.info(iv) : null; if(!r || !r.payDate) return;   /* patch PAYFULL: no calendar yet = no date */
      iv.payDate=r.payDate;""")
rep("""'\\n\\nThe rule puts it on '+(iv.payDateAuto||'—')+'.""", """'\\n\\nThe rule puts it on '+((window._gcSubPay&&window._gcSubPay.info(iv).payDate)||iv.payDateAuto||'—')+'.""")
rep("""        var auto=p.payDateAuto||(window._gcPayDateFor(p.recvDate||p.date||today()).payDate);""", """        var auto=(window._gcSubPay&&window._gcSubPay.info(p).payDate)||p.payDateAuto||'';   /* patch PAYFULL */""")
rep("""(localStorage.getItem('grayco_user')||'an admin')):'on the Wednesday rule' });""", """(localStorage.getItem('grayco_user')||'an admin')):'on the payroll Friday rule' });""")
rep("""    var pd = iv.payDateOverride || (String(iv.payTerms||'').toLowerCase()==='nextpayroll' && window._gcSubPayDate && window._gcSubPayDate(iv)) || iv.payDate || window._gcPayDateFor(iv.recvDate||iv.date||day).payDate;   /* patch LISTTRUE */""",
"""    var SPR=window._gcSubPay, wait=!!(SPR && s.requireApproval && SPR.waits(iv)), pd = SPR ? SPR.dateOf(iv) : (iv.payDateOverride || iv.payDate), inf = SPR && SPR.byRule(iv) ? SPR.info(iv) : null;   /* patch PAYFULL */
    if(wait && inf && inf.first && inf.first<=day) pd=inf.first;   /* a bill that came in on time but waits for its yes is shown (apart), it is never due */""")
rep("""if(s.requireApproval && !row.approved){ row.why='not approved yet'; out.blocked.push(row); return; }""", """if(s.requireApproval && !row.approved){ row.why=SPR?SPR.waitText(iv):'not approved yet'; row.waits=true; row.pm=SPR?SPR.pmOf(iv):''; out.blocked.push(row); return; }""")
rep("""      + (due.blocked.length ? section('Held back — not ready to pay', tbl(
          ['Sub','Job','Amount','Why it is held',''],
          due.blocked.map(function(r){""", """      + (due.blocked.some(function(r){ return r.waits; }) ? section('Waiting for a project manager', tbl(   /* patch PAYFULL */
          ['Sub','Job','Amount','Who','What it needs'],
          due.blocked.filter(function(r){ return r.waits; }).map(function(r){
            return '<tr data-cr-wait="'+esc(r.id)+'" style="background:#fffbeb;"><td style="'+td+'">'+esc(r.sub)+'</td><td style="'+td+'">'+esc(r.job||'—')+'</td><td style="'+td+'text-align:right;">'+money(r.amt)+'</td><td style="'+td+'font-weight:700;">'+esc(r.pm||'Admin or office')+'</td><td style="'+td+'color:#b45309;font-weight:600;">'+esc(r.why)+'</td></tr>';
          }).join('')
        )) : '')
      + (due.blocked.some(function(r){ return !r.waits; }) ? section('Held back — not ready to pay', tbl(
          ['Sub','Job','Amount','Why it is held',''],
          due.blocked.filter(function(r){ return !r.waits; }).map(function(r){""")
rep("""Invoices in by Wednesday are paid the Friday of the following week. Only an admin can move one up to the same-week Friday (logged).</div>'""", S + """ Only an admin can move one up (logged).</div>'""")
rep("""console.log('[GC] Wednesday→following-Friday pay rule + Friday check run ready.');""", """console.log('[GC] Friday check run ready.');""")
rep("""   GrayCo — WEDNESDAY CUT-OFF → FOLLOWING FRIDAY, and the office manager's""", """   GrayCo — THE SUB PAY RULE (patch PAYFULL: payroll Fridays, /subpay-core.js), and the office manager's""")

# pay terms
rep("""  if(t==='friday')      return fridayOnOrAfter(from);
  if(t==='thisfriday')  return fridayOnOrAfter(from);
  if(t==='nextpayroll') return window._gcNextPayrollDate(from);""", """  if(t==='friday' || t==='nextpayroll') return window._gcSubPay && window._gcSubPay.ready() ? window._gcSubPay.info(iv).payDate : String(iv.payDate||'').slice(0,10);   /* patch PAYFULL: payroll Fridays, one rule */
  if(t==='thisfriday')  return fridayOnOrAfter(from);""")
rep("""    var t=window._gcSubTerms(iv), pd=window._gcSubPayDate(iv);
    if(iv.payTerms===t && iv.payTermsLabel===TERMS[t] && (iv.payDateOverride || iv.payDate===pd)) return iv;
    var o=Object.assign({}, iv, {payTerms:t, payTermsLabel:TERMS[t]}); if(!iv.payDateOverride) o.payDate=pd;""", """    var SPR=window._gcSubPay, t=window._gcSubTerms(iv), ruled=!!(SPR && SPR.byRule(iv)), inf=ruled && SPR.ready() && !SPR.dead(iv) ? SPR.info(iv) : null, pd=ruled ? (inf && inf.payDate ? inf.payDate : iv.payDate) : window._gcSubPayDate(iv);   /* patch PAYFULL: the calendar is not here yet, or the bill is closed = its date stays */
    if(iv.payTerms===t && iv.payTermsLabel===TERMS[t] && (iv.payDateOverride || (iv.payDate===pd && (!inf || iv.payDateRule===inf.rule)))) return iv;
    var o=Object.assign({}, iv, {payTerms:t, payTermsLabel:TERMS[t]}); if(!iv.payDateOverride && pd!==undefined) o.payDate=pd;
    if(inf && !iv.payDateOverride){ o.payDateAuto=pd; o.payDateRule=inf.rule; }""")
rep("""      if(t!=='friday') return f.apply(this, arguments);   /* net30, on demand, … */
      if(window._gcPayDateFor){ try{ var _r=window._gcPayDateFor(from); if(_r && _r.payDate) return _r.payDate; }catch(e){} }   /* patch SUBFRIDAY: the one sub rule */
      if(window._gcCommissionPayDate){ try{ var _w=window._gcCommissionPayDate(from); if(_w && _w.payDate) return _w.payDate; }catch(e){} }
      return fridayAfter(from);""", """      return f.apply(this, arguments);   /* patch PAYFULL: the payroll Friday rule, net30, on demand, … */""")
between("window._gcSubLate = function(inv){\n", "\n};\n", """window._gcSubLate = function(inv){ return !!(inv && window._gcSubPay && window._gcSubPay.late(inv)); };   /* patch PAYFULL: missed the Wednesday cut-off of the payroll week it came in */
""")
rep("""      if(st==='paid' || st==='void' || st==='rejected') continue;
      if(!x.payDate && !x.payDateOverride) n++;""", """      if(st==='paid' || st==='void' || st==='rejected') continue;
      var SPR=window._gcSubPay, rl=!!(SPR && SPR.byRule(x)); if(rl ? SPR.stale(x) : (!x.payDate && !x.payDateOverride)) n++;   /* patch PAYFULL: a date that moved (approved, or a Thursday went by) */""")
rep("""  console.log('   Sub invoices are paid the Friday AFTER their date. '
    +'Dated Mon–Thu → that Friday. Dated Fri, Sat or Sun → the next one.');""", """  console.log('   """ + S + """');""")
rep("""console.log('[GC] Sub invoices are paid the Friday after their date, stamped as they arrive. '
  +'_gcSubsDue() lists them.');""", """console.log('[GC] Sub invoices: payroll Fridays, stamped as they arrive. _gcSubsDue() lists them.');""")

# everyone we owe, forecast
rep("""        pd = iv.payDateOverride || iv.payDate ||
             (window._gcSubPayDate ? window._gcSubPayDate(iv) : '') ||
             (window._gcPayDateFor ? (window._gcPayDateFor(iv.recvDate||iv.date||day)||{}).payDate : '');""", """        pd = window._gcSubPay ? window._gcSubPay.dateOf(iv) : (iv.payDateOverride || iv.payDate || '');   /* patch PAYFULL */""")

# the Sub check run (word-for-word copy in tools/adppay_block.js)
B = 'adppay_block.js'
both(B, "var SUB_SCHED = { weekly: 'Weekly (in by Wednesday, paid the next week\\'s Friday)', payroll:", "var SUB_SCHED = { weekly: 'Payroll Fridays (in by Wednesday, approved by Thursday)', payroll:")
i = t.index("/* the same rule as window._gcPayDateFor: in by the cut-off day → paid on the pay day after it */"); j = t.index("function termsOfInv(inv){", i); OLD = t[i:j]
both(B, OLD, """/* patch PAYFULL: the pay dates of a sub bill come from the one rule (window._gcSubPay → /subpay-core.js: payroll Fridays) */
function SPR(){ return typeof window !== 'undefined' && window._gcSubPay || null; }
function weeklyPayDate(ds){ return SPR() ? SPR().dateFor(ds).payDate : ''; }
""")
both(B, """  var wk = weeklyPayDate(enteredOf(inv) || today, crs);
  if (sch === 'terms') return bizDay(s(inv.payDate).slice(0, 10) || wk);
  return bizDay(sch === 'payroll' ? payDateOnOrAfter(cfg, wk, today) : wk);""", """  if (sch === 'terms' && s(inv.payDate)) return bizDay(s(inv.payDate).slice(0, 10));   /* patch PAYFULL */
  return bizDay((SPR() ? (SPR().byRule(inv) ? SPR().info(inv, today).payDate : SPR().dateOf(inv)) : '') || s(inv.payDate).slice(0, 10));""")
both(B, """    if (!rd) { out.manual.push(row); return; }
    if (rd > runDate) return;
    if (crs.requireApproval && low(iv.status) !== 'approved' && !(ppOf() && ppOf().approved(iv))) { row.why = 'not approved yet'; out.held.push(row); return; }""", """    if (!rd) { if (sch !== 'manual') row.why = 'The payroll calendar is still loading'; out.manual.push(row); return; }
    if (crs.requireApproval && low(iv.status) !== 'approved' && !(ppOf() && ppOf().approved(iv))) {   /* patch PAYFULL: a bill that waits for its yes stands apart, with who has to say it, also after its Thursday went by */
      var inf = SPR() && SPR().byRule(iv) ? SPR().info(iv, today) : null; if (((inf && inf.first) || rd) > runDate) { out.later.push(row); return; }
      row.waits = true; row.pm = SPR() ? SPR().pmOf(iv) : ''; row.why = SPR() ? SPR().waitText(iv) : 'not approved yet'; out.held.push(row); return; }
    if (rd > runDate) { out.later.push(row); return; }""")
both(B, "var out = { date: runDate, lines: [], held: [], manual: [], total: 0 };", "var out = { date: runDate, lines: [], held: [], manual: [], later: [], total: 0 };")
i = t.index("/* the next run dates: each weekly pay day + each payroll pay date */"); j = t.index("function subRunCsv(run){", i); OLD = t[i:j]
both(B, OLD, """/* patch PAYFULL: the run dates are the payroll Fridays, and any other day a bill was given (by hand, Pay ASAP, its own terms) */
function subRunDates(crs, cfg, today, n, bills, termsOf){
  var set = {}; (SPR() ? SPR().paydays(today, 1, n || 3) : []).forEach(function(w){ set[w.payDate] = 'payroll'; });
  if (!Object.keys(set).length) periodsAround(cfg, today, 1, 1).forEach(function(p){ set[p.payDate] = 'payroll'; });
  var last = Object.keys(set).sort().pop() || '';
  (bills || []).forEach(function(iv){ if (!iv || low(iv.type) !== 'sub' || isPaid(iv) || (ppOf() && ppOf()(iv).done)) return; var d = subRunDate(iv, crs, cfg, today, termsOf); if (d && d >= today && d <= last && !set[d]) set[d] = 'day'; });
  return Object.keys(set).sort().map(function(d){ return { date: d, kind: set[d] }; });
}
""")
both(B, "t = today(), dates = subRunDates(crs, cfg, t, 3);", "t = today(), dates = subRunDates(crs, cfg, t, 3, invs(), termsOf);")
both(B, """Approved sub invoices entered by ' + DN[crs.cutoffDay] + ' are paid the next week\\'s ' + DN[crs.payDay] + '. Subs set to "same as payroll" are paid on the payroll pay date instead.</div>'""", """' + (crs.cutoffDay === 3 ? '""" + S + """' : 'In by ' + DN[crs.cutoffDay] + ' of a payroll week and approved by the project manager by the day before payday: paid that payday. Otherwise: the next payday.') + '</div>'""")
both(B, "(d.kind === 'weekly' ? '' : d.kind === 'payroll' ? ' (payroll date)' : ' (weekly + payroll)')", "(d.kind === 'payroll' ? ' (payroll Friday)' : ' (set for a bill)')")
both(B, """<label style="font-size:11px;color:#6b7280;">Pay day<br>' + daySel('_srPay', crs.payDay) + '</label>""", """<label style="font-size:11px;color:#6b7280;">Pay day<br><span id="_srPay" title="Set in Payroll > Settings" style="display:inline-block;padding:7px 2px;font-size:13px;color:#1f2937;">Payroll Friday</span></label>""")
both(B, "crsSave({ cutoffDay: +body.querySelector('#_srCut').value, payDay: +body.querySelector('#_srPay').value });", "crsSave({ cutoffDay: +body.querySelector('#_srCut').value }); if (SPR()) await SPR().load();")
both(B, """    + (run.held.length ? '<div style="' + C.card + '"><div style="' + C.h2 + '">Held back</div>' + tbl(['Sub', 'Entered', 'Amount', 'Why'], run.held.map(""", """    + (run.held.some(function(l){ return l.waits; }) ? '<div style="' + C.card + '" data-sr-waits><div style="' + C.h2 + '">Waiting for a project manager</div>' + tbl(['Sub', 'Entered', 'Amount', 'Who', 'What it needs'], run.held.filter(function(l){ return l.waits; }).map(function(l){ return '<tr data-sr-wait="' + esc(l.id) + '"><td style="' + C.td + '">' + esc(l.sub) + '</td><td style="' + C.td + '">' + esc(l.entered) + '</td><td style="' + C.td + '">' + money(l.amt) + '</td><td style="' + C.td + 'font-weight:700;">' + esc(l.pm || 'Admin or office') + '</td><td style="' + C.td + 'color:#b45309;">' + esc(l.why) + '</td></tr>'; }).join('')) + '</div>' : '')   /* patch PAYFULL */
    + (run.held.some(function(l){ return !l.waits; }) ? '<div style="' + C.card + '"><div style="' + C.h2 + '">Held back</div>' + tbl(['Sub', 'Entered', 'Amount', 'Why'], run.held.filter(function(l){ return !l.waits; }).map(""")
both(B, """New subs are weekly. Admin or office can change it.</div>'""", """New subs are paid on payroll Fridays. Admin or office can change it.</div>'""")
both(B, """      if (sch === 'weekly' || sch === 'terms') { keep.push(r); return; }""" if """      if (sch === 'weekly' || sch === 'terms') { keep.push(r); return; }""" in t else """        if (sch === 'weekly' || sch === 'terms') { keep.push(r); return; }""", """        if (sch !== 'manual') { keep.push(r); return; }   /* patch PAYFULL: payroll Fridays for all of them (the list itself asked the rule) */""")
both(B, """        if (sch === 'manual') { r.why = 'Per invoice / manual — pay it with Pay now'; (out.blocked = out.blocked || []).push(r); return; }
        var rd = subRunDate(iv, crs, CFG_NOW, day, termsOf);
        if (rd && rd <= day) { keep.push(r); out.total = r2(n2(out.total) + n2(r.amt)); }
""", """        r.why = 'Per invoice / manual — pay it with Pay now'; (out.blocked = out.blocked || []).push(r);
""")
both(B, """        if (t === 'nextpayroll') return subRunDate(inv, crsOf(crsRaw()), CFG_NOW, today(), function(){ return 'nextpayroll'; });
""", "")

both(B, 'payDate: (window._gcPayDateAdjust ? window._gcPayDateAdjust(payDate) : payDate), nominal: payDate };', "payDate: (typeof window !== 'undefined' && window._gcPayDateAdjust ? window._gcPayDateAdjust(payDate) : payDate), nominal: payDate };")

# the pay date by hand, Pay ASAP
rep("  return day(d) || (W._gcPayDateFor ? day(W._gcPayDateFor(iv.recvDate || iv.date).payDate) : '');", "  return day(d);")
rep("  return day(iv.payDateOverride) || day(iv.payDate) || day(iv.payDateAuto) || calc(iv);\n}\n", "  if (W._gcSubPay && W._gcSubPay.ready() && W._gcSubPay.byRule(iv) && !W._gcSubPay.dead(iv)) return calc(iv);   /* patch PAYFULL */\n  return day(iv.payDateOverride) || day(iv.payDate) || day(iv.payDateAuto) || calc(iv);\n}\n")
rep("  if (over(iv)) return day(iv.payOverWas) || day(iv.payOverRule) || day(iv.payDateAuto) || calc(iv);", "  if (over(iv)) return day(iv.payOverWas) || calc(iv) || day(iv.payOverRule) || day(iv.payDateAuto);   /* patch PAYFULL: the rule as it is now */")
rep("function effective(iv){ if (!iv) return ''; return day(iv.payDateOverride) || day(iv.payDate) || calc(iv); }", "function effective(iv){ if (!iv) return ''; return day(iv.payDateOverride) || ruleOf(iv); }")
rep("Only an Admin can pay an invoice earlier than the rule (the same-week Friday). The Office can move it later.", "Only an Admin can pay an invoice earlier than the rule. The Office can move it later.")
rep("""'the invoice\\'s own terms' : 'on the Wednesday rule', payOverLog""", """'the invoice\\'s own terms' : 'on the payroll Friday rule', payOverLog""")
rep("""   (in by Wednesday → that Friday; Thursday–Sunday → the following Friday).""", """   (payroll Fridays, patch PAYFULL).""")
rep("var RULE = '⚡ Pay ASAP — skips the Wednesday cut-off';", "var RULE = '⚡ Pay ASAP — skips the pay rule\\'s cut-offs';")
rep("? 'set by hand' : 'on the Wednesday rule' });", "? 'set by hand' : 'on the payroll Friday rule' });")
rep("if (W._gcPayDateFor) q.payDate = W._gcPayDateFor(q.recvDate || q.date || iso(new Date())).payDate; }", "var _a = W._gcSubPay ? W._gcSubPay.dateOf(Object.assign({}, q, { payDate: s(q.payDateAuto) })) : ''; if (_a) q.payDate = _a; }")
rep("'Put it back on the Wednesday rule' : 'Skip the Wednesday cut-off: next pay list'", "'Put it back on the pay rule' : 'Skip the cut-offs: next pay list'")
rep("'Put this bill back on the Wednesday rule?'", "'Put this bill back on the pay rule?'")
rep("toast(on ? 'Back on the Wednesday rule' :", "toast(on ? 'Back on the pay rule' :")
rep("'⚡ Pay ASAP — skips the Wednesday cut-off (still needs its approval)'", "'⚡ Pay ASAP — skips the cut-offs (still needs its approval)'")
rep("in by Wednesday → paid Friday of the next week; Thursday to Sunday → the Friday after that; subs marked", "in by Wednesday of a payroll week and approved by the project manager by Thursday → paid that Friday, otherwise the next payroll Friday; subs marked")
rep("'Sub rule (in by Wed → Friday)'", "'Sub rule (payroll Fridays)'")
rep("Subs keep their rule (in by Wednesday → Friday) unless", "Subs keep their rule (payroll Fridays) unless")

# bills read from a file; bills from the sub portal
rep("window._gcPayDateFor(r.invDate||todayISO()) : null;", "window._gcPayDateFor(todayISO()) : null;   /* patch PAYFULL: it came in today, whatever date is printed on it */")
rep("var pay=window._gcPayDateFor(e.target.value||todayISO());", "var pay=window._gcPayDateFor(todayISO());")
rep("var pay = window._gcPayDateFor ? window._gcPayDateFor(invDate) : {payDate:'',rule:''};", "var pay = window._gcPayDateFor ? window._gcPayDateFor(todayISO()) : {payDate:'',rule:''};   /* patch PAYFULL */")
rep("payDate: d.payDate || '', payDateAuto: d.payDate || '', payDateRule: 'in by Wednesday, pays the following Friday',", "payDate: _pr.payDate || d.payDate || '', payDateAuto: _pr.payDate || d.payDate || '', payDateRule: _pr.payDate ? _pr.rule : 'payroll Friday rule',")
rep("          var made = d.made === true && Array.isArray(d.lines);", "          var _pr = window._gcSubPay ? window._gcSubPay.dateFor(d.recvDate || ev.created_at) : {};   /* patch PAYFULL */\n          var made = d.made === true && Array.isArray(d.lines);")

# ══ the wording ══
rep('''["Sub invoices received ",e.jsx("b",{children:"by Wednesday"})," are paid the following Friday — ",ke.length''', '''["Sub invoices: in ",e.jsx("b",{children:"by Wednesday"})," of a payroll week and approved by Thursday are paid that Friday — ",ke.length''')
rep('" missed the Wednesday cut-off (received Thu–Sun) — paid the following Friday"', '" missed the Wednesday cut-off — paid the next payroll Friday"')
rep('children:"Payment every Friday · PO# required on all invoices"', 'children:"Paid on payroll Fridays · PO# required on all invoices"')
rep("• Sub invoices: in by Wednesday, paid the Friday of the following week; later invoices the Friday after that", "• Sub invoices: " + S[0].lower() + S[1:-1])
rep("• Sub invoices due by Wednesday — payment issued Friday", "• Sub invoices: " + S[0].lower() + S[1:-1], 2)
rep('"PO# required · Sub invoices due every Wednesday · Pay on Friday"', '"PO# required · Sub invoices in by Wednesday, approved by Thursday, paid on payroll Friday"')
rep('children:"Every Friday"}),e.jsxs("div",{style:{fontSize:11,color:u.tx2},children:(()=>{const _pd=window._gcPayDay?window._gcPayDay.forDay(Lt()).payday:w,', 'children:"Payroll Friday"}),e.jsxs("div",{style:{fontSize:11,color:u.tx2},children:(()=>{const _pd=((window._gcSubPay&&window._gcSubPay.paydays()[0])||{}).payDate||(window._gcPayDay?window._gcPayDay.forDay(Lt()).payday:w),')
rep('U=W=>W.type!=="sub"?!1:W.recvDate?new Date(W.recvDate+"T12:00:00").getDay()>3:!0,Z=We()', 'U=W=>W.type!=="sub"?!1:W.recvDate?!!(window._gcSubLate&&window._gcSubLate(W)):!0,Z=We()')
rep('L.type==="sub"&&L.recvDate&&new Date(L.recvDate+"T12:00:00").getDay()>3&&e.jsx("div"', 'L.type==="sub"&&L.recvDate&&!!(window._gcSubLate&&window._gcSubLate(L))&&e.jsx("div"')
rep('late:L.type==="sub"&&L.recvDate&&new Date(L.recvDate+"T12:00:00").getDay()>3};', 'late:L.type==="sub"&&L.recvDate&&!!(window._gcSubLate&&window._gcSubLate(L))};')
rep('"⚠️ LATE — received after Wednesday, it goes with the next pay day"', '"⚠️ LATE — in after Wednesday of a payroll week, it goes with the next payroll Friday"')
rep('PO# auto-fills from project, due every Wednesday, pay Friday"', 'PO# auto-fills from project, in by Wednesday, paid on payroll Friday"')
rep("Payment Terms: Weekly \\u2014 invoices received by Wednesday are paid the Friday of the following week; later invoices the Friday after that", "Payment Terms: " + SL, 2)
rep("Sub invoices due every Wednesday \\u2014 payment processed Friday", "Sub invoices: in by Wednesday of a payroll week, paid that Friday once approved")
rep("Invoice Schedule: Sub invoices due every Wednesday", "Invoice Schedule: Sub invoices in by Wednesday of a payroll week")
rep("Payment terms: weekly pay (invoices received by Wednesday are paid the Friday of the following week; later invoices the Friday after that)", "Payment terms: " + SL, 2)
rep("payment terms (weekly pay: invoices received by Wednesday are paid the Friday of the following week; later invoices the Friday after that)", "payment terms (" + SL + ")")
rep("'Payment Terms:        Weekly: invoices received by Wednesday are paid the Friday of the following week; later invoices the Friday after that (Pay ASAP when GrayCo marks it)'", "'Payment Terms:        " + SL[0].upper() + SL[1:] + " (Pay ASAP when GrayCo marks it)'")
rep('(in by Wednesday: paid the Friday of the following week)"', '(in by Wednesday and approved by Thursday of a payroll week: paid that Friday)"')
LEGAL = "is paid that Friday when the GrayCo project manager for the job approved it by Thursday (11:59 p.m. Central) of that week"
NXT = "an invoice received or approved later is paid on the next payroll Friday"
CALW = "Payroll Fridays are every 2 weeks; when a payroll Friday is a bank holiday, payment is made the business day before and the approval is due the business day before that"
rep("An invoice GrayCo receives by Wednesday (11:59 p.m. Central) is paid the Friday of the following week; an invoice received Thursday through Sunday is paid the Friday after that. A GrayCo admin may move one invoice up to the same-week Friday (GrayCo\\'s normal approval still applies).", "An invoice GrayCo receives by Wednesday (11:59 p.m. Central) of a payroll week " + LEGAL + "; " + NXT + ". " + CALW + ". A GrayCo admin may move one invoice up (GrayCo\\'s normal approval still applies).")

rep("<b>Wednesday (11:59 p.m. Central)</b> is paid <b>that Friday</b>; an invoice received Thursday through Sunday is paid the following Friday. GrayCo may mark", "<b>Wednesday (11:59 p.m. Central)</b> of a payroll week " + LEGAL + "; " + NXT + ". " + CALW + ". GrayCo may mark")
rep("Payment follows the GrayCo weekly pay schedule (Master Subcontract Agreement, Section 4): invoices received by Wednesday are paid that Friday; later invoices are paid the following Friday; GrayCo may mark", "Payment follows the GrayCo payroll Fridays (Master Subcontract Agreement, Section 4): " + SL + "; GrayCo may mark")
rep("GrayCo pays approved sub invoices on a weekly cycle. An invoice received by GrayCo on or before <b>Wednesday (11:59 p.m. Central)</b> is paid on <b>that Friday</b>. An invoice received Thursday through Sunday is paid on the Friday <b>after</b> that following Friday (it rolls to the next Wednesday cut-off).", "GrayCo pays approved sub invoices on its payroll Fridays. An invoice received by GrayCo on or before <b>Wednesday (11:59 p.m. Central)</b> of a payroll week " + LEGAL + "; " + NXT + ". " + CALW + ".")
rep("An ASAP invoice skips the Wednesday cut-off and is placed", "An ASAP invoice skips these cut-offs and is placed")
rep("In by Wednesday 11:59 p.m. Central → paid that Friday. Thursday–Sunday → paid the following Friday.", "In by Wednesday 11:59 p.m. Central of a payroll week and approved by the GrayCo project manager by Thursday → paid that Friday. Otherwise → the next payroll Friday.")
rep("It skips the Wednesday cut-off and goes on the next Friday pay list", "It skips these cut-offs and goes on the next Friday pay list")
rep("invoices in by Wednesday are paid that Friday; Thursday–Sunday invoices the Friday after. GrayCo may mark", SL + ". GrayCo may mark")
rep("deadline every Wednesday, pay day every Friday. A bill in by Wednesday is paid that Friday; one in Thursday through Sunday is paid the following Friday.", "in by Wednesday, approved by Thursday, paid on payroll Friday. " + S)
rep("A bill in by Wednesday is paid that Friday. One in Thursday through Sunday is paid the following Friday.", S)

# ══ 2. the project manager's own list: what waits for his yes comes first, with its Thursday (in the app only) ══
rep("if (r.src === 'sub' || kind === 'sub_invoice') return { t: 1, why: 'Sub pay list closes Wednesday' };", "if (r.src === 'sub' || kind === 'sub_invoice') return { t: 1, why: window._gcSubPay && window._gcSubPay.why(r.id) || 'Approve by Thursday of a payroll week to pay that Friday' };   /* patch PAYFULL */")
rep("  dec.sort(function(a, b){ return (a.t - b.t) || ((b.c || 0) - (a.c || 0)) || (a.i - b.i); });\n  return dec.map(function(d){ return d.r; });", "  var SPR = window._gcSubPay; dec.forEach(function(d){ d.f = SPR && d.r && d.r.src === 'sub' && SPR.mineFirst(d.r.id) ? 0 : 1; });   /* patch PAYFULL: a project manager's sub bills for the coming payday */\n  dec.sort(function(a, b){ return (a.f - b.f) || (a.t - b.t) || ((b.c || 0) - (a.c || 0)) || (a.i - b.i); });\n  return dec.map(function(d){ return d.r; });")
rep("      return [j, a.kickedBackToPm ? '↩ sent back by '", "      return [(W._gcSubPay && W._gcSubPay.why(id)) || '', j, a.kickedBackToPm ? '↩ sent back by '")
rep("""title:_mySubs.length+' sub invoice(s) need your approval', sub:'No check is cut until you approve. You have 1 week.', priority:1,""", """title:_mySubs.length+' sub invoice(s) need your approval', sub:(window._gcSubPay&&window._gcSubPay.todo(_mySubs))||'No check is cut until you approve.', priority:isAdmin?1:0,""")
rep("""<div style="color:#64748b;font-size:11px;margin:6px 0 10px;">'+daysLeft+' day(s) left to approve</div>'""", """<div style="color:#64748b;font-size:11px;margin:6px 0 10px;" data-sa-by>'+((window._gcSubPay&&window._gcSubPay.why(a.invId))||(daysLeft+' day(s) left to approve'))+'</div>'""")
rep("  if (key === 'week') { if (!W._crm) return false; week(); return true; }", "  if (key === 'subs') { if (!W._crm || !W._gcOpenSubApprovals) return false; W._gcOpenSubApprovals(); return true; }   /* patch PAYFULL: the sub bills that wait for you */\n  if (key === 'week') { if (!W._crm) return false; week(); return true; }")
#@@STAGE2@@

i = t.rindex('</script>') + len('</script>'); i = t.index('\n', i) + 1 if '\n' in t[i:] else i
t = t[:i] + TAIL + t[i:]
wr(F('index.html'), t)
i = t.index('var SUB_SCHED = {'); i = t.index('>', t.rindex('<script', 0, i)) + 1; wr(F('tools', 'adppay_block.js'), t[i:t.index('</script>', i)].lstrip('\n'))
print('patched')
