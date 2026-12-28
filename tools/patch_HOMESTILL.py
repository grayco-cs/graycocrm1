#!/usr/bin/env python3
"""patch HOMESTILL (12/28): the phone Home came up in pieces. Every tap on Home from My Jobs or from a job first drew only the job cards, and the four main buttons, the
new-lead card and the papers list were put on top of them about 1 second later, so everything jumped down up to 1,500 px and a tap landed on another button. The parts the
other blocks add to the Home are kept from the last time (same person, same role, same View as) and put back in the same moment; each block still brings its own part up to
date in place. The first Home after the app opens gets its buttons at once too. tools/roleapps.js is updated word for word. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
A1 = "  var _fpTop = el.querySelector('.fh-wrap > .gc-ra-top'), _fpBot = el.querySelector('.fh-wrap > .gc-ra-bot'), _fpSt = el.scrollTop;   /* FIELDPERF */\n"
B1 = """  var _hsK = ''; try { _hsK = [k, role(), W.__GC_AUTH__ && W.__GC_AUTH__.email ? W.__GC_AUTH__.email() : '', !!(W._gcVAS && W._gcVAS.active()), W._gcRA && W._gcRA.app ? W._gcRA.app() : ''].join('|'); } catch (e) {}
  var _hsW = el.querySelector('.fh-wrap') || (render.__hs && _hsK && render.__hs.k === _hsK ? render.__hs.w : null);   /* patch HOMESTILL: the same person's last Home */
  var _fpTop = _hsW && _hsW.querySelector(':scope > .gc-ra-top'), _fpBot = _hsW && _hsW.querySelector(':scope > .gc-ra-bot'), _fpSt = el.scrollTop;   /* FIELDPERF */
  var _hsR = _hsW && render.__hs ? render.__hs.el.getAttribute('data-ra') : ''; if (_hsR && !el.hasAttribute('data-ra')) el.setAttribute('data-ra', _hsR);   /* its own look too (what this role's Home hides stays hidden) */
  var _hsB = [], _hsA = []; if (_hsW) { var _hsT = 0; Array.prototype.forEach.call(_hsW.children, function(c){ if (c.classList.contains('fh-tiles')) _hsT = 1; else if (c.id) (_hsT ? _hsA : _hsB).push(c); }); }
"""
A2 = "if (_fpBot) _fpW.appendChild(_fpBot); } if (_fpSt) el.scrollTop = _fpSt; } catch (e) {}   /* FIELDPERF: no flash, no jump */\n"
B2 = """if (_fpBot) _fpW.appendChild(_fpBot);
    var _hsN = _fpW.querySelector(':scope > .fh-tiles'), _hsP = _hsN;   /* patch HOMESTILL: the new-lead card, my schedule, papers, inspections … stay where they were */
    _hsB.forEach(function(c){ if (!D.getElementById(c.id)) _fpW.insertBefore(c, _hsN); }); _hsA.forEach(function(c){ if (_hsP && !D.getElementById(c.id)) { _fpW.insertBefore(c, _hsP.nextSibling); _hsP = c; } });
    if (!_fpTop && W._gcRA && W._gcRA.homeNow) W._gcRA.homeNow(); render.__hs = _hsK ? { k: _hsK, w: _fpW, el: el } : null; } if (_fpSt) el.scrollTop = _fpSt; } catch (e) {}   /* FIELDPERF: no flash, no jump */
"""
A3 = "W._gcRA = {\n"; B3 = "W._gcRA = {\n  homeNow: fieldInject,   /* patch HOMESTILL */\n"
def one(p, L):
    t = open(p, encoding='utf-8', newline='').read()
    if all(b in t for a, b in L): print('HOMESTILL: already patched', os.path.basename(p)); return
    for a, b in L:
        if t.count(a) != 1: sys.exit('HOMESTILL: %d places in %s: %s' % (t.count(a), os.path.basename(p), a[:60]))
        t = t.replace(a, b)
    open(p, 'w', encoding='utf-8', newline='').write(t); print('HOMESTILL: patched', os.path.basename(p))
one(P, [(A1, B1), (A2, B2), (A3, B3)])
if len(sys.argv) < 2: one(os.path.join(here, 'roleapps.js'), [(A3, B3)])
