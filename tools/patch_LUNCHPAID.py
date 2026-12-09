#!/usr/bin/env python3
"""patch LUNCHPAID (owner 12/9): "All hourly employees have a 1 hour paid lunch".
The handbook / timekeeping policy text said a 30-minute UNPAID meal break and "clock out for your meal break".
Replace that wording: one hour paid lunch, stay clocked in. Idempotent."""
import sys
F = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
MARK = 'patch LUNCHPAID'
t = open(F, encoding='utf-8').read()
if 'one-hour paid lunch' in t and MARK in t:
    print('already patched'); sys.exit(0)
R = [
  ('[GrayCo break policy — e.g., 30-minute unpaid meal break for shifts over six hours]',
   'every hourly employee gets a one-hour paid lunch each work day — stay clocked in for it'),
  ("If you are scheduled for six hours or more in a row you get a 30-minute unpaid meal break, as Tennessee law requires; clock out for it, and tell the office if work interrupts it.",
   "Every hourly employee gets a one-hour paid lunch each work day (this meets the Tennessee meal-break rule). Stay clocked in for it — do not clock out for lunch."),
  ("'Clock out for your meal break. If you are scheduled six hours or more in a row you get a 30-minute unpaid meal break (Tennessee law). If work interrupts your break, tell the office so that time is paid.'",
   "'Lunch is paid: every hourly employee gets a one-hour paid lunch each work day. Stay clocked in for it — do not clock out for lunch.'"),
  ("The app does not track you when you are clocked out, on an unpaid meal break, or on your days off.",
   "The app does not track you when you are clocked out or on your days off."),
]
for a, b in R:
    n = t.count(a)
    assert n == 1, (a[:60], n)
    t = t.replace(a, b)
# marker: a harmless HTML comment right after the first replacement's text block is not possible inside JS strings,
# so record it in a JS comment next to the timekeeping list item.
anchor = "'Lunch is paid: every hourly employee"
assert t.count(anchor) == 1
t = t.replace(anchor, "/* " + MARK + " (owner 12/9: 1 hour paid lunch) */ " + anchor, 1)
open(F, 'w', encoding='utf-8').write(t)
print('patched')
