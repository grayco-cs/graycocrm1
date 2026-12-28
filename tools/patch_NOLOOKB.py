#!/usr/bin/env python3
"""NOLOOKB: iPhones older than iOS 16.4 cannot read a regular expression with "look behind" and stop at the whole script. The "lead" word rule of the
job papers (LEADWORD) without it, same answers (tools/tests/test_NOLOOKB_fn.mjs). Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch NOLOOKB' in t: print(p + ' already patched'); sys.exit(0)
W = 'good|bad|new|hot|warm|cold|lsa|google|sales|qualified|real|fake|spam|web|website|referral|partner|facebook|angi|homeadvisor|thumbtack|this|that|the|a|no|our|your|his|her|their|my|next|old|dead|open|closed|lost|won'
NEXT = r'(?![ -]?(time|gen|source|in\b|s?\s+(to|from|for|is|was|came|said|says|called|wants|asked|needs|from)))'
A = r'if (/*LEADWORD*/ has(/(?<!\b(' + W + r')\s)\blead\b' + NEXT + '|lead[- ]based'
B = r'if (/*LEADWORD*/ leadWord(t) || has(/lead[- ]based'
F = 'function keyDocs(pj){\n  if (!pj) return [];\n  var la = pj.leadAsb || {};\n'
FN = ('/* patch NOLOOKB: the word "lead" that is not a sales lead ("new lead", "lead time"): what stands before it is looked at by hand, older iPhones cannot read a look-behind */\n'
      'var LEAD_W = /\\blead\\b' + NEXT + '/g, LEAD_B = /\\b(?:' + W + ')\\s$/;\n'
      'function leadWord(t){ var m; LEAD_W.lastIndex = 0; while ((m = LEAD_W.exec(t))) { if (!LEAD_B.test(t.slice(Math.max(0, m.index - 40), m.index))) return true; } return false; }\n')
for a in (A, F): assert t.count(a) == 1, (t.count(a), a[:80])
t = t.replace(A, B).replace(F, FN + F)
open(p, 'w', encoding='utf-8', newline='').write(t); print(p + ' patched')
