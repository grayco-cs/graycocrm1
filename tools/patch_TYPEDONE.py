#!/usr/bin/env python3
"""TYPEDONE (owner: "everything is very slow", "froze"). After a key press the page watchers (they draw the boxes on job and lead pages) waited
45 seconds, even when the form was already saved and closed. Now they wait only while the cursor is really in a box. The cloud sync keeps its
own rules, unchanged. Changes index.html. Safe to run twice."""
import sys
p = 'index.html'; t = open(p, encoding='utf-8').read(); M = '/* patch TYPEDONE */'
if M in t: print('TYPEDONE: already patched'); sys.exit(0)
i = t.index("===== MutationObserver governor: coalesce + pause"); a = "function busy(){ return (Date.now()-lastMove < 1500) || window.__GC_IS_ACTIVE__ === true || window.__GC_IS_TYPING__ === true; }"
j = t.index(a, i)
if j - i > 2500: sys.exit('TYPEDONE: anchor moved')
b = "function busy(){ if(Date.now()-lastMove < 1500) return true; if(window.__GC_IS_TYPING__ === true){ var a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable === true); } return window.__GC_IS_ACTIVE__ === true; }   " + M + "   /* saved and closed: draw right away */"
t = t[:j] + b + t[j+len(a):]
open(p, 'w', encoding='utf-8').write(t); print('TYPEDONE: patched')
