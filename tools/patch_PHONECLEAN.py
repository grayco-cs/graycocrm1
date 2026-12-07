#!/usr/bin/env python3
"""PHONECLEAN (owner 12/7: "yes hide" · "yeah clear out pop up boxes"):
 1. the 🏷 lead-source bar (#gc-ls2-bar) is not shown on a phone — the desk keeps it (and the admin warnings list keeps the count);
 2. the blocking alert() boxes "Write the scope first, then save & PDF." and "Could not build PDF." become a short note at the
    bottom of the screen (window._gcNbAlert — no box to dismiss);
 3. "Open in Gmail instead" on a phone opens the Gmail app without the browser's "Leave site?" box (the typed-form guard is told
    this is not leaving)."""
import sys
M = '/* PHONECLEAN */'
NB = ("\n/* PHONECLEAN */ window._gcNbAlert = function(m){ try { m = String(m == null ? '' : m).replace(/\\s*\\n+\\s*/g, ' ');"
      " var d = document.createElement('div'); d.className = 'gc-nb-alert'; d.setAttribute('role', 'status'); d.textContent = m;"
      " d.style.cssText = 'position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483000;max-width:min(92vw,520px);background:#111827;color:#fff;padding:10px 14px;border-radius:12px;font:600 14px Inter,-apple-system,Arial,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25);cursor:pointer';"
      " d.addEventListener('click', function(){ d.remove(); }); (document.body || document.documentElement).appendChild(d);"
      " setTimeout(function(){ try { d.remove(); } catch (e) {} }, 6000); } catch (e) {} };\n")
EDITS = {
  'index.html': [
    ("console.log('[GC] CompanyCam: _gcCCVerify() asks CompanyCam directly and reports its own answer.');\n",
     "console.log('[GC] CompanyCam: _gcCCVerify() asks CompanyCam directly and reports its own answer.');\n" + NB, 1),
    ("alert('Could not build PDF.')", "(window._gcNbAlert || alert)('Could not build PDF.')", 5),
    ("alert('Write the scope first, then save & PDF.')", "(window._gcNbAlert || alert)('Write the scope first, then save & PDF.')", 1),
    ("  try{ window.location.href = app; }catch(e){}\n",
     "  try{ window.__GC_USER_WANTS_RELOAD__ = true; ST.call(window, function(){ window.__GC_USER_WANTS_RELOAD__ = false; }, 2500); }catch(e){}   /* PHONECLEAN: the Gmail app is not leaving */\n  try{ window.location.href = app; }catch(e){}\n", 1),
  ],
}
LS2_A = "    if (!m.priv || LATER || D.hidden) { if (el) el.remove(); return; }\n"
LS2_B = LS2_A + "    var ph = false; try { ph = D.documentElement.classList.contains('gc-fs-ph') || (W.matchMedia && W.matchMedia('(max-width: 760px)').matches); } catch (e) {}\n    if (ph) { if (el) el.remove(); return; }   /* PHONECLEAN: not on a phone (owner 12/7) */\n"
EDITS['index.html'].append((LS2_A, LS2_B, 1))
EDITS['tools/leadsrc2_tail.js'] = [(LS2_A, LS2_B, 1)]
for path, eds in EDITS.items():
    t = open(path, encoding='utf-8').read()
    if 'PHONECLEAN' in t: print(path, 'already patched'); continue
    for a, b, n in eds:
        c = t.count(a); assert c == n, (path, a[:50], c, n)
        t = t.replace(a, b)
    open(path, 'w', encoding='utf-8').write(t); print(path, 'patched')
