#!/usr/bin/env python3
"""patch SIGNUNDO: after ↩ Undo of a signed contract the job guide ("Contract signed") and "Finish job setup" said "signed proposal / estimate" again,
as soon as the signed file or the signed estimate was on that computer. Now only what was signed after the Undo counts there too, the same rule as
_gcPaperSigned. A second run prints "already patched"."""
import os
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = open(p, encoding='utf-8', newline='').read()
E = [
 ("  var E = estsOf(p.id).filter(estSigned);\n  if (E.length) return { signed: true, via: isProposal(E[0])",
  "  var UN = Math.max(Date.parse(s(p.contractSignUndoneAt)) || 0, Date.parse(s(p.contractSignUndone && p.contractSignUndone.at)) || 0);   /* patch SIGNUNDO: the signing was undone: only a later one counts */\n"
  "  var after = function(l){ return !UN || l.some(function(v){ return (Date.parse(s(v)) || 0) > UN; }); };\n"
  "  var E = estsOf(p.id).filter(estSigned).filter(function(e){ return after([e.signedAt, e.esignedAt, e.contractSignedAt, e.acceptedAt]); });\n  if (E.length) return { signed: true, via: isProposal(E[0])"),
 ("    if (/unsigned|draft|template/i.test(t)) continue;\n    if (/signed/i.test(t) && /proposal/i.test(t)) return",
  "    if (/unsigned|draft|template/i.test(t)) continue;\n    if (!after(s(d.signedAt) ? [d.signedAt] : [d.uploadedAt, d.createdAt, d.at, d.uploaded])) continue;   /* patch SIGNUNDO */\n    if (/signed/i.test(t) && /proposal/i.test(t)) return"),
]
n = 0
for a, b in E:
    if b in t: continue
    assert t.count(a) == 1, (t.count(a), a[:80]); t = t.replace(a, b); n += 1
if n: open(p, 'w', encoding='utf-8', newline='').write(t)
print('index.html: patched (%d)' % n if n else 'index.html: already patched')
