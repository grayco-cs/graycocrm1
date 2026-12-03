#!/usr/bin/env python3
"""Idempotent patch W9AUTO: GrayCo's W-9, signed and dated TODAY, wherever the CRM offers it, and the companies' W-9
requests caught for ✅ Approvals (owner 12/3: "we should have automatic w9s created with current date for requests from
companies" · "once i click create w9 on document it should …").

    python3 tools/patch_W9AUTO.py [index.html]        (default: ./index.html; also keeps tools/companydocs.js in step)

  1. The page module (tools/w9auto_client.js, window._gcW9): 📄 open / ⬇ download today's copy, 💾 save it to a job,
     ✉ "Send GrayCo W-9 (dated today)" — an inline box (never a popup) that puts a reply on ✅ Approvals.
     The server: netlify/functions/w9-dated.js (+ _lib/w9auto.js, _lib/w9pdf.js).
  2. 📁 Company documents → 🧾 Tax → "GrayCo's W-9 (signed)": 📄 GrayCo W-9 dated today · ⬇ Download · ✉ Send.
     The "Blank IRS Form W-9 (to send to subs)" row is unchanged. The document-library entry for GrayCo's W-9 is not
     listed again under Legal (the Tax row is its home).
  3. The document library (📚 / 📋 Documents for this Job / ➕ Make a document): a new entry "GrayCo's W-9 (dated today)"
     (👁 opens today's copy, 💾 saves it to the job, 📧 puts a reply on ✅ Approvals; ➕ Make a document shows it ready
     with the same buttons); the old one is labelled "Ask a sub for their W-9 (W-9 Request to Subcontractor)" (also on
     lists the cloud seeded before).
  4. The lead window's Contact row: 📄 Send GrayCo W-9 (dated today) (when the lead has an e-mail).
  5. ⚙ Admin → the W-9 card: the dated-copy buttons; the old Company Documents panel says "Blank W-9 for subs".
  6. ✅ Approvals: kind w9_reply is an office kind (the same list as netlify/functions/_lib/office-kinds.js).
No timers, no popups. Every find-string must occur exactly once.
"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_W9AUTO__'
CD = os.path.join(here, 'companydocs.js')

def rep(text, old, new, where='index.html'):
    n = text.count(old)
    assert n == 1, ('W9AUTO find-string count != 1 in ' + where, n, old[:100])
    return text.replace(old, new)

# companydocs.js (the library's source) gets the same two edits, so a later COMPANYDOCS run keeps them
CD_EDITS = [
    ("""    + (d ? btn('open-up', d.id, '👁 View / download') : (ed ? '' : '<span class="w">Not uploaded yet — ask the office.</span>'))""",
     """    + (d ? btn('open-up', d.id, '👁 View / download') : (ed ? '' : '<span class="w">Not uploaded yet — ask the office.</span>'))
    + (e.id === 'w9' && W._gcW9 ? W._gcW9.rowButtons(!!d) : '')   /* patch W9AUTO: GrayCo's W-9 dated today */"""),
    ("""    if (!t || !t.id || t.id === 'gcb_toolbox') return;""",
     """    if (!t || !t.id || t.id === 'gcb_toolbox' || t.id === 'gcb_grayco_w9') return;   /* patch W9AUTO: GrayCo's W-9 lives in 🧾 Tax */"""),
]
if os.path.exists(CD):
    cd = open(CD, encoding='utf-8').read()
    if 'patch W9AUTO' not in cd:
        for o, n in CD_EDITS: cd = rep(cd, o, n, 'companydocs.js')
        open(CD, 'w', encoding='utf-8').write(cd)

if MARK in src:
    print('W9AUTO: already patched'); sys.exit(0)

for o, n in CD_EDITS: src = rep(src, o, n)

# 3. the document library: GrayCo's W-9 (dated today) beside "Ask a sub for their W-9"
src = rep(src, """T('w9_request', 'W-9 Request to Subcontractor', 'Subcontractor', ALL, false,""",
"""T('grayco_w9', 'GrayCo\\u2019s W-9 (dated today)', 'Company & Internal', ALL, true,   /* patch W9AUTO: a PDF made by the server — the buttons open it, this page is only the fallback */
  title('GrayCo\\u2019s W-9') + p('GrayCo\\u2019s W-9 is the signed IRS form from 📁 Company documents → 🧾 Tax, dated today. Open it with 📄 GrayCo W-9 dated today (Company documents → Tax, or ➕ Make a document → GrayCo\\u2019s W-9).'));

T('w9_request', 'Ask a sub for their W-9 (W-9 Request to Subcontractor)', 'Subcontractor', ALL, false,""")
src = rep(src, """function byId(id){ id = s(id); for (var i = 0; i < L.length; i++) if (L[i].id === id || L[i].file === id) return L[i]; return null; }""",
"""function byId(id){ id = s(id); for (var i = 0; i < L.length; i++) if (L[i].id === id || L[i].file === id) return L[i]; return null; }
function isW9T(id){ var b = byId(id); return !!b && b.id === 'gcb_grayco_w9'; }   /* patch W9AUTO */""")
src = rep(src, """  L.forEach(function(t){ if (!have[t.id]) out.push(metaOf(t)); });""",
"""  out = out.map(function(x){ return x && (x.id === 'gcb_w9_request' || x.id === 'gcb_grayco_w9') && byId(x.id) ? Object.assign({}, x, { name: byId(x.id).name }) : x; });   /* patch W9AUTO: the clear names on a list seeded before */
  L.forEach(function(t){ if (!have[t.id]) out.push(metaOf(t)); });""")
src = rep(src, """function preview(id, pid, print){ return render(id, pid).then(""",
"""function preview(id, pid, print){ if (isW9T(id) && W._gcW9) return W._gcW9.open().catch(function(){ return null; });   /* patch W9AUTO */ return render(id, pid).then(""")
src = rep(src, """function saveToJob(id, pid){""", """function saveToJob(id, pid){
  if (isW9T(id) && W._gcW9) return W._gcW9.toJob(pid);   /* patch W9AUTO: the dated PDF, not a page */""")
src = rep(src, """function send(id, pid){""", """function send(id, pid){
  if (isW9T(id) && W._gcW9) { W._gcW9.sendForJob(pid); return Promise.resolve({ ok: true, form: true }); }   /* patch W9AUTO: a reply on ✅ Approvals (the box asks where to) */""")

# 3b. ➕ Make a document → GrayCo's W-9: ready at once (open / download / save to the job / send)
src = rep(src, """  q('fill').onclick = function(){
    var tid = q('tpl').value,""", """  q('fill').onclick = function(){
    if (q('tpl').value === 'gcb_grayco_w9' && W._gcW9) { W._gcW9.makeCard(q('edit'), { pid: q('job').value }); return; }   /* patch W9AUTO */
    var tid = q('tpl').value,""")

# 4. the lead window
src = rep(src, """    + (c.phone && W._gcTexts ? '<button type="button" class="b" data-d="llgc">🏢 Text from the GrayCo number</button>' : '')""",
"""    + (c.phone && W._gcTexts ? '<button type="button" class="b" data-d="llgc">🏢 Text from the GrayCo number</button>' : '')
    + (c.email && W._gcW9 ? W._gcW9.leadButton(l, c) : '')   /* patch W9AUTO */""")

# 5. ⚙ Admin → W-9 card; the old Company Documents panel
src = rep(src, """>Company Documents</button></div>';""", """>Company Documents</button>' + (W._gcW9 ? W._gcW9.buttons({}) : '') + '</div>';   /* patch W9AUTO */""")
src = rep(src, """📄 Open our W-9 ↗</a>'""", """📄 Blank W-9 for subs ↗</a>' + (window._gcW9 ? window._gcW9.buttons({}) : '')   /* patch W9AUTO */""")

# 6. ✅ Approvals: w9_reply is an office kind
src = rep(src, '"preq_decline","portal_signup"]', '"preq_decline","portal_signup","w9_reply"]')

# 1. the module
mod = open(os.path.join(here, 'w9auto_client.js'), encoding='utf-8').read().strip()
src = src.rstrip('\n') + '\n<script id="gc-patch-w9auto">\n' + mod + '\n</script>\n'
open(path, 'w', encoding='utf-8').write(src)
print('W9AUTO: patched')
