#!/usr/bin/env python3
"""patch WELCOMEWAIT (12/22, overnight test: a PM on a phone answering a sub's message): the one-time 👋 Welcome card opened on top of the message window and
its Reply button. It waits now until no window is open and nobody is typing. index.html + tools/pmjan_block.js (word for word). Run twice = already patched."""
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); MARK = '/* patch WELCOMEWAIT */'
E = [
 ("  if (ok) { try { welcome(false); } catch (e) {} return; }\n", "  if (ok && n < 600 && atWork()) { setTimeout(function(){ waitWelcome(n + 1); }, 2000); return; }   " + MARK + "\n  if (ok) { try { welcome(false); } catch (e) {} return; }\n"),
 ("W._gcPmWelcome = function(){ return welcome(true); };\n", "W._gcPmWelcome = function(){ return welcome(true); };\nfunction atWork(){   " + MARK + "\n  try { if (W.__GC_IS_TYPING__ === true || W.__GC_FORM_OPEN__ === true) return true;\n    return [].some.call(D.querySelectorAll('[role=\"dialog\"],[aria-modal=\"true\"],._gcSheetOv,#_gcJobMsgOv,#gcl-drawer'), function(e){ if (e.id === '_gcHelpWelcome' || !e.getClientRects().length) return false; var r = e.getBoundingClientRect(); return r.width > 200 && r.height > 200; });\n  } catch (e) { return false; }\n}\n"),
]
for f in ('index.html', 'tools/pmjan_block.js'):
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read()
    if MARK in t: print(f, 'already patched'); continue
    for a, b in E:
        assert t.count(a) == 1, (f, t.count(a), a[:60]); t = t.replace(a, b)
    open(p, 'w', encoding='utf-8', newline='').write(t); print(f, 'patched')
