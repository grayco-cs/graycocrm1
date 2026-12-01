#!/usr/bin/env python3
"""patch NOTIFYPROF (owner 12/1): 🔔 Notifications & approvals on each employee's profile; the 📱 Text alerts card saves only the rows
it changed (stamped _fe, never a whole list from an old copy); GrayCo Field 🔔 Notifications for everyone (their own); the
"<name> has no cell number" note after an assignment. Every anchor must be found exactly once.
Usage: python3 tools/patch_NOTIFYPROF.py [index.html]"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_NOTIFYPROF__'
if MARK in src:
    print('already patched'); sys.exit(0)
block = open(os.path.join(here, 'notifyprof_block.js'), encoding='utf-8').read()

def rep(a, b):
    global src
    n = src.count(a)
    assert n == 1, ('anchor count %d (want 1)' % n, a[:120])
    src = src.replace(a, b)

# 1. the new script, right after the 📱 Text alerts card's script
rep("try { console.log('[GC] 📱 Text alerts to cell phones: ⚙ Admin → 📱 Text alerts (patch SMSALERT) — _gcSmsAlerts'); } catch (e) {}\n})();\n</script>\n",
    "try { console.log('[GC] 📱 Text alerts to cell phones: ⚙ Admin → 📱 Text alerts (patch SMSALERT) — _gcSmsAlerts'); } catch (e) {}\n})();\n</script>\n" + block)

# 2. the card: a snapshot of what it showed (only the rows changed are sent, each stamped _fe)
rep("    box.onchange = function(ev){ var tr = ev.target && ev.target.closest && ev.target.closest('.gcsa-row'); if (tr && ev.target.getAttribute('data-k') === 'on') tr.style.background = ev.target.checked ? '#fff' : '#f8fafc'; };",
    "    var snap = function(){ var o0 = {}, f0 = readForm(box).people; Object.keys(f0).forEach(function(e){ o0[e] = JSON.stringify(f0[e]); }); box.__gcsa0 = o0; };   /* patch NOTIFYPROF */\n"
    "    snap();\n"
    "    box.onchange = function(ev){ var tr = ev.target && ev.target.closest && ev.target.closest('.gcsa-row'); if (tr && ev.target.getAttribute('data-k') === 'on') tr.style.background = ev.target.checked ? '#fff' : '#f8fafc'; };")
rep("      var v = readForm(box), bad = Object.keys(v.people).filter(function(e){ var p = v.people[e]; return p.on && !p.hasPhone; });",
    "      /* patch NOTIFYPROF (SYNC rules): only the rows changed here are sent, each stamped _fe — the server merges them one by one and a\n"
    "         row someone saved later (an employee's profile) is never overwritten from this copy */\n"
    "      var v0 = readForm(box), v = { people: {} }, at0 = new Date().toISOString();\n"
    "      Object.keys(v0.people).forEach(function(e){ if (JSON.stringify(v0.people[e]) !== (box.__gcsa0 || {})[e]) { v.people[e] = v0.people[e]; v.people[e]._fe = at0; } });\n"
    "      if (!Object.keys(v.people).length) { toast('Nothing changed.'); return; }\n"
    "      var bad = Object.keys(v.people).filter(function(e){ var p = v.people[e]; return p.on && !p.hasPhone; });")
rep("        if (r && r.ok) { if (DATA) DATA.settings = r.settings; toast('✅ Text alerts saved.'); } else toast('Not saved: ' + s(r && r.error), true);",
    "        if (r && r.ok) { if (DATA) DATA.settings = r.settings; try { snap(); } catch (e) {} toast('✅ Text alerts saved.'); } else toast('Not saved: ' + s(r && r.error), true);")
rep("      + (set.defaults ? '<div style=\"font-size:12px;color:#075985;margin-top:6px\">These are the starting settings",
    "      + '<div style=\"font-size:12px;color:#334155;margin-top:6px\">🔔 Each person\\'s full settings — e-mail switches, commercial / residential / Google LSA leads, the approvals they handle, the 📨 welcome text: ⚙ Admin → 👤 Employees → 👁 Profile → <b>🔔 Notifications &amp; approvals</b> (the same settings as this card). A Project Manager or Estimator with no switch chosen gets “Assigned to me” by default.</div>'   /* patch NOTIFYPROF */\n"
    "      + (set.defaults ? '<div style=\"font-size:12px;color:#075985;margin-top:6px\">These are the starting settings")

# 3. GrayCo Field → ⚙ Settings → 🔔 Notifications: everyone sees and changes their own (the profile section), not just admins / office
rep("sec('notif', '🔔 Notifications', ao ? '<div data-box=\"notif\"></div>' : '<div class=\"gcfp-mut\">Which text alerts you get (new leads, emergencies, approvals, messages) and your quiet hours are set by the office — ask Wesley or the office to change them.</div>')",
    "sec('notif', '🔔 Notifications', '<div data-box=\"notif\"></div>')   /* patch NOTIFYPROF: everyone — their own switches (not their approval duties) */")
rep("function notifBox(box){\n  var me = myEmail(); box.innerHTML = '<div class=\"gcfp-mut\">Loading your text alerts…</div>';",
    "function notifBox(box){\n  if (W._gcNotifProf && W._gcNotifProf.render) { W._gcNotifProf.render(box, myEmail(), { self: true }); return; }   /* patch NOTIFYPROF: one row per person (texts.js ?nprefs=1) */\n  var me = myEmail(); box.innerHTML = '<div class=\"gcfp-mut\">Loading your text alerts…</div>';")

# 4. the assignment answers: "<name> has no cell number — add it in their profile to text them"
rep("if (l) fn('bid-inbox?notify=1', { body: { lead: l } }).catch(function(){});",
    "if (l) fn('bid-inbox?notify=1', { body: { lead: l } }).then(function(r){ try { if (W._gcNoCellNote) W._gcNoCellNote(r, name); } catch (e) {} }).catch(function(){});   /* patch NOTIFYPROF */")
rep("      fn('bid-inbox?notify=1', { lead: x });\n",
    "      fn('bid-inbox?notify=1', { lead: x }).then(function(r){ try { if (W._gcNoCellNote) W._gcNoCellNote(r, s(x.hold && x.hold.name)); } catch (e) {} });   /* patch NOTIFYPROF */\n")
rep("    try { W.fetch('/.netlify/functions/bid-inbox?notify=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lead: lead }), cache: 'no-store' }).catch(function(){}); } catch (e) {}",
    "    try { W.fetch('/.netlify/functions/bid-inbox?notify=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lead: lead }), cache: 'no-store' }).then(function(r){ return r.json(); }).then(function(r){ try { if (W._gcNoCellNote) W._gcNoCellNote(r, assigneeOf(l)); } catch (e) {} }).catch(function(){}); } catch (e) {}   /* patch NOTIFYPROF */")

open(path, 'w', encoding='utf-8').write(src)
print('patched NOTIFYPROF')
