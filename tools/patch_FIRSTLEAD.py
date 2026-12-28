#!/usr/bin/env python3
"""patch FIRSTLEAD (night test 12/28): a person with no leads yet (a new PM's first morning) presses "+ New lead" and nothing happens: the
add form opens inside the old empty list, and all of that list is hidden. Now only its empty line ("No lead pipeline") is hidden.
For everybody: a second press on "+ New lead" closed the open form with what was typed; now it goes to the form.
   python3 tools/patch_FIRSTLEAD.py [index.html]     a second run says "already patched" """
import sys, os
F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
s = open(F, encoding='utf-8').read()
if 'patch FIRSTLEAD' in s: print('already patched'); sys.exit(0)
R = [("var rpw = pipelineWrap(), pw = rpw || (!a.id ? a : null); if (pw && pw.contains(hub)) pw = null;   /* __GC_PATCH_LEADHIDE__ */\n",
      "var rpw = pipelineWrap(), pw = rpw || (!a.id ? a : null); if (pw && pw.contains(hub)) pw = null;   /* __GC_PATCH_LEADHIDE__ */\n"
      "  if (pw && !rpw) { var h1 = pw.querySelector('h1'), hw = h1 && h1.parentElement && h1.parentElement.parentElement, cw = hw && hw.parentElement; if (cw && (cw === pw || pw.contains(cw)) && cw.lastElementChild !== hw) pw = cw.lastElementChild; }   /* patch FIRSTLEAD: no leads yet — hide the old list's empty line, not the add form above it */\n"),
     ("if (x !== pw && (rpw || x.contains(hub) || x.id)) x.classList.remove('gcl-classic-body');", "if (x !== pw && (rpw || x.contains(hub) || x.id || (pw && x.contains(pw)))) x.classList.remove('gcl-classic-body');"),
     ("later(function(){ if (!focusForm() && D.querySelectorAll('#root main input').length <= before) toast('Could not open the add form.'); }, 250);",
      "later(function(){ if (focusForm()) return; mount(); later(function(){ if (!focusForm()) toast('Could not open the add form. Reload the page and try again.'); }, 150); }, 250);")]
R.append(("  var before = D.querySelectorAll('#root main input').length;\n  b.click();\n  later(function(){ if (focusForm()) return;", "  b.click();\n  later(function(){ if (focusForm()) return;"))
R.append(("function newLead(){\n  var b = Array.prototype.filter.call(D.querySelectorAll('#root main button'),", "function newLead(){\n  if (Array.prototype.some.call(D.querySelectorAll('#root main b'), function(x){ return s(x.textContent).trim() === 'Add New' && x.offsetParent && !x.closest('#gc-leads-hub'); }) && focusForm()) return true;   /* patch FIRSTLEAD: it is open — a second press goes to it, it does not close what was typed */\n  var b = Array.prototype.filter.call(D.querySelectorAll('#root main button'),"))
for a, b in R:
    if s.count(a) != 1: sys.exit('FIRSTLEAD: found ' + str(s.count(a)) + ' times: ' + a[:80])
    s = s.replace(a, b)
open(F, 'w', encoding='utf-8').write(s); print('patched')
