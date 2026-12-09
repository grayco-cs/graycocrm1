#!/usr/bin/env python3
"""Idempotent patch PORTALTEXT2: the office To-Do "💬 Customer waiting 24h — <customer> · <job>: "<msg>"" (made by the server,
netlify/functions/_lib/portaltext.js, kind 'portal_wait') gets its one button: 💬 Open thread -- the job's customer portal editor
(its 💬 Questions & messages, where the office answers in the portal); the job page when the editor is not loaded.
Usage: python3 tools/patch_PORTALTEXT2.py [index.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch PORTALTEXT2'
if MARK in src:
    print('PORTALTEXT2: already patched'); sys.exit(0)
A = "      else if (t.kind === 'scope_review') o.act = { l: '📋 Open the scope', f: function(){ call('_gcScopeReviewOpen', id); } };   /* SCOPEVER */\n"
B = ("      else if (t.kind === 'portal_wait' && t.pid) o.act = { l: '💬 Open thread', f: function(){ if (W._gcPortalEd && typeof W._gcPortalEd.open === 'function') { try { W._gcPortalEd.open(s(t.pid)); return; } catch (e) {} } if (!call('_navToJob', s(t.pid))) call('_gcOpenJobProfile', s(t.pid)); } };   "
     + MARK + ': a customer waiting 24h — the portal thread */\n')
assert src.count(A) == 1, ('PORTALTEXT2 anchor count != 1', src.count(A))
src = src.replace(A, B + A)
assert src.count(MARK) == 1
open(path, 'w', encoding='utf-8').write(src)
print('PORTALTEXT2: patched', path)
