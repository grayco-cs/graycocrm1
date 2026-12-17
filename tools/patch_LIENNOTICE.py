#!/usr/bin/env python3
"""patch LIENNOTICE (owner 12/17): "Ranking of dates — anyone over 30 days [past due] does draft a lien notice for the PM to possibly use,
because that's law … We want it to be approved though and not automatic … If not, we have to do the notice at the least in the portal and
texted." The drafts are made on the server (netlify/functions/_lib/liennotice.js in the morning auto-wins sweep) and decided through
netlify/functions/lien-notice.js. This patch puts on the page:
  1. /liennotice-core.js (window.GCLienCore — the ranking, the state templates, the fill, the deadline watch; the server uses the same file);
  2. tools/liennotice_ui.js between LIENNOTICE markers (💸 Past-due ranking on Invoices, the ✅ Approvals card + review sheet,
     ⚙ Admin → 📜 Lien templates);
  3. ✅ Approvals: the card body hook (rowHtml) and no plain "✕ Deny" on it (it has ✋ Not now);
  4. 🔧 Owner setup: "Have your attorney provide / approve the TN, MS and AR lien notice templates and deadlines";
  5. the ⚡ automations registry word for word (the new "lien_notice" row) — tools/patch_AUTOREGSYNC.py.
Idempotent: a second run prints "already patched" (the block is refreshed when tools/liennotice_ui.js changed)."""
import os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = os.path.join(ROOT, 'index.html')
OPEN = '<script id="gc-patch-liennotice">'
CLOSE = '</script><!-- /LIENNOTICE -->'
MARK = '/*LIENNOTICE*/'

def run(script):
    r = subprocess.run([sys.executable, os.path.join(HERE, script)], capture_output=True, text=True)
    if r.returncode: raise SystemExit('LIENNOTICE: %s failed: %s' % (script, (r.stderr or r.stdout).strip()))
    out = r.stdout.strip(); print('  ' + out)
    return 'already' not in out

changed = run('patch_AUTOREGSYNC.py')
src = open(path, encoding='utf-8').read()
ui = open(os.path.join(HERE, 'liennotice_ui.js'), encoding='utf-8').read()
if '</script' in ui.lower(): raise SystemExit('LIENNOTICE: liennotice_ui.js holds </script>')
block = OPEN + '\n' + ui + '\n' + CLOSE
mine = False

def once(anchor, new, label):
    global src, mine
    if src.count(anchor) != 1: raise SystemExit('LIENNOTICE: the %s anchor was found %d times' % (label, src.count(anchor)))
    src = src.replace(anchor, new); mine = True

if MARK + ' core' not in src:
    a = '<script src="onesource-core.js"></script>'
    once(a, a + '\n<script src="liennotice-core.js"></script>   <!-- ' + MARK + ' core: the lien notice rules (netlify/functions/_lib/liennotice.js uses the same file) -->', 'core script')
if '/*LIENNOTICE card' not in src:
    a = "    + (r.src === 'crm' && W._gcCrmApprRow ? W._gcCrmApprRow(r, where) : '')"
    once(a, "    + (r.src === 'lien' && W._gcLienNotice ? W._gcLienNotice.rowHtml(r) : '')   /*LIENNOTICE card: the lien notice draft — state template, deadline, blanks, preview */\n" + a, 'Approvals row')
if '/*LIENNOTICE nodeny' not in src:
    a = "r.src !== 'crm' /* patch CRMATAPPR: its own Deny / archive */"
    once(a, a + " && r.src !== 'lien' /*LIENNOTICE nodeny: its own ✋ Not now */", 'Approvals deny')
if '/*LIENNOTICE setup' not in src:
    a = "  { id: 'db_alert_phones',"
    i = src.find(a)
    if i < 0 or src.count(a) != 1: raise SystemExit('LIENNOTICE: the owner setup anchor was not found once')
    j = src.find('\n', i) + 1
    item = ("  { id: 'lien_templates', g: 'soon', t: '📜 Have your attorney provide / approve the TN, MS and AR lien notice templates and deadlines', open: '_gcLienTplOpen', openLabel: 'Open 📜 Lien templates',   /*LIENNOTICE setup*/\n"
            "    how: 'Have your attorney provide/approve the TN, MS and AR lien notice templates and deadlines; upload them in ⚙ Admin → 📜 Lien templates. Until then a PM\\'s draft uses the built-in DRAFT wording from 📚 Company Documents (Notice of Intent to Lien — TN / MS / AR, never attorney-reviewed) with [[blanks]] that must be filled before it can be approved. The questions to ask are in docs/LIENNOTICE.md. Tick \"Attorney approved\" and enter each state\\'s deadline there.' },\n")
    src = src[:j] + item + src[j:]; mine = True

i = src.find(OPEN)
if i < 0:
    src = src.rstrip('\n') + '\n' + block + '\n'; mine = True
else:
    j = src.find(CLOSE, i)
    if j < 0: raise SystemExit('LIENNOTICE: block end missing')
    if src[i:j + len(CLOSE)] != block:
        src = src[:i] + block + src[j + len(CLOSE):]; mine = True

if mine: open(path, 'w', encoding='utf-8').write(src)
print('LIENNOTICE: patched' if (mine or changed) else 'LIENNOTICE: already patched')
