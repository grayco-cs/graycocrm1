#!/usr/bin/env python3
"""patch SCHEDREVIEW (owner 12/13 — the scheduling review decisions) — the CRM page (index.html) side.

  1. Google Calendar is ONE-WAY (decision 1): the "Two-way sync (enter in Google Calendar, flows to CRM)" section and its
     "Connect Google Calendar" button are gone from the phone-calendar feed screen (the import, gcal-sync.js, is removed on the
     server). The feed link (CRM schedule -> the staff phone calendar) stays. "Connect Google" for Docs / Gmail stays.
  2. 🌧 Weather day (decisions 3 + 4): after a save, SCHEDPLUS fires `gc:weatherday` with the moves; schedreview.js asks the server for
     ONE note card (subs + customers) on the PM's Approvals. The panel's words say so (it no longer says "Nobody is told").
  3. 📅 Sub schedules (decision 2): entries waiting for the PM (a new pick, or a change of an approved one) are listed there too, with
     ✅ Approve · 📅 Move · ✖ Decline (schedreview.js). A pending pick is never filed on the schedule (the server lists it as 'pending').
  4. The schedule view each person picked last (decision 8): Home (HOMEDUP v2 Mine / Company / a person), the Dashboard card (Mine /
     Company) and the PM phone schedule (Mine / All) read and save it through window._gcSchedView (schedreview.js; per signed-in person,
     this browser). First time / signed out: My schedule.
  5. ⚡ Automations: the appt_confirmations and sub_schedule_texts rows (the word-for-word copy of netlify/functions/_lib/automations.js).
  6. <script src="schedreview.js" defer> after the Approvals inbox.
Idempotent: every anchor is asserted to be there exactly once; a second run prints "already patched".
Usage: python3 tools/patch_SCHEDREVIEW.py [index.html]"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
MARK = '__GC_PATCH_SCHEDREVIEW__'
src = open(P, encoding='utf-8').read()
if MARK in src:
    print('SCHEDREVIEW: already patched'); sys.exit(0)

def rep(old, new, tag):
    global src
    n = src.count(old)
    assert n == 1, ('SCHEDREVIEW anchor', tag, n)
    src = src.replace(old, new)

# 1. the two-way Google Calendar section (one-way only)
rep("""'<div style="margin-top:14px;padding-top:14px;border-top:1px solid #1e3a5f;"><div style="color:#f0c451;font-weight:700;font-size:13px;margin-bottom:6px;">Two-way sync (enter in Google Calendar, flows to CRM)</div><div style="color:#9fc4e8;font-size:12px;margin-bottom:8px;">Connect your Google Calendar so events you add there flow INTO the CRM schedule.</div><button onclick="if(window._gcConnectGoogleCal)window._gcConnectGoogleCal()" style="width:100%;padding:10px;border-radius:8px;border:none;background:#4285f4;color:#fff;font-weight:700;cursor:pointer;">Connect Google Calendar</button></div>';""",
    """'<div data-gc-oneway="1" style="margin-top:12px;color:#9fc4e8;font-size:12px;">One-way: the CRM schedule shows on your phone calendar. Enter and change schedule items in the CRM (events added in Google Calendar do not come back in).</div>';   /* __GC_PATCH_SCHEDREVIEW__ (owner 12/13): Google Calendar is one-way — the never-run two-way import is removed */""",
    'two-way section')

# 2. the weather day: the words + the event for the note card
rep("""logged on the job as “Weather day”. Nobody is told.</div>';""",
    """logged on the job as “Weather day”. After you save, ONE short note to the affected subs and customers goes on the PM\\u2019s Approvals — nothing is sent until the PM approves it.</div>';""",
    'weather words')
rep("""' moved +1 work day. Nobody was told.' : 'Nothing moved.';""",
    """' moved +1 work day. A short note to the affected subs / customers is on Approvals for the PM (nothing sent yet).' : 'Nothing moved.';
    try { if (toks.length) W.dispatchEvent(new CustomEvent('gc:weatherday', { detail: { day: st.day, jobs: (st.plans || []).filter(function(x){ return x.P.moves.length; }).map(function(x){ return { pid: x.J.pid, moves: x.P.moves.map(function(m){ return { id: m.id, t: m.t, a: m.a, a2: m.a2, b: m.b || '', b2: m.b2 || '' }; }) }; }) } })); } catch (e) {}   /* patch SCHEDREVIEW: the note card (schedreview.js) */""",
    'weather event')

# 3. 📅 Sub schedules lists the entries waiting for the PM too
rep("""  return arr(ST.entries).filter(function(e){ var p = proj(e.pid); return e && e.status === 'active' && p && passCo(p)""",
    """  return arr(ST.entries).filter(function(e){ var p = proj(e.pid); return e && (e.status === 'active' || e.status === 'pending') && p && passCo(p)""",
    'sub sheet pending')
rep("""    var n = visibleEntries().filter(function(e){ return !e.confirmed; }).length;""",
    """    var n = visibleEntries().filter(function(e){ return !e.confirmed || e.waiting; }).length;   /* patch SCHEDREVIEW: + waiting for approval */""",
    'sub sheet count')

# 4. the remembered views
LAZY = """(function(surface, dflt){ var o = { _v: null }; Object.defineProperty(o, 'v', { enumerable: true, get: function(){ if (o._v != null) return o._v; var V = window._gcSchedView, g = dflt; try { if (V) g = V.get(surface, dflt) || dflt; } catch (e) {} if (V && V.ready()) o._v = g; return g; }, set: function(x){ o._v = x; try { if (window._gcSchedView) window._gcSchedView.set(surface, String(x || dflt)); } catch (e) {} } }); return o; })"""
rep("""var HDV = { v: 'me' };""", """var HDV = """ + LAZY + """('home', 'me');   /* patch SCHEDREVIEW: each person's last choice (window._gcSchedView), first time My schedule */""", 'HDV')
rep("""var DV = { v: 'me' };""", """var DV = """ + LAZY + """('dash', 'me');   /* patch SCHEDREVIEW: each person's last choice */""", 'DV')
rep("""var SV = { view: 'day', day: '', who: 'mine' };""",
    """var SV = { view: 'day', day: '' }; (function(){ var o = """ + LAZY + """('pmphone', 'mine'); Object.defineProperty(SV, 'who', { enumerable: true, get: function(){ return o.v; }, set: function(x){ o.v = x; } }); })();   /* patch SCHEDREVIEW: the PM phone schedule's Mine / All — each person's last choice */""",
    'SV')

# 5. the automations rows (word for word from netlify/functions/_lib/automations.js)
auto = open(os.path.join(root, 'netlify', 'functions', '_lib', 'automations.js'), encoding='utf-8').read()
for k in ['appt_confirmations', 'sub_schedule_texts']:
    new = [l for l in auto.split('\n') if l.startswith("  ['" + k + "',")]
    assert len(new) == 1 and 'SCHEDREVIEW' in new[0], ('SCHEDREVIEW automations row', k)
    old = [l for l in src.split('\n') if l.startswith("  ['" + k + "',")]
    assert len(old) == 1, ('SCHEDREVIEW page row', k, len(old))
    rep(old[0] + '\n', new[0] + '\n', 'row ' + k)

# 6. the script
rep("""<script src="apprinbox.js" defer></script>   <!-- patch APPRINBOX: the Approvals inbox -->\n""",
    """<script src="apprinbox.js" defer></script>   <!-- patch APPRINBOX: the Approvals inbox -->\n<script src="schedreview.js" defer></script>   <!-- __GC_PATCH_SCHEDREVIEW__: forecast, weather-day note, sub picks wait for the PM, remembered schedule view -->\n""",
    'script')

open(P, 'w', encoding='utf-8').write(src)
print('SCHEDREVIEW: patched ' + P)
