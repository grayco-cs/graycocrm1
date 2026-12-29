#!/usr/bin/env python3
# patch LSASEND2 — the second check of LSASENDNOPH (owner 12/28: Google leads to a PM in one tap).
#  1. tools/lsasend_ui.js is put in again word for word: the open-lead counts next to the names are counted once a second (they were counted over
#     all leads for every name of every row, on every repaint), and the words after a tap no longer say "he / his".
#  2. ✕ Clear on 🚨 Leads at risk: the admins' 24-hour card of the same lead goes with the row (the server closes it: _lib/lsaopen.js).
# python3 tools/patch_LSASEND2.py [index.html] — a second run says "already patched".
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = orig = open(path, encoding='utf-8').read(); ui = open(os.path.join(ROOT, 'tools', 'lsasend_ui.js'), encoding='utf-8').read().rstrip('\n')
N = '<script id="gc-patch-lsasendnoph">\n'; assert src.count(N) == 1, 'run tools/patch_LSASENDNOPH.py first'
a = src.index(N); b = src.index('</script>', a) + 9; src = src[:a] + N + ui + '\n</script>' + src[b:]
OLD = "delete LR.clr[s(l.id)]; else out.push(s(l.id)); }"
NEW = "delete LR.clr[s(l.id)]; else { out.push(s(l.id)); try { if (W._gcLsaSend) W._gcLsaSend.gone24(l.id); } catch (e) {} /* patch LSASEND2: its 24-hour card goes too */ } }"
if NEW not in src: assert src.count(OLD) == 1, src.count(OLD); src = src.replace(OLD, NEW)
if src != orig: open(path, 'w', encoding='utf-8').write(src); print('LSASEND2: patched')
else: print('LSASEND2: already patched')
