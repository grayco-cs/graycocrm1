#!/usr/bin/env python3
"""patch TRADELIC (owner 12/10): Electrical, HVAC and "Plumbing — new construction" need the sub's state contractor license on file
(the license file + its number; an expired one counts as missing). "Plumbing — general (service & repair)" needs none (an old plain
"Plumbing" reads as the general one — /trades-core.js, which this page already loads, holds the split and the rule).
On the CRM page (tools/tradelic_block.html — read only, nothing e-mailed or texted):
  · the Subs list rows and a sub's page: "⚠ License needed: Electrical";
  · ✉️ Invite subs (bid job): the chip on each row + the server's "not invited — no license on file" / "invited anyway" words after a send;
  · ✕ Deny sign-up → the License reason says when the sign-up's trades need one and none was uploaded.

  python3 tools/patch_TRADELIC.py [index.html]

Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '<script id="gc-patch-tradelic">'
if MARK in src:
    print('already patched')
    sys.exit(0)
BLOCK = open(os.path.join(HERE, 'tradelic_block.html'), encoding='utf-8').read().rstrip('\n') + '\n'
assert BLOCK.startswith(MARK)


def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, (n, old[:140])
    src = src.replace(old, new)


# 1. the block (next to the other sub blocks)
rep('<script id="gc-patch-subblock">', BLOCK + '<script id="gc-patch-subblock">')
# 2. a sub's page
rep('window._gcSubBlock?e.jsx("div",{"data-gcsb-host":String(w.id||""),dangerouslySetInnerHTML:{__html:window._gcSubBlock.detailHtml(w)}}):null/* patch SUBBLOCK */',
    'window._gcSubBlock?e.jsx("div",{"data-gcsb-host":String(w.id||""),dangerouslySetInnerHTML:{__html:window._gcSubBlock.detailHtml(w)}}):null/* patch SUBBLOCK */'
    ',window._gcTradeLic?e.jsx("div",{"data-gctl-host":String(w.id||""),dangerouslySetInnerHTML:{__html:window._gcTradeLic.detailHtml(w)}}):null/* patch TRADELIC */')
# 3. each Subs list row
rep('window._gcSubBlock?e.jsx("div",{"data-gcsb-row":String(w.id||""),dangerouslySetInnerHTML:{__html:window._gcSubBlock.rowChip(w)}}):null/* patch SUBBLOCK */]})',
    'window._gcSubBlock?e.jsx("div",{"data-gcsb-row":String(w.id||""),dangerouslySetInnerHTML:{__html:window._gcSubBlock.rowChip(w)}}):null/* patch SUBBLOCK */'
    ',window._gcTradeLic?e.jsx("div",{"data-gctl-row":String(w.id||""),dangerouslySetInnerHTML:{__html:window._gcTradeLic.rowChip(w)}}):null/* patch TRADELIC */]})')
# 4. ✉️ Invite subs: the chip on each row (the server's licNeeded)
rep("+ (x.invited ? '<span class=\"pill priv\">Invited</span>' : '') + (W._gcInvHold",
    "+ (x.licNeeded && x.licNeeded.length ? '<span class=\"pill\" data-gctl-inv=\"' + esc(x.email) + '\" style=\"background:#FEF3C7;color:#92400E;border:1px solid #FCD34D\" title=\"No license on file — Invite all skips them for these trades; ticking them invites them anyway\">⚠ License needed: ' + esc(s(x.licNeededText)) + '</span>' : '')   /* patch TRADELIC */\n"
    "        + (x.invited ? '<span class=\"pill priv\">Invited</span>' : '') + (W._gcInvHold")
# 5. ✉️ Invite subs: what the server says after a send (skipped / invited anyway)
rep("    if (r.invited) { INV.pick = {}; INV.paste = ''; }",
    "    if (r.licSkippedMsg || r.licWarnMsg) m += ' · ' + [r.licSkippedMsg, r.licWarnMsg].filter(Boolean).join(' ');   /* patch TRADELIC */\n"
    "    if (r.invited) { INV.pick = {}; INV.paste = ''; }")
# 6. ✕ Deny sign-up: the License reason
rep("'>' + esc(r[1]) + '</label>'; }).join('') + '</div>';",
    "'>' + esc(r[1]) + (r[0] === 'license' && W._gcTradeLic ? W._gcTradeLic.denyHint(b) : '') /* patch TRADELIC */ + '</label>'; }).join('') + '</div>';")

open(path, 'w', encoding='utf-8').write(src)
print('patched TRADELIC')
