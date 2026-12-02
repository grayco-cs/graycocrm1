#!/usr/bin/env python3
"""patch PBMANUAL (owner 12/2): the manual Estimate Builder is a button in PlanBuilder; both ways share one set of data.

"the manual estimate builder we been using should be a button on here that saves all our estimates still uses same
calculators use those calculators in this plan builder too but i want both ways to make estimates but sharing data
pricing etc"

index.html
  · patch PBEST's upsertEstimate: a plan linked to an estimate made by hand puts its lines into THAT estimate
    (plan._estId, looked up by patch PBMANUAL); otherwise its own "est_pb_<plan>" as before.
  · patch PBEST exports its newest-copy read and its estimate write (PB._newestEst / PB._writeEst) for patch PBMANUAL.
  · tools/patch_PBMANUAL.block.js appended after patch PBEST: window._gcPBMANUAL — open the builder for PlanBuilder
    (an estimate, or the job's estimates with 🔗 Link / + New), link an estimate to a plan, run the builder's own
    calculators for PlanBuilder (no copied math), add their lines to the estimate, 💲 propose a typed price.
planbuilder/ (not by this script): js/calcbridge.js + one <script> line in planbuilder/index.html.
Usage: python3 tools/patch_PBMANUAL.py [repo root]
"""
import sys, os
ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'
if ROOT.endswith('index.html'):
    ROOT = os.path.dirname(ROOT) or '.'


def load(rel):
    return open(os.path.join(ROOT, rel), encoding='utf-8').read()


def save(rel, s):
    open(os.path.join(ROOT, rel), 'w', encoding='utf-8').write(s)


def rep(s, old, new, rel):
    n = s.count(old)
    assert n == 1, (rel, n, old[:120])
    return s.replace(old, new)


rel = 'index.html'
s = load(rel)
if '__GC_PBMANUAL__' in s:
    print('index.html already patched')
    sys.exit(0)
assert '__GC_PBEST__' in s, 'patch PBEST first'

# 1. a plan linked to an estimate made by hand goes into that estimate
s = rep(s, "    var id = 'est_pb_' + plan.id;\n",
        "    var id = s(plan._estId) || 'est_pb_' + plan.id;   /* patch PBMANUAL: the estimate a person linked this plan to */\n", rel)

# 2. patch PBEST's newest-copy read and estimate write, for patch PBMANUAL
s = rep(s, "PB.wake = wake; PB.ebReady = ebReady;",
        "PB.wake = wake; PB.ebReady = ebReady; PB._newestEst = newestEst; PB._writeEst = writeEst;   /* patch PBMANUAL */", rel)

# 3. the block, right after patch PBEST's
anchor = "try { console.log('[GC] 📐 PlanBuilder ↔ 🧮 Estimate Builder + 💲 Price changes (patch PBEST) — _gcPBEST'); } catch (e) {}\n})();\n</script>"
block = load(os.path.join('tools', 'patch_PBMANUAL.block.js')).rstrip('\n')
s = rep(s, anchor, anchor + '\n' + block, rel)

save(rel, s)
print(rel, 'patched')
