#!/usr/bin/env python3
"""patch SUBPLANS — the CRM's "Subcontractor Scope Request" e-mail template (Forms → sub_scope_email) names the job's ESTIMATOR as the
person to contact about the plans / scope, never an Owner / Admin (owner 12/10: "I just had a sub call me about plans. I don't want that to
happen as the admin even if I'm PM. He should call the estimator, or he can request plans if there are no plans.").

  python3 tools/patch_SUBPLANS.py [index.html]

Before: "If you have any questions … contact me directly: <the job's PM> · the office phone / e-mail", signed by the PM — an Owner who is
the PM was the sub's contact. Now: the job's estimator (else the lead's), unless that person's ROLE is Owner / Admin (W._gcOwnerNames, the
CRM's role rule — never a name in code); nobody left → "GrayCo Construction Services — Estimating" with the office's main line (GC.phone /
GC.email). The rest of the bid-site / sub-portal rule lives in the functions (netlify/functions/_lib/subplans.js).
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/*SUBPLANS*/'
if MARK in src:
    print('already patched')
    sys.exit(0)

def rep(old, new, what):
    global src
    n = src.count(old)
    assert n == 1, (what, n)
    src = src.replace(old, new)

# 1. the sub's plans / scope contact, worked out at the top of the template's case
rep("""  case 'sub_scope_email':
    return printDoc([
""", """  case 'sub_scope_email':
  var jEst = (function(){ """ + MARK + """ /* the estimator (the job's, else its lead's) — never an Owner / Admin by role; none → the office */
    var n = String(j.estimator||j.estimatorName||'').trim();
    if (!n && (j.leadId||j.fromLeadId)) { try { var ls = (window._crm&&window._crm.leads)||window.leads||[]; var l = (Array.isArray(ls)?ls:[]).filter(function(x){ return x && String(x.id)===String(j.leadId||j.fromLeadId); })[0]; if (l) n = String(l.estimator||'').trim(); } catch(e){} }
    var own = null; try { own = (typeof window._gcOwnerNames==='function' ? window._gcOwnerNames() : null).map(function(x){ return String(x||'').trim().toLowerCase(); }); } catch(e){ own = null; }
    if (!n || !own || own.indexOf(n.toLowerCase()) >= 0) return '';
    return n;
  })();
  var jEstSig = jEst ? esc(jEst)+', Estimator' : 'GrayCo Estimating';
    return printDoc([
""", 'sub_scope_email case')

# 2. the template: the estimator (or the office line), not the PM
rep("""        '<tr><td><b>FROM:</b></td><td>'+jPM+' — GrayCo Construction Services &lt;'+GC.email+'&gt;</td></tr>'+""",
    """        '<tr><td><b>FROM:</b></td><td>'+jEstSig+' — GrayCo Construction Services &lt;'+GC.email+'&gt;</td></tr>'+""", 'FROM line')
rep("""        '<p>If you have any questions or need to visit the site before pricing, contact me directly:</p>'+
        '<p>'+jPM+'<br>GrayCo Construction Services<br>'+GC.phone+'<br>'+GC.email+'</p>'+
        '<p>Thank you,<br>'+jPM+'<br>GrayCo Construction Services</p>'+""",
    """        '<p>Questions about the plans or the scope, or need to visit the site before pricing? '+(jEst ? 'Contact our estimator:' : 'Contact our estimating team at the office:')+'</p>'+
        '<p>'+jEstSig+'<br>GrayCo Construction Services<br>'+GC.phone+'<br>'+GC.email+'</p>'+
        '<p>No plans with this e-mail? Reply and ask for them — the estimator will send them.</p>'+
        '<p>Thank you,<br>'+jEstSig+'<br>GrayCo Construction Services</p>'+""", 'contact block')

open(path, 'w', encoding='utf-8').write(src)
print('patched SUBPLANS')
