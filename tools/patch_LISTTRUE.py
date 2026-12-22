#!/usr/bin/env python3
"""patch LISTTRUE (12/22, overnight test) — three lists that did not show the truth. Run twice = already patched.
 1. "Checks to write": a sub paid "same as payroll" is placed by the payroll schedule as it is NOW, not by a date stamped before it had loaded.
 2. A photo / paper / receipt whose upload ends while the job page is open is put in after 12 seconds without typing (it waited for the next tap; an app closed first lost it).
 3. Estimate builder → Material List / Sub List: lines that carry description / name / trade (imported and drafted estimates) read as words, not "undefined"; the saved list the same (and an estimate
    without lines no longer stops the whole list)."""
import os
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
EDITS = [
 ("    var pd = iv.payDateOverride || iv.payDate || window._gcPayDateFor(iv.recvDate||iv.date||day).payDate;\n",
  "    var pd = iv.payDateOverride || (String(iv.payTerms||'').toLowerCase()==='nextpayroll' && window._gcSubPayDate && window._gcSubPayDate(iv)) || iv.payDate || window._gcPayDateFor(iv.recvDate||iv.date||day).payDate;   /* patch LISTTRUE */\n"),
 ("    if(!nothingOpen() || inABox() || Date.now()-lastKey<3000) return look(1000);\n",
  "    var _lt=left.every(function(n){ return Date.now()-(queuedAt[n]||0)>12000; }) && !fileOpen() && !entryInProgress();   /* patch LISTTRUE: a page left open does not keep a finished upload waiting */\n"
  "    if((!nothingOpen() && !_lt) || inABox() || Date.now()-lastKey<3000) return look(1000);\n"),
 ("${e.estimator} · ${e.date} · ${e.lines.length} lines · ${e.gc||' -- '}</div>",
  "${[e.estimator,e.date].filter(Boolean).map(x=>x+' · ').join('')}${(e.lines||[]).length} lines · ${e.gc||' -- '}</div>"),
 ("  const est=estimates.find(e=>e.id===val);\n  return est?est.lines:lines;\n}\n",
  "  const est=estimates.find(e=>e.id===val);\n  let L=est?est.lines:lines;\n"
  "  try{ if(est&&window._gcNormalizeEstLines&&(!Array.isArray(L)||L.some(l=>l&&l.desc==null))) L=window._gcNormalizeEstLines(est); }catch(e){}   /* patch LISTTRUE */\n"
  "  return (Array.isArray(L)?L:[]).filter(Boolean).map(l=>l.desc!=null&&l.cat!=null?l:Object.assign({},l,{desc:l.desc!=null?l.desc:(l.description||l.name||'No description'),cat:l.cat!=null?l.cat:(l.trade||l.category||'Other'),cost:+l.cost||0,qty:+l.qty||0}));\n}\n"),
]
t = open(P, encoding='utf-8', newline='').read()
if 'patch LISTTRUE' in t and all(b in t for a, b in EDITS): print('LISTTRUE already patched')
else:
    for a, b in EDITS:
        if b in t: continue
        assert t.count(a) == 1, (t.count(a), a[:80]); t = t.replace(a, b)
    open(P, 'w', encoding='utf-8', newline='').write(t); print('LISTTRUE patched')
