#!/usr/bin/env python3
"""patch ESTSYNC (12/11): one estimate price on the job page and on Projects.
  An estimating job made from an estimate (ESTPIPE) showed its live estimate's total on the job page ("Bid / Estimate #…",
  _gcJobBid → totalCharge) but the old total on the Projects list ("Est. $X · preliminary — not counted"): the list read the
  job's stored estValue / estimateFrom.amount first, stamped from an earlier version of the estimate and never refreshed.
  1. The Projects list's "Est. $X" (PROJCLEAN's cell) and the estimate it opens (pcEstFor) use the job page's lookup,
     _gcJobBid (through _gcEstSync.bid), first; the stored estValue only when no estimate is found. AUTOSTAGE's price()
     reads in the same order.
  2. A person's save of a linked estimate with a new total refreshes estValue / estimateFrom.amount on a job with no signed
     contract (stamped by the person saving through _gcxPatchJob, logged in contractLog — ↩ Undo like CONTRACTAMT's). A job
     with a signed contract amount is never touched.

  python3 tools/patch_ESTSYNC.py [index.html]

Every anchor must occur exactly once; a change already in the file is left as it is. A re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = 'patch ESTSYNC'
before = src


def rep(old, new):
    """each change once: already there → left as it is; else the anchor must occur exactly once"""
    global src
    if new in src:
        return
    n = src.count(old)
    assert n == 1, (n, old[:140])
    src = src.replace(old, new)


# ═══ 1. the module, right after ESTPIPE ═══
BLOCK = open(os.path.join(HERE, 'estsync_block.js'), encoding='utf-8').read()
if '<script id="gc-patch-estsync">' not in src:
    ANCH = '<script id="gc-patch-clientfix">'
    assert src.count(ANCH) == 1, ('clientfix anchor', src.count(ANCH))
    src = src.replace(ANCH, BLOCK.rstrip('\n') + '\n' + ANCH)

# ═══ 2. PROJCLEAN: the Projects list's "Est. $X" — the job page's estimate first, the stored estValue only without one ═══
rep("    var est = isDead(p) && !(num(p.estValue) > 0) && !(curContract(p) > 0) ? 0 : (num(p.estValue) || (o.est && o.est.amount) || curContract(p) || 0);",
    "    var __esb = W._gcEstSync ? W._gcEstSync.bid(p) : null;   /* patch ESTSYNC: the job page's lookup (_gcJobBid) — the live estimate's total, not a stale stored estValue */\n"
    "    var est = isDead(p) && !(num(p.estValue) > 0) && !(curContract(p) > 0) ? 0 : ((__esb && num(__esb.amount)) || num(p.estValue) || (o.est && o.est.amount) || curContract(p) || 0);")
# the estimate the amount opens: the one the job page shows, before the stored estimateFrom's
rep("  var ids = [p.estId, f.estId, ef.estId, p.estSigned && p.estSigned.estId, p.estPick, p.estimateId];",
    "  var __esb = W._gcEstSync ? W._gcEstSync.bid(p) : null;   /* patch ESTSYNC: the job page's estimate before the stored estimateFrom */\n"
    "  var ids = [p.estId, f.estId, p.estSigned && p.estSigned.estId, __esb && __esb.id, ef.estId, p.estPick, p.estimateId];")

# ═══ 3. AUTOSTAGE price(): the same order ═══
rep("  var a = num(p.estValue) || (b && num(b.amount)) || (pl && pl.est && num(pl.est.amount)) || c || 0;",
    "  var a = (b && num(b.amount)) || num(p.estValue) || (pl && pl.est && num(pl.est.amount)) || c || 0;   /* patch ESTSYNC: the live estimate first, like the job page */")

assert src.count(MARK) >= 5, ('ESTSYNC marker', src.count(MARK))
assert src.count('<script id="gc-patch-estsync">') == 1
if src == before:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched', path)
