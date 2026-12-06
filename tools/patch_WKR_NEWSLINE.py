#!/usr/bin/env python3
"""Idempotent patch WKR-NEWSLINE: the 📰 News line of a customer profile cannot throw.

Seen (weekly sweep, CUSTPROFILE): GrayCo Field → 👤 Customer profile → page error
"Cannot read properties of undefined (reading 'home@example.com')". _gcNews.status() resolved with j.status when the answer was
ok but carried no status map (undefined), and newsLine read m[e] from it. Now status() gives {} in that case and newsLine reads
m && m[e] (an empty answer shows "not available", as a failed one does).
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* WKR-NEWSLINE */'
if MARK in src:
    print('already patched'); sys.exit(0)
EDITS = [
 ("newsCache[e] = { at: Date.now(), v: j.status[e] }; }); } return j.ok ? j.status : Promise.reject(new Error(j.error || 'not available')); });",
  "newsCache[e] = { at: Date.now(), v: j.status[e] }; }); } return j.ok ? (j.status || {}) : Promise.reject(new Error(j.error || 'not available')); });   " + MARK),
 ("  window._gcNews.status([e]).then(function(m){ draw(m[e]); }, function(){ if(!c) draw(null); });",
  "  window._gcNews.status([e]).then(function(m){ draw(m && m[e]); }, function(){ if(!c) draw(null); });   /* WKR-NEWSLINE: an answer without a status map */"),
]
for old, new in EDITS:
    assert src.count(old) == 1, ('anchor count != 1', old[:80], src.count(old))
    src = src.replace(old, new)
open(path, 'w', encoding='utf-8').write(src)
print('patched')
