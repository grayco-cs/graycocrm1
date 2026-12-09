#!/usr/bin/env python3
"""patch QUICKEST (owner 12/9): "I want that button very basic. The template and us editing it and saving and that's it. I do not want
that difficult commercial estimate builder. The app is so it's easy for basic information to be in." + "We want our template."

  The phone's 📐 New estimate opened the full desktop Estimate Builder for every role but a PM (patch PHONEEST's simple sheet was for
  PMs only, by role): the builder's navy bar, a body that waits for the estimate lists, and its autosaves. Now (tools/quickest_tail.js):
    · on a phone every estimating role gets the QUICK ESTIMATE form (job or lead / new customer → template by trade → overview →
      numbered scope lines with number blanks → a typed price per trade → exclusions → payment terms / deposit → Save / Preview / Send);
    · the paper is GrayCo's own proposal (window._gcBuildGrayCoProposal + PORTALTPL templates + PROPTERMS), the trades as its numbered
      "Scope of Work and Pricing"; an empty price prints a blank line;
    · Save = a normal CRM estimate (held); Send = patch ESTIN's door: the proposal on the job + ONE ✅ Approvals item; data-entry mode
      respected; nothing goes to a customer by itself;
    · the desk keeps the builder; 📐 Estimates gets "⚡ Quick estimate" next to "＋ New estimate".

  Edits:
    1. <script id="gc-patch-quickest"> (tools/quickest_tail.js) right after <script id="gc-patch-phoneest">.
    2. EST3's newEst(): on a phone → the quick form (the Estimates tab's ＋ New, FIELDDOCS' fallback, any other caller).
    3. EST3's Estimates list: "⚡ Quick estimate" button.
    4. FIELDDOCS' Home tile subtitle (index.html and tools/fielddocs.js): "Template · type · save" when the quick form is the door.

  python3 tools/patch_QUICKEST.py [index.html]

Every anchor must occur exactly once; a re-run prints "already patched".
Marker: <script id="gc-patch-quickest">
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '<script id="gc-patch-quickest">'
FD = os.path.join(HERE, 'fielddocs.js')
TILE_OLD = "return NE_TILE.replace('Builder · your template', 'Your template → portal');"
TILE_NEW = "return NE_TILE.replace('Builder · your template', W._gcQuickEst && W._gcQuickEst.want() ? 'Template · type · save' : 'Your template → portal');   /* QUICKEST */"


def fielddocs_js():
    """tools/fielddocs.js gets the tile edit too (patch_FIELDDOCS.py re-inserts the script from there)."""
    if not os.path.exists(FD):
        return
    t = open(FD, encoding='utf-8').read()
    if TILE_NEW in t:
        return
    assert t.count(TILE_OLD) == 1, ('fielddocs.js tile', t.count(TILE_OLD))
    open(FD, 'w', encoding='utf-8').write(t.replace(TILE_OLD, TILE_NEW))


if MARK in src:
    fielddocs_js()
    print('already patched')
    sys.exit(0)

tail = open(os.path.join(HERE, 'quickest_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in tail.lower(), 'no </script> inside the patch'


def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, (n, old[:160])
    src = src.replace(old, new)


# 1. the script, right after PHONEEST's
OPEN = '<script id="gc-patch-phoneest">'
assert src.count(OPEN) == 1, ('PHONEEST script', src.count(OPEN))
a = src.index(OPEN); b = src.index('\n</script>', a) + len('\n</script>')
src = src[:b] + '\n' + MARK + '\n' + tail + '\n</script>' + src[b:]

# 2. EST3 newEst on a phone → the quick form
rep("function newEst(pid){\n  flush(); goTab(); intent();\n",
    "function newEst(pid){\n  if (W._gcQuickEst && W._gcQuickEst.want()) { W._gcQuickEst.open({ pid: s(pid) }); return; }   /* QUICKEST: a phone gets the quick estimate form, not the builder */\n"
    "  flush(); goTab(); intent();\n")

# 3. the desk's Estimates list: ⚡ Quick estimate
rep('<button type="button" class="new" data-l="new">＋ New estimate</button><button type="button" class="tpl" data-l="tpl"',
    '<button type="button" class="new" data-l="new">＋ New estimate</button><button type="button" class="tpl" data-l="quick" title="The basic form: template, lines, prices, save">⚡ Quick estimate</button><button type="button" class="tpl" data-l="tpl"')
rep("if (a === 'new') newEst(); else if (a === 'tpl') openTemplates();",
    "if (a === 'new') newEst(); else if (a === 'quick') { if (W._gcQuickEst) W._gcQuickEst.open({}); } /* QUICKEST */ else if (a === 'tpl') openTemplates();")

# 4. FIELDDOCS' Home tile subtitle
rep(TILE_OLD, TILE_NEW)
fielddocs_js()

open(path, 'w', encoding='utf-8').write(src)
print('patched QUICKEST')
