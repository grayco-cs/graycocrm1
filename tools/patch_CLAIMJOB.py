#!/usr/bin/env python3
"""patch CLAIMJOB (12/25, found by the whole-path test): the job made from a claim lead stays a claim.
1. The rule (netlify/functions/_lib/insrule.js) and the automatic claims (tools/claimauto_block.js) go into their block of the page, word for word.
2. The page's own "is this job insurance" also reads the job's lead when the job only carries a "no" that nobody said.
Nothing is written to a job or a lead: it is read this way. Tests: tools/tests/test_CLAIMJOB.mjs, test_CLAIMWAYS.mjs, test_CLAIMJOB_fn.mjs. Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = os.path.join(root, 'index.html')
rd = lambda *a: open(os.path.join(root, *a), encoding='utf-8', newline='').read()
t = t0 = rd('index.html')
A0, A1 = '<script id="gc-patch-claimauto">\n', '</script>\n<script id="gc-patch-bb">\n'
i, j = t.find(A0), t.find(A1)
if t.count(A0) != 1 or t.count(A1) != 1 or j < i: print('CLAIMJOB: the block of patch CLAIMAUTO was not found'); sys.exit(1)
t = t[:i] + A0 + '/* __GC_PATCH_CLAIMAUTO__ netlify/functions/_lib/insrule.js, word for word: */\n' + rd('netlify', 'functions', '_lib', 'insrule.js') + '\n' + rd('tools', 'claimauto_block.js') + t[j:]
A = "  try{ var v0=window._gcInsRule?window._gcInsRule.verdict(job):null; if(v0!==null) return v0; }catch(e){}   /* patch CLAIMAUTO: the one rule (a claim number always counts) */\n"
B = "  try{ if(job.isInsurance===false && !job.insuranceTaggedBy && (job.leadId||job.fromLeadId) && window._gcInsAuto && window._gcInsRule.ofJob(job, window._gcInsAuto.leadOf(job.leadId||job.fromLeadId))) return true; }catch(e){}   /* patch CLAIMJOB: nobody said no, and its lead is a claim */\n"
if B not in t:
    if t.count(A) != 1: print('CLAIMJOB: anchor found %d times' % t.count(A)); sys.exit(1)
    t = t.replace(A, B + A)
if t == t0: print('CLAIMJOB already patched'); sys.exit(0)
open(p, 'w', encoding='utf-8', newline='').write(t); print('CLAIMJOB patched')
