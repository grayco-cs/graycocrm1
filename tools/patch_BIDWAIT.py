#!/usr/bin/env python3
"""patch BIDWAIT: a sub's bid picked right after the CRM opened (the estimates still on their way) made a SECOND estimate on the job,
because the job's own estimate was not in the page yet. Add / Award now wait until the lists have come in (at most 25 s; offline: at once).
Idempotent: a second run says "already patched"."""
import os, sys
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
s = open(P, encoding='utf-8', newline='').read()
if '/* patch BIDWAIT' in s: print('already patched'); sys.exit(0)
def rep(a, b):
    global s
    if s.count(a) != 1: sys.exit('BIDWAIT: anchor found %d times: %s' % (s.count(a), a[:80]))
    s = s.replace(a, b)
rep("""function withProject(then, cancel){
  var r = resolve(jobOf(UI.jobId));
""", """/* patch BIDWAIT: the estimates are in this page (a pull got through and they show) — before that a job's own estimate looks missing and a second one was made */
var EST_IN = 0;
function estsIn(){ if (EST_IN || (typeof navigator !== 'undefined' && navigator.onLine === false)) return true; var t = +W.__gcPulledOkAt || 0; if (t && (crmEsts().length || Date.now() - t > 4000)) EST_IN = 1; return !!EST_IN; }
function estsWait(){
  if (estsIn()) return Promise.resolve(true);
  toast('⏳ Loading the estimates…'); var t0 = Date.now(), seen = 0;
  return new Promise(function(done){ (function go(){ if (!seen && W.__gcPulledOkAt) seen = Date.now(); if (estsIn() || (seen && Date.now() - seen > 4000)) { EST_IN = 1; return done(true); } if (Date.now() - t0 > 25000) return done(false); setTimeout(go, 300); })(); });
}
function withProject(then, cancel){
  if (!estsIn()) return estsWait().then(function(){ return withProject2(then, cancel); });
  return withProject2(then, cancel);
}
function withProject2(then, cancel){
  var r = resolve(jobOf(UI.jobId));
""")
rep("""  return fn('bid-hub?subbids=' + encodeURIComponent(jobId)).then(function(r){
    var b = arr(r && r.bids).filter(function(x){ return keyOf(x) === key; })[0]; if (!b) return false;
    UI.jobId = s(jobId);""", """  return fn('bid-hub?subbids=' + encodeURIComponent(jobId)).then(function(r){ return estsWait().then(function(){ return r; }); }).then(function(r){   /* patch BIDWAIT */
    var b = arr(r && r.bids).filter(function(x){ return keyOf(x) === key; })[0]; if (!b) return false;
    UI.jobId = s(jobId);""")
open(P, 'w', encoding='utf-8', newline='').write(s)
print('patched')
