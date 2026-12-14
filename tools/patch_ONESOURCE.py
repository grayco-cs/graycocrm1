#!/usr/bin/env python3
"""patch ONESOURCE — portal and CRM are one source, and the 🧮 Data check (owner 12/14).

  python3 tools/patch_ONESOURCE.py [index.html]

  index.html:
    · loads /onesource-core.js (the shared rules, also used by netlify/functions/portal.js) and /onesource.js (the page half);
    · job → Files & Docs → Documents: each folder also lists the job's CRM-made papers (read only, "from the CRM") — the folder
      counts and the "Documents (N)" header include them; "No files yet" only when the folder has neither;
    · Office To-Do: the daily Data check item (kind 'onesource') is a money item with "🧮 Open data check";
    · the ⚡ Automations list copy gets the "onesource_check" row (netlify/functions/_lib/automations.js has the same line).
A second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
ipath = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(ipath, encoding='utf-8').read()
if 'patch ONESOURCE' in src:
    print('already patched'); sys.exit(0)

def rep(old, new):
    global src
    assert src.count(old) == 1, 'anchor not found once: ' + old[:70]
    src = src.replace(old, new)

# 1 · the Documents header count
rep('e.jsxs("b",{style:{fontSize:14},children:["Documents (",wa.length,")"]})',
    'e.jsxs("b",{style:{fontSize:14},children:["Documents (",wa.length+(window._gcOneSrc?window._gcOneSrc.count(j):0)/* patch ONESOURCE */,")"]})')
# 2 · each folder: its CRM papers count
rep('const qt=wa.filter(ut=>ut.cat===vt),Dt=un===vt;',
    'const qt=wa.filter(ut=>ut.cat===vt),Dt=un===vt,_osN=(window._gcOneSrc?window._gcOneSrc.count(j,vt):0)/* patch ONESOURCE: the job\'s CRM-made papers in this folder */;')
rep('qt.length>0&&e.jsx("span",{style:{background:u.acc,color:"#fff",borderRadius:8,padding:"1px 6px",fontSize:9,fontWeight:700},children:qt.length})',
    '(qt.length+_osN)>0&&e.jsx("span",{style:{background:u.acc,color:"#fff",borderRadius:8,padding:"1px 6px",fontSize:9,fontWeight:700},children:qt.length+_osN})')
# 3 · the open folder: CRM rows first (read only), then the uploads; "No files yet" only when there is neither
rep('Dt&&e.jsx("div",{style:{padding:"6px 12px 10px 34px",background:"#fafbfd"},children:qt.length===0?e.jsx("div",{style:{fontSize:12,color:u.tx3,padding:"8px 0"},children:"No files yet — click Upload to add"}):e.jsx("div",{children:qt.map(',
    'Dt&&e.jsx("div",{style:{padding:"6px 12px 10px 34px",background:"#fafbfd"},children:[e.jsx("div",{"data-os-folder":vt,ref:function(_el){if(_el&&window._gcOneSrc)window._gcOneSrc.mount(_el,j,vt)}},"os"),qt.length===0?(_osN>0?null:e.jsx("div",{style:{fontSize:12,color:u.tx3,padding:"8px 0"},children:"No files yet — click Upload to add"},"none")):e.jsx("div",{children:qt.map(')
rep(',ut.id))})})]},vt)})]})})()',
    ',ut.id))},"up")]})]},vt)})]})})()')
# 4 · Office To-Do
rep("  if (t.kind === 'datacheck') return 'setup';   /* patch OFFICEFIX: not money */",
    "  if (t.kind === 'datacheck') return 'setup';   /* patch OFFICEFIX: not money */\n  if (t.kind === 'onesource') return 'money';   /* patch ONESOURCE: the daily Data check */")
rep("      else if (t.kind === 'datacheck') o.act = { l: '🧹 Open list', f: function(){ call('_gcOpenDataCheck'); } };   /* patch AUTO6 */",
    "      else if (t.kind === 'datacheck') o.act = { l: '🧹 Open list', f: function(){ call('_gcOpenDataCheck'); } };   /* patch AUTO6 */\n      else if (t.kind === 'onesource') o.act = { l: '🧮 Open data check', f: function(){ call('_gcOpenOneSrc'); } };   /* patch ONESOURCE */")
# 5 · the ⚡ Automations row (word for word as netlify/functions/_lib/automations.js)
row = "  ['data_check', 'staff', 'B', 0, 1, 'server', 'Nightly data check', 'Keeps ONE Office To-Do of missing data; 7 AM alert to admins and office.'],\n"
rep(row, row + "  ['onesource_check', 'staff', 'B', 0, 1, 'server', 'Daily 🧮 Data check (portal ↔ CRM, accounting)', 'Once a day: portal vs CRM invoices, totals that do not add up, duplicate bills, unpaid approved bills, payroll hours vs time clock … ONE Office To-Do + ⚙ Admin → 🧮 Data check. Never changes a record.'],   /* patch ONESOURCE */\n")
# 6 · the scripts
src = src.rstrip('\n') + '\n<script src="onesource-core.js"></script>   <!-- patch ONESOURCE: the shared rules (netlify/functions/portal.js uses the same file) -->\n<script src="onesource.js"></script>   <!-- patch ONESOURCE: job folders list the CRM papers, 🧮 Data check -->\n'
open(ipath, 'w', encoding='utf-8').write(src)
print('patched')
