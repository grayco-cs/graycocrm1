#!/usr/bin/env python3
"""patch_SUBASK.py — two subs with one phone and two different company names: the card on the Subs tab asks "Same company?" (the rule itself is in /sub-match.js,
which the page and the bid-site sign-up share: such a pair is never joined by the CRM itself).
Undo of a join waits: it left jobs, invoices and sign-ins with the wrong company. The button says so and changes nothing until that is fixed. Idempotent."""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
if '<b>Same company?</b> <b>' in src:
    print('already patched'); sys.exit(0)
EDITS = [
  ("<b>Possible duplicate</b> — <b>' + esc(nameOf(v.a))", "<b>Same company?</b> <b>' + esc(nameOf(v.a))"),
  ("<span class=\"gcsm-m\">(' + esc(v.why) + ')</span>'\n", "<span class=\"gcsm-m\">(possible duplicate: ' + esc(v.why) + ')</span>'\n"),
  ("  if (!admin()) return Promise.resolve({ error: 'Only an owner / admin can undo a merge.' });\n  return loadStore().then(function(){\n    var M = SM(), cur = crmList(), main = byId(cur, mainId), e = STORE.merges[s(dupId)];",
   "  if (!admin()) return Promise.resolve({ error: 'Only an owner / admin can undo a merge.' });\n  var held = 'Undo is being fixed. Nothing was changed.'; if (held) { toast(held, true); return Promise.resolve({ error: held }); }   /* patch SUBASK: it left the other company's jobs, invoices and sign-in behind */\n  return loadStore().then(function(){\n    var M = SM(), cur = crmList(), main = byId(cur, mainId), e = STORE.merges[s(dupId)];"),
  ("' (nothing lost — Undo on the sub): '", "' (nothing lost): '"),   # no promise of Undo while it is held
]
for a, b in EDITS:
    c = src.count(a); assert c == 1, ('anchor count != 1', a[:80], c)
    src = src.replace(a, b)
open(path, 'w', encoding='utf-8').write(src); print('patched SUBASK')
