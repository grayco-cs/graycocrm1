#!/usr/bin/env python3
"""patch CRMWATCH — 🩺 App problems (owner 12/18: "Make sure [the testing PM's] app is being tested and shows us the issues and fixes
them automatically"). Gated by ROLE (the PM role first), never by a name.
  · index.html: the word-for-word copy of /fieldwatch.js in <head> is refreshed (it now hands every problem to a listener,
    _gcFieldWatch.on, and never watches crm-errlog itself), and two scripts are loaded after the 📡 field watch card:
      /crmwatch.js     — the page side: fed by the field watch's own hooks (no new error handler); sends to crm-errlog only when
                         something failed and once when the page is left (sendBeacon); no timers to the cloud
      /crmwatch-ui.js  — ⚙ Admin settings → 🩺 App problems (admins, by role)
  · Server: netlify/functions/crm-errlog.js, crm-errwatch-scheduled.js (netlify.toml, edited by hand), _lib/crmwatch.js.
Idempotent: a second run says "already patched".
Usage: python3 tools/patch_CRMWATCH.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
FW = open(os.path.join(ROOT, 'fieldwatch.js'), encoding='utf-8').read().rstrip('\n')
assert '__GC_PATCH_FIELDWATCH__' in FW and '_gcFieldWatch' in FW and 'crm-errlog' in FW and '</script' not in FW

src = open(path, encoding='utf-8').read()
out = src

# 1. the field watch copy (word for word)
OPEN = '<script id="gc-patch-fieldwatch">\n'
assert OPEN in out, 'the field watch is not in index.html (run tools/patch_FIELDWATCH.py first)'
i = out.index(OPEN) + len(OPEN); j = out.index('</script>', i)
if out[i:j].rstrip('\n') != FW:
    out = out[:i] + FW + '\n' + out[j:]

# 2. the two CRMWATCH scripts, right after the 📡 field watch card
TAGS = ('<script src="crmwatch.js" id="gc-patch-crmwatch" defer></script>   <!-- CRMWATCH (owner 12/18): 🩺 App problems — what breaks for signed-in staff, by role -->\n'
        '<script src="crmwatch-ui.js" id="gc-patch-crmwatch-ui" defer></script>   <!-- CRMWATCH: ⚙ Admin settings → 🩺 App problems (admins) -->\n')
if 'id="gc-patch-crmwatch"' not in out:
    k = out.find('<script src="fieldwatch-ui.js" id="gc-patch-fieldwatch-ui"')
    if k > -1:
        e = out.index('\n', k)
        out = out[:e + 1] + TAGS + out[e + 1:]
    else:
        k = out.rindex('</body>'); out = out[:k] + TAGS + out[k:]

# 3. found by test_PMDAYONE 2.7 (a PM's appointment missing from his home "📅 My schedule"): window._crm is rebuilt only when the jobs,
#    invoices, COs, subs, expenses or people change — not the schedule. A row added through the schedule setter (📅 Set appointment,
#    Add to Schedule) left window._crm.schedule stale, and the home schedule card (DASHSCHED reads window._crm.schedule) missed it.
#    The schedule state is added to that effect's list, so window._crm follows the schedule too.
DEP0 = '},[Wt,Ba,hr,kn,Ea,An])'
DEP1 = '},[Wt,Ba,hr,kn,Ea,An,__gcLa0])'
CRMB = 'schedule:__gcLa0,candidates:Yn});'
if DEP1 not in out:
    k = out.find(CRMB)
    assert k > -1, 'the window._crm box was not found'
    e = out.find(DEP0, k)
    assert e > -1 and e - k < 4000, 'the window._crm effect list was not found right after the box'
    out = out[:e] + DEP1 + out[e + len(DEP0):]

if out == src:
    print('CRMWATCH: already patched ' + os.path.basename(path))
else:
    open(path, 'w', encoding='utf-8').write(out)
    print('CRMWATCH: patched ' + os.path.basename(path))
