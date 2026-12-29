#!/usr/bin/env python3
"""patch SEARCHHIDE (12/28): the big search box finds the pages that MENUTIDY took out of the left menu, too ("receipt" → Quick Add).
It listed only the pages whose button stands in the menu; the small "Search tabs" box already had the hidden ones. Only a page this person
may open. Changes index.html and the word-for-word copy tools/featsearch_block.js. A second run says "already patched".
Usage: python3 tools/patch_SEARCHHIDE.py [folder or index.html]"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(path): path = os.path.join(path, 'index.html')
R = [("/* 4. the 💎 menu: the items this person's own menu lists (read", """/* __GC_PATCH_SEARCHHIDE__: the pages kept out of the menu (patch MENUTIDY) that this person may open */
var HID = { quickadd: ['⚡', 'Quick Add'], payments: ['💳', 'Payments'], forms: ['📄', 'Forms & Docs'], mastercrm: ['🏗', 'Large Job CRMs'], scopes: ['📋', 'Scopes'], sitebook: ['📒', 'Site Book'] };
function hiddenEntries(){ var T = W._gcTidy; if (!T || typeof T.off !== 'function') return []; return Object.keys(HID).filter(function(id){ return T.off(id) && (typeof W._gcViewAllowed !== 'function' || !!W._gcViewAllowed(id)); }).map(function(id){ return { kind: 'page', id: id, t: HID[id][1], ic: HID[id][0], d: '', where: 'Page' }; }); }
/* 4. the 💎 menu: the items this person's own menu lists (read"""),
 ("[hubEntries, cardEntries, tabEntries, diamondEntries]", "[hubEntries, cardEntries, tabEntries, hiddenEntries, diamondEntries]"),
 ("    if (x.kind === 'tab') {\n", "    if (x.kind === 'page') { if (typeof W._setView === 'function') W._setView(x.id); return; }   /* SEARCHHIDE */\n    if (x.kind === 'tab') {\n")]
done = 0
for f in (path, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'featsearch_block.js')):
    src = open(f, encoding='utf-8').read()
    if '__GC_PATCH_SEARCHHIDE__' in src: continue
    for a, b in R:
        assert src.count(a) == 1, (f, a, src.count(a)); src = src.replace(a, b)
    open(f, 'w', encoding='utf-8').write(src); done += 1
print('patched' if done else 'already patched')
