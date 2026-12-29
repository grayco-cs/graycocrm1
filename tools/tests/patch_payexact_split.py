#!/usr/bin/env python3
"""The split first week in the clock reader (paydays.js clockWindow). Run on every copy:
     python3 patch_payexact_split.py netlify/functions/_lib/payexact.js payexact-core.js        (a second run says "already patched")
   New: o.clockFrom = the Sunday the clock is read from. Days before o.from NEVER give pay, they only count toward that week's 40 hours.
   The check keeps its clockFrom (line.clock.clockFrom), so a later correction figures the same overtime and takes nothing back.
   Without clockFrom nothing changes. Tested by test_PAYDAYS_fn.mjs part 11."""
import sys
E = [
 ("var rows = arr(o.rows).filter(function(e){ var d = d10(e.date); return d && (!from || d >= from) && (!to || d <= to); })",
  "var read0 = d10(o.clockFrom); if (!read0 || (from && read0 > from)) read0 = from;   /* patch PAYDAYS: the Sunday of a split first week */\n  var rows = arr(o.rows).filter(function(e){ var d = d10(e.date); return d && (!read0 || d >= read0) && (!to || d <= to); })"),
 ("if (inside(o.paid, day)) { prior[k]", "if (inside(o.paid, day) || (from && day < from)) { prior[k]"),
 ("var h = hours({ rows: o.rows, from: o.from, to: o.to,", "var h = hours({ rows: o.rows, from: o.from, clockFrom: o.clockFrom, to: o.to,"),
 ("n2(o.emHours) : null, paid: arr(o.paid),", "n2(o.emHours) : null, paid: arr(o.paid), clockFrom: d10(o.clockFrom),"),
 ("var now = pay(Object.assign({}, o, { from: d10(r.from), to: d10(r.to), emHours: L.clock.emHours,", "var now = pay(Object.assign({}, o, { from: d10(r.from), clockFrom: d10(L.clock.clockFrom), to: d10(r.to), emHours: L.clock.emHours,"),
 ("now = pay(Object.assign({}, o, { from: d10(r.from), to: d10(r.to), emHours: null,", "now = pay(Object.assign({}, o, { from: d10(r.from), clockFrom: d10(r.clockFrom), to: d10(r.to), emHours: null,"),
]
bad = 0
for f in sys.argv[1:]:
    t = open(f, encoding='utf-8').read()
    if 'o.clockFrom' in t: print(f + ': already patched'); continue
    miss = [a[:60] for a, _ in E if t.count(a) != 1]
    if miss: print(f + ': NOT changed, text not found once: ' + ' | '.join(miss)); bad = 1; continue
    for a, b in E: t = t.replace(a, b)
    open(f, 'w', encoding='utf-8').write(t); print(f + ': patched')
sys.exit(bad)
