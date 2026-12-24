#!/usr/bin/env python3
"""Idempotent patch HOMELEAD (found 12/23 doing what a PM does: typing in a homeowner's renovation lead). Save was refused — "Add the bid
due date (and time)" — and the line saying so was half under another button. A bid due date is for bids: a residential lead (not a
commercial / multi-family / government one, no GC, no due date typed) saves without one, and its ten bid boxes stay off the form until
the type or the property makes it a bid.  index.html (block LA) + tools/leadorigin_ui.js.   Usage: python3 tools/patch_HOMELEAD.py"""
import os
H = os.path.dirname(os.path.abspath(__file__)); P = os.path.join(H, '..', 'index.html'); U = os.path.join(H, 'leadorigin_ui.js')
src = open(P, encoding='utf-8').read(); ui = open(U, encoding='utf-8').read(); n = 0
def once(t, a, b, w):
    global n
    if b in t: return t
    assert t.count(a) == 1, ('HOMELEAD', w, t.count(a)); n += 1; return t.replace(a, b)
src = once(src, "    var webLead = !!(z.websiteLead || (prev && prev.websiteLead));   /* patch WEB: a website lead needs no bid due date */\n",
 "    var webLead = !!(z.websiteLead || (prev && prev.websiteLead));   /* patch WEB: a website lead needs no bid due date */\n    if (!webLead && !s(z.bidDue) && !s(z.dueToCompany) && !/commercial|industrial|multi|government/i.test(s(z.type) + ' ' + s(z.sector) + ' ' + s(z.leadKind)) && !isCommercialLead(z) && !(prev && (isBid(prev) || s(prev.bidDue) || prev.dueUnknown))) webLead = true;   /* patch HOMELEAD: a homeowner's job is not a bid */\n", 'rule')
A = "  try { pmForm(host, a); } catch (e) {}   /* patch PMJAN PMLEAD */\n  return box;\n"
B = r"""  try { pmForm(host, a); } catch (e) {}   /* patch PMJAN PMLEAD */
  try { bidBoxes(host); } catch (e) {}   /* patch HOMELEAD */
  return box;
"""
F = r"""/* patch HOMELEAD: the bid's boxes (due date, due to, how to submit) only on a bid — the type or the property says commercial / multi-family / … */
var BIDB = /^(Bid due|Due-to contact|Contact e-mail|Contact phone|How to submit|Submit where|Due info)/i;
function bidBoxes(host){
  var cell = function(rx){ return Array.prototype.filter.call(host.querySelectorAll('input,select'), function(x){ return !x.closest('#gc-lo-form') && x.parentNode && rx.test(s(x.parentNode.textContent)); }); };
  function set(){
    var L = cell(BIDB), pick = cell(/^(Type|Property)/i).map(function(x){ return s(x.value); }).join(' ');
    var bid = /commercial|industrial|multi|government/i.test(pick) || L.some(function(x){ return x.tagName === 'INPUT' && !!s(x.value); });
    L.forEach(function(x){ x.parentNode.style.display = bid ? '' : 'none'; });
  }
  set(); host.addEventListener('change', set);
}
"""
C = "/* patch PMJAN PMLEAD (owner 12/16, two new PMs)"
ui2 = once(ui, A, B, 'ui call'); ui2 = once(ui2, C, F + C, 'ui fn')
src = once(src, A, B, 'page call'); src = once(src, C, F + C, 'page fn')
if ui2 != ui: open(U, 'w', encoding='utf-8').write(ui2)
if n: open(P, 'w', encoding='utf-8').write(src)
print('HOMELEAD: patched' if n else 'HOMELEAD: already patched')
