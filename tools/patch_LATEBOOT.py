#!/usr/bin/env python3
"""Idempotent patch LATEBOOT (page side): the service worker's keep-the-build-files request waits until "run after first paint"
has fetched them itself.

With LATEBOOT on (tools/lateboot_*.js, OFF by default), the scripts after the start-up boundary are fetched by the page right
after the first paint. The LOADSPLIT page block asks the service worker to keep the same files (gcbPrefetch) as soon as the
worker is ready, which on a first open raced the page's own downloads: every file came down twice (measured: 20.7 MB instead of
11.6 MB). Now that request waits for window.__gcLate.readyP (set only while LATEBOOT runs), so the worker finds the files in the
browser's cache. LATEBOOT off (the default): readyP does not exist and nothing changes.
Usage: python3 tools/patch_LATEBOOT.py [index.html]
"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(HERE), 'index.html')
MARK = '/* patch LATEBOOT */'
OLD = "if (mine().length && NAV.serviceWorker) { try { NAV.serviceWorker.ready.then(function(){ post({ gcbPrefetch: mine() }); }).catch(function(){}); } catch (e) {} }"
NEW = ("if (mine().length && NAV.serviceWorker) { try { NAV.serviceWorker.ready.then(function(){ return W.__gcLate && W.__gcLate.readyP; }).then(function(){ post({ gcbPrefetch: mine() }); }).catch(function(){}); } catch (e) {} }"
       "   " + MARK + " /* with run-after-first-paint on, after the page has fetched the files itself */")

s = open(PATH, encoding='utf-8').read()
if s.count(MARK) == 1 and NEW in s:
    print('LATEBOOT: already patched'); sys.exit(0)
if s.count(MARK) or s.count(OLD) != 1:
    print('LATEBOOT: anchor not found exactly once (LOADSPLIT block) — nothing changed'); sys.exit(1)
s = s.replace(OLD, NEW)
open(PATH, 'w', encoding='utf-8').write(s)
print('LATEBOOT: patched')
