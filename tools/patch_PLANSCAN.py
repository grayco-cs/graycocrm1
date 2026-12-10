# PLANSCAN (owner: "scan city planning commissions every week for what jobs are being planned and going through the steps —
# anything within 150 miles of Memphis, Little Rock and Nashville").
# Leads gets one more toolbar button, "🏛 Planning pipeline" (same row as Board / List / Calendar / 🏗 Permitted jobs), drawn by the
# hub itself, for admins, the office and estimators only (window._gcPlanScan.canSee — by role, never by name). The screen itself is
# tools/planscan_block.html (window._gcPlanScan.mount): projects found in planning-commission / BZA / design-review / council agendas
# and minutes, their step history, filters, "Make a lead", "Not for us", and the coverage panel. Data: netlify/functions/plan-scan.js.
# The automations registry line 'planning_scan' (netlify/functions/_lib/automations.js) is mirrored into the AUTOREG block.
# Usage: python3 tools/patch_PLANSCAN.py   (from the repo root; each anchor must occur exactly once; a second run says so and changes nothing)
import os, sys
p = 'index.html'; s = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_PLANSCAN__'
if MARK in s:
    print('PLANSCAN: already patched'); sys.exit(0)

def once(a, b):
    global s
    n = s.count(a)
    assert n == 1, (n, a[:90])
    s = s.replace(a, b)

here = os.path.dirname(os.path.abspath(__file__))
block = open(os.path.join(here, 'planscan_block.html'), encoding='utf-8').read().strip()
assert MARK in block and block.startswith('<script id="gc-patch-planscan">')

# 1. the toolbar button
once("VIEWS.push(['permits', '🏗 Permitted jobs']);",
     "VIEWS.push(['permits', '🏗 Permitted jobs']);\nVIEWS.push(['planning', '🏛 Planning pipeline']);   /* PLANSCAN */")

# 2. who sees it, and its frame (kept between visits like Permitted jobs)
once("function pjFrame(hub){",
     """/* PLANSCAN: 🏛 Planning pipeline — admins, the office, estimators (window._gcPlanScan.canSee) */
function plOk(){ try { var P = W._gcPlanScan; return !!(P && typeof P.mount === 'function' && (typeof P.canSee !== 'function' || P.canSee())); } catch (e) { return false; } }
function plFrame(hub){
  var on = UI.v === 'planning' && view() === 'leads' && !!hub && plOk(), w = D.getElementById('gcl-ps-wrap');
  if (!on) { if (w) w.style.display = 'none'; return; }
  if (!w) { w = D.createElement('div'); w.id = 'gcl-ps-wrap'; w.setAttribute('data-gc-keep', '1'); }
  if (w.previousElementSibling !== hub) hub.parentNode.insertBefore(w, hub.nextSibling);
  if (w.style.display) w.style.display = '';
  try { W._gcPlanScan.mount(w); } catch (e) { warn(e); }
}
function pjFrame(hub){""")

# 3. the hub: full-page view, the button filter
once("out = UI.v === 'outreach' || UI.v === 'roofscout' || UI.v === 'permits';",
     "out = UI.v === 'outreach' || UI.v === 'roofscout' || UI.v === 'permits' || UI.v === 'planning';   /* PLANSCAN */")
once("&& (v[0] !== 'permits' || pjOk()); });",
     "&& (v[0] !== 'permits' || pjOk()) && (v[0] !== 'planning' || plOk()); });   /* PLANSCAN */")

# 4. the draw: fall back to the list when not allowed; show / hide the frame
once("  if (UI.v === 'permits' && !pjOk()) UI.v = 'list';   /* PERMTAB */\n",
     "  if (UI.v === 'permits' && !pjOk()) UI.v = 'list';   /* PERMTAB */\n  if (UI.v === 'planning' && !plOk()) UI.v = 'list';   /* PLANSCAN */\n")
once("  try { pjFrame(hub); } catch (e) { warn(e); }   /* PERMTAB */\n",
     "  try { pjFrame(hub); } catch (e) { warn(e); }   /* PERMTAB */\n  try { plFrame(hub); } catch (e) { warn(e); }   /* PLANSCAN */\n")

# 5. the automations registry (word for word as netlify/functions/_lib/automations.js)
reg = open(os.path.join(here, '..', 'netlify', 'functions', '_lib', 'automations.js'), encoding='utf-8').read()
line = [l for l in reg.split('\n') if l.lstrip().startswith("['planning_scan',")]
assert len(line) == 1
pw = [l for l in s.split('\n') if l.lstrip().startswith("['permit_watch',")]
assert len(pw) == 1
once(pw[0] + '\n', pw[0] + '\n' + line[0] + '\n')

# 6. the screen itself, after the Permitted jobs tab script
i = s.find('<script id="gc-patch-permtab2">'); assert i > 0 and s.count('<script id="gc-patch-permtab2">') == 1
j = s.find('</script>', i); assert j > 0
s = s[:j + 9] + '\n' + block + '\n' + s[j + 9:]

open(p, 'w', encoding='utf-8').write(s)
print('PLANSCAN: patched')
