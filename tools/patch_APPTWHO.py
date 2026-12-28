#!/usr/bin/env python3
"""patch APPTWHO (night test 12/28): the office or an Admin sets an appointment on a lead that belongs to a PM. It went on the
schedule of the person who typed it, so the PM's own schedule stayed empty and the customer's text said the office person is coming.
Now "Who goes" is asked in the same little window (the lead's own person is already picked) and it goes on that person's schedule.
A PM on their own lead sees the window as before.
   python3 tools/patch_APPTWHO.py [index.html]     a second run says "already patched" """
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
MARK = 'patch APPTWHO'
R = [
 # the window
 ("function apptAsk(id){\n  var box = D.createElement('div'),",
  "/* patch APPTWHO: who goes. The lead's own person first; asked only when that is somebody else, or for the office and Admins */\n"
  "function apptWho(id){\n"
  "  var l = arr(W._crm && W._crm.leads).filter(function(x){ return x && s(x.id) === s(id); })[0]; if (!l) { try { W._setLeads(function(p){ l = arr(p).filter(function(x){ return x && s(x.id) === s(id); })[0]; return p; }); } catch (e) {} } l = l || {};\n"
  "  var me = meRec(), U = arr(W._crm && W._crm.users).filter(function(u){ return u && s(u.name) && u.active !== false; }), nm = function(v){ return low(v && typeof v === 'object' ? v.name || v.email : v); };\n"
  "  var by = function(v){ v = nm(v); return v ? U.filter(function(u){ return low(u.name) === v || low(u.email) === v; })[0] : null; }, own = by(l.assignedTo) || by(l.pm) || by(l.estimator);\n"
  "  if (!me) return []; var same = function(a, b){ return low(a.email) && low(a.email) === low(b.email) || low(a.name) === low(b.name); }, k = kindNow(), wide = k === 'admin' || k === 'office';\n"
  "  if (own ? same(own, me) && !wide : !wide) return [];\n"
  "  var P = W._gcPickRoles, L = (own ? [own] : []).concat([me], U.filter(function(u){ return !P || P.canPm(u) || P.canEstimate(u); }));\n"
  "  return L.filter(function(u, i){ for (var j = 0; j < i; j++) if (same(L[j], u)) return false; return true; }).map(function(u){ return { name: s(u.name), email: s(u.email), me: same(u, me) }; });\n"
  "}\n"
  "function apptAsk(id){\n  var ppl = []; try { ppl = apptWho(id); } catch (e) {}\n  var box = D.createElement('div'),"),
 ("  box.innerHTML = '<label style=\"font-size:13px;font-weight:700\">Day<input type=\"date\" data-pa=\"date\"",
  "  box.innerHTML = (ppl.length ? '<label style=\"font-size:13px;font-weight:700\">Who goes<select data-pa=\"who\" style=\"' + fs + '\">' + ppl.map(function(u, i){ return '<option value=\"' + i + '\">' + maEsc(u.name) + (u.me ? ' (me)' : '') + '</option>'; }).join('') + '</select></label>' : '')\n"
  "    + '<label style=\"font-size:13px;font-weight:700\">Day<input type=\"date\" data-pa=\"date\""),
 ("text: 'It goes on your schedule with the lead\\'s address, and on the lead.', body: box,",
  "text: ppl.length ? 'It goes on the schedule of the person who goes, with the lead\\'s address, and on the lead.' : 'It goes on your schedule with the lead\\'s address, and on the lead.', body: box,"),
 ("    return W._gcSendPm.appt(id, { date: v('date'), time: v('time'), kind: v('kind'), notes: v('notes') }).then(function(j){\n",
  "    var go = ppl[+v('who')] || null;\n    return W._gcSendPm.appt(id, { date: v('date'), time: v('time'), kind: v('kind'), notes: v('notes'), who: go }).then(function(j){\n"),
 ("'📅 Appointment saved — it is on your schedule'", "'📅 Appointment saved — it is on ' + (go && !go.me ? go.name + '\\'s' : 'your') + ' schedule'"),
 # the saving
 ("    assignee: myName(), assigneeEmail: myEmail(), vendor: '', type: kind,",
  "    assignee: s(obj(o.who).name) || myName(), assigneeEmail: s(obj(o.who).name) ? low(o.who.email) : myEmail(), vendor: '', type: kind,"),
 ("(address ? ' · ' + address : '') + ' (on the schedule)', at);",
  "(address ? ' · ' + address : '') + (s(obj(o.who).name) && !o.who.me ? ' · ' + s(o.who.name) + ' goes' : '') + ' (on the schedule)', at);"),
]
def run(path, need):
    s = open(path, encoding='utf-8').read()
    if MARK in s: print(os.path.basename(path) + ': already patched'); return
    n = 0
    for a, b in R:
        c = s.count(a)
        if need and c != 1: sys.exit('APPTWHO: a place in ' + path + ' was found ' + str(c) + ' times: ' + a[:90])
        if c == 1: s = s.replace(a, b); n += 1
    if n: open(path, 'w', encoding='utf-8').write(s)
    print(os.path.basename(path) + (': patched, ' + str(n) + ' places' if n else ': already patched'))
run(F, True)
if len(sys.argv) < 2:
    for f in ('pmjan_block.js', 'patch_SENDPM_block.html'): run(os.path.join(HERE, f), False)
