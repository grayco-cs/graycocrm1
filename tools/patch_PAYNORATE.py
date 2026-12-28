#!/usr/bin/env python3
"""PAYNORATE: Payroll > Run Payroll left out an hourly person who clocked hours but has no hourly rate, without a word (alone in the run: "No pay in this period.
Check that hours were clocked"). The run now names them with their hours and says where to enter the rate. No amount changes. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch PAYNORATE' in t: print('already patched'); sys.exit(0)
R = [("  var lines=[];\n  for(var i=0;i<profs.length;i++){\n    var pr=profs[i];\n    var key=pr.userId||pr.name;\n    var ytd=P.ytdFor(all, key, year, S.payDate);",
      "  var lines=[]; S.noRate=[];   /* patch PAYNORATE */\n  for(var i=0;i<profs.length;i++){\n    var pr=profs[i];\n    var key=pr.userId||pr.name;\n    var ytd=P.ytdFor(all, key, year, S.payDate);"),
     ("    if(L.gross>0 || manual!=null) lines.push(L);\n  }\n  S.lines=lines; S.runId=null;",
      "    if(L.gross>0 || manual!=null) lines.push(L); else if(n2(L.hours)+n2(L.otHours)>0) S.noRate.push({ name:L.name||pr.name, hours:r2(n2(L.hours)+n2(L.otHours)) });\n  }\n  S.lines=lines; S.runId=null;"),
     ("  var lines=S.lines||[];\n  if(!lines.length){ out.innerHTML='<div style=\"'+CSS.card+'\">No pay in this period.",
      "  var lines=S.lines||[], noRate=(!S.runId && S.noRate && S.noRate.length) ? '<div data-pay-norate=\"'+S.noRate.length+'\" style=\"background:#fffbeb;border:1px solid #fcd34d;color:#92400e;border-radius:10px;padding:10px 14px;margin-bottom:12px;font-size:13px;\"><b>Not in this run: </b>'\n    +S.noRate.map(function(x){ return esc(x.name)+' ('+x.hours.toFixed(2)+' hours clocked, no pay rate on file)'; }).join(', ')+'. Enter the rate on the Employees tab, then press Calculate payroll again.</div>' : '';   /* patch PAYNORATE */\n  if(!lines.length){ out.innerHTML=noRate || '<div style=\"'+CSS.card+'\">No pay in this period."),
     ("  out.innerHTML=''\n    +'<div style=\"'+CSS.card+'padding:0;overflow:hidden;\">'\n      +'<div style=\"padding:12px 16px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;\">'\n        +'<div><b style=\"font-size:14px;\">Payroll '+esc(S.from)",
      "  out.innerHTML=noRate\n    +'<div style=\"'+CSS.card+'padding:0;overflow:hidden;\">'\n      +'<div style=\"padding:12px 16px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;\">'\n        +'<div><b style=\"font-size:14px;\">Payroll '+esc(S.from)")]
for a, b in R:
    assert t.count(a) == 1, (t.count(a), a[:90])
    t = t.replace(a, b)
open(p, 'w', encoding='utf-8', newline='').write(t); print('patched')
