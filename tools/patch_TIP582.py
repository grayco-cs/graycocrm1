#!/usr/bin/env python3
"""TIP582 (owner 12/23: "We answer 24/7 is the 582 number not 585"): the freeze tip and the freeze e-mail in index.html's copy of
netlify/functions/_lib/mkt-content.js name the 24/7 line. Safe to run twice."""
import sys
R = [("Water in the house? Call GrayCo 24/7.'", "Water in the house? We answer 24/7: (901) 582-8255'"), ("If water gets in, call us right away — GrayCo", "If water gets in, call us right away, day or night, at (901) 582-8255 — GrayCo"),
 ("cta: { label: 'Save our number', url: 'tel:+19015850944' }", "cta: { label: 'Save our number', url: 'tel:+19015828255' }")]
t = open('index.html', encoding='utf-8').read(); n = 0
for a, b in R:
    if b in t: continue
    if t.count(a) != 1: sys.exit('TIP582: %d of %s' % (t.count(a), a[:50]))
    t = t.replace(a, b); n += 1
if n: open('index.html', 'w', encoding='utf-8').write(t)
print('index.html patched' if n else 'index.html already patched')
