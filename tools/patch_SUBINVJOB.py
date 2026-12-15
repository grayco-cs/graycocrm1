#!/usr/bin/env python3
"""patch SUBINVJOB — a sub can send an invoice for a job they are not listed on; approving it puts them on the job (owner 2026-12-15).

  python3 tools/patch_SUBINVJOB.py [index.html]

1. fileEvents: a portal invoice marked notOnJob is filed with no job, the street address the sub typed (the job matcher reads it and
   shows "❓ Pick the job"; Approve waits until a person picks it — no guessing).
2. Approvals card: a line "➕ … not on this job yet — approving adds them to it in the portal".
3. <script id="gc-patch-subinvjob"> (source tools/subinvjob_block.js): after ✅ Approve, the sub is added to the job (W._gcSubJobs.addToJob).
A second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read(); orig = src
block = open(os.path.join(HERE, 'subinvjob_block.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in block.lower()
TAG = '<script id="gc-patch-subinvjob">\n' + block + '\n</script><!-- /SUBINVJOB -->\n'
def rep(old, new):
    global src
    if new in src: return
    assert src.count(old) == 1, (old[:60], src.count(old))
    src = src.replace(old, new)
A = "          docs = docs.concat(fileDocs(ev, d.files, 'Sub Invoices'));\n"
rep(A, A.rstrip('\n') + "\n          if (d.notOnJob === true) { var sij = invs[invs.length - 1]; sij.notOnJob = true; sij.address = s(d.jobAddr); sij.jobNameTyped = s(d.jobName); sij.desc = '📍 Job the sub typed: ' + s(d.jobAddr) + (d.jobName ? ' (' + s(d.jobName) + ')' : '') + ' — not on a job in the portal yet' + (d.note ? ' — ' + s(d.note) : ''); }   /* patch SUBINVJOB */\n")
B = "      return [j, a.kickedBackToPm ? '↩ sent back by ' + s(a.deniedBy) : ''].filter(Boolean).join(' · '); })(),"
rep(B, "      return [j, a.kickedBackToPm ? '↩ sent back by ' + s(a.deniedBy) : '', (function(){ try { return W._gcSubInvJob ? W._gcSubInvJob.note(a) : ''; } catch (e) { return ''; } })()].filter(Boolean).join(' · '); })(),   /* patch SUBINVJOB */")
if 'id="gc-patch-subinvjob"' in src:
    a = src.index('<script id="gc-patch-subinvjob">'); b = src.index('</script><!-- /SUBINVJOB -->\n', a) + len('</script><!-- /SUBINVJOB -->\n')
    src = src[:a] + TAG + src[b:]
else:
    i = src.rstrip().rfind('</script>') + len('</script>')
    src = src[:i] + '\n' + TAG.rstrip('\n') + src[i:]
if src == orig: print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src); print('patched')
