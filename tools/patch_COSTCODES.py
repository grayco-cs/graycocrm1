#!/usr/bin/env python3
"""patch COSTCODES — cost codes on jobs: Budget vs Committed vs Actual vs Remaining by code, with an early warning.

  python3 tools/patch_COSTCODES.py [index.html]

  · tools/costcodes_core.js  → <script id="gc-patch-costcodes-core">  (window._gcCostCodesCore: the list, the math, the CSV)
  · tools/costcodes_tail.js  → <script id="gc-patch-costcodes">       (window._gcCostCodes: 🧰 Job tools → 💲 Cost codes,
    💎 → Jobs over budget / Cost-code list)
  · tools/costcodes_labor.js → <script id="gc-patch-costcodes-labor"> (window._gcClockJob: the time clock's job picker —
    ⏱ On: <job> · Switch; the $ is worked out by netlify/functions/costcodes-labor.js, never on the page)
    all three right after the HOMEDUP script (re-run: the scripts are replaced with the files' current text);
  · the time clock no longer clocks a person out when the page closes (owner 12/13);
  · the page's key classes (__GC_SEC2 ADMINWRITE) learn "gc_cost_codes" — admins write it, every staff member reads it
    (docs/costcodes.sql does the same in the database).
Every step is guarded by its own marker; a second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

def part(name, must):
    t = open(os.path.join(HERE, name), encoding='utf-8').read().rstrip('\n')
    assert '</script' not in t.lower(), 'no </script> inside ' + name
    assert must in t, name
    return t
core = part('costcodes_core.js', 'patch COSTCODES')
tail = part('costcodes_tail.js', 'patch COSTCODES')
labor = part('costcodes_labor.js', 'patch COSTCODES')

def rep(old, new, mark):
    global src
    if mark in src:
        return
    assert src.count(old) == 1, (mark, src.count(old))
    src = src.replace(old, new)

# 1. the key class: gc_cost_codes is admin-written (the database rule is docs/costcodes.sql)
rep("'gc_roles', 'gc_bid_fit_profile'];   /* + patch PMG, + patch ROLEADMIN, + patch BIDFULL */",
    "'gc_roles', 'gc_bid_fit_profile', 'gc_cost_codes'];   /* + patch PMG, + patch ROLEADMIN, + patch BIDFULL, + patch COSTCODES */",
    "'gc_bid_fit_profile', 'gc_cost_codes']")

# 1b. owner 12/13: crew stay clocked in when they close / reload the app — no clock-out on page close any more. Clock-out is the
#     ⏱ sheet's "Clock out for today", a texted "out" (TEXTOUT) or the automatic end-of-day clock-out (STAYIN, server, every
#     2 min); a punch still open from an earlier day is closed at 5 PM on the next open and flagged (tools/costcodes_labor.js).
rep("  window.addEventListener('beforeunload', function(){ try{ clockOutToday(); }catch(e){} });",
    "  /* patch COSTCODES (owner 12/13): no clock-out when the app is closed or reloaded — crew stay clocked in (⏱ Clock out / text \"out\" / the automatic end-of-day clock-out) */",
    "patch COSTCODES (owner 12/13): no clock-out when the app is closed")

# 1c. owner 12/13: the field ⏱ "Clock out" tile (Site Book day started, not ended) ends the day AND closes the time-clock punch
#     (window._gcClockJob.tileOut, tools/costcodes_labor.js); "Clock in" and the rest of the tile are unchanged
rep("  clock:     { ic: '⏱', l: clockLabel, job: true, run: function(p){ var go = function(q, sfOk){",
    "  clock:     { ic: '⏱', l: clockLabel, job: true, run: function(p){ try { var d0 = dayOf(p.id), em0 = W._gcPayEm && W._gcPayEm.openPunch && W._gcPayEm.openPunch(); if (!em0 && d0.started && !d0.ended && W._gcClockJob && W._gcClockJob.tileOut && W._gcClockJob.tileOut(p.id)) return; } catch (e0) { warn(e0); }   /* patch COSTCODES: Clock out = end the day + clock out (before the after-hours call-out question) */\n    var go = function(q, sfOk){",
    "patch COSTCODES: Clock out = end the day + clock out")

# 2. the two scripts, after the HOMEDUP script
def put(tag, body, after):
    global src
    if tag in src:
        a = src.index(tag) + len(tag); b = src.index('\n</script>', a)
        if src[a:b] != body:
            src = src[:a] + body + src[b:]
        return
    assert src.count(after) == 1, (after, src.count(after))
    a = src.index(after); b = src.index('\n</script>', a) + len('\n</script>')
    src = src[:b] + '\n' + tag + body + '\n</script>' + src[b:]

T1 = '<script id="gc-patch-costcodes-core">\n'
T2 = '<script id="gc-patch-costcodes">\n'
put(T1, core, '<script id="gc-patch-homedup">\n')
T3 = '<script id="gc-patch-costcodes-labor">\n'
put(T2, tail, T1)
put(T3, labor, T2)

if src == orig:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src)
print('COSTCODES ok')
