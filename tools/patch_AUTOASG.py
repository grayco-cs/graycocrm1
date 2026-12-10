#!/usr/bin/env python3
r"""Idempotent patch AUTOASG: the lead estimator's auto-assign waits 24 hours, then the end of that work day (owner 12/10).

  "auto assign to estimator after 24 hours and then the end of that day — it used to be end of day, now I want to have more
   time to give it to another PM or estimator."

Before: a commercial lead / bid whose pick is the lead estimator (leadsadm.js estHold, autoEst) was held until 5:00 PM Central of
the work day it came in (lead-hold.js holdUntil; after 5 PM or a weekend → 5 PM the next work day), then the 10-minute server
sweep (bid-alerts.js → bid-inbox.js releaseHolds) gave it to him with the normal "assigned to you" notice / text.
Now: 24 hours after it came in, then 5:00 PM Central THAT work day; 24 h past 5 PM → 5 PM the next work day; a Saturday / Sunday →
Monday 5 PM (lead-hold.js autoUntil / autoDue / dueAt). The server side is edited in the files themselves
(_lib/lead-hold.js, _lib/leadsadm.js, bid-inbox.js); this patch brings index.html along:
  1. the page's copy of lead-hold.js (LEADHOLD-CORE) gets the same edits (isDue / dueItems → dueAt, + the AUTOASG block);
  2. the page's copy of leadsadm.js (word for word) gets the same edit (plan → autoDue);
  3. the lead form's commercial-bid hold (patch CC2) uses autoDue;
  4. the lead card chip / panel: "⏳ Auto-assigns to <name> Tue 5:00 PM" (paused while an office 👤 Give to… waits for an admin);
  5. PORTALSTAGE's 🙋 Pick up never opens before the auto-assign (lead-hold.js pickAt): no suggested person → no earlier than the
     auto-assign time of the lead's clock; a suggested person → one hour after it.
No new timer: the existing 10-minute server sweep assigns; the page's routing pass keeps its old 30-minutes-late fallback.

Usage: python3 tools/patch_AUTOASG.py [index.html]
"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
src = open(path, encoding='utf-8').read()
MARK = '/* __GC_PATCH_AUTOASG__ */'
if MARK in src:
    print('AUTOASG: already patched'); sys.exit(0)

def once(s, old, new, what=''):
    n = s.count(old)
    assert n == 1, ('AUTOASG anchor count != 1', what, n, old[:120])
    return s.replace(old, new)

# ── 1. the page's copy of lead-hold.js: the same edits as the file ──
B, E = '/* LEADHOLD-CORE-BEGIN */\n', '/* LEADHOLD-CORE-END */'
assert src.count(B) == 1 and src.count(E) == 1, 'LEADHOLD-CORE markers'
i, j = src.index(B) + len(B), src.index(E)
core = src[i:j]
lib = open(os.path.join(here, '..', 'netlify', 'functions', '_lib', 'lead-hold.js'), encoding='utf-8').read()
a0 = lib.index('/* ── patch AUTOASG (owner 12/10')
a1 = lib.index('var API = { V: 1, TZ: TZ,')
block = lib[a0:a1]
core = once(core, """function isDue(l, now){ return isHeld(l) && !lsaWait(l) && Date.parse(l.hold.until) <= (typeof now === 'number' ? now : Date.now()); }""",
  """function isDue(l, now){ return isHeld(l) && !lsaWait(l) && !giveWait(l) && dueAt(l) <= (typeof now === 'number' ? now : Date.now()); }   /* patch AUTOASG: dueAt, giveWait */""", 'core isDue')
core = once(core, """    if (Date.parse(it.hold.until) <= t && !lsaWait(it)) assign.push(it);   /* patch LSAFLOW */""",
  """    if (dueAt(it) <= t && !lsaWait(it) && !giveWait(c)) assign.push(it);   /* patch LSAFLOW */   /* patch AUTOASG: dueAt; the office's 👤 Give to… waits for an admin */""", 'core dueItems')
core = once(core, '\nvar API = { V: 1, TZ: TZ,', '\n' + block + 'var API = { V: 1, TZ: TZ,', 'core block')
core = once(core, "releaseFields: releaseFields, dueItems: dueItems };",
  "releaseFields: releaseFields, dueItems: dueItems,\n  autoUntil: autoUntil, autoDue: autoDue, dueAt: dueAt, cameIn: cameIn, isAutoHold: isAutoHold, giveWait: giveWait, pickAt: pickAt, autoLabel: autoLabel, AUTO_H: AUTO_H };   /* patch AUTOASG */", 'core API')
src = src[:i] + core + src[j:]

# ── 2. the page's copy of leadsadm.js (word for word with the file) ──
src = once(src, """  if (r.k === 'bid' && r.field === 'estimator' && C && C.holdUntil) return { r: null, hold: estHold(r, t, 'commercial bid → the lead estimator (theirs at 5 PM unless an Owner assigns it first)', C.holdUntil(t)) };""",
  """  if (r.k === 'bid' && r.field === 'estimator' && C && C.holdUntil) return { r: null, hold: estHold(r, t, 'commercial bid → the lead estimator (theirs 24 h after it came in, at 5 PM that work day, unless an Owner assigns it first)', C.autoDue ? C.autoDue(l, t) : C.holdUntil(t)) };   /* patch AUTOASG */""", 'leadsadm plan')
src = once(src, "\nfunction autoOk(h){", """
/* patch AUTOASG (owner 12/10): the lead estimator's auto-assign is 24 hours after the lead came in, then 5:00 PM that work day (a weekend → Monday 5 PM):
   lead-hold.js autoDue / dueAt (holds stored before keep counting from when the lead came in) */
function autoOk(h){""", 'leadsadm autoOk')

# ── 3. the lead form's commercial-bid hold (patch CC2) ──
src = once(src, """Date.now(), 'commercial bid → the lead estimator (theirs at 5 PM unless an Owner assigns it first)', W._gcLeadHoldCore.holdUntil(Date.now())); } catch (e) {} } }""",
  """Date.now(), 'commercial bid → the lead estimator (theirs 24 h after it came in, at 5 PM that work day, unless an Owner assigns it first)', W._gcLeadHoldCore.autoDue ? W._gcLeadHoldCore.autoDue(z, Date.now()) : W._gcLeadHoldCore.holdUntil(Date.now())); } catch (e) {} } }   /* patch AUTOASG */""", 'CC2 hold')

# ── 4. the chip and the panel line ──
src = once(src, """function when(l){ var h = l && l.hold; if (LA && LA.autoOk(h)) return ' — goes to them at <b>' + esc(C.whenLabel(h.until, Date.now())) + '</b> unless an Owner assigns it first'; return ' — <b>not assigned</b>: an Owner (or the office) assigns it'; }""",
  """function when(l){ var h = l && l.hold; if (LA && LA.autoOk(h)) return aaWhen(l); return ' — <b>not assigned</b>: an Owner (or the office) assigns it'; }
""" + MARK + """ /* patch AUTOASG (owner 12/10): "Auto-assigns to <name> Tue 5:00 PM" — 24 h after the lead came in, then 5 PM that work day */
function aaAt(l){ var h = l && l.hold; try { if (C.dueAt) { var t = C.dueAt(l); if (isFinite(t)) return t; } } catch (e) {} return Date.parse(s(h && h.until)); }
function aaLbl(l){ var t = aaAt(l); try { return C.autoLabel ? C.autoLabel(t, Date.now()) : C.whenLabel(new Date(t).toISOString(), Date.now()); } catch (e) { return '5:00 PM'; } }
function aaWait(l){ return !!(C.giveWait && C.giveWait(l)); }
function aaWhen(l){ if (aaWait(l)) return ' — ⏸ the auto-assign waits: the office asked an admin to give it to <b>' + esc(l.estGive.name) + '</b>';
  return ' — ⏳ <b>Auto-assigns to ' + esc(l.hold.name) + ' ' + esc(aaLbl(l)) + '</b> (24 h after it came in, then 5 PM that work day) unless someone assigns it first'; }
function aaChip(l){ var h = l.hold;
  if (aaWait(l)) return '<span class="gcl-chip warn" data-autoasg="wait" title="' + esc('The office asked an admin to give it to ' + s(l.estGive.name) + ' — the auto-assign waits for that answer') + '">⏸ Auto-assign waits: ' + esc(h.name) + '</span>';
  return '<span class="gcl-chip warn" data-autoasg="1" title="' + esc('Suggested, not applied yet' + (h.why ? ' — ' + h.why : '') + '. Admins can assign it any time; the office can 👤 Give to… with an admin’s OK; any assignment cancels this.') + '">⏳ Auto-assigns to ' + esc(h.name) + ' ' + esc(aaLbl(l)) + '</span>'; }""", 'LEADSADM when')
src = once(src, """    if (held(l)) { var h = l.hold; return '<span class="gcl-chip warn" data-lsadm-sug="1" title=\"""",
  """    if (held(l) && LA && LA.autoOk(l.hold)) return aaChip(l);   /* patch AUTOASG */
    if (held(l)) { var h = l.hold; return '<span class="gcl-chip warn" data-lsadm-sug="1" title=\"""", 'LEADSADM chip')

# ── 5. PORTALSTAGE: 🙋 Pick up never opens before the auto-assign ──
src = once(src, "\nfunction seOpenAt(l){\n", """
/* patch AUTOASG: 🙋 Pick up opens no earlier than the auto-assign (lead-hold.js pickAt): no suggested person → at the auto-assign time of
   the lead's clock at the earliest; a suggested person → one hour after it, so the server's sweep assigns first */
function seOpenAt(l){ var b0 = seOpenAt0(l), C = W._gcLeadHoldCore; if (!b0) return 0; try { return C && C.pickAt ? C.pickAt(l, b0) : b0; } catch (e) { return b0; } }
function seOpenAt0(l){
""", 'seOpenAt')

open(path, 'w', encoding='utf-8').write(src)
print('AUTOASG: patched')
