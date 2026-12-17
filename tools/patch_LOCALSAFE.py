#!/usr/bin/env python3
"""patch LOCALSAFE — owner 12/17: "If data isn't saving to cloud it should always save locally and I get an alert if it isn't saving to
cloud. When I fix it, it'll save automatically because it's in their local data … use everyone's local data as backup … like a blockchain."
(r265: the page's build was older than version.txt; STALEGATE held every device's job-list uploads for ~6 hours and nobody was told.)
  · index.html loads /localsafe-core.js (the rules — the server and the tests use the same file) and /localsafe.js (the outbox, the
    retries on events, the 📴 chip, the admins' alert, the team-backup digest / restore answers, ⚙ Admin settings → 🧩 Restore from team
    devices), right after the 🌐 Portal health script.
  · STALEGATE (script gc-patch-regfix-stalegate): a held upload calls _gcLocalSafe.held(key, value) (kept per record in the outbox), and
    this copy becoming current calls _gcLocalSafe.current() (the retry). Before localsafe.js is in, the calls wait in window.__gcLSQ.
  · the sync (SAVES / SAVEKEEP): a failed upload calls _gcLocalSafe.failed(key, why, status); a list the database took calls
    _gcLocalSafe.ok(key) (the outbox checks it is carried, and retries the rest — "any later successful save").
  Server: netlify/functions/localsafe.js + localsafe-scheduled.js (nightly cross-check), _lib/route.js kind "sync_problem" (edited by hand).
Idempotent: marker __GC_PATCH_LOCALSAFE_HOOKS__ / id="gc-patch-localsafe"; a second run prints "already patched".
Usage: python3 tools/patch_LOCALSAFE.py [index.html]"""
import os, sys, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
out_dir = os.path.dirname(os.path.abspath(path))
if out_dir != ROOT:
    for f in ('localsafe-core.js', 'localsafe.js'):
        shutil.copyfile(os.path.join(ROOT, f), os.path.join(out_dir, f))

src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_LOCALSAFE_HOOKS__'
if MARK in src:
    print('already patched: LOCALSAFE')
    sys.exit(0)

HOOK = ("function lsHook(m, a){ try { var L = W._gcLocalSafe; if (L && typeof L[m] === 'function') L[m].apply(L, a); "
        "else { var Q = W.__gcLSQ = W.__gcLSQ || []; if (Q.length < 100) Q.push([m, a, Date.now()]); } } catch (e) {} }   "
        "/* " + MARK + " patch LOCALSAFE: a held upload is kept per record in the device's outbox and sent once this copy is current */")
SYNC = lambda call: ("try{ var _ls = window._gcLocalSafe; if(_ls && typeof _ls." + call[0] + " === 'function') _ls." + call[0] + "(" + call[1] + "); "
                     "else { var _lq = window.__gcLSQ = window.__gcLSQ || []; if(_lq.length < 100) _lq.push(['" + call[0] + "', [" + call[1] + "], Date.now()]); } }catch(_lse){}   /* patch LOCALSAFE */")

EDITS = [
    # STALEGATE
    ("function person(){ return Date.now() - lastPerson < 15000; }",
     "function person(){ return Date.now() - lastPerson < 15000; }\n" + HOOK),
    ("q2.forEach(function(w){ ST.held++; ",
     "q2.forEach(function(w){ ST.held++; lsHook('held', [s(w.args[0]), w.args[1]]); "),
    ("if (!off && ST.state === 'stale' && JOBS.test(key)) { ST.held++; ",
     "if (!off && ST.state === 'stale' && JOBS.test(key)) { ST.held++; lsHook('held', [key, args[1]]); "),
    ("  ST.held++; ST.heldKeys[key] = Date.now();\n  var ph",
     "  ST.held++; ST.heldKeys[key] = Date.now(); lsHook('held', [key, args[1]]);\n  var ph"),
    ("hit.forEach(function(k){ ST.heldKeys[k] = Date.now(); });",
     "hit.forEach(function(k){ ST.heldKeys[k] = Date.now(); lsHook('held', [k]); });"),
    ("  if (v === 'current' && waiting.length) {",
     "  if (v === 'current' && was !== 'current') lsHook('current', []);   /* patch LOCALSAFE: current now — the outbox goes */\n  if (v === 'current' && waiting.length) {"),
    # the sync's marks
    ("  if(n) _gcsvArm(_skWait(n));\n}",
     "  if(n) _gcsvArm(_skWait(n));\n  " + SYNC(('failed', 'k, why, st')) + "\n}"),
    ("function _gcsvOk(k){",
     "function _gcsvOk(k){ " + SYNC(('ok', 'k'))),
    # the scripts
    ('<script src="portalhealth-ui.js" id="gc-patch-portalwatch" defer></script>',
     '<script src="portalhealth-ui.js" id="gc-patch-portalwatch" defer></script>\n'
     '<script src="localsafe-core.js" id="gc-patch-localsafe-core" defer></script><script src="localsafe.js" id="gc-patch-localsafe" defer></script>'
     '   <!-- LOCALSAFE (owner 12/17): never lose an edit — the device outbox, retries on events, the admins\' alert, 🧩 Restore from team devices -->'),
]
for a, b in EDITS:
    n = src.count(a)
    assert n == 1, 'anchor found %d times: %r' % (n, a[:80])
    src = src.replace(a, b)
open(path, 'w', encoding='utf-8').write(src)
print('patched LOCALSAFE: index.html (%d edits)' % len(EDITS))
