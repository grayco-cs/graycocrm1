#!/usr/bin/env python3
"""patch NEWPERSON3 (the add form and the first screen of a new person, seen in the pictures on 12/24). Pay starts at "Pick one" and is asked for before
somebody is added, for every position (it stood at Hourly, and hourly people clock in); the main button is green; the phone's home says the position
that was picked ("Project Manager", not "Residential PM"); the small "Start here" tag has its own row under the name. index.html only. Idempotent."""
import os, sys
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
R = [
 ("position: 'pm', start: today(), pay: 'hourly', extras: [] }", "position: 'pm', start: today(), pay: '', extras: [] }"),
 ("position: S.form.position, start: today(), pay: 'hourly', extras: [] }", "position: S.form.position, start: today(), pay: '', extras: [] }"),
 ("""'<option value="owner" selected>Owner</option>' : '') + '<option value="hourly"' + (F.pay === 'hourly' ? ' selected' : '') + '>Hourly</option><option value="salary"' + (F.pay === 'salary' ? ' selected' : '') + '>Salary</option></select></div></div>'
""", """'<option value="owner" selected>Owner</option>' : F.pay ? '' : '<option value="" selected>Pick one</option>') + '<option value="hourly"' + (F.pay === 'hourly' ? ' selected' : '') + '>Hourly</option><option value="salary"' + (F.pay === 'salary' ? ' selected' : '') + '>Salary</option></select><div class="n" style="margin:4px 0 0">Hourly people clock in.</div></div></div>'   /* patch NEWPERSON3 */
"""),
 ("S.err = 'Type a valid work e-mail (it is their sign-in).'; paint(); return; }\n", "S.err = 'Type a valid work e-mail (it is their sign-in).'; paint(); return; }\n    if (posById(F.position).tier !== 'owner' && !/^(hourly|salary)$/.test(F.pay)) { S.err = 'Pick Hourly or Salary under Pay.'; paint(); return; }   /* patch NEWPERSON3 */\n"),
 ("""    + '.gpt-b.g{background:#fff;color:#0f766e}""", """    + '[data-gpt] button.gpt-b:not(.g):not(.r){background:#15803d;color:#fff;border-color:#15803d}'   /* patch NEWPERSON3: the phone's dark-to-light pass bleached the darker green */
    + '.gpt-b.g{background:#fff;color:#0f766e}"""),
 ("  return ROLE_NAMES.pm;\n}\nfunction sigOf(m){", "  try { var gp = W.GC && W.GC.position && W.GC.position(); if (gp && gp.title && /(pm|roofing_manager)$/.test(s(gp.id))) return s(gp.title); } catch (e) {}   /* patch NEWPERSON3: the position that was picked */\n  return 'Project Manager';\n}\nfunction sigOf(m){"),
 ("(phone ? 'top:calc(3px + env(safe-area-inset-top,0px));right:62px'", "(phone ? 'top:calc(58px + env(safe-area-inset-top,0px));left:14px'"),
 ("stc.textContent = 'html._fieldmode:not(", "stc.textContent = 'html._fieldmode:has(#_gcHelpWelcome[data-gc-welcome-folded]) #_gcJobPick.gc-fh>.fh-top{padding-bottom:42px!important}html._fieldmode:has(#_gcHelpWelcome[data-gc-welcome-folded]) #_gcJobPick.gc-fh>.fh-top>#gc-rpb-q{bottom:44px!important}html._fieldmode:not("),   # NEWPERSON3: a row of its own
 ("+ '<div class=\"gpt-row\"><div><label class=\"f\">Start date</label>", "+ '<div class=\"gpt-row\" style=\"align-items:flex-start\"><div><label class=\"f\">Start date</label>"),
 ("+ '> Can estimate <span class=\"n\" style=\"margin:0\">", "+ '> <span style=\"flex:none\">Can estimate</span> <span class=\"n\" style=\"margin:0\">"),
]
t = open(P, encoding='utf-8', newline='').read(); n = 0
for a, b in R:
    if b in t: continue
    if t.count(a) != 1: sys.exit('NEWPERSON3: %d of %s' % (t.count(a), a[:80]))
    t = t.replace(a, b); n += 1
if n: open(P, 'w', encoding='utf-8', newline='').write(t)
print('NEWPERSON3 patched (%d)' % n if n else 'NEWPERSON3 already patched')
