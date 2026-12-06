#!/usr/bin/env python3
"""Idempotent patch WKR-TEAMACT: 👥 Team activity follows the company switch (COLEAK2).

Seen (weekly sweep, COLEAK2): with GRAYCO MITIGATION picked, "Conzz Carpenter" (a Construction worker) was on every tab. It was the
👥 Team activity window (admins): it listed every person whatever company was picked, and a window opened under 🏢 All companies stayed
up, unchanged, after the switch to one company. Now it lists the picked company's people (window._gcCo.passUser, the rule Admin →
Employees uses; an e-mail that is not a user is kept) and an open list is drawn again when the company changes.
Patches index.html and the block's source tools/teamact.js the same way.
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
MARK = '/* WKR-TEAMACT company */'
EDITS = [
 ("function people(){\n  var e2u = {}; users().forEach(function(u){ e2u[low(u.email)] = u; });\n",
  "function people(){\n  var e2u = {}; users().forEach(function(u){ e2u[low(u.email)] = u; });\n"
  "  " + MARK + "   /* the picked company's people only (as Admin → Employees); an e-mail that is not a user stays */\n"
  "  try { var CO = W._gcCo; if (CO && typeof CO.passUser === 'function' && typeof CO.filter === 'function' && CO.filter() !== 'all') Object.keys(e2u).forEach(function(e){ if (!CO.passUser(e2u[e])) delete e2u[e]; }); } catch (e) {}\n"
  "  var hid = {}; try { if (W._gcCo && W._gcCo.filter && W._gcCo.filter() !== 'all') users().forEach(function(u){ var e = low(u.email); if (e && !e2u[e]) hid[e] = 1; }); } catch (e) {}\n"),
 ("  arr(A.rows).forEach(function(r){ var e = low(r.value && r.value.email); if (e && !e2u[e]) e2u[e]",
  "  arr(A.rows).forEach(function(r){ var e = low(r.value && r.value.email); if (e && !e2u[e] && !hid[e]) e2u[e]"),
 ("try { console.log('[GC] 👥 Team activity log (patch TEAMACT): _gcTeamAct.state()'); } catch (e) {}",
  "/* WKR-TEAMACT: the company switch draws an open list again (it kept the people of the company it was opened under) */\n"
  "try { W.addEventListener('gc-co-filter', function(){ try { if (OV && OV.isConnected && !A.person) open(); } catch (e) {} }); } catch (e) {}\n"
  "try { console.log('[GC] 👥 Team activity log (patch TEAMACT): _gcTeamAct.state()'); } catch (e) {}"),
]
def apply(path):
    src = open(path, encoding='utf-8').read()
    if MARK in src:
        print('already patched', os.path.basename(path)); return
    for old, new in EDITS:
        assert src.count(old) == 1, ('anchor count != 1', path, old[:80], src.count(old))
        src = src.replace(old, new)
    open(path, 'w', encoding='utf-8').write(src)
    print('patched', os.path.basename(path))
apply(sys.argv[1] if len(sys.argv) > 1 else 'index.html')
apply(os.path.join(here, 'teamact.js'))
