#!/usr/bin/env python3
# patch PAPERWORDS (code check 12/26, fault 18), the page part: a paper's name with "Planters", "Specialty" or "Sub floor" in it was taken for a
# plan, a spec or a sub's paper and stayed in the list of people who see no customer money. Whole words now; and in the phone's Documents a
# priced word wins unless the paper clearly is a sub's, a lien waiver or the contract drawings. The server's rule: _lib/nomoney.js docPriced.
# Also puts the change into tools/pmpostall.js, the word-for-word copy of the block.
import sys, os
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
A = "|lien waiver|plan|spec|permit|photo|scope of work|drawing|w-?9|coi\\b|insurance cert/i;\n"
B = "|lien waiver|\\bplans?\\b|\\bspecs?\\b|\\bpermits?\\b|\\bphotos?\\b|scope of work|\\bdrawings?\\b|w-?9|coi\\b|insurance cert/i;   /* patch PAPERWORDS: whole words */\n" + \
    "var DOC_SUBS = /\\bsub(?:'s)?[\\s-]*(?:bid|contract|quote|estimate|proposal|invoice|agreement|receipt|payment|pay app|change order)|subcontract(?!or)|\\blien waiver|\\bcontract (?:drawing|plan|spec)s?\\b/i;\n"
C = "docPriced: function(t){ t = s(t); return DOC_PRICED.test(t) && !DOC_OK.test(unname(t)); }"
D = "docPriced: function(t){ t = unname(s(t).replace(/[_\\s]+/g, ' ')).replace(/contractors?/gi, ' '); return DOC_PRICED.test(t) && !DOC_SUBS.test(t); }"
def one(p):
    s = open(p, encoding='utf-8').read()
    if 'patch PAPERWORDS' in s: return False
    for a, b in ((A, B), (C, D)):
        assert s.count(a) == 1, (p, s.count(a), a[:80])
        s = s.replace(a, b)
    open(p, 'w', encoding='utf-8').write(s); return True
r = one(P); T = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pmpostall.js')
if os.path.exists(T): one(T)
print('PAPERWORDS: patched' if r else 'PAPERWORDS: already patched')
