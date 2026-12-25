#!/usr/bin/env python3
"""patch DAYPAY: payroll and tax screens opened in the evening filled in tomorrow, and on Dec 31 next year. Only the date that is filled in when
nobody typed one changes (check from a net amount, state tax payment, pay period "now", closing day of a commission); no amount, rate or
table, and nothing that is saved. Uses window._gcDay (tools/dayhere.js). index.html only. Idempotent."""
import os
from dayfix import run
R = [  # (line when made, before, after)
 (18243, 'w=new Date();var _today=_now.toISOString().slice(0,10);var _dow=_now.getDay();',
  'w=new Date();var _today=window._gcDay(0,_now);var _dow=_now.getDay();'),
 (94612, "function iso(d){ return d.toISOString().slice(0,10); }\n\n    box.innerHTML='",
  "function iso(d){ return window._gcDay(0,d); }\n\n    box.innerHTML='"),
 (104254, '    var t=d(dateStr)||d(ymd(new Date()));\n    var pd=new Date(t',
  '    var t=d(dateStr)||d(window._gcDay());\n    var pd=new Date(t'),
 (104260, '    var t=d(dateStr)||d(ymd(new Date()));\n    return period(new',
  '    var t=d(dateStr)||d(window._gcDay());\n    return period(new'),
 (104263, ' window._gcPayPeriodFor(ymd(new Date())); };\n  window._gcNextPa',
  ' window._gcPayPeriodFor(window._gcDay()); };\n  window._gcNextPa'),
 (104317, 'Date || proj.endDate || ymd(new Date());\n    var earnedPeriod =',
  'Date || proj.endDate || window._gcDay();\n    var earnedPeriod ='),
 (114660, 'unt:r2(amt), date:date||new Date().toISOString().slice(0,10),\n              memo:mem',
  'unt:r2(amt), date:date||window._gcDay(),\n              memo:mem'),
 (114693, '\'" type="date" value="\'+new Date().toISOString().slice(0,10)+\'" \'\n                +\'',
  '\'" type="date" value="\'+window._gcDay()+\'" \'\n                +\''),
 (123669, "payday||r.date||'')) || ymd(new Date().toISOString()); }\nfunction lineId(run,",
  "payday||r.date||'')) || window._gcDay(); }\nfunction lineId(run,"),
 (124042, 'Date = opts.payDate || (new Date().toISOString().slice(0,10));\n  var from = opts.fro',
  'Date = opts.payDate || (window._gcDay());\n  var from = opts.fro'),
 (269407, "& P.today ? P.today() : new Date().toISOString().slice(0, 10);\n  return '<div data-pa",
  "& P.today ? P.today() : window._gcDay();\n  return '<div data-pa")]
run('DAYPAY', R, os.path.abspath(__file__))
