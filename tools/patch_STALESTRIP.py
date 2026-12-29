#!/usr/bin/env python3
"""patch_STALESTRIP.py [index.html] — __GC_PATCH_STALESTRIP__ — two strips stayed on pages they do not belong to.
1. "📄 From this job's documents · ↻ Read job documents" of the job opened last stood on top of ✅ Approvals, Running accounts and other pages (which
   job it meant, nobody could tell). It is only on its own job's page now.
2. "💸 Past-due ranking" (a PM sees it on ✅ Approvals, the office on Invoices) stayed on top of 💬 Messages and every page opened next.
Page only, no cloud, no timer. tools/liennotice_ui.js has the second block word for word. Test: tools/tests/test_STALESTRIP_fn.mjs"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
U = os.path.join(HERE, 'liennotice_ui.js')
DOC = [("  else if (!a && !h.parentNode) { var m = D.querySelector('main'); if (m) m.insertBefore(h, m.firstChild); }\n}\n",
"""}
/* __GC_PATCH_STALESTRIP__ — a strip never stays on a page that is not its job's */
function stray(){
  var a = D.querySelector('.gc-jobhead'), pid = openPid();
  Array.prototype.forEach.call(D.querySelectorAll('[data-gcdu-host]'), function(h){ if (!a || h.getAttribute('data-gcdu-host') !== pid) h.remove(); });
  if (a && pid) place();
}
D.addEventListener('click', function(){ [400, 1500].forEach(function(ms){ setTimeout(function(){ try { stray(); } catch (e) {} }, ms); }); }, true);
""")]
LIEN = [("if (!host || !host.parentNode || !host.getClientRects().length) { if (el && !el.getClientRects().length) el.remove(); return false; }",
         "if (!host || !host.parentNode || !host.getClientRects().length) { if (el) el.remove(); return false; }   /* patch STALESTRIP: it never stays on the next page */"),
        ("  if (!D.getElementById('gcln-rank')) ST(function(){ try { mountRank(false); } catch (e) {} }, 300);\n",
         "  ST(function(){ try { var el = D.getElementById('gcln-rank'); if (!el || !(invoicesHead() || (D.getElementById('gc-apx-mount') || el).getClientRects().length && D.getElementById('gc-apx-mount'))) mountRank(false); } catch (e) {} }, 300);   /* patch STALESTRIP */\n")]
def put(t, pairs, name):
    for a, b in pairs:
        if b in t: continue
        assert t.count(a) == 1, (name, t.count(a), a[:80])
        t = t.replace(a, b)
    return t
src = open(path, encoding='utf-8').read(); u = open(U, encoding='utf-8').read()
s2 = put(src, DOC + LIEN, 'index'); u2 = put(u, LIEN, 'ui')
if s2 == src and u2 == u:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(s2); open(U, 'w', encoding='utf-8').write(u2)
print('patched')
