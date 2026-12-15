#!/usr/bin/env python3
"""Idempotent patch ELECCALC — the electrical takeoff calculator + jurisdiction code profiles + 📘 Ask a code question.
(owner 12/15: "Calculate amount of electrical wire needed, boxes, switches, breakers, etc." / "the rules I set are the county codes around me"
 / "All these can be asked in my search bar up top".)

  python3 tools/patch_ELECCALC.py [index.html]

  1. Loads /codeprofiles-core.js (city → county → state → model-code profiles, pure), /eleccalc-core.js (the takeoff, pure — the plan
     builder can call it too), /eleccalc-ui.js (⚡ card + calculator in the Estimate Builder's Calculators tab) and /codeask-ui.js
     (📘 Ask box, ⚙ Code profiles for admins, the job-page button).
  2. The top search bar: a question-shaped search puts "📘 Ask: <question>" first (normal results still shown); picking it opens the Ask box.
     No AI call until it is picked.
Every anchor must occur exactly once (else nothing is written). A second run prints "already patched".
"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_ELECCALC__'
src = open(path, encoding='utf-8').read()
if MARK in src:
    print('already patched'); sys.exit(0)

EDITS = []
def once(old, new, label):
    EDITS.append((old, new, label))

LB = '<script src="lowbid-ui.js"></script>'
i = src.find(LB)
if i < 0 or src.count(LB) != 1:
    print('anchor missing: lowbid-ui script'); sys.exit(1)
line_end = src.index('\n', i)
LBLINE = src[i:line_end]
once(LBLINE,
     LBLINE + '\n<script src="codeprofiles-core.js"></script>   <!-- patch ELECCALC: jurisdiction code profiles (city → county → state → model codes; pure; the server and tests use the same file) -->\n'
     '<script src="eleccalc-core.js"></script>   <!-- patch ELECCALC: the electrical takeoff (pure; the plan builder can call it) -->\n'
     '<script src="eleccalc-ui.js"></script>   <!-- patch ELECCALC (' + MARK + '): ⚡ Electrical takeoff in the Estimate Builder Calculators -->\n'
     '<script src="codeask-ui.js"></script>   <!-- patch ELECCALC: 📘 Ask a code question (search bar, job page, builder), ⚙ Code profiles -->',
     'scripts')

once("  try{ if(window._gcLeadSearch) hits=window._gcLeadSearch.merge(hits,q); }catch(_ls){}   /* patch LEADSEARCH: 🎯 Leads next */",
     "  try{ if(window._gcLeadSearch) hits=window._gcLeadSearch.merge(hits,q); }catch(_ls){}   /* patch LEADSEARCH: 🎯 Leads next */\n"
     "  try{ if(window._gcCodeAsk) hits=window._gcCodeAsk.merge(hits,inp.value.trim()); }catch(_ca){}   /* patch ELECCALC: a question → 📘 Ask first (no AI call until picked) */",
     'search merge')
once("  if(h.feat&&window._gcFeatSearch){ window._gcFeatSearch.open(h.feat); return; }   /* patch FEATSEARCH */",
     "  if(h.feat&&window._gcFeatSearch){ window._gcFeatSearch.open(h.feat); return; }   /* patch FEATSEARCH */\n"
     "  if(h.codeAsk&&window._gcCodeAsk){ window._gcCodeAsk.openAsk(h.codeAsk); return; }   /* patch ELECCALC: 📘 Ask */",
     'search open')

for old, new, label in EDITS:
    n = src.count(old)
    if n != 1:
        print('anchor %s found %d times — nothing written' % (label, n)); sys.exit(1)
for old, new, label in EDITS:
    src = src.replace(old, new, 1)
open(path, 'w', encoding='utf-8').write(src)
print('patched (%d edits)' % len(EDITS))
