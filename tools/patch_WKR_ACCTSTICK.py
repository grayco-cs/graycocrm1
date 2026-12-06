#!/usr/bin/env python3
"""Idempotent patch WKR-ACCTSTICK: a computer that comes back with a stale decisions ledger cannot push its old decision over a
newer one from another computer.

Seen (weekly sweep, ACCTSTICK step 5): the office cleared a check #; the admin's computer opened with its own cache, whose ledger
still had the admin's older check # 1002. Before its first read of the shared ledger (gc_kv gc_decisions) had answered, the sync
uploaded invs and the upload guard (hookWire) put the stale 1002 back into the record, stamped newer than the cloud's copy: the
cloud had the cleared value and lost it. The screen and disk were put right once the ledger arrived; the cloud was only repaired
when another computer happened to push again.

Now an upload of a protected list waits (up to 60 s, the read tried again meanwhile) for this page's first successful read of the shared ledger, then is
guarded with the merged ledger. If the ledger cannot be read (offline) the upload goes as before after the wait.
Patches index.html; the same change is made in tools/acctstick_tail.js (the block's source).
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
MARK = '/* WKR-ACCTSTICK ledger-first */'
EDITS = [
 ("var pushing = false, pushT = 0, pulling = false;",
  "var pushing = false, pushT = 0, pulling = false;\n" + MARK + "\n"
  "/* an upload of a protected list waits for this page's first read of the shared ledger: a computer back with a stale ledger\n"
  "   must not put its older decision over a newer one another computer made (up to 60 s while it is tried again; then as before) */\n"
  "var LEDGER_OK = false, LEDGER_GAVEUP = false, ledgerWait = null;\n"
  "function ledgerReady(){\n"
  "  if (LEDGER_OK || LEDGER_GAVEUP) return Promise.resolve();\n"
  "  if (ledgerWait) return ledgerWait;\n"
  "  var t0 = Date.now();\n"
  "  ledgerWait = new Promise(function(res){ (function again(){\n"
  "    if (LEDGER_OK) { ledgerWait = null; return res(); }\n"
  "    if (Date.now() - t0 > 60000) { LEDGER_GAVEUP = true; ledgerWait = null; return res(); }\n"
  "    if (!pulling) pull(true).catch(function(){});\n"
  "    later(again, 400);\n"
  "  })(); });\n"
  "  return ledgerWait;\n"
  "}"),
 ("    if (c.v && isObj(c.v.d) && mergeInto(DL, c.v.d)) { later(applyAll, 0); }\n",
  "    if (c.v && isObj(c.v.d) && mergeInto(DL, c.v.d)) { later(applyAll, 0); }\n"
  "    LEDGER_OK = true;   /* WKR-ACCTSTICK: this page has the shared ledger */\n"),
 ("    if (c.v && isObj(c.v.d) && mergeInto(DL, c.v.d)) { saveLocal(); await applyAll(); return true; }\n    return false;\n",
  "    if (c.v && isObj(c.v.d) && mergeInto(DL, c.v.d)) { LEDGER_OK = true; saveLocal(); await applyAll(); return true; }\n"
  "    LEDGER_OK = true;   /* WKR-ACCTSTICK: this page has the shared ledger */\n    return false;\n"),
 ("      if ((m === 'POST' || m === 'PATCH') && /\\/rest\\/v1\\/gc_kv/.test(url) && init && typeof init.body === 'string' && init.body.length < 15000000 && KRX.test(init.body)) {\n",
  "      if ((m === 'POST' || m === 'PATCH') && /\\/rest\\/v1\\/gc_kv/.test(url) && init && typeof init.body === 'string' && init.body.length < 15000000 && KRX.test(init.body)) {\n"
  "        if (!LEDGER_OK && !LEDGER_GAVEUP && signedIn()) { var self = this; return ledgerReady().then(function(){ return w.call(self, input, init); }); }   /* WKR-ACCTSTICK */\n"),
 ("return Object.assign({ fields: n, dirty: DIRTY }, STATS); },",
  "return Object.assign({ fields: n, dirty: DIRTY, ledger: LEDGER_OK ? 'read' : LEDGER_GAVEUP ? 'not read (gave up waiting)' : 'not read yet' }, STATS); },"),
 ("later(function(){ if (signedIn()) pull(true).then(function(){ if (DIRTY) push(); }); }, 1500);",
  "/* WKR-ACCTSTICK: the first read of the shared ledger is not skipped when the sign-in was not back yet at 1.5 s (it waited for the\n"
  "   30 s timer, and this computer's older decisions were put on the lists it uploaded meanwhile) */\n"
  "(function first(n){ later(function(){ if (LEDGER_OK) return; if (signedIn()) pull(true).then(function(){ if (DIRTY) push(); }); else if (n < 60) first(n + 1); }, n ? 1000 : 1500); })(0);"),
 ("        if (Array.isArray(v)) { var g = guard(L, v); if (g !== v) { selfAt[L] = Date.now(); await (L === 'gcAcctRegister' && W._gcAcW ? W._gcAcW(L, g) : W.idbSet(L, g)); n++; ",
  "        if (Array.isArray(v)) { var g = guard(L, v); if (g !== v) { selfAt[L] = Date.now(); await (L === 'gcAcctRegister' && W._gcAcW ? W._gcAcW(L, g) : W.idbSet(L, g)); n++; try { if (typeof W._gcSyncDirty === 'function') W._gcSyncDirty([L]); } catch (e) {}   /* WKR-ACCTSTICK: and up to the cloud soon (a write during a pull was not news to the sync) */\n          "),
]
def apply(path):
    src = open(path, encoding='utf-8').read()
    if MARK in src:
        print('already patched', os.path.basename(path)); return
    for old, new in EDITS:
        assert src.count(old) == 1, ('anchor count != 1', path, old[:80], src.count(old))
        src = src.replace(old, new)
    open(path, 'w', encoding='utf-8').write(src)
    print('patched', os.path.basename(path))
apply(sys.argv[1] if len(sys.argv) > 1 else 'index.html')
apply(os.path.join(here, 'acctstick_tail.js'))
