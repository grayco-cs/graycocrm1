#!/usr/bin/env python3
"""patch ESTGROUP (owner 12/2): one entry per job for its PlanBuilder and manual estimates, and ⭐ the one that is used.

"if plan builder and manual estimate is made make one entry for the job but be able to click both estimates to then
choose what we use in portal send off etc"

index.html
  · patch EST3's 📐 Estimates list groups a job's estimates with the same key (window._gcESTGROUP.key: the job, the lead,
    else client + street) and shows the job's entry (📐 / ✍️ versions, ⭐ Use this one, ⚖ Compare) under the group header.
  · the job's 📝 Estimates tab gets a mount for the job's one entry.
  · the job header's 📄 Generate Proposal uses the job's chosen estimate (it used the first estimate of the job).
  · patch SYNC-A keeps a person's pick on the job (estPick) like the other fields people edit (_fe).
  · tools/patch_ESTGROUP.block.js appended after patch PBMANUAL's block: window._gcESTGROUP.
Usage: python3 tools/patch_ESTGROUP.py [repo root]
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
if '__GC_ESTGROUP__' in s:
    print('index.html already patched')
    sys.exit(0)
assert '__GC_PBMANUAL__' in s, 'patch PBMANUAL first'

# 1. patch EST3's list: the same group key, and the job's entry under the group header
s = rep(s, "    var k = groupKey(x.e), g = groups[k];\n",
        "    var k = W._gcESTGROUP && W._gcESTGROUP.key ? W._gcESTGROUP.key(x.e, groupKey) : groupKey(x.e), g = groups[k];   /* patch ESTGROUP: one entry per job */\n", rel)
s = rep(s, "      (open ? '<div class=\"gv\">' + g.items.map(rowHtml).join('') + '</div>' : '') + '</div>';\n",
        "      (W._gcESTGROUP && W._gcESTGROUP.strip ? W._gcESTGROUP.strip(g.items.map(function(x){ return x.e; })) : '') +   /* patch ESTGROUP: 📐 / ✍️ versions, ⭐ the one used, ⚖ compare */\n"
        "      (open ? '<div class=\"gv\">' + g.items.map(rowHtml).join('') + '</div>' : '') + '</div>';\n", rel)

s = rep(s, "    if (g.items.length === 1) return rowHtml(g.items[0]);\n",
        "    if (g.items.length === 1) return rowHtml(g.items[0]) + (W._gcESTGROUP && W._gcESTGROUP.strip ? W._gcESTGROUP.strip([g.items[0].e]) : '');   /* patch ESTGROUP: the job's other versions are hidden by the filter */\n", rel)

# 2. the job's 📝 Estimates tab: the job's one entry on top
s = rep(s, 'H==="projestimates"&&e.jsxs("div",{children:[',
        'H==="projestimates"&&e.jsxs("div",{children:[e.jsx("div",{className:"gc-eg-mount","data-pid":j.id,ref:function(_el){if(_el&&window._gcESTGROUP)window._gcESTGROUP.mount(_el,j.id);}})/* patch ESTGROUP */,', rel)

# 3. 📄 Generate Proposal on the job: the chosen estimate, not the first one
s = rep(s, '_=te||H[0]', '_=te||(window._gcESTGROUP&&window._gcESTGROUP.pickFrom?window._gcESTGROUP.pickFrom(H,g):null)/* patch ESTGROUP */||H[0]', rel)

# 4. patch SYNC-A: a person's pick on the job is a person's edit of a job field
s = rep(s, "'moreClientEmails'];", "'moreClientEmails',\n          /* patch ESTGROUP: ⭐ the job's chosen estimate */\n          'estPick'];", rel)

# 5. the block, right after patch PBMANUAL's
anchor = "try { console.log('[GC] 📋 Estimate Builder ↔ 📐 PlanBuilder: one builder, the same calculators (patch PBMANUAL) — _gcPBMANUAL'); } catch (e) {}\n})();\n</script>"
block = load(os.path.join('tools', 'patch_ESTGROUP.block.js')).rstrip('\n')
s = rep(s, anchor, anchor + '\n' + block, rel)

save(rel, s)
print(rel, 'patched')
