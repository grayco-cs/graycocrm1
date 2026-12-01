#!/usr/bin/env python3
"""patch PBEST (owner 11/29): PlanBuilder and the Estimate Builder work hand in hand; price changes need approval.

"The CRM Estimate Builder and PlanBuilder should work hand in hand. If I enter plans into PlanBuilder to create an
estimate, it automatically creates the estimate in the Estimate Builder with the same line items; all the prices need
to work together."  "Price changes need approval" (online prices, receipts; admins first, the office and estimators
after 48 hours; estimators can always see the list and the history).

index.html
  · SYNC_KEYS: gc_pb_plans (PlanBuilder plans tied to a CRM job), gc_price_changes (💲 proposals, batches, decisions).
  · doSave(): an estimate made from a plan keeps fromPlan / pbPlanName / pbWritten / pbDeleted / pbArchived / pbTotals
    when a person saves it (the carried-forward fields).
  · Saved estimates: "📐 Open plan" on an estimate made from a plan.
  · 📐 PlanBuilder tab: opens PlanBuilder on the job that is open (/planbuilder/?job=<id>).
  · tools/patch_PBEST.block.js appended: window._gcPBEST — the bridge PlanBuilder talks to (prices, plans, the estimate
    made from a plan), the 💲 Price changes list (Rate Book button, ⚙ Admin section, #pricechanges), receipts, To-Dos.
Usage: python3 tools/patch_PBEST.py [repo root]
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
if '__GC_PBEST__' in s:
    print('index.html already patched')
    sys.exit(0)

# 1. the two new company-wide lists sync like the others
s = rep(s, 'var SYNC_KEYS = ["gc_job_source",',
        'var SYNC_KEYS = ["gc_pb_plans", "gc_price_changes", /* patch PBEST */ "gc_job_source",', rel)

# 2. a person's Save keeps the plan link and its bookkeeping
s = rep(s, "['pid','estBuilderId','pdf','pdfDocId',",
        "['fromPlan','pbPlanName','pbWritten','pbDeleted','pbArchived','pbTotals','pbSyncedAt','leadId',/* patch PBEST */'pid','estBuilderId','pdf','pdfDocId',", rel)

# 3. 📐 Open plan on a saved estimate made from a plan (the click is taken by patch PBEST's handler)
s = rep(s, "        ${(e.versions&&e.versions.length)?",
        "        ${e.fromPlan?`<button class=\"btn sm\" style=\"background:#0e7490;color:#fff\" data-pb-openplan-id=\"${e.fromPlan}\" data-pb-pid=\"${e.pid||e.leadId||''}\" title=\"Open the PlanBuilder plan this estimate is made from\">📐 Open plan</button>`:''}\n"
        "        ${(e.versions&&e.versions.length)?", rel)

# 4. the 📐 PlanBuilder tab opens on the job that is open
s = rep(s, "  var url = '/planbuilder/';   /* PlanBuilder takes no job in its address yet: it opens on its own 📁 Projects */",
        "  var url = '/planbuilder/' + (pid ? '?job=' + encodeURIComponent(pid) : '');   /* patch PBEST: the open job's plan (or a new plan tied to it); none → PlanBuilder's own 📁 Projects */", rel)

# 5. the bridge, the estimate made from a plan, 💲 Price changes
anchor = "try { console.log('[GC] 💎 Shortcuts (patch DIAMOND) — _gcDiamond.state()'); } catch (e) {}\n})();\n</script>"
block = open(os.path.join(ROOT, 'tools', 'patch_PBEST.block.js'), encoding='utf-8').read().rstrip('\n')
s = rep(s, anchor, anchor + '\n' + block, rel)

save(rel, s)
print(rel, 'patched')
