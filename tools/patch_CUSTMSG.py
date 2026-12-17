#!/usr/bin/env python3
"""patch CUSTMSG — owner 12/17, items 7 + 10.
  7. per-job and per-PM switches for the automatic customer messages: "💬 Customer messages — who decides" on the job's
     ⚙ Automations (sheet + inline panel) and "💬 My jobs' customer messages" on My Profile (tools/custmsg_block.js,
     inlined as <script id="gc-patch-custmsg">); loads /custmsg-core.js (the rules; netlify/functions/_lib/custmsg.js
     requires the same file).
 10. #apptask=<id>: "✅ Move it to <time>" / "📅 Pick a new time" when a customer asked by text to move an appointment
     (same block). An appointment the customer cancelled by text is archived with status cancelled-by-customer: the page's
     schedule rule (SCHEDPICK core, tools/schedpick_core.js — kept identical) hides it like
     netlify/functions/_lib/schedvis.js does.
Idempotent: the block is refreshed from tools/custmsg_block.js (kept identical); the schedule rule is added once.
Usage: python3 tools/patch_CUSTMSG.py [index.html]"""
import os, sys, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
out_dir = os.path.dirname(os.path.abspath(path))
if os.path.abspath(out_dir) != os.path.abspath(ROOT):
    shutil.copyfile(os.path.join(ROOT, 'custmsg-core.js'), os.path.join(out_dir, 'custmsg-core.js'))
src = open(path, encoding='utf-8').read()
orig = src
block = open(os.path.join(HERE, 'custmsg_block.js'), encoding='utf-8').read().rstrip('\n')
assert '</script>' not in block
OPEN, CLOSE = '<script id="gc-patch-custmsg">', '</script><!-- /gc-patch-custmsg -->'
CORE_TAG = '<script src="custmsg-core.js" id="gc-patch-custmsg-core"></script>   <!-- patch CUSTMSG: who decides each automatic customer message (shared with netlify/functions/_lib/custmsg.js) -->'

# 1. the schedule rule (page copy of _lib/schedvis.js custGone)
GONE_AFTER = "function hiddenBookend(r, ix){ var k = r && r._autoBookend;"
GONE = ("/* patch APPTREPLY (owner 12/17): an appointment the customer cancelled by text is ARCHIVED (never deleted) with status cancelled-by-customer — it leaves every calendar (same rule as netlify/functions/_lib/schedvis.js) */\n"
        "function custGone(r){ return !!(r && typeof r === 'object' && r.archived === true && /cancelled-by-customer/i.test(s(r.status))); }")
HIDE_A, HIDE_B = '    var r = list[i], hide = isDraft(r);\n', '    var r = list[i], hide = isDraft(r) || custGone(r);\n'
if 'function custGone(r)' not in src:
    assert src.count(GONE_AFTER) == 1 and src.count(HIDE_A) == 1, 'CUSTMSG schedule anchors'
    i = src.index(GONE_AFTER); eol = src.index('\n', i)
    src = src[:eol + 1] + GONE + '\n' + src[eol + 1:]
    src = src.replace(HIDE_A, HIDE_B)

# 2. the block
if OPEN in src:
    a = src.index(OPEN); b = src.index(CLOSE, a)
    src = src[:a] + OPEN + '\n' + block + '\n' + src[b:]
else:
    ANCHOR = '</script><!-- /gc-patch-custhome -->'
    assert src.count(ANCHOR) == 1, 'anchor found %d times' % src.count(ANCHOR)
    i = src.index(ANCHOR) + len(ANCHOR)
    src = src[:i] + '\n' + CORE_TAG + '\n' + OPEN + '\n' + block + '\n' + CLOSE + src[i:]
if src == orig:
    print('CUSTMSG: already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src)
print('patched CUSTMSG')
