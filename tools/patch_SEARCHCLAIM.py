#!/usr/bin/env python3
"""patch_SEARCHCLAIM.py [index.html] — __GC_PATCH_SEARCHCLAIM__ — a claim number finds its job.
An adjuster calls and says the claim number: the search bar on the computer found nothing (the phone did, when the number was on the job itself; on neither when
it stands only on the claim). Both boxes now also look at the job's claim: its number and carrier. The claims are only read when what is typed has a number in
it and the job's own words did not match. No amounts, no cloud call, no timer. Test: tools/tests/test_SEARCHWORDS_fn.mjs. Second run: "already patched"."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_SEARCHCLAIM__' in src:
    print('already patched'); sys.exit(0)

def rep(t, old, new):
    assert t.count(old) == 1, (old[:90], t.count(old))
    return t.replace(old, new)

src = rep(src, 'function noMoney(){ try{ return !!(window._gcSeesMoney&&', '''/* __GC_PATCH_SEARCHCLAIM__ — the claim number of a job, from the job or from its claim (read only for a text with a number in it) */
var _clW={at:0,of:{}};
window._gcHitClaim=function(p,q){
  try{ if(!p||!/\\d{3}/.test(String(q||""))) return false;
    if(Date.now()-_clW.at>3000){ _clW={at:Date.now(),of:{}}; ((window._gcClaims&&window._gcClaims.list&&window._gcClaims.list())||[]).forEach(function(c){ if(c&&c.projectId) _clW.of[c.projectId]=(_clW.of[c.projectId]||"")+" "+[c.claimNumber,c.carrier].filter(Boolean).join(" "); }); }
    return window._gcHit(["claim",p.claimNumber,p.claimNo,p.carrier,_clW.of[p.id]].filter(Boolean).join(" "),q); }catch(e){ return false; }
};
function noMoney(){ try{ return !!(window._gcSeesMoney&&''')
a = src.index('  // 1. PROJECTS - search name, client, address, PO, PM, scope'); k = '    if(window._gcHit(txt,q)){\n'; i = src.index(k, a); assert i - a < 900
src = src[:i] + '    if(window._gcHit(txt,q)||window._gcHitClaim(p,q)){\n' + src[i + len(k):]
src = rep(src, "p.clientEmail,p.claimNumber].join(' '),q) /* patch SEARCHWORDS */;", "p.clientEmail,p.claimNumber].join(' '),q)||p&&p.name&&window._gcHitClaim(p,q) /* patch SEARCHWORDS */;")
open(path, 'w', encoding='utf-8').write(src)
print('patched')
