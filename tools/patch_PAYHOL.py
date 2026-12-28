#!/usr/bin/env python3
"""PAYHOL (12/28, the week of New Year): "This Friday" on a sub's bill and "Pay ASAP" set the pay date to Friday Jan 1, a bank holiday. The check run that week is
Thursday Dec 31 (owner 12/9: a pay day on a weekend or holiday is the business day before), so the bill somebody asked to pay THIS week was left off it and paid
a week late. Now both set the day the run pays, and Money out names that day. A day picked in the calendar stays as picked. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch PAYHOL' in t: print(p + ' already patched'); sys.exit(0)
def rep(a, b):
    global t
    assert t.count(a) == 1, (t.count(a), a[:70])
    t = t.replace(a, b)
rep("""function thisFriday(now){ var d = now ? new Date(now) : new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7)); return ymd(d); }
function nextFriday(now){ var d = new Date(thisFriday(now) + 'T12:00:00'); d.setDate(d.getDate() + 7); return ymd(d); }
""", """/* patch PAYHOL: a Friday that is a bank holiday → the business day before, the day the check run pays */
function friPay(now, n){ var d = now ? new Date(now) : new Date(), t0, out; d.setHours(12, 0, 0, 0); t0 = ymd(d); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7));
  var biz = function(){ return W._gcPayDateAdjust ? W._gcPayDateAdjust(ymd(d)) : ymd(d); };
  if (biz() < t0) d.setDate(d.getDate() + 7); d.setDate(d.getDate() + 7 * n); return biz(); }
function thisFriday(now){ return friPay(now, 0); }
function nextFriday(now){ return friPay(now, 1); }
function friWord(d, w){ return new Date(d + 'T12:00:00').getDay() === 5 ? w + ' Friday (' : w + ' week, the bank is closed Friday ('; }
""")
rep(""">This Friday (' + tf + ')</button>' +""", """>' + friWord(tf, 'This') + tf + ')</button>' +""")
rep(""">Next Friday (' + nf + ')</button>' : '') +""", """>' + friWord(nf, 'Next') + nf + ')</button>' : '') +""")
rep("function nextPayList(now){ var d = now ? new Date(now) : new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7)); return iso(d); }",
    "function nextPayList(now){ var d = now ? new Date(now) : new Date(), t0, f = function(){ return W._gcPayDateAdjust ? W._gcPayDateAdjust(iso(d)) : iso(d); }; d.setHours(12, 0, 0, 0); t0 = iso(d); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7)); if (f() < t0) d.setDate(d.getDate() + 7); return f(); }   /* patch PAYHOL */")
rep("totals:tot, thisFri:thisFri, nextFri:nextFri, byFri:byFri };", "totals:tot, thisFri:thisFri, nextFri:nextFri, byFri:byFri, payThis:window._gcPayDateAdjust?window._gcPayDateAdjust(thisFri):thisFri, payNext:window._gcPayDateAdjust?window._gcPayDateAdjust(nextFri):nextFri };   /* patch PAYHOL */")
for a, b in (("""<div class="l">This Friday · '+fmtDay(o.thisFri)+'</div>""", """<div class="l">'+(o.payThis===o.thisFri?'This Friday':'This week')+' · '+fmtDay(o.payThis)+'</div>"""),
             ("""<div class="l">Next Friday · '+fmtDay(o.nextFri)+'</div>""", """<div class="l">'+(o.payNext===o.nextFri?'Next Friday':'Next week')+' · '+fmtDay(o.payNext)+'</div>"""),
             ("""['thisFri','This Friday · '+fmtDay(o.thisFri)],['nextFri','Next Friday · '+fmtDay(o.nextFri)]""", """['thisFri',(o.payThis===o.thisFri?'This Friday':'This week')+' · '+fmtDay(o.payThis)],['nextFri',(o.payNext===o.nextFri?'Next Friday':'Next week')+' · '+fmtDay(o.payNext)]""")):
    rep(a, b)
open(p, 'w', encoding='utf-8', newline='').write(t); print(p + ' patched')
