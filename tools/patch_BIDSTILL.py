#!/usr/bin/env python3
"""patch BIDSTILL (after BIDWAIT): on a slow computer the lists were read from the cloud but not in the page yet, 4 seconds went by, "no estimates" was believed and
a picked bid made a SECOND estimate on the job (BIDSITE_E2E F2, 12/28). An empty page is believed only when this computer's own copy is empty too; when the
estimates do not come in at all, nothing is written and the page says so. Idempotent."""
import os, sys
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
if os.path.isdir(P): P = os.path.join(P, 'index.html')
s = open(P, encoding='utf-8', newline='').read()
if 'patch BIDSTILL' in s: print('already patched'); sys.exit(0)
def rep(a, b):
    global s
    if s.count(a) != 1: sys.exit('BIDSTILL: anchor found %d times: %s' % (s.count(a), a[:80]))
    s = s.replace(a, b)
rep("if (t && (crmEsts().length || Date.now() - t > 4000)) EST_IN = 1; return !!EST_IN; }\n",
    "if (t && (crmEsts().length || (Date.now() - t > 4000 && !W.idbGet))) EST_IN = 1; return !!EST_IN; }\n"
    "/* patch BIDSTILL: an empty page is believed only when this computer's own copy is empty too (a slow computer has it, and has not shown it yet) */\n"
    "function noneHere(){ return Promise.resolve().then(function(){ return W.idbGet ? W.idbGet('estimates') : null; }).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return !arr(v).length; }, function(){ return false; }); }\n"
    "function notYet(){ UI.pick = null; UI.busy = false; toast('The estimates are still loading. Nothing was added to an estimate. Press it again in a minute.', true); try { draw(); } catch (e) {} return false; }\n")
rep("if (estsIn() || (seen && Date.now() - seen > 4000)) { EST_IN = 1; return done(true); } if (Date.now() - t0 > 25000) return done(false); setTimeout(go, 300); })(); });",
    "if (estsIn()) return done(true); if (Date.now() - t0 > 25000) return done(false); if (seen && Date.now() - seen > 4000 || W.__gcPulledOkAt && Date.now() - W.__gcPulledOkAt > 4000) return noneHere().then(function(no){ if (no) { EST_IN = 1; return done(true); } setTimeout(go, 300); }); setTimeout(go, 300); })(); });")
rep("if (!estsIn()) return estsWait().then(function(){ return withProject2(then, cancel); });",
    "if (!estsIn()) return estsWait().then(function(yes){ return yes ? withProject2(then, cancel) : notYet(); });")
rep("return estsWait().then(function(){ return r; }); }).then(function(r){   /* patch BIDWAIT */\n",
    "return estsWait().then(function(yes){ return yes ? r : (notYet(), null); }); }).then(function(r){   /* patch BIDWAIT */\n")
open(P, 'w', encoding='utf-8', newline='').write(s); print('patched')
