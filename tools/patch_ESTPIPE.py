#!/usr/bin/env python3
"""patch ESTPIPE (owner 12/8: "Shouldn't the jobs we are estimating commercially that have an actual estimate show up in Pipeline?"):
a priced estimate (any status, a Draft too) with a job name or client makes / keeps ONE Pipeline job ('estimating'), linked both
ways, Est. $ only (never the contract); several versions of one job → one job; a lost / archived job is never revived; a one-time
backfill on an Owner / office / estimator computer (12 months, logged, ↩ Undo archives); "📤 Bid sent" / "🤝 Negotiating" on Projects.

  python3 tools/patch_ESTPIPE.py [index.html]

  · tools/estpipe_tail.js → <script id="gc-patch-estpipe"> right after the ESTGROUP script.
  · window._gcEstimateToBidding (the builders' "📁 Create Project (Bidding)", the estimate PDF on save): the new rule decides
    (no contract written, no second Lead, the CRM's own "a person made a job" path); the button forces it for an unpriced estimate.
  · the old Estimate Builder's save: no "Create a job in the CRM?" confirm — the rule decides.
  · the Projects table: the stage pill next to the status (📤 Bid sent / 🤝 Negotiating / Estimating, ↩ Undo on a job it made).
  · SYNC-A: bidStage and estPipe are kept per field like a person's edit (another browser's older copy cannot undo them).
Every anchor must occur exactly once; a change already in the file is left as it is. A re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '<script id="gc-patch-estpipe">'
tail = open(os.path.join(HERE, 'estpipe_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in tail.lower(), 'no </script> inside the patch'
before = src


def rep(old, new):
    """each change once: already there → left as it is; else the anchor must occur exactly once"""
    global src
    if new in src:
        return
    n = src.count(old)
    assert n == 1, (n, old[:120])
    src = src.replace(old, new)


# ── the script, after the ESTGROUP script ──
assert src.count(MARK) <= 1, 'ESTPIPE script twice'
if MARK not in src:
    open_tag = '<script id="gc-patch-estgroup">\n'
    assert src.count(open_tag) == 1, ('ESTGROUP script', src.count(open_tag))
    a = src.index(open_tag); b = src.index('\n</script>', a) + len('\n</script>')
    src = src[:b] + '\n' + MARK + '\n' + tail + '\n</script>' + src[b:]

# ── _gcEstimateToBidding: the rule decides (no contract, no second lead, the safe job path) ──
rep("  window._gcEstimateToBidding = function(est){\n    try{\n",
    "  window._gcEstimateToBidding = function(est){\n    try{\n"
    "      if(window._gcEstPipe && typeof window._gcEstPipe.forEstimate==='function'){ return window._gcEstPipe.forEstimate(est, arguments[1]); }   /* patch ESTPIPE: one Pipeline job per estimate group, Est. $ only */\n")
# the builder's "📁 Create Project (Bidding)" button: a person asked — an unpriced estimate is made into a job too
rep('if(window._gcEstimateToBidding){_p=window._gcEstimateToBidding(_gsrc);}',
    'if(window._gcEstimateToBidding){_p=window._gcEstimateToBidding(_gsrc,{force:true})/* patch ESTPIPE */;}')
# the old Estimate Builder's save: no confirm — the rule decides
q = "window.confirm('Create a job in the CRM for \"'+_nmForPrompt+'\"?"
assert src.count(q) <= 1
if q in src and '(window._gcEstPipe?window._gcEstPipe.wants(_gSave):' not in src:
    i = src.index(q); j = src.index("')", i) + 2
    src = src[:i] + '(window._gcEstPipe?window._gcEstPipe.wants(_gSave):' + src[i:j] + ')/* patch ESTPIPE: no confirm */' + src[j:]
assert '(window._gcEstPipe?window._gcEstPipe.wants(_gSave):' in src, 'old builder confirm'
# ── the Projects table: the stage pill next to the status ──
rep('},Mt)})}),e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:4,marginLeft:6},onClick:function(ev){ev.stopPropagation()},children:[e.jsx("input",{type:"number",min:0,max:100,step:5,key:"dp"',
    '},Mt)})}),(window._gcEstPipe?window._gcEstPipe.chip(jt,e):null)/* patch ESTPIPE */,e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:4,marginLeft:6},onClick:function(ev){ev.stopPropagation()},children:[e.jsx("input",{type:"number",min:0,max:100,step:5,key:"dp"')
# ── SYNC-A: bidStage / estPipe kept per field ──
rep("var LSK = 'gc_field_edits';\n",
    "var LSK = 'gc_field_edits';\n"
    "PF.push('bidStage', 'estPipe'); PFS.bidStage = PFS.estPipe = 1;   /* patch ESTPIPE: 🤝 Negotiating and the estimate → Pipeline link, per field */\n")

if src == before:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched', path)
