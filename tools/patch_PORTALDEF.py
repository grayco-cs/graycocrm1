#!/usr/bin/env python3
# PORTALDEF (owner 12/9: "show me the default for what customers, GCs, anyone in portal sees, I want to edit the default").
#  · loads /portaldef-core.js (the ONE table: who × what → Sees / Hidden / 🔒 Never — shared with netlify/functions/_lib/portaldef.js)
#  · ⚙ Admin → 🌐 Portal defaults (Owners edit, the office looks; every change logged on the server — portal-cfg.js pd-get / pd-set)
#  · the job's 🌐 Who sees what (✏️ Edit portal and the 🏠 Customer portal card): "Using defaults" / "Custom for this job"
#    (project.portalDefaults + portalDefaultsLog — person-edit fields, SYNC-A PF)
# Idempotent: every anchor asserted once; prints "already patched" the second time.
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
s = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_PORTALDEF__'
if MARK in s:
    print('already patched'); sys.exit(0)
def sub(a, b):
    global s
    assert s.count(a) == 1, (a[:80], s.count(a)); s = s.replace(a, b)

# 1. the shared table (after portalsec-core.js, before every block that uses it)
sub("""<script src="portalsec-core.js"></script>   <!-- patch PORTALFIX3: the portal's document sections / titles / numbering — shared with netlify/functions/portal.js -->
""", """<script src="portalsec-core.js"></script>   <!-- patch PORTALFIX3: the portal's document sections / titles / numbering — shared with netlify/functions/portal.js -->
<script src="portaldef-core.js"></script>   <!-- patch PORTALDEF: who sees what on the portal (⚙ Admin → 🌐 Portal defaults) — shared with netlify/functions/_lib/portaldef.js -->
""")

# 2. SYNC-A: the job's own "who sees what" is a person-edit field (the newest person edit wins over another device's whole-job copy)
sub("""          'portalOverrides', 'portalOverrideLog',
""", """          'portalOverrides', 'portalOverrideLog',
          /* patch PORTALDEF: the job's own 🌐 Who sees what (+ its history) */
          'portalDefaults', 'portalDefaultsLog',
""")

# 3. the block (⚙ Admin section + the job's panel), right after PORTALJOB
block = open(os.path.join(here, 'portaldef_block.js'), encoding='utf-8').read()
assert MARK in block
sub("""<script>
/* ═══ patch AWARDSUB (owner 12/3) ═""", """<script id="gc-patch-portaldef">
""" + block + """</script>
<script>
/* ═══ patch AWARDSUB (owner 12/3) ═""")

# 4. add-on: the job's 📄 Paperwork card (patch ESTFLOW) — an "In portal" switch per paper, the strip says what is in the portal now and
#    "📤 Put selected in portal" (posts only); the choice is a person-edit field on the job (SYNC-A PF)
sub("""          'portalDefaults', 'portalDefaultsLog',
""", """          'portalDefaults', 'portalDefaultsLog', 'paperPortal', 'paperPortalLog',
""")
sub('''<b>' + esc(d.name) + '</b><button type="button" class="gcef-b pri" data-gcef-a="open"''',
    '''<b>' + esc(d.name) + '</b>' + (W._gcPortalDoc ? W._gcPortalDoc.renderSwitch(pid, d.id) : '') + '<button type="button" class="gcef-b pri" data-gcef-a="open"''')
sub("""  var e = k.est, q = unpriced(e), sig = [e.id, e.savedAt || e.updatedAt, totalOf(e), q, k.docs.length].join('|');""",
    """  var e = k.est, q = unpriced(e), sig = [e.id, e.savedAt || e.updatedAt, totalOf(e), q, k.docs.length].join('|') + (W._gcPortalDef && W._gcPortalDef.paperSig ? '|' + W._gcPortalDef.paperSig(pid) : '');   /* patch PORTALDEF add-on */""")
sub("""    box.className = 'gcef-st ' + cls; box.innerHTML = html;""",
    """    try { if (W._gcPortalDef && W._gcPortalDef.paperStrip) { var pds = W._gcPortalDef.paperStrip(pid, k, r, why, html, cls); html = pds.html; cls = pds.cls; } } catch (x) { warn(x); }   /* patch PORTALDEF add-on: which papers are in the portal · 📤 Put selected in portal */
    box.className = 'gcef-st ' + cls; box.innerHTML = html;""")

# 5. add-on (owner 12/9): portal accounts — user name = their e-mail; starter password = the first word of their COMPANY name (a company
#    customer / GC), else the first name (greetname.js starter(); the server checks it in netlify/functions/portal-access.js)
sub("""' · starter password = first name · changed: <b>' + (loginInfo.changed""",
    """' · starter password = ' + esc(loginInfo.starterSays || 'first name') + ' · changed: <b>' + (loginInfo.changed""")
sub("""' · starter password = first name · changed: <b>' + (info.changed""",
    """' · starter password = ' + esc(info.starterSays || 'first name') + ' · changed: <b>' + (info.changed""")
sub("""data-act="reset-pw">Reset to first name</button>""", """data-act="reset-pw">Reset to starter password</button>""")
sub("""Your password is your first name: ' + (s(p.client).split(/\\s+/)[0].replace(/[^A-Za-z0-9'-]/g, '') || 'your first name') + ' (you can change it after you sign in).'; }   /* patch CUSTPORTAL */""",
    """Your password is your first name: ' + (pwStart(p).word || 'your first name') + ' (you can change it after you sign in).'; }   /* patch CUSTPORTAL */
function pwStart(p){ var st = { word: s(p.client).split(/\\s+/)[0].replace(/[^A-Za-z0-9'-]/g, ''), co: false }; try { st = window.gcGreetName.starter(p, crm().customers || window._graycoCustomers || []); } catch (e) {} return st; }   /* patch PORTALDEF (COSTARTER): a company → the first word of its name */
var message0 = message; message = function(p, url){ var m = message0(p, url); return pwStart(p).co ? m.replace('Your password is your first name: ', 'Your password is the first word of your company name: ') : m; };""")

assert s.count(MARK) == 1
open(path, 'w', encoding='utf-8').write(s)
print('patched PORTALDEF')
