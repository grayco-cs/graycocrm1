#!/usr/bin/env python3
"""patch NOMONEYDASH — an Assistant PM or superintendent never sees job money on the Dashboard, not even for a moment.
The strip under the money boxes ("My active jobs $…") was drawn with the amounts and turned into dashes a moment later; for people who see no
customer money (window._gcNoCustMoney, by role) and the Marketing Manager it is now not drawn at all (their jobs are listed right below it).
And a page they may not open is cleaned before they are taken back to Projects.
Also in tools/dashviews.js. Test: tools/tests/test_NOMONEYDASH.mjs. Safe to run again."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
A = "  var u = meUser();\n"
N = A + "  try { if ((W._gcNoCustMoney && W._gcNoCustMoney()) || (W._gcIsMM && W._gcIsMM())) return ''; } catch (e) {}   /* NOMONEYDASH: an APM, a superintendent, marketing: never drawn */\n"
V = "if (VIEW_HIDE[v] && W._setView) { try { W._setView('projects'); } catch (e) {} return; }"
VN = "if (VIEW_HIDE[v] && W._setView) { try { scrubText(m); } catch (e) {} try { W._setView('projects'); } catch (e) {} return; }"
said = []
for path, head in ((P, "  if (W.__GC_DV_ROLE__) return W.__GC_DV_ROLE__;\n"), (os.path.join(HERE, 'dashviews.js'), "  if (W.__GC_DV_ROLE__) return W.__GC_DV_ROLE__;\n")):
    t = open(path, encoding='utf8', newline='').read(); b = t
    if head + N not in t:
        if t.count(head + A) != 1: sys.exit('NOMONEYDASH: role() is not as expected in ' + os.path.basename(path) + ' (nothing changed)')
        t = t.replace(head + A, head + N)
    if path == P and VN not in t:
        if t.count(V) != 1: sys.exit('NOMONEYDASH: the hidden pages are not as expected (nothing changed)')
        t = t.replace(V, VN)
    if t != b: open(path, 'w', encoding='utf8', newline='').write(t); said.append(os.path.basename(path))
print('NOMONEYDASH patched: ' + ', '.join(said) if said else 'NOMONEYDASH already patched')
