#!/usr/bin/env python3
"""patch CALQUIET: the payday calendar is put in the shared check-run settings by the CRM itself. A person who may not change those settings no longer writes or sends it (take() already has the calendar on this computer), so the
office does not read "Check-run settings can be changed by Owner 1 or Owner 2 only, your change was not saved" without having changed anything. The message stays for
a change a person really makes. index.html and its copy tools/payfull_tail.js.
  python3 tools/patch_CALQUIET.py      a second run says "already patched" """
import os
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
O = "if (PUB || is(lsj(K, null))) return Promise.resolve(false); PUB = true;"
N = "if (PUB || is(lsj(K, null)) || !maySend(K)) return Promise.resolve(false); PUB = true;"
F = "function publish(set){ "
M = "function maySend(k){ try { var c = W.__GC_SEC2; return !c || !c.can || c.can('write', k) !== false; } catch (e) { return true; } }   /* patch CALQUIET: nobody is told about a change the CRM made itself */\n"
for f in ('index.html', 'tools/payfull_tail.js'):
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read()
    if 'patch CALQUIET' in t: print(f, 'already patched'); continue
    assert t.count(O) == 1 and t.count(F) == 1, (f, t.count(O), t.count(F))
    open(p, 'w', encoding='utf-8', newline='').write(t.replace(O, N).replace(F, M + F)); print(f, 'patched CALQUIET')
