#!/usr/bin/env python3
"""patch DRIVETIMES (owner 12/14, Schedule list screenshot) — the CRM page (index.html) side of drivetimes.js.

  1. The Schedule list's "🚗 Leave by" chip (patch SCHEDPLUS paintList) is asked of window._gcDriveTimes.listChip(row, day): only on the
     person's own view (👤 My Schedule / 🔒 Personal Only), only on their own route stops (meetings, visits, inspections, appointments —
     never Start / Finish / Project Start markers, all-day, FYI, bid due, other people's rows), from home first, road drive times.
  2. The 🚗 Drive times card shows MY route only (drivetimes.js cardHtml) and only on my own view; the button hides on the company views.
  3. The "straight-line distance × 1.4 at 35 mph" wording is gone from the page (the ≈ estimate is labelled "≈ estimate").
  4. window._gcSchedPlus also hands out placeOf / tmin / hm (drivetimes.js reads the entry's place the same way as before).
  5. <script src="drivetimes.js" defer> after filedl.js.
Idempotent: every anchor is asserted to be there exactly once; a second run prints "already patched".
Usage: python3 tools/patch_DRIVETIMES.py [index.html]"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
MARK = '__GC_PATCH_DRIVETIMES__'
src = open(P, encoding='utf-8').read()
if MARK in src:
    print('DRIVETIMES: already patched'); sys.exit(0)

def rep(old, new, tag):
    global src
    n = src.count(old)
    assert n == 1, ('DRIVETIMES anchor', tag, n)
    src = src.replace(old, new)

# 1. the list chip
i = src.index("    if (rs.length && tmin(rs[0].time) != null) {\n      if (!drive[day]) { drive[day] = {};")
j = src.index("\n    }\n", i) + len("\n    }\n")
old = src[i:j]
assert "straight-line" in old and old.count('\n') == 4, ('DRIVETIMES list block', old[:200])
rep(old, "    if (rs.length && W._gcDriveTimes) html += W._gcDriveTimes.listChip(rs[0], day);   /* __GC_PATCH_DRIVETIMES__: my own view + my route stops only, from home, road times */\n", 'list chip')

# 2. the card + the button
rep("  if (!bar || !DRV.open) { if (card) card.remove(); return; }\n",
    "  var DT = W._gcDriveTimes, mineOn = !DT || DT.personal(), dbtn = bar && bar.querySelector('[data-sp-drvopen]');   /* patch DRIVETIMES: only on my own schedule */\n"
    "  if (dbtn && dbtn.style.display !== (mineOn ? '' : 'none')) dbtn.style.display = mineOn ? '' : 'none';\n"
    "  if (!bar || !DRV.open || !mineOn) { if (card) card.remove(); return; }\n", 'card gate')
rep("  var data = driveDay(DRV.day), sig = DRV.day + JSON.stringify(",
    "  var data = DT ? [] : driveDay(DRV.day), sig = DT ? 'dt:' + DT.sig(DRV.day) : DRV.day + JSON.stringify(", 'card sig')
rep("""  card.innerHTML = '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><b>🚗 Drive times</b>""",
    """  if (DT) { card.innerHTML = DT.cardHtml(DRV.day); return; }   /* patch DRIVETIMES */\n  card.innerHTML = '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><b>🚗 Drive times</b>""", 'card html')

# 3. the wording
rep("""<span class="mut">≈ estimate: straight-line distance × 1.4 at 35 mph, from the map points already in the CRM. Each person’s timed stops.</span>""",
    """<span class="mut">≈ estimate</span>""", 'card words')
rep("""time than the drive. Straight-line distance × 1.4 at 35 mph, always marked "≈".""",
    """time than the drive. patch DRIVETIMES (owner 12/14): drivetimes.js — My Schedule only, my route stops only, from my home address, road drive times (server drive-time.js), "≈ estimate" until that is set up.""", 'header words')

# 4. exports
rep("  driveDay: driveDay, driveMin: driveMin, miles: miles,",
    "  driveDay: driveDay, driveMin: driveMin, miles: miles, placeOf: placeOf, tmin: tmin, hm: hm,   /* patch DRIVETIMES */\n ", 'exports')

# 5. the script (r232: on main the FILEDL comment already moved off that line — POSTFILESMODAL — so fall back to the bare tag)
if '__GC_PATCH_DRIVETIMES__: drive times' not in src and src.count("""<script src="filedl.js" defer></script>   <!-- patch FILEDL: job file rows open / download whatever their record shape -->\n""") == 0:
    rep("""<script src="filedl.js" defer></script>\n""",
        """<script src="filedl.js" defer></script>\n<script src="drivetimes.js" defer></script>   <!-- __GC_PATCH_DRIVETIMES__: drive times on My Schedule only, from home, road times -->\n""", 'script')
else:
  rep("""<script src="filedl.js" defer></script>   <!-- patch FILEDL: job file rows open / download whatever their record shape -->\n""",
    """<script src="filedl.js" defer></script>   <!-- patch FILEDL: job file rows open / download whatever their record shape -->\n<script src="drivetimes.js" defer></script>   <!-- __GC_PATCH_DRIVETIMES__: drive times on My Schedule only, from home, road times -->\n""", 'script')

assert 'straight-line distance × 1.4' not in src and '≈ straight-line × 1.4' not in src
open(P, 'w', encoding='utf-8').write(src)
print('DRIVETIMES: patched ' + P)
