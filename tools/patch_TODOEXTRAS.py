#!/usr/bin/env python3
"""patch TODOEXTRAS (owner 12/22): the extra To-Do reminders are off for everyone; one admin button turns them on, each person can choose
on their profile / first-day step, and skipping that step is never brought up again. Block: tools/todoextras_block.js. The panel's part is
in tools/pmjan_block.js (run patch_PMJAN.py), the switch in _lib/automations.js (run patch_AUTOREGSYNC.py). Idempotent."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
OPEN, CLOSE, TD2 = '<script id="gc-patch-todoextras">', '</script><!-- /TODOEXTRAS -->', '<script id="gc-patch-td2">'
LW = "/* LEADWATCH: an automatic To-Do about a record from before OLDER_BEFORE is not shown (only from now on) */\n"
EDITS = [
  (LW, LW + "  try { if (W._gcTodoExtras) raw = W._gcTodoExtras.filter(raw); } catch (e) { warn(e); }   /* patch TODOEXTRAS */\n"),
  ("    return (order[a.priority]||2)-(order[b.priority]||2);\n  });\n  return items;\n}\n\ntry{ window.buildTodoItems = buildTodoItems;",
   "    return (order[a.priority]||2)-(order[b.priority]||2);\n  });\n  try{ if(window._gcTodoExtras) items = window._gcTodoExtras.filter(items); }catch(e){}   /* patch TODOEXTRAS */\n  return items;\n}\n\ntry{ window.buildTodoItems = buildTodoItems;"),
  ("""<div class="td2-qp"></div>'\n""", """<div class="td2-qp"></div>'\n    + '<button type="button" data-te-open="1" style="border:0;background:none;color:#166534;font:600 12.5px inherit;padding:8px 0 2px;cursor:pointer;text-align:left">⚙ Choose which reminders I see</button>'   /* patch TODOEXTRAS */\n"""),
]
NP = ("    + '<h4>🔔 Notifications &amp; approvals' + (opts.self ? '' : ' — ' + esc(o.name)) + '</h4>'\n",
  "    + '<h4>🔔 Notifications &amp; approvals' + (opts.self ? '' : ' — ' + esc(o.name)) + '</h4>'\n    + (!opts.self && o.canAppr ? '<button type=\"button\" class=\"pri\" data-ma-for=\"' + esc(o.email) + '\" style=\"margin:0 0 8px\">⚙ Edit their automations and To-Do reminders</button>' : '')   /* patch TODOEXTRAS: an admin sets everything for this person */\n")
EDITS.append(NP)
np = os.path.join(HERE, 'notifyprof_block.js'); nt = open(np, encoding='utf-8').read()   # the word-for-word copy
if NP[1] not in nt:
    assert nt.count(NP[0]) == 1; open(np, 'w', encoding='utf-8').write(nt.replace(*NP))
src = orig = open(path, encoding='utf-8').read()
for old, new in EDITS:
    if new in src: continue
    if src.count(old) != 1: raise SystemExit('TODOEXTRAS: anchor found %d times: %r' % (src.count(old), old[:80]))
    src = src.replace(old, new)
ui = open(os.path.join(HERE, 'todoextras_block.js'), encoding='utf-8').read()
assert '</script' not in ui.lower()
block = OPEN + '\n' + ui + CLOSE
i = src.find(OPEN)
if i < 0:
    assert src.count(TD2) == 1; src = src.replace(TD2, block + '\n' + TD2)
else:
    j = src.index(CLOSE, i) + len(CLOSE); src = src[:i] + block + src[j:]
if src != orig: open(path, 'w', encoding='utf-8').write(src); print('TODOEXTRAS: patched')
else: print('TODOEXTRAS: already patched')
