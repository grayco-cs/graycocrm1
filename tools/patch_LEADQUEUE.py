#!/usr/bin/env python3
"""patch LEADQUEUE (owner 12/16): "we cant miss leads … unassigned leads stay in que for anyone, tell the pms there is a lead unclaimed".
The ladder itself runs on the server (netlify/functions/_lib/leadqueue.js in the 10-minute bid-alerts sweep). This patch puts on the page:
  1. the LEADORIGIN block refreshed (📱 "Owner / admin sent it to me" channel, ☎️ New lead for office / admins) — tools/patch_LEADORIGIN.py;
  2. the ⚡ automations registry word for word (the new "lead_queue" row) — tools/patch_AUTOREGSYNC.py;
  3. ⚙ Admin → ⚡ Automations: a slot under the "lead_queue" row for its two times;
  4. tools/leadqueue_ui.js (🙋 Unclaimed leads, 🙋 Take this lead, 🙋 I'm qualifying this, 👤 Send to a PM) between LEADQUEUE markers.
Idempotent: a second run prints "already patched" (the block is refreshed when tools/leadqueue_ui.js changed)."""
import os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = os.path.join(ROOT, 'index.html')
OPEN = '<script id="gc-patch-leadqueue">'
CLOSE = '</script><!-- /LEADQUEUE -->'
MARK = '/*LEADQUEUE*/'

def run(script):
    r = subprocess.run([sys.executable, os.path.join(HERE, script)], capture_output=True, text=True)
    if r.returncode: raise SystemExit('LEADQUEUE: %s failed: %s' % (script, (r.stderr or r.stdout).strip()))
    out = r.stdout.strip(); print('  ' + out)
    return 'already' not in out

changed = run('patch_LEADORIGIN.py')
changed = run('patch_AUTOREGSYNC.py') or changed

src = open(path, encoding='utf-8').read()
ui = open(os.path.join(HERE, 'leadqueue_ui.js'), encoding='utf-8').read()
if '</script' in ui.lower(): raise SystemExit('LEADQUEUE: leadqueue_ui.js holds </script>')
block = OPEN + '\n' + ui + '\n' + CLOSE
mine = False

A = """    (a.key === 'companycam_new_jobs' ? '<div class="gcap-cc">"""
if MARK not in src:
    if src.count(A) != 1: raise SystemExit('LEADQUEUE: the ⚡ Automations row anchor was found %d times' % src.count(A))
    src = src.replace(A, """    (a.key === 'lead_queue' ? '<div data-gclq-times></div>' : '') +   """ + MARK + """ /* the ladder's two times (tools/leadqueue_ui.js fills it) */
""" + A)
    mine = True

i = src.find(OPEN)
if i < 0:
    src = src.rstrip('\n') + '\n' + block + '\n'; mine = True
else:
    j = src.find(CLOSE, i)
    if j < 0: raise SystemExit('LEADQUEUE: block end missing')
    if src[i:j + len(CLOSE)] != block:
        src = src[:i] + block + src[j + len(CLOSE):]; mine = True

if mine: open(path, 'w', encoding='utf-8').write(src)
print('LEADQUEUE: patched' if (mine or changed) else 'LEADQUEUE: already patched')
