#!/usr/bin/env python3
"""patch COMMPAYDAY — owner: "Commission comes on the next real payday for adp turn in by Wednesday paid next Friday if that
falls on the same week and the following if it's the next week."
A staff (W-2) commission is paid on the first biweekly payday Friday whose Wednesday cut-off is on or after the day it was
turned in (Sun-Wed: that week's Friday if it is a payday, else the next payday; Thu-Sat: the same from next Wednesday).
  · window._gcCommissionPayDate(turnedIn, who): with a person, the weekly step always uses "that week's Friday"
    (weeks after = 0) before the payday snap — the check-run setting gc_checkrun_settings is shared with sub check runs and
    may hold weeks after = 1 (patch SUBREVIEW). Its cut-off day and pay day are still read. No person (a sub's bill): unchanged.
  · window._gcStaffCommissionPayDate(turnedIn, who): the same staff date, also when no person is known (the Pay structures
    "turned in today" sample, a job's commission) — the payday; a 1099 person keeps that week's Friday.
  · the staff commission callers (job commission queue, the commission check draft and its handoff check, the Friday hook,
    the field home line) use the staff date; the sub invoice pay date is not touched.
  · the words: "made the Wednesday X cut-off, so it's paid Friday Y — the next payday" (no "following Friday").
  · the old async (pmName, periodEnd) copy earlier in the page is replaced at load by the Pay structures one; marked so.
Also edits tools/nopayfriday_block.js (its word-for-word copy in the page).
Dates only — no amounts change. Idempotent: marker COMMPAYDAY, prints "already patched" on a rerun.
Usage: python3 tools/patch_COMMPAYDAY.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
BLKF = os.path.join(HERE, 'nopayfriday_block.js')
src = open(path, encoding='utf-8').read()
blk = open(BLKF, encoding='utf-8').read()
MARK = '__GC_COMMPAYDAY__'

def once(t, a, b, where):
    n = t.count(a)
    assert n == 1, '%s: anchor found %d times: %r' % (where, n, a[:100])
    return t.replace(a, b)

# ── the page part's words (tools/nopayfriday_block.js and its copy in the page) ──
BLK_EDITS = [
("""function moved(res, pd){
  return Object.assign({}, res, { payDate: pd, weekFriday: res.payDate, biweekly: true,
    rule: 'Turned in ' + res.turnedIn + ' — ' + (res.madeCutoff ? 'made the Wednesday ' + res.cutoff : 'after Wednesday, so it waits for the ' + res.cutoff + ' cut-off') + '; W-2 pay goes out every 2 weeks, so it is paid on the payday, ' + pd + '.' });
}""",
"""function dayName(d){ var x = new Date(s(d).slice(0, 10) + 'T12:00:00Z'); return isNaN(x) ? '' : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][x.getUTCDay()]; }
/* COMMPAYDAY (owner: "turn in by Wednesday paid next Friday if that falls on the same week and the following if it's the next week") */
function moved(res, pd){
  return Object.assign({}, res, { payDate: pd, weekFriday: res.payDate, biweekly: true,
    rule: 'Turned in ' + res.turnedIn + ' — ' + (res.madeCutoff ? 'made the Wednesday ' + res.cutoff + ' cut-off, so it\\'s paid' : 'after the Wednesday cut-off, so it counts for the ' + res.cutoff + ' cut-off and is paid')
      + ' ' + dayName(pd) + ' ' + pd + ' — the next payday (W-2 pay goes out every 2 weeks).' });
}"""),
("""  var pd = paydayOn(res.payDate);
  return pd && pd !== res.payDate ? moved(res, pd) : res;
}""",
"""  var pd = paydayOn(res.payDate);
  return pd ? moved(res, pd) : res;   /* COMMPAYDAY: the payday words also when that week's Friday is the payday */
}"""),
("""function forStaff(res){ if (!res || !res.payDate) return res; var pd = paydayOn(res.payDate); return pd && pd !== res.payDate ? moved(res, pd) : res; }""",
"""function forStaff(res){ if (!res || !res.payDate) return res; var pd = paydayOn(res.payDate); return pd ? moved(res, pd) : res; }"""),
]

# ── index.html (outside the page part) ──
EDITS = [
# the old async copy (replaced at load by the Pay structures one further down)
("""  // Compute the pay DATE for a commission period, per the PM's schedule rule.
  window._gcCommissionPayDate = async function(pmName, periodEnd){""",
"""  // Compute the pay DATE for a commission period, per the PM's schedule rule.
  /* COMMPAYDAY: an old copy — the Pay structures one (turnedIn, who) further down the page replaces it at load; no caller uses (pmName, periodEnd). */
  window._gcCommissionPayDate = async function(pmName, periodEnd){"""),
# the job's commission queue (closedOn, pm)
("""window._gcCommissionPayDate ? window._gcCommissionPayDate(closedOn, proj.pm||'') : null;""",
 """(window._gcStaffCommissionPayDate||window._gcCommissionPayDate) ? (window._gcStaffCommissionPayDate||window._gcCommissionPayDate)(closedOn, proj.pm||'') : null; /* COMMPAYDAY */"""),
# the commission check draft and its handoff check
("""var payDate=window._gcCommissionPayDate ? window._gcCommissionPayDate(opts.turnedIn||today(), pm).payDate : window._gcNextPayrollDate(today());""",
 """var _cpd=window._gcStaffCommissionPayDate||window._gcCommissionPayDate;   /* COMMPAYDAY: a staff commission → the next payday */
  var payDate=_cpd ? _cpd(opts.turnedIn||today(), pm).payDate : window._gcNextPayrollDate(today());"""),
("""var _pd2=window._gcCommissionPayDate ? window._gcCommissionPayDate(opts.turnedIn||today(), _bring.bringer).payDate : payDate;""",
 """var _pd2=_cpd ? _cpd(opts.turnedIn||today(), _bring.bringer).payDate : payDate;"""),
# the Pay structures rule itself
("""window._gcCommissionPayDate = function(turnedIn, who){
  var _r=weekPayDate(turnedIn);
  try{ if(who && window._gcNoPayFri) return window._gcNoPayFri.snap(_r, who); }catch(_np){}
  return _r;
};
function weekPayDate(turnedIn){
  var s=ruleSettings();""",
"""/* __GC_COMMPAYDAY__ (owner: "Commission comes on the next real payday for adp turn in by Wednesday paid next Friday if that falls
   on the same week and the following if it's the next week"): a staff commission starts from THAT week's Friday (weeks after = 0,
   whatever the shared check-run setting says — sub check runs may keep weeks after = 1) and goes to the payday on or after it.
   A 1099 keeps that week's Friday. No person = a sub's bill: the saved check-run timing, unchanged. */
window._gcCommissionPayDate = function(turnedIn, who){
  if(!who) return weekPayDate(turnedIn);
  var _r=weekPayDate(turnedIn, true);
  try{ if(window._gcNoPayFri) return window._gcNoPayFri.snap(_r, who); }catch(_np){}
  return _r;
};
/* a staff commission's date, also when no person is known (staff screens): the next payday */
window._gcStaffCommissionPayDate = function(turnedIn, who){
  var _r=weekPayDate(turnedIn, true);
  try{ if(window._gcNoPayFri) return who ? window._gcNoPayFri.snap(_r, who) : window._gcNoPayFri.forStaff(_r); }catch(_np){}
  return _r;
};
function weekPayDate(turnedIn, staff){
  var s=ruleSettings();
  if(staff) s.weeksAfter=0;"""),
("""    rule: made
      ? 'Turned in '+iso(d)+' — made the Wednesday '+iso(cut)+', so it pays the following Friday, '+iso(pay)+'.'
      : 'Turned in '+iso(d)+' — after Wednesday, so it waits for the '+iso(cut)+' cut-off and pays Friday '+iso(pay)+'.'""",
"""    rule: made
      ? 'Turned in '+iso(d)+' — made the Wednesday '+iso(cut)+' cut-off, so it\\'s paid Friday '+iso(pay)+'.'
      : 'Turned in '+iso(d)+' — after the Wednesday cut-off, so it counts for the '+iso(cut)+' cut-off and is paid Friday '+iso(pay)+'.'"""),
# the Friday hook on the commission queue
("""      var when=window._gcCommissionPayDate(turnedIn, (function(){""",
 """      var when=(window._gcStaffCommissionPayDate||window._gcCommissionPayDate)(turnedIn, (function(){"""),
# a job's commission on the Pay structures side
("""  var when=window._gcCommissionPayDate(opts.turnedIn||today());""",
 """  var when=window._gcStaffCommissionPayDate(opts.turnedIn||today(), pm);   /* COMMPAYDAY: staff → the next payday */"""),
# the Pay structures "turned in today" sample
("""  var sample=window._gcCommissionPayDate(today());
  try{ if(window._gcNoPayFri) sample=window._gcNoPayFri.forStaff(sample); }catch(_np){}   /* NOPAYFRIDAY: staff are paid on the payday (every 2 weeks) */""",
 """  var sample=window._gcStaffCommissionPayDate(today());   /* NOPAYFRIDAY + COMMPAYDAY: staff are paid on the next payday (every 2 weeks) */"""),
# the field home commission line
("""  var f = W._gcCommissionPayDate; if (typeof f !== 'function') return null;""",
 """  var f = W._gcStaffCommissionPayDate || W._gcCommissionPayDate; if (typeof f !== 'function') return null;   /* COMMPAYDAY */"""),
]

if MARK in src:
    for a, b in BLK_EDITS:
        assert b in blk, 'tools/nopayfriday_block.js is out of step with the page'
    print('already patched'); sys.exit(0)

blk2 = blk
for i, (a, b) in enumerate(BLK_EDITS):
    if b in blk2: continue
    blk2 = once(blk2, a, b, 'nopayfriday_block.js #%d' % i)
old_blk = '<script id="gc-patch-nopayfriday">\n' + blk.rstrip('\n') + '\n</script>'
new_blk = '<script id="gc-patch-nopayfriday">\n' + blk2.rstrip('\n') + '\n</script>'
if old_blk in src:
    src = once(src, old_blk, new_blk, 'nopayfriday copy')
else:
    assert new_blk in src, 'the page copy of nopayfriday_block.js was not found'
for i, (a, b) in enumerate(EDITS):
    src = once(src, a, b, 'index.html #%d' % i)
assert MARK in src
open(path, 'w', encoding='utf-8').write(src)
if blk2 != blk:
    open(BLKF, 'w', encoding='utf-8').write(blk2)
print('patched')
