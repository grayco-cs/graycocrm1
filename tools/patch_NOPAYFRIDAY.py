#!/usr/bin/env python3
"""patch NOPAYFRIDAY — owner 12/18: "Remove that pay on Fridays".
W-2 pay goes out every 2 weeks through ADP (patch PAYBIWEEKLY), so the per-person "Always pay this Friday" choice could not work.
  · Pay structures screen: the "Always pay this Friday" checkbox (and its wiring) is gone
  · window._gcCommissionPayDate: a staff member's date never reads the old setting (gc_always_this_friday is kept, not read for
    staff); a W-2 person is paid on the payday (every 2 weeks) on or after the weekly rule's Friday; a 1099 keeps the weekly Friday;
    a sub's bill (no person) is unchanged
  · 🔎 PM pay check: a commission's stored date is read as the payday it lands on (stored dates are not rewritten)
  · admins (by role): a one-time notice with the count, on Pay structures and the payroll Employees list, until "Got it"
  · the page part = tools/nopayfriday_block.js word for word
Sub pay (weekly, their own "always this Friday", their terms) and 1099 weekly pay are not touched.
Also edits tools/pmpaycheck_tail.js (its word-for-word copy).
Idempotent: marker __GC_NOPAYFRIDAY__, prints "already patched" on a rerun.
Usage: python3 tools/patch_NOPAYFRIDAY.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
TAIL = os.path.join(HERE, 'pmpaycheck_tail.js')
src = open(path, encoding='utf-8').read()
tail = open(TAIL, encoding='utf-8').read()
MARK = '__GC_NOPAYFRIDAY__'

def once(t, a, b, where):
    n = t.count(a)
    assert n == 1, '%s: anchor found %d times: %r' % (where, n, a[:100])
    return t.replace(a, b)

# the PM pay check: the same two edits in the page and in tools/pmpaycheck_tail.js
PM_EDITS = [
    ("    var led = ledgerFor(o.ledger, pm.name, o.projects), sepPaid = [];",
     "    var led = ledgerFor(o.ledger, pm.name, o.projects), sepPaid = [];\n"
     "    if(typeof o.payday === 'function') led.forEach(function(e){ try{ var _pd = ymd(o.payday(e.payDate, pm.prof)); if(_pd && e.payDate) e.payDate = _pd; }catch(_np){} });   /* NOPAYFRIDAY: a commission is due on the payday it lands on (every 2 weeks) — an old off-week Friday date is not \"late\" early */"),
    ("checkQueue:lsJ('gc_check_queue', []), projects:pj, checks:readA() });",
     "checkQueue:lsJ('gc_check_queue', []), projects:pj, checks:readA(),\n"
     "        payday: function(d, prof){ try{ var C = W._gcPayReviewCore; if(C && prof && C.is1099(prof)) return ''; var pp = W._gcPayPeriodFor ? W._gcPayPeriodFor(String(d || '').slice(0, 10)) : null; return pp && pp.payday ? pp.payday : ''; }catch(e){ return ''; } } });   /* NOPAYFRIDAY: the biweekly pay calendar */"),
]
TAIL_MARK = 'NOPAYFRIDAY: a commission is due on the payday'

def pm_patch(t, where):
    if TAIL_MARK in t: return t
    for a, b in PM_EDITS: t = once(t, a, b, where)
    return t

if MARK in src:
    t2 = pm_patch(tail, 'pmpaycheck_tail.js')
    if t2 != tail: open(TAIL, 'w', encoding='utf-8').write(t2)
    print('already patched'); sys.exit(0)

# 1 · the commission date: the old "always this Friday" branch is not read for staff; W-2 → the biweekly payday
src = once(src, """window._gcCommissionPayDate = function(turnedIn, who){
  if(who && window._gcAlwaysThisFriday(who)){ var _d=dt(turnedIn)||new Date(), _p=new Date(_d); _p.setDate(_d.getDate()+((5-_d.getDay()+7)%7));
    return { turnedIn:iso(_d), cutoff:iso(_d), payDate:iso(_p), madeCutoff:true, rule:'Turned in '+iso(_d)+' — '+who+' is always paid this Friday, '+iso(_p)+'.' }; }
  var s=ruleSettings();""",
"""/* __GC_NOPAYFRIDAY__ (owner 12/18): the per-person "always this Friday" is not read for staff any more (W-2 pay goes out every 2 weeks);
   the stored list is kept. A staff member's date → the payday on or after the weekly Friday; no person (a sub's bill) → the weekly Friday. */
window._gcCommissionPayDate = function(turnedIn, who){
  var _r=weekPayDate(turnedIn);
  try{ if(who && window._gcNoPayFri) return window._gcNoPayFri.snap(_r, who); }catch(_np){}
  return _r;
};
function weekPayDate(turnedIn){
  var s=ruleSettings();""", 'index.html')

# 2 · Pay structures: no "Always pay this Friday" checkbox
src = once(src, """      +'<td style="padding:7px 9px;font-size:11.5px;color:#667">'+f.periods+' pay periods a year'
      +' <label style="margin-left:10px;white-space:nowrap"><input type="checkbox" class="_prFri" data-name="'+esc(nm)+'"'+(window._gcAlwaysThisFriday(nm)?' checked':'')+'> Always pay this Friday</label></td></tr>';""",
"""      +'<td style="padding:7px 9px;font-size:11.5px;color:#667">'+f.periods+' pay periods a year</td></tr>';   /* NOPAYFRIDAY: no "always this Friday" (W-2 every 2 weeks) */""", 'index.html')
src = once(src, """  var fris=ov.querySelectorAll('._prFri');
  for(var j=0;j<fris.length;j++){
    fris[j].onchange=function(){
      var nm=this.getAttribute('data-name');
      window._gcSetAlwaysThisFriday(nm, this.checked);
      ov.querySelector('#_prMsg').textContent=nm+(this.checked?' is always paid this Friday.':' follows the Wednesday cut-off.');
    };
  }
  return true;""", """  return true;""", 'index.html')

# 3 · Pay structures: the sample date and words (staff are paid every 2 weeks), and the admins' notice
src = once(src, """  var sample=window._gcCommissionPayDate(today());
""", """  var sample=window._gcCommissionPayDate(today());
  try{ if(window._gcNoPayFri) sample=window._gcNoPayFri.forStaff(sample); }catch(_np){}   /* NOPAYFRIDAY: staff are paid on the payday (every 2 weeks) */
""", 'index.html')
src = once(src, """      +'After Wednesday it waits for the next Wednesday, so it lands the following Friday.<br>'""",
"""      +'After Wednesday it waits for the next Wednesday, so it lands the following Friday. '
      +'W-2 pay goes out every 2 weeks, so staff are paid on the payday on or after that Friday.<br>'""", 'index.html')
src = once(src, """      +'<button id="_prX" style="background:#e5e7eb;border:none;border-radius:8px;padding:9px 15px;font-weight:700;cursor:pointer">Close</button>'
    +'</div>'
""", """      +'<button id="_prX" style="background:#e5e7eb;border:none;border-radius:8px;padding:9px 15px;font-weight:700;cursor:pointer">Close</button>'
    +'</div>'
    +((window._gcNoPayFri)?'<div style="margin-top:12px">'+window._gcNoPayFri.noticeHtml()+'</div>':'')   /* NOPAYFRIDAY: the admins' one-time notice */
""", 'index.html')

# 4 · the payroll Employees list: the same one-time notice
src = once(src, """  body.innerHTML=((window._gcPayReview&&window._gcPayReview.w2NoticeHtml)?window._gcPayReview.w2NoticeHtml():'')   /* PAYBIWEEKLY: the one-time notice (admins) */""",
"""  body.innerHTML=((window._gcNoPayFri)?window._gcNoPayFri.noticeHtml():'')   /* NOPAYFRIDAY: the one-time notice (admins) */
    +((window._gcPayReview&&window._gcPayReview.w2NoticeHtml)?window._gcPayReview.w2NoticeHtml():'')   /* PAYBIWEEKLY: the one-time notice (admins) */""", 'index.html')

# 5 · the PM pay check (page copy)
src = pm_patch(src, 'index.html')

# 6 · the page part, right after the pay-rules script
BLK = open(os.path.join(HERE, 'nopayfriday_block.js'), encoding='utf-8').read().rstrip('\n')
END = """console.log('[GC] Pay rules: 💎 → Pay Structures. Commission pays the Friday after the Wednesday cut-off.');
})();
</script>
"""
src = once(src, END, END + '<script id="gc-patch-nopayfriday">\n' + BLK + '\n</script>\n', 'index.html')

assert src.count(MARK) >= 2
open(path, 'w', encoding='utf-8').write(src)
t2 = pm_patch(tail, 'pmpaycheck_tail.js')
if t2 != tail: open(TAIL, 'w', encoding='utf-8').write(t2)
print('patched NOPAYFRIDAY')
