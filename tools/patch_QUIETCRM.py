#!/usr/bin/env python3
"""patch QUIETCRM (owner 12/22: "i dont want error messages in my CRM, those shouldn't go to where we see, they just get fixed automatically").
  * the CRM's own save / update warnings are never drawn: the unsent-changes message, "Not saved yet — will retry", "A change didn't reach
    the cloud", "out of date", "Updating…" and the "New version ready" pill (the queues, retries and records behind them stay as they were)
  * an out-of-date page updates by itself on ANY screen after 3 idle minutes (it waited for a main screen: a page left on Messages never did)
  * the watch robots' old messages (Portal watch, Cloud saves) leave Unsorted, For you and the counts; nothing is deleted
A direct answer to what a person just did ("could not save it, try again") stays. Idempotent."""
import os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_QUIETCRM__' in src: print('QUIETCRM: already patched'); sys.exit(0)
def rep(a, b, n=1):
    global src
    assert src.count(a) == n, (src.count(a), a[:80]); src = src.replace(a, b)
M = '<script id="gc-patch-bootwatch">'; assert src.count(M) == 1; i = src.index(M)   # (the first </head> in the file is inside a print window's text)
src = src[:i] + '<style id="gc-quietcrm">/*__GC_PATCH_QUIETCRM__*/#gc-ls-chip,#gc-nsp-warn,#_cloudWarn,#gc-stalegate-note,#gc-ctr-updating,#gc-upd-pill{display:none!important}</style>\n' + src[i:]
ANY = "    if (/^field (home|job)$/.test(fs)) return '';\n"
def boot(x):
    assert x.count(ANY) == 1 and x.count('  var showPill = function(){') == 1
    x = x.replace(ANY, ANY + "    if (Date.now() - Math.max(U.act || 0, U.vis || 0) > 180000) return '';   /* patch QUIETCRM: any screen, 3 idle minutes (an open form / unsaved text was ruled out above) */\n")
    a, b = x.index('  var showPill = function(){'), x.index('  var saveEp = -1')
    return x[:a] + "  var showPill = function(){};   /* patch QUIETCRM: no pill, it updates by itself */\n" + x[b:]
src = boot(src)
lp = os.path.join(HERE, 'bootwatch_late.js'); late = open(lp, encoding='utf-8').read()
if 'QUIETCRM' not in late: open(lp, 'w', encoding='utf-8').write(boot(late))
rep("  return msgs().filter(function(m){ return m && m.id && !m.deleted && !s(m.onLead)", "  return msgs().filter(function(m){ return m && m.id && !m.deleted && !/^(portalwatch|localsafe)$/.test(s(m.source)) && !s(m.onLead)")
rep("    if (!m || m.deleted === true) return;\n    if (mcHidden(m)) return;", "    if (!m || m.deleted === true || /^(portalwatch|localsafe)$/.test(s(m.source))) return;   /* patch QUIETCRM */\n    if (mcHidden(m)) return;")
open(path, 'w', encoding='utf-8').write(src); print('QUIETCRM: patched', path)
