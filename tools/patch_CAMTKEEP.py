#!/usr/bin/env python3
"""patch CAMTKEEP (owner 12/15: H138's contract changed to $750,000 and the job went Active by itself — "I never pushed this active
and it was never this number"). The contract reader (patch CONTRACTAMT) now never REPLACES a contract amount that is already on a job
unless the reader set that same amount itself: a different signed total is offered ("use it?", the 'ask' path) instead of filled.
  · isTyped: a typed time equal to the source time counts as typed (FILEDL saved both in the same millisecond, so a confirmed amount
    looked automatic);
  · a contract a person confirmed from a file (contractFrom.via 'filedl-confirm') is a person's amount.
Idempotent; applies to index.html and its source tools/contractamt_tail.js."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [
 ("  if (p.contractTypedAt && Date.parse(p.contractTypedAt) > Date.parse(s(p.contractFrom && p.contractFrom.at) || 0)) return true;\n",
  "  if (p.contractTypedAt && Date.parse(p.contractTypedAt) >= Date.parse(s(p.contractFrom && p.contractFrom.at) || 0)) return true;   /* CAMTKEEP: the same millisecond is still typed */\n"
  "  if (p.contractFrom && s(p.contractFrom.via) === 'filedl-confirm' && r2(p.contractFrom.amount) === c) return true;   /* CAMTKEEP: a person confirmed it from a file */\n"),
 ("    else if (Math.abs(cur - top.amount) >= 0.01 || isPipe(p) || !p.contractFrom || srcKey(p.contractFrom) !== srcKey(top)) o.act = 'fill';\n",
  "    else if (Math.abs(cur - top.amount) >= 0.01 || isPipe(p) || !p.contractFrom || srcKey(p.contractFrom) !== srcKey(top)) o.act = (cur > 0 && Math.abs(cur - top.amount) >= 0.01 && !(p.contractFrom && s(p.contractFrom.via) === 'contractamt' && r2(p.contractFrom.amount) === cur)) ? 'ask' : 'fill';   /* CAMTKEEP: never replace an amount already on the job by itself — offer it */\n"),
]
done = 0
for rel in ('index.html', 'tools/contractamt_tail.js'):
    p = os.path.join(ROOT, rel); src = open(p, encoding='utf-8').read(); out = src
    for a, b in PAIRS:
        if b in out: continue
        assert out.count(a) == 1, 'CAMTKEEP anchor %r in %s: %d' % (a[:60], rel, out.count(a))
        out = out.replace(a, b, 1)
    if out != src: open(p, 'w', encoding='utf-8').write(out); done += 1
print('patched %d file(s)' % done if done else 'already patched')
