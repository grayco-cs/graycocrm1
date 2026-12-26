#!/usr/bin/env python3
"""patch SUBHOLIDAY (code check 12/25, money 11): the sub check run is never dated on a weekend or a bank holiday.

  python3 tools/patch_SUBHOLIDAY.py [repo folder]

Payroll dates move to the business day before (window._gcPayDateAdjust, patch OWNANS); the sub pay date did not: the run after
Dec 23 was dated Friday Jan 1, and a "same as payroll" bill carried Dec 25 and was not on the Dec 24 run. The same move is now used
for a bill's pay date, the run it belongs to, the run dates offered and Friday's list (also for a date stamped before). A date typed
by hand is left alone. Page and tools/adppay_block.js. Idempotent."""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
M = 'patch SUBHOLIDAY'
BLOCK = [
 ("/* the run a sub invoice belongs to (a date), or '' for a manual sub */\n",
  "/* patch SUBHOLIDAY: a weekend or bank holiday → the business day before, as payroll does */\nfunction bizDay(d){ return d && typeof window !== 'undefined' && window._gcPayDateAdjust ? window._gcPayDateAdjust(d) : d; }\n/* the run a sub invoice belongs to (a date), or '' for a manual sub */\n"),
 ("if (sch === 'terms') return s(inv.payDate).slice(0, 10) || wk;", "if (sch === 'terms') return bizDay(s(inv.payDate).slice(0, 10) || wk);"),
 ("return sch === 'payroll' ? payDateOnOrAfter(cfg, wk, today) : wk;", "return bizDay(sch === 'payroll' ? payDateOnOrAfter(cfg, wk, today) : wk);"),
 ("  var first = weeklyPayDate(today, crs), set = {}, i;\n", "  var first = weeklyPayDate(today, crs), set = {}, i, biz = function(d){ return typeof window !== 'undefined' && window._gcPayDateAdjust ? window._gcPayDateAdjust(d) : d; };   /* patch SUBHOLIDAY */\n"),
 ("set[addDays(today, (crs.payDay - wd + 7) % 7)] = 'weekly';", "set[biz(addDays(today, (crs.payDay - wd + 7) % 7))] = 'weekly';"),
 ("set[addDays(first, 7 * i)] = 'weekly';", "set[biz(addDays(first, 7 * i))] = 'weekly';"),
]
PAGE = [
 ("""  var made = (day<=s.cutoffDay);
  return {
    payDate: iso(pay),
""", """  var made = (day<=s.cutoffDay);
  var nom = iso(pay), biz = window._gcPayDateAdjust ? window._gcPayDateAdjust(nom) : nom, moved = biz!==nom ? ' (weekend or bank holiday: the business day before)' : '';   /* patch SUBHOLIDAY */
  return {
    payDate: biz,
"""),
 ("""    rule: made ? 'in by Wed '+iso(cut).slice(5)+', paid the next week\\'s Friday'
               : 'missed Wed '+iso(cut).slice(5)+' — rolls to the next cut-off'
""", """    rule: (made ? 'in by Wed '+iso(cut).slice(5)+', paid the next week\\'s Friday'
               : 'missed Wed '+iso(cut).slice(5)+' — rolls to the next cut-off')+moved
"""),
 ("    if(!pd || pd > day) return;                       // not due yet\n",
  "    if(pd && !iv.payDateOverride && window._gcPayDateAdjust) pd = window._gcPayDateAdjust(pd);   /* patch SUBHOLIDAY: stamped on a holiday before */\n    if(!pd || pd > day) return;                       // not due yet\n"),
 ("_f.setDate(_f.getDate()+((5-_f.getDay()+7)%7)); return ymd(_f); }", "_f.setDate(_f.getDate()+((5-_f.getDay()+7)%7)); return window._gcPayDateAdjust ? window._gcPayDateAdjust(ymd(_f)) : ymd(_f); }   /* patch SUBHOLIDAY */"),
]
todo = []
for f, E in (('index.html', BLOCK + PAGE), ('tools/adppay_block.js', BLOCK)):
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read()
    if M in t: print(f + ': already patched'); continue
    for a, b in E:
        if t.count(a) != 1: sys.exit('SUBHOLIDAY: %s has the place %d times, nothing written: %s' % (f, t.count(a), a[:70]))
        t = t.replace(a, b)
    todo.append((p, t, f))
for p, t, f in todo: open(p, 'w', encoding='utf-8', newline='').write(t); print(f + ': patched SUBHOLIDAY')
