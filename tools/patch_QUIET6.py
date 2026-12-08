#!/usr/bin/env python3
"""patch QUIET6 — the staff quiet hours by tier (owner 12/8: "No texts after 6 PM for any employees unless emergency; admin can
get them up to 9 PM for their company").

  python3 tools/patch_QUIET6.py [index.html]

🏖 Away & 🔔 phone notifications → 🌙 Quiet hours (admins) now shows two start times and one shared end:
  "Employees: quiet from 6:00 PM" (fromEmp) · "Owners: quiet from 9:00 PM" (from) · "until 7:00 AM Central" (to),
and saves fromEmp with the rest (appr-away.js op 'quiet' → _lib/staffquiet.js). The save button is green (no navy).
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* QUIET6 (owner 12/8) */'
if MARK in src:
    print('already patched'); sys.exit(0)

def once(old, new, label):
    global src
    n = src.count(old)
    assert n == 1, ('anchor count != 1', label, n)
    src = src.replace(old, new)

once("""    var qs = st.quiet || { on: true, from: 21, to: 7 }, hr = function(sel, v){""",
     """    """ + MARK + """ var qs = st.quiet || { on: true, from: 21, fromEmp: 18, to: 7 }; if (qs.fromEmp == null) qs = Object.assign({}, qs, { fromEmp: 18 });
    var hr = function(sel, v){""", 'quiet defaults')

once("""Inside these hours only emergencies and call-outs reach a phone. Everything else (approvals, reminders, lead / bid alerts, staff e-mails) waits and comes as ONE notification when they end.</div>' +
      '<label style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><input type="checkbox" data-gcaway-q="on"' + (qs.on !== false ? ' checked' : '') + '> From ' + hr('from', qs.from) + ' to ' + hr('to', qs.to) + ' Central</label>' +
      '<button type="button" data-gcaway="quiet" style="' + BTN + 'background:#0f2440;color:#fff;margin-top:8px">Save quiet hours</button></div>';""",
     """Inside these hours only emergencies and call-outs reach a phone (texts and pushes). Everything else (approvals, reminders, lead / bid alerts) waits and comes when they end. Employees (everyone who is not an Owner, Executives included) go quiet earlier than the Owners. Staff e-mails follow the Owners\\' hours.</div>' +
      '<label style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><input type="checkbox" data-gcaway-q="on"' + (qs.on !== false ? ' checked' : '') + '> Quiet hours on (Saturday and Sunday stay quiet all day)</label>' +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px"><span style="min-width:150px">Employees: quiet from</span>' + hr('fromEmp', qs.fromEmp) + '</div>' +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px"><span style="min-width:150px">Owners: quiet from</span>' + hr('from', qs.from) + '</div>' +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px"><span style="min-width:150px">Everyone: until</span>' + hr('to', qs.to) + ' <span>Central</span></div>' +
      '<button type="button" data-gcaway="quiet" style="' + BTN + 'background:#16a34a;color:#fff;margin-top:8px">Save quiet hours</button></div>';""",
     'quiet block')

once("""call({ op: 'quiet', on: qv('on').checked, from: qv('from').value, to: qv('to').value })""",
     """call({ op: 'quiet', on: qv('on').checked, from: qv('from').value, fromEmp: qv('fromEmp') ? qv('fromEmp').value : '', to: qv('to').value })""",
     'quiet save')

open(path, 'w', encoding='utf-8').write(src)
print('QUIET6 ok')
