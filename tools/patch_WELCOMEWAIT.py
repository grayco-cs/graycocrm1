#!/usr/bin/env python3
"""patch WELCOMEWAIT (12/22, overnight test: a PM on a phone answering a sub's message): the one-time 👋 Welcome card opened on top of the message window and
its Reply button. It waits now until no window is open and nobody is typing, and a tap anywhere else folds an open card into its small "Start here" tab. index.html + tools/pmjan_block.js (word for word). Run twice = already patched."""
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); MARK = '/* patch WELCOMEWAIT */'
E = [
 ("  if (ok) { try { welcome(false); } catch (e) {} return; }\n", "  if (ok && n < 600 && atWork()) { setTimeout(function(){ waitWelcome(n + 1); }, 2000); return; }   " + MARK + "\n  if (ok) { try { welcome(false); } catch (e) {} return; }\n"),
 ("W._gcPmWelcome = function(){ return welcome(true); };\n", "W._gcPmWelcome = function(){ return welcome(true); };\nfunction atWork(){   " + MARK + "\n  try { if (W.__GC_IS_TYPING__ === true || W.__GC_FORM_OPEN__ === true) return true;\n    return [].some.call(D.querySelectorAll('[role=\"dialog\"],[aria-modal=\"true\"],._gcSheetOv,#_gcJobMsgOv,#gcl-drawer'), function(e){ if (e.id === '_gcHelpWelcome' || !e.getClientRects().length) return false; var r = e.getBoundingClientRect(); return r.width > 200 && r.height > 200; });\n  } catch (e) { return false; }\n}\n"),
]
MARK2 = '/* patch WELCOMEWAIT-2 */'
E2 = [
 ("  setTimeout(function(){ try {\n    if (shut || touched || !t.isConnected) return;\n", "  var fold = function(any){ try {   " + MARK2 + "\n    if (shut || (touched && any !== true) || !t.isConnected || t.hasAttribute('data-gc-welcome-folded')) return;\n"),
 ("lift0(); wire(); };   /* patch HEALTH2: lift0 — opened again: above the tab bar */\n  } catch (e) {} }, 30000);\n", "lift0(); wire(); };   /* patch HEALTH2: lift0 — opened again: above the tab bar */\n  } catch (e) {} };\n  setTimeout(fold, 30000);\n  D.addEventListener('click', function off(e){ if (shut) return D.removeEventListener('click', off, true); if (e.target && !t.contains(e.target) && t.isConnected) fold(true); }, true);   /* working on something else: out of the way */\n"),
]
MARK3 = '/* patch WELCOMEWAIT-3 */'   # the phone put the card back 3 and 8 seconds in, over whatever was open by then
E3 = [
 ("if (!shut && !t.isConnected && D.body && !D.getElementById('_gcHelpWelcome')) D.body.appendChild(t); if (!shut) lift0(); }", "var busy = atWork();   " + MARK3 + "\n    if (!shut && !busy && !t.isConnected && D.body && !D.getElementById('_gcHelpWelcome')) D.body.appendChild(t); if (!shut && busy && t.isConnected) fold(true); if (!shut) lift0(); }"),
 ("if (phone) [3000, 8000].forEach(", "if (phone) [3000, 8000, 20000, 45000].forEach("),
]
for f in ('index.html', 'tools/pmjan_block.js'):
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read()
    did = 0
    for mark, edits in ((MARK, E), (MARK2, E2), (MARK3, E3)):
        if mark in t: continue
        for a, b in edits:
            assert t.count(a) == 1, (f, t.count(a), a[:60]); t = t.replace(a, b)
        did = 1
    if not did: print(f, 'already patched'); continue
    open(p, 'w', encoding='utf-8', newline='').write(t); print(f, 'patched')
