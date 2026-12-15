#!/usr/bin/env python3
"""patch STATUSKEEP — a status a person picks sticks (owner 2026-12-15: "This job keeps switching back to active that's not good").

  python3 tools/patch_STATUSKEEP.py [index.html]

Two automatic rules moved a job forward again right after a person moved it back:
  · AUTOSTAGE (plan): "progress above 0 % → Active" and "signed → Approved" ran on every pass, whatever the person picked.
  · CONTRACTAMT (the contract reader): a Bidding / Estimating job with a signed paper went to Approved / Active on every pass.
Now a person's status pick (the job's _fe.status stamp, newer than the CRM's last automatic move) wins until something NEW
happens after it: a signature dated after the pick, progress changed after the pick, or work scheduled after it (that one already
waited for the person). The contract amount is still filled from the signed paper; only the stage is left alone.
A second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read(); orig = src
def rep(old, new):
    global src
    if new in src: return
    assert src.count(old) == 1, (old[:70], src.count(old))
    src = src.replace(old, new)

# ── AUTOSTAGE plan ──
rep("""    else if (pct > 0) { to = 'active'; why = 'progress is ' + pct + ' %'; }""",
    """    else if (pct > 0 && !(manualAt(p) && !(Math.max(ts(p._pctUpdatedAt), ts(p._fe && p._fe.pct && p._fe.pct.at)) > manualAt(p)))) { to = 'active'; why = 'progress is ' + pct + ' %'; }   /* patch STATUSKEEP: a person's status — only progress changed after it */""")
rep("""  if (!to && r < 2 && sg) { to = 'approved'; why = sg.why; }""",
    """  if (!to && r < 2 && sg && !(manualAt(p) && !(ts(sg.at) > manualAt(p)))) { to = 'approved'; why = sg.why; }   /* patch STATUSKEEP: a person's status — only a signature after it */""")

# ── CONTRACTAMT ──
rep("""function isPipe(p){ return !!p && PIPE.test(stOf(p)); }
/* the accounting gate""",
    """function isPipe(p){ return !!p && PIPE.test(stOf(p)); }
/* patch STATUSKEEP: a person picked this stage (the status picker's stamp, newer than the CRM's last automatic move) and the signed
   paper is not newer than that pick → the stage stays (the contract amount is still filled) */
function handKept(p, at){
  var fe = p && p._fe && p._fe.status; if (!fe || typeof fe !== 'object' || !fe.at) return false;
  var by = s(fe.by); if (/^(auto|gate|hazgate|hazard)$/i.test(by) || /\\bauto|automatic|robot|system|\\bcrm\\b/i.test(by)) return false;
  if (fe.v != null && low(fe.v) !== stOf(p)) return false;
  var f = Date.parse(s(fe.at)) || 0, a = 0; if (!f) return false;
  arr(p.statusLog).forEach(function(x){ var t = x && /^(auto|gate)$/i.test(s(x.by)) ? Date.parse(s(x.at)) || 0 : 0; if (t > a) a = t; });
  return f >= a && !((Date.parse(s(at)) || 0) > f);
}
function pipeMove(p, at){ return isPipe(p) && !handKept(p, at); }
/* the accounting gate""")
rep("""    else if (Math.abs(cur - top.amount) >= 0.01 || isPipe(p) || !p.contractFrom || srcKey(p.contractFrom) !== srcKey(top)) o.act""",
    """    else if (Math.abs(cur - top.amount) >= 0.01 || pipeMove(p, top.at) || !p.contractFrom || srcKey(p.contractFrom) !== srcKey(top)) o.act""")
rep("""    o.act = isPipe(p) ? 'green' : 'none'; o.unsure = sig.filter(function(x){ return x.unsure; })[0];""",
    """    o.unsure = sig.filter(function(x){ return x.unsure; })[0]; o.act = pipeMove(p, o.unsure && o.unsure.at) ? 'green' : 'none';   /* patch STATUSKEEP */""")
rep("""  } else if (sig.length && isPipe(p) && !sig.some(function(x){ return x.unread; })) o.act = 'green';""",
    """  } else if (sig.length && pipeMove(p, sig.map(function(x){ return s(x.at); }).sort().pop()) && !sig.some(function(x){ return x.unread; })) o.act = 'green';   /* patch STATUSKEEP */""")
rep("""    var t = o.top, st = isPipe(p) ? (W._gcAutoStage""",
    """    var t = o.top, st = pipeMove(p, t.at) ? (W._gcAutoStage""")
if src == orig: print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src); print('patched')
