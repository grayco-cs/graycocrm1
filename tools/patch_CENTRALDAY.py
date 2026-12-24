#!/usr/bin/env python3
"""patch CENTRALDAY — a payment, invoice or expense typed in after 6 PM is dated TODAY in Memphis, not tomorrow.
The day came from the world clock (UTC), which is already the next day in the evening; so a payment recorded at 9 PM was "tomorrow's"
and the customer's statement and the evening's totals left it out. Only the money dates (paid, sent, received, the bank register, the payment window).
Test: tools/tests/test_CENTRALDAY_fn.mjs. Safe to run again."""
import re, sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(P, encoding='utf8', newline='').read()
U = r"new Date\(\)\.toISOString\(\)\.(?:slice\(0, ?10\)|split\('T'\)\[0\])"
L = "new Date().toLocaleDateString('en-CA',{timeZone:'America/Chicago'})"
n = 0
def sub(rx, text):
    global n
    text, k = re.subn(rx, lambda m: m.group(1) + L, text); n += k; return text
t = sub(r"(function _gcPLToday\(\)\{return )" + U, t)
t = sub(r"((?:paidDate|sentDate|recvDate)['\"]?:[^,}]{0,60}?)" + U, t)
t = sub(r"(kind:(?:opts\.kind\|\|'expense'|'payroll'), date:opts\.date\|\|)" + U, t)
t = sub(r"(amt:Math\.abs\(parseFloat\(rec\.amt\)\|\|0\),date:rec\.date\|\|)" + U, t)
t = sub(r"(amount: Math\.round\(amt \* 100\) / 100, date: g\('date'\) \|\| )" + U, t)
if not n:
    if L in t: print('CENTRALDAY already patched'); sys.exit(0)
    sys.exit('CENTRALDAY: places not found (nothing changed)')
open(P, 'w', encoding='utf8', newline='').write(t); print('CENTRALDAY patched: %d places' % n)
