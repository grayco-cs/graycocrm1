#!/usr/bin/env python3
"""patch BLANKWARN2 (r267 integration): a toast that is added EMPTY and filled a moment later is shown again.

patch BLANKWARN hides a floating toast / notice whose text is only an icon, checked the moment it is added to the page.
A toast that is added empty and gets its words + buttons right after (PAYTERMS2's "🧾 Draw … → customer portal in 2 min
↩ Undo" note) was hidden for good: nothing looked at it again. Now a hidden one is watched, and it shows the moment it
carries words or a button (and hides again if it goes back to only an icon).

index.html and tools/patch_BLANKWARN.py (so a fresh BLANKWARN run carries the same code).
Usage: python3 tools/patch_BLANKWARN2.py   (idempotent; run after patch_BLANKWARN.py)
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OLD = ("function check(el){ if (blank(el)) el.setAttribute('data-gc-blank', '1'); "
       "else if (el && el.nodeType === 1 && el.hasAttribute('data-gc-blank')) el.removeAttribute('data-gc-blank'); }")
NEW = ("function check(el){ if (blank(el)) { el.setAttribute('data-gc-blank', '1'); watch(el); } "
       "else if (el && el.nodeType === 1 && el.hasAttribute('data-gc-blank')) el.removeAttribute('data-gc-blank'); }\n"
       "/* patch BLANKWARN2: a toast added empty and filled right after (words, ↩ Undo) shows again — a hidden one is watched */\n"
       "function watch(el){ try { if (el.__gcBwMo) return; el.__gcBwMo = new MutationObserver(function(){ check(el); }); "
       "el.__gcBwMo.observe(el, { childList: true, subtree: true, characterData: true }); } catch (e) {} }")
MARK = 'patch BLANKWARN2:'
n = 0
for rel in ('index.html', 'tools/patch_BLANKWARN.py'):
    p = os.path.join(ROOT, rel)
    s = open(p, encoding='utf-8').read()
    if MARK in s:
        print(rel + ': already patched (BLANKWARN2)')
        continue
    c = s.count(OLD)
    if c != 1:
        sys.exit(rel + ': anchor found %d times (expected 1); run patch_BLANKWARN.py first' % c)
    open(p, 'w', encoding='utf-8').write(s.replace(OLD, NEW, 1))
    print(rel + ': patched (BLANKWARN2)')
    n += 1
