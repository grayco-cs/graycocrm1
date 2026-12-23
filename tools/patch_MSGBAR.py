#!/usr/bin/env python3
"""MSGBAR: the phone's Messages page covered the bottom bar (its Send button sat under it) and the grey "not set up" choices were hard to read.
The page now ends above the bottom bar (the bar is covered only while the keyboard is up). index.html + tools/msgone_block.js. Safe to run twice."""
import sys
R = [(".mo .mo-card{max-width:none;height:var(--mo-h,100dvh);border-radius:0;", ".mo .mo-card{box-sizing:border-box;max-width:none;height:100%;border-radius:0;"),
 ("background:#f3f4f6;color:#6b7280;border-style:dashed", "background:#f3f4f6;color:#4b5563;border-style:dashed"),
 ("ov.style.setProperty('--mo-h', Math.round(W.visualViewport.height) + 'px'); };", "var h = Math.round(W.visualViewport.height), bar = D.getElementById('gc-fh-tabs'), br = bar && W.innerWidth <= 760 && getComputedStyle(bar).display !== 'none' ? bar.getBoundingClientRect() : null, up = W.innerHeight - h > 120, low = br && br.height && !up ? Math.round(W.innerHeight - br.top) : Math.max(0, W.innerHeight - h);   /* patch MSGBAR: ends above the bottom bar, or above the keyboard */ ov.style.bottom = low + 'px'; };")]
for p in ('index.html', 'tools/msgone_block.js'):
    t = open(p, encoding='utf-8').read()
    if 'patch MSGBAR' in t: print(p, 'already patched'); continue
    for a, b in R:
        if t.count(a) != 1: sys.exit('MSGBAR: %d of %s in %s' % (t.count(a), a[:40], p))
        t = t.replace(a, b)
    open(p, 'w', encoding='utf-8').write(t); print(p, 'patched')
