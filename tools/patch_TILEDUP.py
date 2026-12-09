#!/usr/bin/env python3
"""TILEDUP: job money tiles repeated hundreds of times ("Expected margin / Not set").
ACCTFIX2 (re-checks every 2s) and OWNRULES (re-checks on every paint) each wrapped
window._gcJobMoneyTiles and only checked their OWN marker on the top function. Each
wrapper hid the other's marker, so they kept re-wrapping each other forever and every
layer added its tile again. Fix: every wrapper carries the inner markers up, and each
tile is added only once per list."""
import sys
P = 'index.html'
s = open(P, encoding='utf-8').read()
MARK = '/* patch TILEDUP */'
if MARK in s:
    print('already patched'); sys.exit(0)
COPY = "for (var _k in f) { if (_k.slice(0, 2) === '__') w[_k] = f[_k]; } "
R = [
  ("  w.__acctfix2 = true; W._gcJobMoneyTiles = w;",
   "  " + COPY + "w.__acctfix2 = true; W._gcJobMoneyTiles = w; " + MARK),
  ("  w.__or = true; W._gcJobMoneyTiles = w;",
   "  " + COPY + "w.__or = true; W._gcJobMoneyTiles = w; /* TILEDUP */"),
  ("  if (f.__acctfix2) w.__acctfix2 = true;   /* ACCTFIX2's wrapper is already inside: it must not wrap twice */",
   "  " + COPY + "  /* TILEDUP: every inner wrapper's marker stays visible, so nobody wraps twice */"),
  ("if (p && p.total && Array.isArray(t)) { var i",
   "if (p && p.total && Array.isArray(t) && !t.some(function(x){ return x && x.l === '⏳ Waiting for approval'; })) { var i"),
  ("if (canSee && j && j.id && Array.isArray(t)) { JOB.pid = s(j.id);",
   "if (canSee && j && j.id && Array.isArray(t) && !t.some(function(x){ return x && x.l === 'Expected margin'; })) { JOB.pid = s(j.id);"),
  ("var x = stageTile(j); if (x && Array.isArray(t)) t.push(x);",
   "var x = stageTile(j); if (x && Array.isArray(t) && !t.some(function(y){ return y && y.l === x.l; })) t.push(x);"),
]
for a, b in R:
    n = s.count(a)
    assert n == 1, (n, a[:70])
    s = s.replace(a, b)
open(P, 'w', encoding='utf-8').write(s)
print('patched')
