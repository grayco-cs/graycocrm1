#!/usr/bin/env python3
"""patch ESTSTAMP (PMJAN, MULTIPM idle uploads): an estimate is applied to a job only when the job's applied-estimate stamp
(job.estimateFrom: the same estimate id AND the same amount) differs. When it already matches, nothing is written, so two open
browsers (an admin and the office) no longer re-stamp the same job with their own time / name and push the whole projects row
back and forth while nobody touches anything.

Two copies of a job that carry the same estimate + amount with different stamps (two CRMs applied it at the same moment) settle on
one of them in every merge (tools/pmjan_block.js, ESTKEEP), so they are not traded back and forth either.

Three places applied an estimate to a job:
  · CONTRACTAMT act 'estimate'   (tools/contractamt_tail.js is the same block and changes with it)
  · ESTSYNC plan()               (tools/estsync_block.js)
  · ESTPIPE linkPatch()          (tools/estpipe_tail.js)

Idempotent: a second run prints "already patched".   python3 tools/patch_ESTSTAMP.py [index.html]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')

CAMT = [("if (est && est.isNew && Math.abs(num(p.estValue) - est.amount) >= 0.01 && !(p._fe && p._fe.estValue && !p.estimateFrom)) { o.act = 'estimate'; o.est = est; }",
         "if (est && est.isNew && Math.abs(num(p.estValue) - est.amount) >= 0.01 && !(p._fe && p._fe.estValue && !p.estimateFrom) && !stampSame(p.estimateFrom, est)) { o.act = 'estimate'; o.est = est; }   /* patch ESTSTAMP: the job's stamp already names this estimate + amount → not again */"),
        ("function estimateOf(p, docs, reads){\n",
         "/* patch ESTSTAMP: the job's applied-estimate stamp names this estimate (its id, or the paper's id) with this amount */\n"
         "function stampSame(ef, est){ ef = ef || {}; var k = s(est && (est.estId || est.docId)); return !!k && s(ef.estId || ef.docId) === k && Math.abs(num(ef.amount) - num(est.amount)) < 0.01; }\n"
         "function estimateOf(p, docs, reads){\n")]
ESYNC = [("  if (Math.abs(num(p.estValue) - t) < 0.01 && Math.abs(num((p.estimateFrom || {}).amount) - t) < 0.01) return skip('same');\n",
          "  if (Math.abs(num(p.estValue) - t) < 0.01 && Math.abs(num((p.estimateFrom || {}).amount) - t) < 0.01) return skip('same');\n"
          "  if (s(e.id) && s((p.estimateFrom || {}).estId) === s(e.id) && Math.abs(num((p.estimateFrom || {}).amount) - t) < 0.01) return skip('stamp same');   /* patch ESTSTAMP */\n")]
EPIPE = [("if (g.total > 0 && !typed && Math.abs(num(p.estValue) - g.total) >= 0.01 && (ef.via === 'estpipe' || !efAt || g.at >= efAt || s(ef.estId) === s(g.priced && g.priced.id))) { patch.estValue = g.total; patch.estimateFrom = estFrom(g); ch = true; }",
          "if (g.total > 0 && !typed && Math.abs(num(p.estValue) - g.total) >= 0.01 && (ef.via === 'estpipe' || !efAt || g.at >= efAt || s(ef.estId) === s(g.priced && g.priced.id)) && !(g.priced && s(ef.estId) === s(g.priced.id) && Math.abs(num(ef.amount) - g.total) < 0.01)) { patch.estValue = g.total; patch.estimateFrom = estFrom(g); ch = true; }   /* patch ESTSTAMP: the stamp already matches → not again */")]

def apply(fp, edits):
    t = open(fp, encoding='utf-8').read(); o = t
    for old, new in edits:
        if new in t: continue
        n = t.count(old)
        if n != 1: raise SystemExit('ESTSTAMP: anchor found %d times in %s: %r' % (n, os.path.basename(fp), old[:90]))
        t = t.replace(old, new)
    if t != o: open(fp, 'w', encoding='utf-8').write(t); return True
    return False

ch = apply(path, CAMT + ESYNC + EPIPE)
for f, e in (('contractamt_tail.js', CAMT), ('estsync_block.js', ESYNC), ('estpipe_tail.js', EPIPE)):
    ch = apply(os.path.join(HERE, f), e) or ch
print('ESTSTAMP: patched' if ch else 'ESTSTAMP: already patched')
