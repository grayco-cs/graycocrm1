#!/usr/bin/env python3
"""patch DAYCARD (owner: "I don't want notifications all on my pages"): the morning 📋 My day card sat on top of whatever was open until ✕
(on a phone it covered 🏖 Who's out and its Close button). It now opens by itself on Home / the Dashboard only, and goes away with the first
tap anywhere else; that tap still does what it was meant to do. 💎 → 📋 My day opens it any time, as before.
Changes index.html and tools/autoideas_block.js (word-for-word copy). Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
R = [("/* __GC_PATCH_MYDAYADM__ */ /* an Owner / Admin", """/* patch DAYCARD: only over Home, never over the page someone is working on; the first tap elsewhere puts it away */
function atHome(){ var v = ''; try { v = s(localStorage.getItem('grayco_view')); } catch (e) {} return !v || /^(dashboard|home|today)$/.test(v); }
D.addEventListener('click', function(ev){ var b = D.getElementById('gc-ai-day'), t = ev.target; if (b && t && !b.contains(t) && b.getAttribute('data-gcai-how') === 'auto') close(); }, true);
function homeOnly(){ var b = D.getElementById('gc-ai-day'); if (!b || b.getAttribute('data-gcai-how') !== 'auto') return; if (!atHome()) { close(); return; } setTimeout(homeOnly, 400); }   /* on this device only, and only while the card is up */
/* __GC_PATCH_MYDAYADM__ */ /* an Owner / Admin"""),
     ("      if (!d.count) { LAST.why = 'nothing on the list'; return { show: false, why: LAST.why }; }\n", "      if (!d.count) { LAST.why = 'nothing on the list'; return { show: false, why: LAST.why }; }\n      if (!atHome()) { LAST.why = 'on another page'; return { show: false, why: LAST.why }; }   /* patch DAYCARD: next time they come back to Home */\n"),
     ("paint(d, 'auto'); lsSet(", "paint(d, 'auto'); homeOnly(); lsSet(")]
n = 0
for p in [os.path.join(root, 'index.html'), os.path.join(here, 'autoideas_block.js')]:
    t = open(p, encoding='utf-8', newline='').read(); k = 0
    # an earlier run of this patch had the tap only
    x = "b.getAttribute('data-gcai-how') === 'auto') close(); }, true);\n"; y = [l for l in R[0][1].split('\n') if l.startswith('function homeOnly')][0] + '\n'
    if 'function homeOnly' not in t and t.count(x) == 1: t = t.replace(x, x + y); k += 1
    for a, b in R:
        if not p.endswith('index.html') and a not in t: a, b = [x.replace('/* __GC_PATCH_MYDAYADM__ */ /* an Owner / Admin', '/* the automatic look:') for x in (a, b)]   # an older copy
        if b in t: continue
        c = t.count(a)
        if c != 1:
            if not p.endswith('index.html'): print('  copy: %d of %s' % (c, a[:50])); continue
            sys.exit('DAYCARD: %d of: %s' % (c, a[:80]))
        t = t.replace(a, b); k += 1
    if k: open(p, 'w', encoding='utf-8', newline='').write(t); n += k; print('  %s: %d' % (os.path.basename(p), k))
print('DAYCARD patched (%d)' % n if n else 'DAYCARD already patched')
