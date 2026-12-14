#!/usr/bin/env python3
"""patch PLANACCESS — owner 12/14: "Make sure all PMs and estimators that need to get into our plan rooms for plans or for sending
bids in can get in and stay signed in to those plan rooms."
  · page: loads /planaccess.js (📐 Plan rooms for PMs / APMs / estimators / Admins — Open sign-in page, Copy login, Copy password fetched
    from the server only on the click, Team access + Invite steps, ⚠ Sign-in failed cards for Admins; the plan-room link bar on leads /
    bid jobs with the "Keep me signed in" tip)
  · server (already in the tree, not touched by this script): netlify/functions/bid-inbox.js (?planpick=1&rooms=1, op room.reveal /
    room.team, kept sessions), _lib/ppsess.js (encrypted session cookies), _lib/pplogin.js (copy log, team, auto-failure),
    _lib/planpick.js (reuse + one re-login), _lib/ppalert.js (the "⚠ Sign-in failed for <site> — check the password" alert)
Idempotent: marker id="gc-patch-planaccess"; prints "already patched" on rerun.
Usage: python3 tools/patch_PLANACCESS.py [index.html]"""
import os, sys, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
out_dir = os.path.dirname(os.path.abspath(path))
if os.path.abspath(out_dir) != os.path.abspath(ROOT):
    shutil.copyfile(os.path.join(ROOT, 'planaccess.js'), os.path.join(out_dir, 'planaccess.js'))
src = open(path, encoding='utf-8').read()
MARK = 'id="gc-patch-planaccess"'
if MARK in src:
    print('already patched'); sys.exit(0)
# after the LEADASSIGN tag when it is there (so that patch's own "already patched" check still sees its line right after stagesync.js)
LA = '<script src="leadassign.js" id="gc-patch-leadassign"></script>'
if src.count(LA) == 1:
    i = src.index(LA); j = src.find('\n', i); i = len(src) if j < 0 else j
else:
    ANCHOR = '<script src="stagesync.js"></script>'
    assert src.count(ANCHOR) == 1, 'anchor found %d times' % src.count(ANCHOR)
    i = src.index(ANCHOR) + len(ANCHOR)
src = src[:i] + '\n<script src="planaccess.js" ' + MARK + ' defer></script>   <!-- PLANACCESS (owner 12/14): plan room logins for PMs / APMs / estimators — Copy login / Copy password on a click, Team access, stay signed in -->' + src[i:]
open(path, 'w', encoding='utf-8').write(src)
print('patched PLANACCESS')
