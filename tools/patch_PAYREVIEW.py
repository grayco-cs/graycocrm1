#!/usr/bin/env python3
"""patch PAYREVIEW — payroll & time, ADP pays (owner decisions 12/14, review 7).
  · every 2 weeks (the first period start = Admin setting in Payroll → Settings, "confirm with ADP")
  · ADP gets gross pay + hours only, from the APPROVED run's frozen snapshot, one file per company code
  · the server builds the draft (6 AM the day after the cut-off) — the page's Thursday auto-draft stands down
  · forgotten clock-out → 5:00 PM + office card (server); commission: one calculator, paid when the customer pays
Copies netlify/functions/_lib/payreview.js to /payreview-core.js (the page and the server use the same rules) and loads /payreview-ui.js.
Idempotent: asserts each anchor once, adds marker id="gc-patch-payreview", prints "already patched" on rerun (the core copy is refreshed).
Usage: python3 tools/patch_PAYREVIEW.py [index.html]"""
import os, sys, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
shutil.copyfile(os.path.join(ROOT, 'netlify', 'functions', '_lib', 'payreview.js'), os.path.join(os.path.dirname(os.path.abspath(path)), 'payreview-core.js'))
src = open(path, encoding='utf-8').read()
MARK = 'id="gc-patch-payreview"'
if MARK in src:
    print('already patched'); sys.exit(0)
def once(a, b):
    global src
    n = src.count(a)
    assert n == 1, 'anchor found %d times: %r' % (n, a[:100])
    src = src.replace(a, b)

# 1 · payroll profiles: the company default is EVERY 2 WEEKS now (was forced weekly by AUTO-PAYWEEK); an explicit pick stays
once("""      if(p.period!=='weekly' && p.periodExplicit!==true && (!p.period || p.period==='biweekly')){""",
     """      if(p.period!=='biweekly' && p.periodExplicit!==true && (!p.period || p.period==='weekly')){   /* patch PAYREVIEW (owner 12/14): every 2 weeks */""")
once("""        if(_wf && _wf!=='biweekly' && PERIODS[_wf]){ if(p.period!==_wf){ p.period=_wf; _migChanged=true; } }
        else { p.period='weekly'; _migChanged=true; }""",
     """        if(_wf && _wf!=='weekly' && _wf!=='biweekly' && PERIODS[_wf]){ if(p.period!==_wf){ p.period=_wf; _migChanged=true; } }
        else { p.period='biweekly'; p.updatedAt=new Date().toISOString(); _migChanged=true; }   /* patch PAYREVIEW */""")

# 2 · "one period back / ahead" steps are 14 days now
once("if(c&&back) c=window._gcPayPeriodFor(P.addDays(c.payday,-7))", "if(c&&back) c=window._gcPayPeriodFor(P.addDays(c.payday,-14))")
once("return window._gcPayPeriodFor(ymd(new Date(d(c.payday).getTime()+7*86400000)));", "return window._gcPayPeriodFor(ymd(new Date(d(c.payday).getTime()+14*86400000)));")
once("var prevEnd=new Date(d(cur.payday).getTime()-7*86400000);", "var prevEnd=new Date(d(cur.payday).getTime()-14*86400000);   /* patch PAYREVIEW: every 2 weeks */")
once("getTime()-7*86400000).toISOString().slice(0,10)):cur;", "getTime()-14*86400000).toISOString().slice(0,10)):cur;")
once("new Date(end.getTime()-7*86400000*i)", "new Date(end.getTime()-14*86400000*i)")
once("var _nx=window._gcPayPeriodFor(plusDays(c.nominal||c.payday, 7));", "var _nx=window._gcPayPeriodFor(plusDays(c.nominal||c.payday, 14));")
once("return plusDays(c.payday, 7);            // pay runs are weekly", "return plusDays(c.payday, 14);            // pay runs are every 2 weeks (patch PAYREVIEW)")
once("W._gcPayPeriodFor(addDays(c.payday,-7)); if(p && p.end) return p;", "W._gcPayPeriodFor(addDays(c.payday,-14)); if(p && p.end) return p;")

# 3 · Payroll → Settings: the first period start (admin) + the words
once("""Payroll is every week. Run Payroll, Enter a week by hand, the automatic draft, timesheet hours and overtime weeks all use this week and check date. Runs already saved keep their dates.""",
     """Payroll is every 2 weeks (owner 12/14): two of these work weeks per check; overtime is per work week. Run Payroll, Enter by hand, the server draft, timesheet hours and the ADP hand-off all use it. Runs already saved keep their dates.""")
once("""            +'</select></td></tr>'; })()
    +'</table>'""",
     """            +'</select></td></tr>'; })()
      +(window._gcPayReview ? window._gcPayReview.settingsRowHtml(s, CSS) : '')   /* patch PAYREVIEW: the first period start date (admin) */
    +'</table>'""")
once("""out.weekStartDay=_sc.weekStartDay; out.payLagDays=_sc.payLagDays; out.hoursCutoffDay=_sc.endDay; }   /* patch PAYWEEK */""",
     """out.weekStartDay=_sc.weekStartDay; out.payLagDays=_sc.payLagDays; out.hoursCutoffDay=_sc.endDay; }   /* patch PAYWEEK */
    try{ if(window._gcPayReview) window._gcPayReview.readSettings(body, out); }catch(_prE){}   /* patch PAYREVIEW */""")
once("""'Hourly staff still clocked in after 5 PM Central with no CRM activity this many minutes are clocked out at their last activity (marked auto clock-out; 10–240, default 30)'""",
     """'Hourly staff still clocked in after 5 PM Central with no CRM activity after 5 PM are clocked out AT 5:00 PM once this many minutes have passed, and the office gets a ⏱ Check clock-out card (owner 12/14). Someone who clocked in after 5 PM is never clocked out. 10–240, default 30'""")

# 4 · Run Payroll: gross pay + hours (ADP does taxes) — the withholding / net columns are hidden, the employer-tax card replaced by a note
once("""      +'<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;">'
      +'<thead><tr style="background:#f8fafc;">'
        +'<th style="'+CSS.th+'">Employee</th><th style="'+CSS.th+'text-align:right;">Hours</th>'""",
     """      +'<div style="overflow-x:auto;"><table data-pr-lines="1" style="width:100%;border-collapse:collapse;">'   /* patch PAYREVIEW: columns 4–8 (withholding, net) hidden — ADP figures them */
      +'<thead><tr style="background:#f8fafc;">'
        +'<th style="'+CSS.th+'">Employee</th><th style="'+CSS.th+'text-align:right;">Hours</th>'""")
once("""    + employerCard(t)
    + '<div id="_gcPcRun"></div>';""",
     """    + ((window._gcPayReview && window._gcPayReview.grossOnly()) ? window._gcPayReview.grossOnlyNote() : employerCard(t))   /* patch PAYREVIEW */
    + '<div id="_gcPcRun"></div>';""")

# 5 · approving a run freezes what goes to ADP (both approve paths)
once("""r.reopenedForEdit=''; r.reopenBooked=false; }
  await P.saveRuns(all);""",
     """r.reopenedForEdit=''; r.reopenBooked=false; }
  try{ if(window._gcPayReview) window._gcPayReview.freeze(r); }catch(_prE){}   /* patch PAYREVIEW: the ADP snapshot (never rebuilt) */
  await P.saveRuns(all);""")
once("""  run.updatedAt = new Date().toISOString();
  if(may.as==='office'){""",
     """  run.updatedAt = new Date().toISOString();
  try{ if(window._gcPayReview) window._gcPayReview.freeze(run); }catch(_prE){}   /* patch PAYREVIEW: the ADP snapshot (never rebuilt) */
  if(may.as==='office'){""")

# 6 · the page's Thursday auto-draft stands down: the server makes the draft (6 AM the day after the cut-off); the console can still force one
once("""  var P = W.__GC_PAY; if (!P || busy) return { skipped: 'payroll is not ready on this computer' };""",
     """  if (!force) return { skipped: 'the server makes the payroll draft now (6 AM the day after the cut-off, every 2 weeks — patch PAYREVIEW)' };
  var P = W.__GC_PAY; if (!P || busy) return { skipped: 'payroll is not ready on this computer' };""")

# 7 · ADP hand-off: the schedule is the CRM's, the sheet is the approved run's snapshot, one file per company code, the server drafts
once("""  c.includeBank = a.includeBank === true;
  return c;""",
     """  c.includeBank = a.includeBank === true;
  try { if (W._gcPayReview && W._gcPayReview.adpSched) Object.assign(c, W._gcPayReview.adpSched()); } catch (e) {}   /* patch PAYREVIEW: the CRM's every-2-weeks schedule */
  return c;""")
once("""async function build(per, cfg){
  var p = P(), set = await p.settings(), runs = [];""",
     """async function build(per, cfg){ if (W._gcPayReview && W._gcPayReview.adpBuild) return W._gcPayReview.adpBuild(per, cfg); return build0(per, cfg); }   /* patch PAYREVIEW: the approved run's frozen snapshot, never rebuilt */
async function build0(per, cfg){
  var p = P(), set = await p.settings(), runs = [];""")
once("""function scheduleCard(cfg){
  var a = isAdmin(), dis = a ? '' : ' disabled';""",
     """function scheduleCard(cfg){ if (W._gcPayReview && W._gcPayReview.scheduleCardHtml) return W._gcPayReview.scheduleCardHtml(cfg, C) + W._gcPayReview.draftsHtml(); return scheduleCard0(cfg); }   /* patch PAYREVIEW */
function scheduleCard0(cfg){
  var a = isAdmin(), dis = a ? '' : ' disabled';""")
once("""    + guideCard();
  wire(body, cfg);""",
     """    + guideCard();
  wire(body, cfg);
  try { if (W._gcPayReview) W._gcPayReview.draftsMount(body); } catch (e) {}   /* patch PAYREVIEW: the server's payroll drafts */""")
once("""    + (open.length ? '<div data-adp-flags="' + open.length + '" style="' + C.warn + '">'""",
     """    + (W._gcPayReview ? W._gcPayReview.periodNote(per) : '')   /* patch PAYREVIEW */
    + (open.length ? '<div data-adp-flags="' + open.length + '" style="' + C.warn + '">'""")
once("""        + cols.map(function(c){ return cell(i, c[0], n2(r[c[0]]) ? r2(r[c[0]]) : '', edit, 70); }).join('')""",
     """        + cols.map(function(c){ return cell(i, c[0], n2(r[c[0]]) ? r2(r[c[0]]) : '', edit && !r.fromRun, 70); }).join('')   /* patch PAYREVIEW: the approved numbers are not typed over */""")
once("""<button data-adp="pull" style="' + C.btn2 + '">Pull again from the CRM</button>""",
     """<button data-adp="pull" style="' + C.btn2 + '">Reload from the approved run</button>""")
once("""    if (a === 'pull') { per.rows = await build(per, cfg); await savePer(cfg, per); say('Pulled again from the CRM; your typed changes were kept.'); return render(body); }""",
     """    if (a === 'pull') { per.rows = await build(per, cfg); await savePer(cfg, per); say('Reloaded from the approved run; your notes were kept.'); return render(body); }""")
once("""      var t = exportTable(cfg, per, bank); bank = null;
      download(t.fileName, t.csv);""",
     """      if (W._gcPayReview) cfg = await loadCfg();   /* patch PAYREVIEW: the latest company codes (another computer may have set them) */
      var t = (W._gcPayReview && W._gcPayReview.adpFiles) ? W._gcPayReview.adpFiles(cfg, per, bank, exportTable) : exportTable(cfg, per, bank); bank = null;   /* patch PAYREVIEW: one file per company code */
      if (t.blocked) { say(t.blocked, true); return render(body); }
      (t.files || [t]).forEach(function(f){ download(f.fileName, f.csv); });""")
once("""    + '<label style="display:block;margin-top:10px;font-size:12px;"><input type="checkbox" id="_adpIncBank"'""",
     """    + (W._gcPayReview ? W._gcPayReview.companiesHtml(cfg, people, C) : '')   /* patch PAYREVIEW: one file per company code */
    + '<label style="display:block;margin-top:10px;font-size:12px;"><input type="checkbox" id="_adpIncBank"'""")
once("""      cfg.includeBank = !!body.querySelector('#_adpIncBank').checked;""",
     """      cfg.includeBank = !!body.querySelector('#_adpIncBank').checked;
      if (W._gcPayReview) W._gcPayReview.readCompanies(body, cfg);   /* patch PAYREVIEW */""")

once('<button data-adp="open" data-id="\' + esc(p.id) + \'" data-pay="\' + esc(p.payDate) + \'"',
     '<button data-adp="open" data-id="\' + esc(p.id) + \'" data-pay="\' + esc(p.nominal || p.payDate) + \'"')   # a holiday-moved pay date opens its own period (by the scheduled date)

once("Hours come from the time clock, days from the clock / daily logs / schedule, commission from collected payments. ' + (edit ? 'Change any number; the CRM keeps what you typed when you pull again.' : 'Locked — move it back to Draft to change it.')",
     "Every number comes from the approved payroll run (frozen when it was approved) — gross pay and hours only. ' + (edit ? 'Write notes or untick someone; to change a number, fix the run and approve it again.' : 'Locked — move it back to Draft to change it.')")

# 8 · srvapply: the approved payroll draft is saved by a payroll computer (async)
once("""    if (!probe || (a.op === 'create_invoice' && typeof W._setInvoices !== 'function')) return;   /* not on this computer yet */""",
     """    if (a.op === 'create_payroll_run') probe = (typeof W._gcPayReviewApply === 'function' && W.__GC_PAY && W.__GC_PAY.canSee && W.__GC_PAY.canSee()) ? a : null;   /* patch PAYREVIEW: payroll computers only */
    if (!probe || (a.op === 'create_invoice' && typeof W._setInvoices !== 'function')) return;   /* not on this computer yet */""")
once("""      var res = null; try { res = srvApplyOne(r.item || a); } catch (e) { res = { ok: false, note: String(e && e.message || e) }; }
      if (!res) res = { ok: false, note: 'the record is not on this computer' };
      return call('POST', { op: 'apply_done', id: a.id, result: res }).then(""",
     """      var res = null, it = r.item || a; try { res = it.op === 'create_payroll_run' ? W._gcPayReviewApply(it) : srvApplyOne(it); } catch (e) { res = { ok: false, note: String(e && e.message || e) }; }   /* patch PAYREVIEW: may be a promise */
      return Promise.resolve(res).then(function(x){ return x; }, function(e){ return { ok: false, note: String(e && e.message || e) }; }).then(function(res){
      if (!res) res = { ok: false, note: 'the record is not on this computer' };
      return call('POST', { op: 'apply_done', id: a.id, result: res }).then(""")
once("""(res.note || (res.ok ? 'done' : 'failed'))); } catch (e) {} });
    }, function(){ delete APPLYING[a.id]; });""",
     """(res.note || (res.ok ? 'done' : 'failed'))); } catch (e) {} });
      });
    }, function(){ delete APPLYING[a.id]; });""")

# 9 · the office approves the payroll draft card and the clock-out check (owner 12/14) — the same list as office-kinds.js
once('''"portal_signup","w9_reply","lead_good_text","customer_welcome"];''', '''"portal_signup","w9_reply","lead_good_text","customer_welcome","pay_draft","clockout_review"];   /* patch PAYREVIEW */''')

# 10 · ⚡ Automations: the same rows as the server's registry (auto clock-out words; the server's payroll draft)
once("""  ['auto_clockout', 'rec', 'C', 0, 1, 'server', 'Auto clock-out after 5 PM', 'An hourly person still clocked in after 5 PM Central with no CRM activity for 30 minutes (Payroll → Settings) is clocked out at their last activity, marked "auto clock-out (left after 5 PM)"; a To-Do of their own the next morning. Never texts or e-mails.'],   /* STAYIN (owner 12/9) */""",
     """  ['auto_clockout', 'rec', 'C', 0, 1, 'server', 'Auto clock-out after 5 PM', 'An hourly person still clocked in after 5 PM Central with no CRM activity after 5 PM (checked 30 minutes after, Payroll → Settings) is clocked out AT 5:00 PM, marked "auto clock-out (left after 5 PM)", and a ⏱ Check clock-out card goes to the office; a To-Do of their own the next morning. Someone who clocked in at / after 5 PM (or worked late) is never clocked out — flagged only. Never texts or e-mails.'],   /* STAYIN (owner 12/9); PAYREVIEW (owner 12/14): 5:00 PM + office card */
  ['payroll_server_draft', 'rec', 'C', 0, 1, 'server', 'Payroll draft by the server (every 2 weeks)', 'At 6 AM Central the day after each pay-period cut-off the server figures the payroll draft (hours, overtime per work week, salary, commission paid when the customer pays — gross pay and hours only; ADP does taxes) and puts ONE card on ✅ Approvals for the office / an owner. Nothing is paid or sent.'],   /* PAYREVIEW (owner 12/14) */""")

# 11 · Owner Financials commission: the same job-pay-structure rule as the server (payable when the customer pays; 100% complete no longer required)
once("""    var paid = _allPaid && _fullyBilled && _complete && (job._commissionUnlocked!==false);""",
     """    var paid = window._gcPayReviewCore ? window._gcPayReviewCore.commissionPayable({ allPaid:_allPaid, fullyBilled:_fullyBilled, complete:_complete, unlocked:(job._commissionUnlocked!==false) }) : (_allPaid && _fullyBilled && _complete && (job._commissionUnlocked!==false));   /* patch PAYREVIEW (owner 12/14): payable when the customer pays */""")

src = src.rstrip('\n') + '\n<script src="payreview-core.js"></script>   <!-- PAYREVIEW: the payroll rules (the server requires the same file) -->\n<script src="payreview-ui.js" ' + MARK + '></script>   <!-- PAYREVIEW: every 2 weeks, ADP gross + hours from the approved run, one file per company -->\n'
open(path, 'w', encoding='utf-8').write(src)
print('patched PAYREVIEW')
