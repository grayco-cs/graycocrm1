#!/usr/bin/env python3
"""patch OLDTESTS: the new PM's 👋 Welcome card no longer holds back the automatic update (test_BOOTWATCH 3c-3e).

The Welcome card (patch PMJAN, tools/pmjan_block.js) has role="dialog", so the automatic update (patch AUTOUPD / UPDSAFE,
tools/bootwatch_late.js) counted it as an open sheet and waited. The card is not a form: it holds no work, it folds into a small
"👋 Start here" tab after 30 s and stays on the page until the person taps Later or Take the tour. So a new person who never
closed it never got an update by itself, even idle on the Dashboard.

  1. bootwatch: the Welcome card is one of the page's own cards (OK_ID), like the update pill and the boot cover. Text typed in
     its boxes (the ⚙ My automations step) still counts as unsaved work and still holds the update.
  2. pmjan: a Welcome card that was still open when the page reloaded comes back after the reload (this tab only,
     sessionStorage "gc_pmj_welcome_open" = the person's key). Later / Take the tour clears it, as before.

The same edits go into the tools/*.js copies. Idempotent: a second run prints "already patched".
  python3 tools/patch_OLDTESTS.py [index.html]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
page = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')

OK_OLD = "var OK_ID = /^(gc-bw-|gc-upd-pill$|gc-boot-cover$|gc-bootsafe$|_gcFieldHomeOv$|_gcJobPick$|_gcJobDash$|_gcReloadAsk$|gc-auth-gate$)/;"
OK_NEW = "var OK_ID = /^(gc-bw-|gc-upd-pill$|gc-boot-cover$|gc-bootsafe$|_gcFieldHomeOv$|_gcJobPick$|_gcJobDash$|_gcReloadAsk$|gc-auth-gate$|_gcHelpWelcome$)/;   /* patch OLDTESTS: the 👋 Welcome card holds no work (its boxes still count as unsaved) */"

SEEN_OLD = "  if (!force) { var seen = ''; try { seen = s(localStorage.getItem(key)); } catch (e) {} if (seen || WEL0 === '1') return false; }"
SEEN_NEW = ("  var reopen = false; try { reopen = s(sessionStorage.getItem('gc_pmj_welcome_open')) === key; } catch (e) {}   /* patch OLDTESTS: still open when the page reloaded (an update) → back */\n"
            "  if (!force && !reopen) { var seen = ''; try { seen = s(localStorage.getItem(key)); } catch (e) {} if (seen || WEL0 === '1') return false; }")

CLOSE_OLD = "  var close = function(){ shut = true; t.remove(); };"
CLOSE_NEW = ("  try { sessionStorage.setItem('gc_pmj_welcome_open', key); } catch (e) {}   /* patch OLDTESTS */\n"
             "  var close = function(){ shut = true; t.remove(); try { sessionStorage.removeItem('gc_pmj_welcome_open'); } catch (e) {} };")

EDITS = {
    'index.html': [('ok-id', OK_OLD, OK_NEW), ('welcome-reopen', SEEN_OLD, SEEN_NEW), ('welcome-close', CLOSE_OLD, CLOSE_NEW)],
    'tools/bootwatch_late.js': [('ok-id', OK_OLD, OK_NEW)],
    'tools/pmjan_block.js': [('welcome-reopen', SEEN_OLD, SEEN_NEW), ('welcome-close', CLOSE_OLD, CLOSE_NEW)],
}

def run():
    out, done, skipped = {}, [], []
    for rel, edits in EDITS.items():
        fp = page if rel == 'index.html' else os.path.join(HERE, '..', rel)
        src = open(fp, encoding='utf-8').read()
        for name, old, new in edits:
            if new in src:
                skipped.append(rel + ':' + name); continue
            n = src.count(old)
            if n != 1:
                sys.exit('patch OLDTESTS: anchor %s in %s found %d times (want 1) — nothing written' % (name, rel, n))
            src = src.replace(old, new); done.append(rel + ':' + name)
        out[fp] = src
    if not done:
        print('patch OLDTESTS: already patched'); return
    for fp, src in out.items():
        open(fp, 'w', encoding='utf-8').write(src)
    print('patch OLDTESTS: applied ' + ', '.join(done) + (' (already: ' + ', '.join(skipped) + ')' if skipped else ''))

run()
