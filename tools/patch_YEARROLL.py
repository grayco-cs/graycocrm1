#!/usr/bin/env python3
"""Idempotent patch YEARROLL: the CRM's first year turn (Dec 31 2026 -> Jan 1 2027) keeps the books in the right year.

Owner: "We are turning years for the first time in the CRM — we need to make sure accounting still works then."
Owner rule (cash basis): income counts in the year the payment is RECEIVED, spending on the receipt / spend date;
A/R aging still runs from the invoice's due date.

What was wrong: many small pieces of the page wrote "today" as new Date().toISOString().slice(0, 10) — the date in
LONDON (UTC), which is already tomorrow from 6 PM Central (7 PM in summer). An invoice, payment, deposit, expense or
commission typed on the evening of Dec 31 2026 was stamped 2027-01-01 and counted in the wrong year.
 1. Every one-line helper  function today(){ return new Date().toISOString().slice(0,10); }  (and todayISO) now returns
    the computer's own calendar day (the same rule the main app, payroll and the time clock already use).
 2. Every money / record date written straight from the UTC clock (recvDate:, paidDate:, date:, due: …) is the local
    day too; a "due in 30 days" date counts from the local day.
 3. A customer-portal (online) payment is booked on its CENTRAL day (paidAt is a UTC time stamp): a card payment made
    at 8 PM on Dec 31 is 2026 money.
 4. P&L, cash basis: an invoice marked paid with no payment lines counts on its paid date, not its invoice date
    (an invoice sent Dec 26 2026 and paid in January is 2027 income).
 5. Payroll: a check dated in a year the Payroll settings are not set up for (IRS table year / wage bases) shows a
    yellow warning above the run — the January checks must not go out on last year's tables unnoticed.
 6. The weekly backup reminder counted weeks from Jan 1 (Sunday start), so the week of Dec 28 – Jan 3 was two weeks and the
    reminder came back on Jan 1. It now uses the ISO week (Monday start; Dec 28 2026 – Jan 3 2027 is 2026-W53).
Usage: python3 tools/patch_YEARROLL.py [index.html]
"""
import re, sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '/* patch YEARROLL'
if MARK in t:
    print('YEARROLL: already patched'); sys.exit(0)

def rep(name, old, new, count=1):
    global t
    n = t.count(old)
    assert n == count, 'YEARROLL %s: expected %d, found %d' % (name, count, n)
    t = t.replace(old, new)

LOCAL = 'new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10)'

# 1. the one-line UTC "today" helpers -> the local calendar day
DEF = re.compile(r"(function (?:today|todayISO)\s*\(\)\s*\{\s*(?:var d=new Date\(\); )?return )(?:new Date\(\)|d)\.toISOString\(\)\.slice\(0, ?10\)(;?\s*\})")
n1 = len(DEF.findall(t))
assert n1 == 41, 'YEARROLL today helpers: expected 41, found %d' % n1
t = DEF.sub(lambda m: m.group(1) + LOCAL + m.group(2), t)

# 2. record dates written straight from the UTC clock
FIELDS = r"(?<![\w$])((?:recvDate|paidDate|paidOn|date|due|dueDate|invoiceDate|invDate|payDate|receivedDate|billDate|depositDate|checkDate|writtenDate)\s*(?::|=(?!=))\s*)"
F1 = re.compile(FIELDS + r"new Date\(\)\.toISOString\(\)\.(?:slice\(0, ?10\)|split\((['\"])T\2\)\[0\])")
n2 = len(F1.findall(t))
assert n2 == 31, 'YEARROLL record dates: expected 31, found %d' % n2
t = F1.sub(lambda m: m.group(1) + LOCAL, t)
F2 = re.compile(FIELDS + r"new Date\(Date\.now\(\)\s*\+\s*([0-9]+\s*\*\s*(?:86400000|864e5|24\s*\*\s*3600\s*\*\s*1000))\)\.toISOString\(\)\.slice\(0, ?10\)")
n3 = len(F2.findall(t))
assert n3 == 1, 'YEARROLL due dates: expected 1, found %d' % n3
t = F2.sub(lambda m: m.group(1) + 'new Date(Date.now()+' + m.group(2) + '-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10)', t)

# 3. an online payment's day is its Central day
rep('portal pay day', "var pmId = 'PMT-' + String(e.id), l = arr(all[e.invId]), day = s(e.paidAt).slice(0, 10) || today();",
    "var pmId = 'PMT-' + String(e.id), l = arr(all[e.invId]), day = (function(v){ if (/^\\d{4}-\\d{2}-\\d{2}$/.test(v)) return v; try { var c = new Date(v).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); if (/^\\d{4}-\\d{2}-\\d{2}$/.test(c)) return c; } catch (x) {} return v.slice(0, 10); })(s(e.paidAt)) || today();   /* patch YEARROLL: the Central day (8 PM Dec 31 is 2026 money) */")

# 4. P&L cash basis: paid-without-payment-lines counts on its paid date
rep('pnl cash', "} else if(String(iv.status||'').toLowerCase()==='paid' && inRange(iv.recvDate||iv.date, from, to)){",
    "} else if(String(iv.status||'').toLowerCase()==='paid' && inRange(iv.paidDate||iv.lastPaidDate||iv.recvDate||iv.date, from, to)){   /* patch YEARROLL: cash = the year the money came in */")

# 5. payroll: the run warns when its check date's year is not the year the settings / tables are for
rep('payroll warn', "+'<div style=\"'+CSS.sub+'\">Checks dated '+esc(S.payDate)+' · '+lines.length+' employee'+(lines.length>1?'s':'')+'</div></div>'",
    "+'<div style=\"'+CSS.sub+'\">Checks dated '+esc(S.payDate)+' · '+lines.length+' employee'+(lines.length>1?'s':'')+'</div>'"
    "+(function(){ /* patch YEARROLL: a January check on last year's settings / tables is flagged */ var py=String(S.payDate||'').slice(0,4), ty=String((lines[0]&&lines[0].taxYear)||''), all=(window._gcPayrollTables&&window._gcPayrollTables().ALL)||{};"
    " if(!/^\\d{4}$/.test(py)) return ''; var msg=''; if(ty && ty!==py) msg='These checks are dated '+py+' but Payroll settings are still set up for '+ty+' (IRS table year, Social Security wage base, other rates). Update Payroll → Settings for '+py+' before approving.';"
    " else if(!all[py]) msg='The CRM has no '+py+' IRS withholding tables yet — federal withholding is figured on the newest tables it has. Check the '+py+' numbers before approving.';"
    " return msg?'<div data-yearroll-warn=\"1\" style=\"margin-top:6px;font-size:12px;font-weight:700;color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:6px;padding:6px 9px;\">⚠ '+esc(msg)+'</div>':''; })()"
    "+'</div>'")

# 6. the weekly backup reminder: ISO weeks
rep('backup week', "function weekStamp(d){ d=d||new Date(); var onejan=new Date(d.getFullYear(),0,1); var week=Math.ceil((((d-onejan)/86400000)+onejan.getDay()+1)/7); return d.getFullYear()+'-W'+week; }",
    "function weekStamp(d){ d=new Date(+(d||new Date())); d.setHours(0,0,0,0); d.setDate(d.getDate()+3-((d.getDay()+6)%7)); var w1=new Date(d.getFullYear(),0,4); return d.getFullYear()+'-W'+(1+Math.round(((d-w1)/864e5-3+((w1.getDay()+6)%7))/7)); }   /* patch YEARROLL: ISO week — Dec 28 2026 – Jan 3 2027 is one week */")

# marker + console helper (no behavior)
assert t.endswith('</script>\n'), 'YEARROLL marker: index.html does not end with </script>'
t += '<script>' + MARK + ': the first year turn keeps money in its own year — local "today", Central online-payment day, cash-basis paid date, payroll year warning, ISO backup week */ try { window.__gcYearRoll = 1; } catch (e) {}</script>\n'
open(p, 'w', encoding='utf-8').write(t)
print('YEARROLL: patched (%d today helpers, %d record dates, %d due dates)' % (n1, n2, n3))
