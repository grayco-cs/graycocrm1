#!/usr/bin/env python3
"""patch NODUPES — one duplicate guard for every record (owner 12/17: "We should never have jobs post twice, never duplicates. If there's
ever exactly duplicate data it should be merged, or flagged if there's still a question and it's coincidence").

  python3 tools/patch_NODUPES.py [index.html]

  index.html:
    · loads /dupes-core.js (the rules — shared with netlify/functions/_lib/dupes.js: lead intake, photo-project sync, GrayCo Photos,
      the nightly sweep) and /nodupes.js (the page half: the create-time guard, applying approved / automatic merges);
    · the list setters' bottom layer (window.__gcSafeSetter) hands every write to window.__gcNoDupes after the job guard;
    · an approved server change op dup_merge (srvApplyOne / srvApply) is applied by window._gcNoDupes.applyMerge;
    · ✅ Approvals: the dup_review card reads "🔗 Merge" / "✋ Not a duplicate"; the office may decide it (AP4K_OFFICE, the same list
      as netlify/functions/_lib/office-kinds.js).
A second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
ipath = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(ipath, encoding='utf-8').read()
MARK = '/* patch NODUPES */'
if MARK in src:
    print('already patched'); sys.exit(0)

def rep(old, new):
    global src
    assert src.count(old) == 1, 'anchor not found once: ' + old[:80]
    src = src.replace(old, new)

# 1 · the scripts (after the one-job-per-customer guard)
a = '<script src="dupjob.js"></script>   <!-- patch DUPJOB5: phone / e-mail / address check before a job is made, Data check → Merge -->\n'
rep(a, a + '<script src="dupes-core.js"></script>   <!-- patch NODUPES: one duplicate guard — the rules (shared with netlify/functions/_lib/dupes.js) -->\n'
         '<script src="nodupes.js"></script>   <!-- patch NODUPES: exact copies merged at create time, possible ones carded, approved merges applied -->\n')

# 2 · the list setters' bottom layer: every write → the job guard, then the duplicate guard
rep("    var G = name === '_setProjects' && typeof window.__gcJobGuard === 'function' ? window.__gcJobGuard : null;   /* patch CCMATCH: never a second copy of a job */\n"
    "    if(G){ if(typeof v === 'function'){ var fv = v; v = function(prev){ return G(fv(prev)); }; } else if(Array.isArray(v)) v = G(v); return w2.call(this, v); }\n"
    "    return w2.apply(this, arguments);\n",
    "    var G = name === '_setProjects' && typeof window.__gcJobGuard === 'function' ? window.__gcJobGuard : null;   /* patch CCMATCH: never a second copy of a job */\n"
    "    var N = typeof window.__gcNoDupes === 'function' ? window.__gcNoDupes : null;   " + MARK + " /* never a second copy of any record, after the job guard */\n"
    "    if(G){ if(typeof v === 'function'){ var fv = v; v = function(prev){ return G(fv(prev)); }; } else if(Array.isArray(v)) v = G(v); }\n"
    "    if(N){ if(typeof v === 'function'){ var nv = v; v = function(prev){ return N(name, nv(prev), prev); }; } else if(Array.isArray(v)) v = N(name, v, null); }\n"
    "    if(G || N) return w2.call(this, v);\n"
    "    return w2.apply(this, arguments);\n")

# 3 · an approved / automatic merge from the server (op dup_merge)
a = "  if (a.op === 'set_billing') { return W._gcBillMethods && W._gcBillMethods.applyApproved ? W._gcBillMethods.applyApproved(a) : null; }   /* patch BILLMETHODS-A1: a suggested billing setup a person approved */\n"
rep(a, a + "  if (a.op === 'dup_merge') return W._gcNoDupes ? W._gcNoDupes.applyMerge(a) : null;   " + MARK + " /* the older record kept, the other archived, links moved */\n")
a = "    if (a.op === 'create_payroll_run') probe ="
rep(a, "    if (a.op === 'dup_merge') probe = (W._gcNoDupes && W._gcNoDupes.has(a)) ? a : null;   " + MARK + "\n" + a)

# 4 · ✅ Approvals: the possible-duplicate card
a = "KIND.bid_review = 'Bid with no PDF — include it?';   /* patch BIDPDF2 */\n"
rep(a, a + "KIND.dup_review = 'Possible duplicate'; ICON.dup_review = '⧉';   " + MARK + "\n")
rep("(x.kind === 'bid_review' ? '✅ Include' : '✅ Approve')", "(x.kind === 'bid_review' ? '✅ Include' : x.kind === 'dup_review' ? '🔗 Merge' : '✅ Approve')")
rep("(x.kind === 'bid_review' ? '✖ Don\\'t include' : '✖ Don\\'t approve')", "(x.kind === 'bid_review' ? '✖ Don\\'t include' : x.kind === 'dup_review' ? '✋ Not a duplicate' : '✖ Don\\'t approve')")
a = "  if (x.kind === 'bid_review') who = 'Waits for '"
rep(a, "  if (x.kind === 'dup_review') { var dq = (x.meta && x.meta.dup) || {}; who = 'For the office or an admin' + (dq.aLine || dq.bLine ? '<div style=\"color:#334155;font-size:13px;margin-top:4px;line-height:1.4;overflow-wrap:anywhere\">1. ' + esc(dq.aLine) + '<br>2. ' + esc(dq.bLine) + '</div>' : ''); }   " + MARK + "\n" + a)
rep("((x.kind === 'portal_publish' || last) && window._gcCQ && window._gcCQ.quiet() ? '⏰ Approve now",
    "(x.kind === 'dup_review' ? 'Merge keeps the older one, archives the other (never deleted)' : (x.kind === 'portal_publish' || last) && window._gcCQ && window._gcCQ.quiet() ? '⏰ Approve now")
rep("(j.item && j.item.kind === 'bid_review' ? '✖ Not included — archived (kept)' : '✖ Not approved — it will not be sent.')",
    "(j.item && j.item.kind === 'bid_review' ? '✖ Not included — archived (kept)' : j.item && j.item.kind === 'dup_review' ? '✓ Not a duplicate — remembered, never asked again' : '✖ Not approved — it will not be sent.')")
rep('"pay_draft","clockout_review"];', '"pay_draft","clockout_review","dup_review"];')

open(ipath, 'w', encoding='utf-8').write(src)
print('patched')
