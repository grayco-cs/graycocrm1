#!/usr/bin/env python3
"""patch SUBBLOCK (owner 12/10, an invite row "<sub e-mail> · … [Copy Link] ✕": "remove him from everything forever").
⛔ Block this sub (forever) on the CRM: the sub's page (the company record), each row of the Subs list (blocked rows hidden by default,
"⛔ Show blocked (n)" above the list), an in-page confirm panel (exact e-mail, "Also block everyone @domain" ticked unless public mail,
optional reason). Owners / Executives / the office block, Owners unblock — by role, from the server (netlify/functions/bid-hub.js op
subblock / subunblock → _lib/subblock.js, which enforces it everywhere). The block is tools/subblock_block.html.

  python3 tools/patch_SUBBLOCK.py [index.html]

Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '<script id="gc-patch-subblock">'
if MARK in src:
    print('already patched')
    sys.exit(0)
BLOCK = open(os.path.join(HERE, 'subblock_block.html'), encoding='utf-8').read().rstrip('\n') + '\n'
assert BLOCK.startswith(MARK)


def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, (n, old[:140])
    src = src.replace(old, new)


# 1. the block (next to the other sub blocks, before the portal sync)
rep('<script id="gc-patch-portalsubs">', BLOCK + '<script id="gc-patch-portalsubs">')
# 2. the sub's page (company record): ⛔ Block this sub (forever) / the blocked panel + ✅ Unblock
rep('window._gcSubMerge?e.jsx("div",{"data-gcsm-host":String(w.id||""),dangerouslySetInnerHTML:{__html:window._gcSubMerge.detailHtml(w)}}):null/* patch SUBMERGE: merged from · undo · one papers list */',
    'window._gcSubMerge?e.jsx("div",{"data-gcsm-host":String(w.id||""),dangerouslySetInnerHTML:{__html:window._gcSubMerge.detailHtml(w)}}):null/* patch SUBMERGE: merged from · undo · one papers list */'
    ',window._gcSubBlock?e.jsx("div",{"data-gcsb-host":String(w.id||""),dangerouslySetInnerHTML:{__html:window._gcSubBlock.detailHtml(w)}}):null/* patch SUBBLOCK */')
# 3. the Subs list: "⛔ Show blocked (n)" above it
rep('window._gcSubMerge?e.jsx("div",{"data-gcsm-host":"cards",dangerouslySetInnerHTML:{__html:window._gcSubMerge.cardsHtml()}}):null/* patch SUBMERGE */',
    'window._gcSubBlock?e.jsx("div",{"data-gcsb-cards":"1",dangerouslySetInnerHTML:{__html:window._gcSubBlock.cardsHtml()}}):null/* patch SUBBLOCK */,'
    'window._gcSubMerge?e.jsx("div",{"data-gcsm-host":"cards",dangerouslySetInnerHTML:{__html:window._gcSubMerge.cardsHtml()}}):null/* patch SUBMERGE */')
# 4. each row: the ⛔ Blocked chip (the row is hidden unless "Show blocked") and a ⛔ Block button next to Edit
rep('window._gcPortalSub&&(w.portal||w.source==="portal")?e.jsx("div",{dangerouslySetInnerHTML:{__html:window._gcPortalSub.chips(w)}}):null/* patch PORTALSUBS */]})',
    'window._gcPortalSub&&(w.portal||w.source==="portal")?e.jsx("div",{dangerouslySetInnerHTML:{__html:window._gcPortalSub.chips(w)}}):null/* patch PORTALSUBS */'
    ',window._gcSubBlock?e.jsx("div",{"data-gcsb-row":String(w.id||""),dangerouslySetInnerHTML:{__html:window._gcSubBlock.rowChip(w)}}):null/* patch SUBBLOCK */]})')
rep('e.jsx("td",{style:{padding:"5px 8px"},children:e.jsx("button",{style:{...ot,padding:"6px 14px",fontSize:13,fontWeight:600},onClick:()=>_(w.id),children:"Edit"})})',
    'e.jsx("td",{style:{padding:"5px 8px",whiteSpace:"nowrap"},children:[e.jsx("button",{style:{...ot,padding:"6px 14px",fontSize:13,fontWeight:600},onClick:()=>_(w.id),children:"Edit"},"ed"),'
    'window._gcSubBlock?e.jsx("span",{"data-gcsb-rowbtn":String(w.id||""),dangerouslySetInnerHTML:{__html:window._gcSubBlock.rowBtn(w)}},"sb"):null/* patch SUBBLOCK */]})')

open(path, 'w', encoding='utf-8').write(src)
print('patched SUBBLOCK')
