#!/usr/bin/env python3
"""patch HEALTH_PAIDBEAT (health sweep 12/19) — the old "paid in full" heartbeat never completes a job, even on a slow phone.

Owner 12/14 (PMCLOSEOUT) + 12/17 (CLOSEOUT2): no automation sets a job to Completed — the job's PM (or an admin / the office) closes
it out, and the PM's commission starts at that tap. pmcloseout.js replaces window._gcAutoCompletePaidJobs with a version that only
marks the job paid in full. But the heartbeat that calls it starts long before pmcloseout.js is in (it is near the end of the page):
on a slow phone or a busy computer the OLD function ran first and saved paid jobs as Completed ("Marked complete by paid in full"),
in the cloud too. Now the heartbeat waits until the PM-closeout version is in place (it carries __pmco); the 💎 Payroll Check
"Put all of this right now" button is a person's click and is unchanged.

Idempotent: prints "patched" or "already patched".   python3 tools/patch_HEALTH_PAIDBEAT.py [index.html]
Test: tools/tests/test_HEALTH_PAIDBEAT.mjs
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch HEALTH_PAIDBEAT */'
if MARK in src:
    print('already patched'); sys.exit(0)
OLD = """window.__GC_BEAT('paid in full', function(){
  try{
    if(window.__GC_IS_TYPING__) return;
    if(Date.now()-lastAuto < 120000) return;
    lastAuto=Date.now();
    window._gcAutoCompletePaidJobs();
    window._gcSyncStateRates();"""
NEW = """window.__GC_BEAT('paid in full', function(){
  try{
    if(window.__GC_IS_TYPING__) return;
    if(Date.now()-lastAuto < 120000) return;
    lastAuto=Date.now();
    """ + MARK + """ /* only the PM-closeout version (pmcloseout.js: marks paid in full, never completes) — the old one completed paid jobs on a slow phone */
    if(window._gcAutoCompletePaidJobs && window._gcAutoCompletePaidJobs.__pmco) window._gcAutoCompletePaidJobs();
    window._gcSyncStateRates();"""
assert src.count(OLD) == 1, ('anchor count != 1', src.count(OLD))
src = src.replace(OLD, NEW, 1)
open(path, 'w', encoding='utf-8').write(src)
print('patched')
