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
# ══ 3. a check we write ourselves; one answer to "may this bill be paid" ══
rep("ref: s(x.checkNo), by: s(x.by) || who(), at: x.at || new Date().toISOString(), source: 'check run' }) || {};", "ref: s(x.checkNo), by: s(x.by) || who(), at: x.at || new Date().toISOString(), source: 'check run' }, x.row)) || {};")
rep("return M.withPayment(iv, { id: x.rowId || rowId(iv), amount: a, date: x.date || today(),", "return M.withPayment(iv, Object.assign({ id: x.rowId || rowId(iv), amount: a, date: x.date || today(),")
rep("payDate: today(), writtenBy: by, writtenAt: at, updatedAt: at, billPay: x.rowId, writeId: x.writeId }); return used; }", "payDate: x.date || today(), writtenBy: by, writtenAt: at, updatedAt: at, billPay: x.rowId, writeId: x.writeId }, x.chk || {}); return used; }")
rep("/* pay a bill: x = { shown (left as the list showed it),", "/* patch PAYFULL: x.date (the day on the check), x.row (what else is kept with the payment), x.chk (… with the check), x.fresh (a bill made with its check: nobody has it yet) */\nfunction begin(id, b){ var add = function(l){ l = Array.isArray(l) ? l : []; return l.some(function(p){ return p && s(p.id) === id; }) ? l : [b].concat(l); }; if (find(id)) return look(id); put(id, function(p){ return p; }); if (W._setInvoices) W._setInvoices(function(prev){ var next = add(prev); try { if (W.idbSet) W.idbSet('invs', next); } catch (e) {} return next; }); else if (W._crm) W._crm.invoices = add(W._crm.invoices);\n  var t0 = Date.now(); return new Promise(function(go){ (function again(){ var iv = find(id); if (iv) return go({ iv: iv }); if (Date.now() - t0 > 6000) return go({ error: 'The bill could not be saved. Nothing was recorded. Try again.' }); (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, again, 60); })(); }); }\n/* pay a bill: x = { shown (left as the list showed it),")
rep("  return look(id, x.shown).then(function(r){\n    if (r.error) return { ok: false, error: r.error };", "  return (x.fresh ? begin(id, x.fresh) : look(id, x.shown)).then(function(r){\n    if (r.error) return { ok: false, error: r.error };")
rep("""    if (!x.anyway && !cleared(iv)) return { ok: false, error: NOTYET + '. Nothing was recorded.' };
    if (!core())""", """    if (!x.anyway && !cleared(iv)) return { ok: false, error: NOTYET + '. Nothing was recorded.' };
    var hd = W._gcSubPay && W._gcSubPay.hold ? W._gcSubPay.hold(iv, { method: m, anyway: !!x.anyway }) : null; if (hd) return { ok: false, error: hd.why + '. Nothing was recorded.', hold: hd };   /* patch PAYFULL: papers, a bank file that went out, a check that waits for its invoice */
    if (!core())""")
rep("var P = { rowId: rowId(iv), amount: a, date: today(), checkNo:", "var P = { rowId: rowId(iv), amount: a, date: s(x.date).slice(0, 10) || today(), row: x.row, checkNo:")
rep("if (full) reg(regRow(Object.assign({}, iv, { paidDate: P.date }), true));", "var pd = find(id) || iv, cks = (pd.payments || []).filter(function(y){ return y && s(y.id) !== 'PRIOR-' + id; }).map(function(y){ return { no: s(y.checkNo) || s(y.ref), date: s(y.date).slice(0, 10), amount: r2(y.amount), account: s(y.account) }; }), sofar = { paidSoFar: r2(now(pd).paid), checks: cks };   /* patch PAYFULL: the bill's own line in the register names every check; still one line per bill */\n    if (full) reg(Object.assign(regRow(Object.assign({}, iv, { paidDate: P.date }), true), sofar)); else reg(Object.assign(regRow(iv, false), sofar, { _sofar: 1 }));")
rep("checkId: x.checkId, writeId: at + '-' + Math.random().toString(36).slice(2, 7) });", "checkId: x.checkId, date: P.date, chk: x.chk, writeId: at + '-' + Math.random().toString(36).slice(2, 7) });")
rep("return { ok: true, amount: a, left: r2(p.left - a), check: c && c.id };", "return { ok: true, amount: a, left: r2(p.left - a), check: c && c.id, row: P.rowId };")
rep("""  if (was) reg(Object.assign(regRow(iv, false), { _reopen: 1 }));""", """  var rest = (find(id) || iv), pr = (rest.payments || []).filter(function(y){ return y && s(y.id) !== row; }), sf = { paidSoFar: r2(pr.reduce(function(t, y){ return t + r2(y.amount); }, 0)), checks: pr.map(function(y){ return { no: s(y.checkNo) || s(y.ref), date: s(y.date).slice(0, 10), amount: r2(y.amount), account: s(y.account) }; }) };   /* patch PAYFULL */
  reg(Object.assign(regRow(iv, false), sf, was ? { _reopen: 1 } : { _sofar: 1 }));""")
rep("  fire(); return true;\n}\n/* two computers wrote", "  if (W._gcOwnCheck) W._gcOwnCheck.after(id, s(why)); fire(); return true;   /* patch PAYFULL */\n}\n/* two computers wrote")
rep("now.RET = 'Only retainage is left.", "now.win = win; now.SEL = SEL; now.queue = queue; now.keep = keep; now.put = put; now.reg = reg; now.regRow = regRow; now.fire = fire;   /* patch PAYFULL */\nnow.RET = 'Only retainage is left.")

rep("""          if(exp._reopen){   /* patch VOIDLINE""", """          if(exp._sofar || exp._gone){   /* patch PAYFULL: a bill paid in part: its own line says how much and with which checks; a bill that was joined to its invoice: its line goes with it. Never a second line */
            var _sb=function(v){ return String(v||'').replace(/^(SUB_|SUPPLIER_|EXPENSE_)/,''); }, _sl=(Array.isArray(rows)?rows:[]).filter(function(r){ return r && !r.deleted && r.srcInvId && _sb(r.srcInvId)===_sb(exp.srcInvId); });
            for(var _si=0;_si<_sl.length;_si++){ var _s1=_sl[_si], _se=Object.assign({ srcInvId:_s1.srcInvId, _id:_s1._id||_s1.id, pid:_s1.pid||'', projName:_s1.projName||'', projPO:_s1.projPO||'', projAddr:_s1.projAddr||'', updatedAt:new Date().toISOString() }, exp._gone ? { status:'void', deleted:true, joinedTo:exp.joinedTo||'' } : { paidSoFar:exp.paidSoFar, checks:exp.checks||[] }); await f.apply(self, [_se]); Object.assign(_s1, _se); }
            return;
          }
          if(exp._reopen){   /* patch VOIDLINE""")
rep("desc:String(_o.desc||'').replace(/^(Sub|Supplier) paid: /,'$1 invoice: '), status:'owed', paidDate:'',", "desc:String(_o.desc||'').replace(/^(Sub|Supplier) paid: /,'$1 invoice: '), status:'owed', paidDate:'', paidSoFar:exp.paidSoFar||0, checks:exp.checks||[],")
rep("""        if(iv.approved===true || st==='approved' || st==='paid'){ changed=true;""", """        if(iv.paidBeforePm && !iv.paidBeforePm.seenAt) return a;   /* patch PAYFULL: paid by our own check before his yes: he sees it, and says so */
        if(a.kickedBackToPm && st==='denied') return a;   /* patch PAYFULL: sent back to him, not decided */
        if(window._gcSubPay && window._gcSubPay.pmOf(iv)==='' && a.pmName){ a=Object.assign({},a,{pmName:'',selfTyped:true}); changed=true; }   /* patch PAYFULL: he typed it in himself: an admin or the office says yes */
        if(iv.deleted===true || st==='void' || st==='voided' || st==='cancelled'){ changed=true; return Object.assign({},a,{status:'pm_denied', decidedBy:a.decidedBy||'void'}); }
        if(iv.approved===true || st==='approved' || st==='paid'){ changed=true;""")
rep("""      if(changed) writeQ(q);
    }catch(e){}
  };
})();""", """      if(changed) writeQ(q);
    }catch(e){}
    try{ if(window._gcOwnCheck) window._gcOwnCheck.sweep(); }catch(e){}   /* patch PAYFULL: the invoice of a check that went out before it */
  };
})();""")
rep("""    if(!iv || iv.id!==invId) return iv;
    return Object.assign({}, iv, approve ? {
      status:'approved',""", """    if(!iv || iv.id!==invId) return iv;
    var _pp=window._gcPartPaid ? window._gcPartPaid(iv) : null, _b4=iv.paidBeforePm ? { paidBeforePm:Object.assign({}, iv.paidBeforePm, { seenAt:now, seenBy:who }) } : {};   /* patch PAYFULL: money that went out stays paid; the answer is kept beside it */
    if(_pp && _pp.part) return Object.assign({}, iv, _b4, approve ? { approved:true, approvedBy:who, approvedAt:iv.approvedAt||now, _pmApproved:true, _pmDenied:false, _pmDecidedBy:who, approveNote:note||iv.approveNote||'', updatedAt:now, savedAt:now }
      : Object.assign({ _pmDenied:true, _pmDecidedBy:who, denyNote:note||iv.denyNote||'', notAgreed:{ by:who, at:now, note:note||'' }, updatedAt:now, savedAt:now }, _pp.done ? {} : { approved:false, status:'denied' }));
    return Object.assign({}, iv, approve ? {
      status:'approved',""")
rep("""  var amAdmin=isAdminLike();
  var q=readQ();""", """  var amAdmin=isAdminLike();
  if(approve && !amAdmin && window._gcSubPay && window._gcSubPay.typedByMe && window._gcSubPay.typedByMe(invId)){ window._gcPartPaid.say('You typed this bill in yourself, so an admin or the office approves it.'); return false; }   /* patch PAYFULL */
  var _was=window._gcPartPaid && window._gcPartPaid.find(invId), _done=!!(_was && window._gcPartPaid(_was).done);
  if(!approve && _done && window._gcSubPay) window._gcSubPay.task('OWNNO_'+invId, who+' does not agree with a paid bill: '+(_was.sub||''), (note||'No reason given')+'. Look at the bill and talk to him.');
  var q=readQ();""")
rep("""    if(!already && window._gcDraftCheck){
      var iv=null; try{ iv=""", """    if(!already && !_done && window._gcDraftCheck){
      var iv=null; try{ iv=""")
rep("if(still && approve){\n        q=q.map(function(a){ return (a&&a.invId===invId)?Object.assign({},a,{status:'pm_approved'", "if(still && approve && out!==false && !(window._gcSubPay && window._gcSubPay.byId(invId) && window._gcSubPay.waits(window._gcSubPay.byId(invId)))){   /* patch PAYFULL: only when it was approved */\n        q=q.map(function(a){ return (a&&a.invId===invId)?Object.assign({},a,{status:'pm_approved'")
# the papers check: a bill that is paid has nothing left to stop
rep("function check(invId){\n  var row = rowOf(invId) || {}, iv = invOf(invId) || {};", "function check(invId, always){\n  var row = rowOf(invId) || {}, iv = invOf(invId) || {};")
rep("  var ov = row.payOverride || iv.payOverride;\n  if (ov && ov.at) out.overridden = ov;", "  var ov = row.payOverride || iv.payOverride;\n  if (ov && ov.at) out.overridden = ov;\n  if (!always && iv.paidBeforePm && W._gcPartPaid && W._gcPartPaid(iv).done) return out;   /* patch PAYFULL: it is paid: his answer is not held up by the papers (they stay open on the list of our own checks) */")
# the queue: any kind of sub bill; who typed it
rep("""      if(!iv || iv.type!=='sub') return;
      if(q.some(function(a){return a.invId===iv.id;})) return; // already queued""", """      if(!iv || String(iv.type||'').toLowerCase()!=='sub' || iv.deleted===true || /^(void|voided|cancelled)$/i.test(iv.status||'')) return;   /* patch PAYFULL */
      if(q.some(function(a){return a.invId===iv.id;})) return; // already queued""")
# ── every list asks the same question
rep("    if(!iv || iv.type!=='sub') return;\n    var st=String(iv.status||'').toLowerCase();\n    if(st==='paid' || st==='rejected') return;", "    if(!iv || String(iv.type||'').toLowerCase()!=='sub') return;\n    if(window._gcSubPay ? window._gcSubPay.dead(iv) : /^(paid|rejected|void|voided|denied|deleted)$/i.test(iv.status||'')) return;   /* patch PAYFULL */")
rep("    var c = compliance(iv.sub);", "    var _h = window._gcSubPay && window._gcSubPay.hold ? window._gcSubPay.hold(iv, { run:day }) : null, c = _h ? { ok:false, note:_h.why, davis:_h.kind==='davis' } : { ok:true, note:'' };   /* patch PAYFULL: one answer for every pay list */")
rep("""        if(window._gcCheckSubProfile){
          var c=window._gcCheckSubProfile(iv.sub);
          if(c && c.ok===false){ row.why=c.note||'insurance / W-9 not current';""", """        if(window._gcSubPay && window._gcSubPay.hold){   /* patch PAYFULL: one answer for every pay list */
          var c=window._gcSubPay.hold(iv, { run:pd||day });
          if(c){ row.why=c.why;""")
rep("    if (!iv || iv.type !== 'sub' || isPaid(iv)) return;\n    var sch", "    if (!iv || low(iv.type) !== 'sub' || (SPR() && SPR().dead ? SPR().dead(iv) : isPaid(iv))) return;\n    var sch")
rep("dvh = typeof window !== 'undefined' && window._gcDavis && window._gcDavis.payHold ? window._gcDavis.payHold(iv) : ''; if (dvh) { row.why = dvh; row.davis = true; out.held.push(row); return; }", "dvh = SPR() && SPR().hold ? SPR().hold(iv, { run: runDate }) : null; if (dvh) { row.why = dvh.why; row.davis = dvh.kind === 'davis'; row.kind = dvh.kind; out.held.push(row); return; }")
rep("function enteredOf(inv){ return s(inv.recvDate || inv.date || inv.createdAt).slice(0, 10); }", "function enteredOf(inv){ return SPR() && SPR().recvOf ? SPR().recvOf(inv) : s(inv.recvDate || inv.date || inv.createdAt).slice(0, 10); }   /* patch PAYFULL: also a date typed as 1/5/2027 */")
rep("var open = invs().filter(function(iv){ return iv && iv.type === 'sub' && !isPaid(iv) && !(ppOf() && ppOf()(iv).done); });", "var open = invs().filter(function(iv){ return iv && low(iv.type) === 'sub' && !(SPR() && SPR().dead ? SPR().dead(iv) : isPaid(iv)) && !(ppOf() && ppOf()(iv).done); });")
# ── the Sub check run page
rep("  if (!canSee()) { body.innerHTML = '<div style=\"' + C.card + '\"><b>Payroll is for admins and the office.</b></div>'; return; }\n  try { if (W._gcDavis && W._gcDavis.loadHolds)", "  if (!canSee()) { body.innerHTML = '<div style=\"' + C.card + '\"><b>Payroll is for admins and the office.</b></div>'; return; }\n  body.setAttribute('data-sr-body', '1');   /* patch PAYFULL */\n  try { if (W._gcDavis && W._gcDavis.loadHolds)")
rep("  var run = subRun(SR.date, invs(), crs, cfg, t, termsOf);", "  if (!dates.some(function(d){ return d.date === SR.date; })) dates = dates.concat([{ date: SR.date, kind: SPR() && SPR().paydays(SR.date, 0, 0).some(function(w){ return w.payDate === SR.date; }) ? 'payroll' : 'day' }]).sort(function(a, b){ return a.date < b.date ? -1 : 1; });   /* patch PAYFULL */\n  var run = subRun(SR.date, invs(), crs, cfg, t, termsOf);")
rep("style=\"' + C.btn + '\">Mark paid</button></td></tr>'; }).join(''))", "style=\"' + C.btn + '\">Mark paid</button>' + (W._gcOwnCheck ? ' ' + W._gcOwnCheck.button(l.id) : '') + '</td></tr>'; }).join(''))")
rep("    + payNowCard(run, crs)\n", "    + (SPR() && SPR().runRows ? SPR().runRows(SR.date, termsOf) : '')   /* patch PAYFULL: what is not on it and why; our own checks */\n    + payNowCard(run, crs)\n")
rep("W._gcSubRunRender = renderSubs;", "W._gcSubRunRender = renderSubs;\nW._gcSubRunShow = function(d, body){ SR.date = s(d); SR.msg = ''; if (body) renderSubs(body); };   /* patch PAYFULL */")
rep("var bfs = (Array.isArray(crs.bankFiles) ? crs.bankFiles : []).filter(function(f){ return f && f.date === run.date && f.paid && f.paid[id] != null; })", "var bfs = (Array.isArray(crs.bankFiles) ? crs.bankFiles : []).filter(function(f){ return f && f.date === run.date && f.paid && f.paid[id] != null && !(f.off && f.off[id]); })")
rep("    if (why.length < 3) { SR.msg = 'Pay now needs a reason.'; SR.bad = true; return renderSubs(body); }\n", "    if (why.length < 3) { SR.msg = 'Pay now needs a reason.'; SR.bad = true; return renderSubs(body); }\n    var lk = SPR() && SPR().papers ? SPR().papers(ppOf().find(iid) || {}) : null;   /* patch PAYFULL: without the papers it is said first; the second press pays, with the reason kept */\n    if (lk && SR.sure !== iid + '|' + why) { SR.sure = iid + '|' + why; SR.msg = lk.why + '. Press Pay now again to pay anyway; your reason is kept.'; SR.bad = true; await renderSubs(body); var ri = body.querySelector('#_pnReason'), rr = body.querySelector('#_pnRef'), rs = body.querySelector('#_pnInv'); if (rs) rs.value = iid; if (ri) ri.value = why; if (rr) rr.value = rf; return; }\n    SR.sure = '';\n")
rep("anyway: true /* outside the run on purpose, with a reason */, more:", "anyway: true /* outside the run on purpose, with a reason */, row: lk ? { noPapers: lk.why, why: why } : { why: why }, more:")
# the button on the bill itself: ▥ Invoices, ✅ Approvals and 💳 Payment details
rep("cell: !!cell });\n}\nW._gcPayOverRow", "cell: !!cell }).replace(/<\\/div>$/, (W._gcOwnCheck ? W._gcOwnCheck.button(s(id)) : '') + '</div>');   /* patch PAYFULL: Paid by our own check */\n}\nW._gcPayOverRow")
rep("""if (add && d.bill && typeof W._gcSubPayCheck === 'function') { try { var ck = W._gcSubPayCheck(r.id);""", """if (add && d.bill && W._gcOwnCheck) warn = W._gcOwnCheck.button(r.id) ? '<div style="margin:6px 0">' + W._gcOwnCheck.button(r.id) + '</div>' : '';   /* patch PAYFULL */
  if (add && d.bill && typeof W._gcSubPayCheck === 'function') { try { var ck = W._gcSubPayCheck(r.id);""")
rep("""arr([]).concat(ck.problems || []).length) warn = '<div class="warn">⚠ '""", """arr([]).concat(ck.problems || []).length) warn += '<div class="warn">⚠ '""")
# the bank line of a check that is on a bill: marked as cashed there
rep("    return addExpenses(add).then(function(nAdded){", "    try { if (W._gcOwnCheck) W._gcOwnCheck.cashed(rows.filter(function(r){ return r.dup && r.checkNo && r.dir !== 'in'; }), A.name); } catch (e) {}   /* patch PAYFULL: a check that is on its bill already is not booked again, it is marked as cashed */\n    return addExpenses(add).then(function(nAdded){")
# ▥ Invoices: ✅ Approve, 💰 Pay and Undo of a sub bill go the same way as everywhere else
rep("Ee=W=>{const F=$t(\"EXP\");", "Ee=W=>{/* patch PAYFULL */if(W.type===\"sub\"&&window._gcSubPay&&window._gcSubPay.papers&&window._gcSubPay.papers(W)&&window._gcPmDecideSub){window._gcPmDecideSub(W.id,!0);return}const F=$t(\"EXP\");")
rep("X.id===W.id?{...X,status:\"approved\",approvedDate:Lt(),approvedBy:n.name}:X)),se(`${W.po} approved", "X.id===W.id?{...X,status:\"approved\",approved:!0,approvedAt:new Date().toISOString(),approvedDate:Lt(),approvedBy:n.name}:X)),se(`${W.po} approved")
rep("Je=W=>{Oa(F=>", "Je=W=>{/* patch PAYFULL */if(W.type===\"sub\"&&window._gcPartPaid&&window._gcPartPaid.pay){window._gcPartPaid.pay(W.id,{shown:window._gcPartPaid(W).left,method:\"check\",by:n.name}).then(function(r){se(r.ok?(W.po||W.sub||\"Bill\")+\" marked paid\":r.error)});return}Oa(F=>")
rep('onClick:()=>{window._gcFoAsk("Unmark paid? This will revert to approved.","Yes")', 'onClick:()=>{/* patch PAYFULL */if(W.type==="sub"&&window._gcPartPaid&&window._gcPartPaid.takeOff&&window._gcPartPaid.takeOff(W.id))return;window._gcFoAsk("Unmark paid? This will revert to approved.","Yes")')
# ── bills that were lost on the way in
rep("window._gcApplySync=function(k,v){if(x.current[k]){", "window._gcApplySync=function(k,v){if(k===\"invoices\")k=\"invs\";/* patch PAYFULL: the invoices list has one name here */if(x.current[k]){")
rep("status:'pending_pm', pm:job.pm||myName(), photo:photoData||'', enteredBy:myName(), enteredAt:new Date().toISOString(), manual:(kind==='manual') };\n          invs.unshift(inv);\n          if(window._gcApplySync) window._gcApplySync('invoices', invs);", """status:'received', invNum:v('_ifNum'), desc:v('_ifDesc'), subId:(((window._crm&&window._crm.subs)||[]).filter(function(x){ return x && (x.name===subName || x.company===subName); })[0]||{}).id||'', recvDate:(window._gcSubPay?window._gcSubPay.today():v('_ifDate')), pm:job.pm||myName(), photo:photoData||'', enteredBy:myName(), enteredAt:new Date().toISOString(), createdAt:new Date().toISOString(), updatedAt:new Date().toISOString(), manual:(kind==='manual') };
          /* patch PAYFULL: saved the way every bill is saved (this computer and the cloud) */
          if(window._setInvoices) window._setInvoices(function(l){ l=Array.isArray(l)?l:[]; var nx=l.some(function(x){ return x && x.id===id; })?l:[inv].concat(l); try{ if(window.idbSet) window.idbSet('invs', nx); }catch(e){} try{ if(window._supaUpsert) window._supaUpsert('invs', nx); }catch(e){} return nx; });
          else { invs.unshift(inv); if(window._gcApplySync) window._gcApplySync('invs', invs); }""")
rep("q.unshift({ id:id, jobId:job.id, pid:job.id, job:job.name, sub:subName, amount:amount, pm:job.pm||myName(), status:'pending_pm', at:new Date().toISOString() });", "q.unshift({ id:id, invId:id, jobId:job.id, pid:job.id, job:job.name, sub:subName, amount:amount, amt:amount, desc:v('_ifDesc'), pm:job.pm||myName(), pmName:(window._gcSubPay?window._gcSubPay.pmOf(inv):job.pm)||'', matched:true, status:'pending_pm', at:new Date().toISOString(), createdAt:Date.now() });   /* patch PAYFULL */")
rep("      if (pid && !proj(pid) && ev.kind !== 'paper' && ev.kind !== 'lang') continue;    /* that job is not on this computer yet */", """      var lost = !!pid && ev.kind === 'invoice' && !proj(pid) && Date.now() - LOADED > 90000 && Date.now() - Date.parse(ev.created_at || 0) > 36e5;   /* patch PAYFULL: an invoice for a job that is gone from the list comes in without a job (the office picks one), it is never left out */
      if (pid && !proj(pid) && !lost && ev.kind !== 'paper' && ev.kind !== 'lang') continue;    /* that job is not on this computer yet */
      if (lost) { if (window._gcSubPay && window._gcSubPay.task) window._gcSubPay.task('SUBNOJOB_' + ev.id, 'Pick a job for a sub bill: ' + nm, 'Its job is not in the list any more' + (d.jobName ? ' (' + s(d.jobName) + ')' : '') + '. It waits in the sub invoices without a job.'); pid = ''; }""")
rep("""          if (d.notOnJob === true) { var sij""", """          if (lost) { invs[invs.length - 1].desc = 'Its job is not in the list any more, pick the job. ' + invs[invs.length - 1].desc; invs[invs.length - 1].wasPid = s(ev.project_id); }   /* patch PAYFULL */
          if (d.notOnJob === true) { var sij""")
# Complete & Invoice: only what is left of the bid, and the sub by its record
rep('Oa(function(a){return[{id:$t("INV"),pid:_p.id,type:"sub",sub:_sub,po:_po,amt:parseFloat(_amt)||0,', 'var _bl=window._gcSubPay&&window._gcSubPay.bidLeft?window._gcSubPay.bidLeft(_p,_sub,H.subId||H.vendorId):{bid:parseFloat(_amt)||0,left:parseFloat(_amt)||0,subId:""};/* patch PAYFULL: never more than what is left of the bid */if(_bl.bid>0&&!(_bl.left>.004)){se("\\u2705 "+H.title+" complete \\u2014 the whole bid of "+_sub+" is billed already, no new bill");return}var _nid=$t("INV");if(!(_bl.left>0)&&window._gcSubPay&&window._gcSubPay.task)window._gcSubPay.task("SUBAMT_"+_nid,"Put in the amount of a sub bill: "+_sub,H.title+" on "+(_p.name||"")+" is complete, but no bid of this sub is on the job. Payroll > Sub check run > Not on this list yet.");Oa(function(a){return[{id:_nid,subId:_bl.subId,needsAmount:!(_bl.left>0),pid:_p.id,type:"sub",sub:_sub,po:_po,amt:_bl.left||0,')
# ── 1099: what was really paid, once
between("    if(mode==='out'){\n      // Money GrayCo PAID to subs/vendors (1099-NEC we issue)\n", "      // 4) patch DAYRATE:", """    if(mode==='out'){
      // Money GrayCo PAID to subs (1099-NEC we issue)
      // patch PAYFULL: payments only, each one once, one line per sub (window._gcPaidToSubs); a card payment is reported by the card company
      if(window._gcPaidToSubs) window._gcPaidToSubs(year, _scope==='mine' ? _myJobIds : null).forEach(function(x){ var k=norm(x.name); if(!totals[k]) totals[k]={amount:0,count:0}; totals[k].amount+=x.amount; totals[k].count+=x.count; });
      // 4) patch DAYRATE:""")
rep("var _1099count = Object.values(_subsPaid).filter(function(v){return v>=600;}).length;", "var _1099count = (window._gcPaidToSubs ? window._gcPaidToSubs(_yr).map(function(x){ return x.amount; }) : Object.values(_subsPaid)).filter(function(v){return v>=600;}).length;   /* patch PAYFULL */")
rep("String(L.payType)!=='day_rate' || !isLine1099(L) || !(n2(L.gross)>0)) return;", "!isLine1099(L) || !(n2(L.gross)>0)) return;   /* patch PAYFULL: every line paid as 1099 */")

rep("    try { if (window._gcSubPayHold) c = window._gcSubPayHold(iv, c) || c; } catch (e) {}   /* patch SUBREVIEW", "    /* the lien waiver and an admin's OK for an expired COI are part of that answer */   /* patch SUBREVIEW")
rep("    if((s.requireCompliance || c.davis) && !c.ok){ row.why=c.note;", "    if(!c.ok){ row.why=c.note;")
rep("""      rg.forEach(function(r){
        if(!r || (r.type||'')==='income') return;
        var a=parseFloat(r.amount!=null?r.amount:r.amt)||0; if(a<=0) return;
        var y=(r.date||'').slice(0,4); if(String(yr)!==y) return;
        var who=(r.payee||r.sub||'').trim(); if(!who) return;
        paidTo[""", """      if(window._gcPaidToSubs) window._gcPaidToSubs(yr).forEach(function(x){ if(!x.w9) paidTo[x.name.toLowerCase()]={name:x.name, total:x.amount}; });   /* patch PAYFULL: the same total as the 1099 report */
      else rg.forEach(function(r){
        if(!r || (r.type||'')==='income') return;
        var a=parseFloat(r.amount!=null?r.amount:r.amt)||0; if(a<=0) return;
        var y=(r.date||'').slice(0,4); if(String(yr)!==y) return;
        var who=(r.payee||r.sub||'').trim(); if(!who) return;
        paidTo[""")
# ── 4. hours and our own payroll math ──
rep("window._gcPayrollYTD = ytdFor;", """window._gcPayrollYTD = ytdFor;
/* patch PAYFULL: a check ADP pays keeps the CRM's own figures beside it (L.our, worked out when the run was approved): the year totals, the wage bases and the
   check against ADP read them. The check itself, the books and the ADP file do not change. */
function mathOf(L){ return L && L.our && !(n2(L.fed)||n2(L.ss)||n2(L.med)||n2(L.net)) ? Object.assign({}, L, L.our) : L; }""")
rep("      if(!L || L.status==='denied') return;\n      if(String(L.empId||L.name)!==String(empKey)) return;\n", "      if(!L || L.status==='denied') return;\n      if(String(L.empId||L.name)!==String(empKey) && String(L.name||'').trim().toLowerCase()!==String(empKey).trim().toLowerCase()) return;\n      L=mathOf(L);   /* patch PAYFULL */\n")
rep("  runs:runs, saveRuns:saveRuns, ytdFor:ytdFor,", "  math:mathOf, runs:runs, saveRuns:saveRuns, ytdFor:ytdFor,")
rep("      var k=L.empId||L.name;\n      var e=byEmp[k]||(byEmp[k]={name:L.name,gross:0,", "      L=P.math(L); var _nk=String(L.name||'').trim().toLowerCase(), k=Object.keys(byEmp).filter(function(x){ return _nk && String(byEmp[x].name||'').trim().toLowerCase()===_nk; })[0]||L.empId||L.name;   /* patch PAYFULL: our own figures of a check ADP paid; one row per person */\n      var e=byEmp[k]||(byEmp[k]={ssW:0,medW:0,name:L.name,gross:0,")
rep("      e.futa+=n2(L.futa); e.suta+=n2(L.suta); e.checks++;\n", "      e.futa+=n2(L.futa); e.suta+=n2(L.suta); e.checks++; e.ssW+=n2(L.ssWages!=null?L.ssWages:L.gross); e.medW+=n2(L.medWages!=null?L.medWages:L.gross);\n")
rep("(r.lines||[]).forEach(function(L){ if(L.status!=='denied') q[qq]+=n2(L.fed)+n2(L.ss)*2", "(r.lines||[]).forEach(function(L){ L=P.math(L); if(L && L.status!=='denied') q[qq]+=n2(L.fed)+n2(L.ss)*2")
rep("'State','Net','Employer tax']];\n  Object.keys(byEmp)", "'State','Net','Employer tax','Social Security wages','Medicare wages']];   /* patch PAYFULL */\n  Object.keys(byEmp)")
rep("e.net.toFixed(2),r2(e.erSS+e.erMed+e.futa+e.suta).toFixed(2)]);\n  });\n  rows.push([]);", "e.net.toFixed(2),r2(e.erSS+e.erMed+e.futa+e.suta).toFixed(2),r2(e.ssW).toFixed(2),r2(e.medW).toFixed(2)]);\n  });\n  rows.push([]);")
rep("    if(L.gross>0 || manual!=null) lines.push(L); else if(n2(L.hours)+n2(L.otHours)>0) S.noRate.push({ name:L.name||pr.name, hours:r2(n2(L.hours)+n2(L.otHours)) });\n  }\n", """    if(L.gross>0 || manual!=null) lines.push(L); else if(n2(L.hours)+n2(L.otHours)>0) S.noRate.push({ name:L.name||pr.name, hours:r2(n2(L.hours)+n2(L.otHours)) });
  }
  /* patch PAYFULL: somebody who left during the period is still owed the last hours on the clock */
  try{ var _lv=window._gcPayExactCore.leavers(await P.profiles(), function(p){ return !!(window._gc1099&&window._gc1099.skipPay(p)); });
    for(var _li=0;_li<_lv.length;_li++){ var _lp=_lv[_li], _ly=P.ytdFor(all, _lp.userId||_lp.name, year, S.payDate), _lL=await P.computeLine(_lp, S.from, S.to, set, _ly, S.manual[_lp.userId||_lp.name], { commMethod:S.commMethod||'', payDate:S.payDate }); _lL.ytdBefore=_ly; if(_lL.gross>0){ _lL.lastHours=true; lines.push(_lL); } else if(n2(_lL.hours)+n2(_lL.otHours)>0) S.noRate.push({ name:_lL.name, hours:r2(n2(_lL.hours)+n2(_lL.otHours)) }); } }catch(_lE){}
""")
rep("    if (r.frozen) out.paid.push(nm); else if (!h.days.length && !h.open.length && !h.needs.length) out.none.push(nm);\n  }\n", """    if (r.frozen) out.paid.push(nm); else if (!h.days.length && !h.open.length && !h.needs.length) out.none.push(nm);
  }
  /* patch PAYFULL: people who left with hours in this period, and clock entries of somebody who is not on the payroll list */
  out.left = []; out.strangers = [];
  try { var all = await p.profiles(), sk = function(x){ return !!(W._gc1099 && W._gc1099.skipPay(x)); }, lv = X().leavers(all, sk);
    for (var j = 0; j < lv.length; j++) { var q = await p.clockPay(lv[j], from, to, payDate), g = q.hours; g.needs.forEach(function(x){ out.needs.push(Object.assign({ name: lv[j].name }, x)); }); if (!q.frozen && (g.days.length || g.needs.length)) out.left.push(lv[j].name); }
    var T = W._gcTimeClock, rows = T && T.list ? X().punches([await T.list()], function(id){ return !!(W._gcIsTombstoned && W._gcIsTombstoned('timesheets', id)); }) : [];
    out.strangers = X().strangers({ rows: rows, profs: all, users: (W._crm && W._crm.users) || [], from: from, to: to, skip: function(u){ return sk(u) || s(u.employment) === '1099'; } }); } catch (e) {}
""")
rep("  if (c.paid.length) l.push('<div data-px-paid=", "  if ((c.left || []).length) l.push('<div data-px-left=\"' + c.left.length + '\"><b>Left the company, last hours:</b> ' + c.left.map(esc).join(', ') + '</div>');   /* patch PAYFULL */\n  if ((c.strangers || []).length) l.push('<div data-px-strangers=\"' + c.strangers.length + '\" style=\"color:#92400e\"><b>Clocked hours, not on this payroll:</b> ' + c.strangers.map(function(x){ return esc(x.name) + ' (' + x.days + (x.days === 1 ? ' day)' : ' days)'); }).join(', ') + '. Set up the pay on the Employees tab, then press Calculate payroll again.</div>');\n  if (c.paid.length) l.push('<div data-px-paid=")
rep("var q = profs[k]; if (q.active === false || s(q.payType) !== 'hourly' || seen[s(q.id)]", "var q = profs[k]; if ((q.active === false && X().leavers(profs).indexOf(q) < 0) || s(q.payType) !== 'hourly' || seen[s(q.id)]")
# Timesheets → + Add time: the employee is one of the people here (an unknown name would never be paid)
rep('<input id="_tsU" placeholder="name" style="', '<input id="_tsU" placeholder="name" list="_tsUl" autocomplete="off" style="')
rep("""color:#fff;width:120px;"></div>'
      +'<div><div style="font-size:10px;color:#9db4cf;">DATE""", """color:#fff;width:120px;"><datalist id="_tsUl">'+_tsNames().map(function(n){ return '<option value="'+String(n).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')+'">'; }).join('')+'</datalist></div>'   /* patch PAYFULL */
      +'<div><div style="font-size:10px;color:#9db4cf;">DATE""")
rep("  window._gcOpenTimesheets = async function(){\n", "  function _tsNames(){ var o={}; ((window._crm&&window._crm.users)||[]).forEach(function(u){ if(u && u.name && u.active!==false && u.deleted!==true) o[String(u.name).trim()]=1; }); return Object.keys(o).sort(); }   /* patch PAYFULL */\n  window._gcOpenTimesheets = async function(){\n")
rep("        if(!u||!d){ alert('Enter at least an employee name and date.'); return; }\n", "        if(!u||!d){ alert('Enter at least an employee name and date.'); return; }\n        { var _tn=_tsNames(), _tm=_tn.filter(function(n){ return n.toLowerCase()===u.toLowerCase(); })[0]; if(_tn.length && !_tm){ var _tb=box.querySelector('#_tsU'); _tb.style.borderColor='#fbbf24'; if(window._gcToast) window._gcToast('Pick the employee from the list. Hours under another name are not paid.'); _tb.focus(); return; } if(_tm) u=_tm; }   /* patch PAYFULL */\n")
# a run ADP has: void, never deleted
rep("  if(isAdmin()) return { del:true, voidIt:false, why:'' };\n", "  if(r.adpSentAt) return isAdmin() ? { del:false, voidIt:true, why:'This run went to ADP — void it instead of deleting it.' } : { del:false, voidIt:false, why:'This run went to ADP. An admin can void it.' };   /* patch PAYFULL */\n  if(isAdmin()) return { del:true, voidIt:false, why:'' };\n")
# 941 worksheet: our own figures of the checks ADP paid
F941 = ("      if(!L || L.status==='denied') return;\n      var k=lineKind(L), key=s(L.empId||L.name)", "      if(!L || L.status==='denied') return;\n      if(window.__GC_PAY && window.__GC_PAY.math) L=window.__GC_PAY.math(L);   /* patch PAYFULL: our own figures of a check ADP paid */\n      var k=lineKind(L), key=s(L.empId||L.name)")
rep(*F941); _f = rd(F('tools', 'f941_tail.js'))
if 'patch PAYFULL' not in _f: assert _f.count(F941[0]) == 1; wr(F('tools', 'f941_tail.js'), _f.replace(*F941))
# ── ADP hand-off: corrections, two rates, every approved check of the period
rep("codes: { dayRate: 'DAY', commission: 'C', bonus: 'B', reimbursement: 'R', salary: '' },", "codes: { dayRate: 'DAY', commission: 'C', bonus: 'B', reimbursement: 'R', salary: '', correction: '' },")
rep("  if (row.gone) f.push('No longer on the payroll employee list');\n", """  if (row.gone) f.push('No longer on the payroll employee list');
  /* patch PAYFULL: pay the hours columns do not say. The CRM's own note never clears these, a note of the office does */
  if (n2(row.correction) && !(CFG_NOW && s(CFG_NOW.codes.correction))) f.push('Correction of ' + money(row.correction) + ' for an earlier period is not in the file: enter the correction code (ADP file settings), or enter it in ADP by hand and write a note');
  if ((row.rates || []).length > 1) f.push('Two pay rates (' + row.rates.map(function(x){ return hrs(x.hours) + ' h at ' + money(x.rate); }).join(', ') + '): the file has hours only. Enter this pay in ADP by hand, then write a note');
  if ((row.also || []).length) f.push('Also on another approved run of this period (' + row.also.map(function(x){ return money(x.gross); }).join(', ') + '): look at both, then write a note');
""")
rep("return r && flagsFor(r).length && !s(r.notes); }); }", "return r && flagsFor(r).length && (!s(r.notes) || s(r.notes) === s(r.payNote)); }); }")
rep("['bonus', 'bonus'], ['reimbursement', 'reimbursement'], ['salary', 'salary']].forEach(", "['bonus', 'bonus'], ['correction', 'correction'], ['reimbursement', 'reimbursement'], ['salary', 'salary']].forEach(")
rep("['bonus', 'bonus'], ['reimbursement', 'reimbursement']].forEach(function(p){ var c = s(cfg.codes", "['bonus', 'bonus'], ['correction', 'correction'], ['reimbursement', 'reimbursement']].forEach(function(p){ var c = s(cfg.codes")
rep("    + fld('Reimbursement code', 'codes.reimbursement', cfg.codes.reimbursement)", "    + fld('Correction code (pay of an earlier period)', 'codes.correction', cfg.codes.correction)   /* patch PAYFULL */\n    + fld('Reimbursement code', 'codes.reimbursement', cfg.codes.reimbursement)")
rep("if (!per.rows) { body.innerHTML = '<div style=\"' + C.card + '\">Pulling hours and pay from the CRM…</div>'; per.rows = await build(per, cfg); }", """if (!per.rows || (per.status === 'draft' && W._gcPayReview && W._gcPayReview.adpBuild)) { if (!per.rows) body.innerHTML = '<div style="' + C.card + '">Pulling hours and pay from the CRM…</div>'; var _nr = await build(per, cfg); if (_nr.length || !per.rows) per.rows = _nr; }   /* patch PAYFULL: a draft shows every check that is approved by now; notes and ticks stay */
  if (W._gcPayReview && W._gcPayReview.adpWait) await W._gcPayReview.adpWait(per);""")
rep("['bonus', 'Bonus'], ['reimbursement', 'Reimburse']];", "['bonus', 'Bonus'], ['correction', 'Correction'], ['reimbursement', 'Reimburse']];")
rep("(r.setHours ? ' · set hours, no clock-ins' : '')", "(r.setHours ? ' · set hours, no clock-ins' : '') + (n2(r.gross) ? '<br>' + (r.payType === 'hourly' && n2(r.regHours) + n2(r.otHours) ? hrs(r.regHours) + (n2(r.otHours) ? ' + ' + hrs(r.otHours) : '') + ' h' + ((r.rates || []).length > 1 ? ' at ' + r.rates.map(function(x){ return money(x.rate); }).join(' and ') : n2(r.rate) ? ' at ' + money(r.rate) : '') + ' = ' : '') + 'gross ' + money(r.gross) : '')")
rep("cell(i, c[0], n2(r[c[0]]) ? r2(r[c[0]]) : '', edit && !r.fromRun, 70)", "cell(i, c[0], n2(r[c[0]]) ? r2(r[c[0]]) : '', edit && !r.fromRun && EDITABLE.indexOf(c[0]) >= 0, 70)")
rep("(open.length ? ' disabled title=\"Clear the flags first\"' : '') + '>Mark Ready</button>'", "(open.length || (per.pending || []).length ? ' disabled title=\"' + (open.length ? 'Clear the flags first' : 'Someone still waits for approval') + '\"' : '') + '>Mark Ready</button>'")
rep("      if (to === 'ready' && openFlags(per.rows).length) {", "      if (to === 'ready' && (per.pending || []).length) { say('Still waiting for approval: ' + per.pending.join(', ') + '. Approve or deny first.', true); return render(body); }   /* patch PAYFULL */\n      if (to === 'ready' && openFlags(per.rows).length) {")
rep("      move(per, to); await savePer(cfg, per); say('Marked ' + STATUS_LABEL[to] + '.'); return render(body);\n", "      var wasSt = per.status; move(per, to); await savePer(cfg, per); try { if (W._gcPayReview && W._gcPayReview.adpMark) await W._gcPayReview.adpMark(per, to, wasSt); } catch (e) {}   /* patch PAYFULL: the run itself says so too */\n      say('Marked ' + STATUS_LABEL[to] + '.'); return render(body);\n")
rep("    + (isAdmin() ? fileCard(cfg) : '')\n    + guideCard();", "    + (isAdmin() ? fileCard(cfg) : '')\n    + (W._gcAdpCheck ? W._gcAdpCheck.row(cfg) : '')   /* patch PAYFULL: Check ADP against our math */\n    + guideCard();")
rep("          if(!L || L.status==='denied') return;\n          out.payroll.push({ runId:r.id,", "          if(!L || L.status==='denied' || !(n2(L.net)>0)) return;   /* patch PAYFULL: ADP pays the others, there is no check to write */\n          out.payroll.push({ runId:r.id,")
#@@STAGE5@@


i = t.rindex('</script>') + len('</script>'); i = t.index('\n', i) + 1 if '\n' in t[i:] else i
t = t[:i] + TAIL + t[i:]
wr(F('index.html'), t)
i = t.index('var SUB_SCHED = {'); i = t.index('>', t.rindex('<script', 0, i)) + 1; wr(F('tools', 'adppay_block.js'), t[i:t.index('</script>', i)].lstrip('\n'))
i = t.index('id="gc-patch-partpaid"'); i = t.index('>', i) + 1; wr(F('tools', 'partpaid_block.js'), t[i:t.index('</script>', i)])
print('patched')
