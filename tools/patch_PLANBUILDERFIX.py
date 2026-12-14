#!/usr/bin/env python3
"""patch PLANBUILDERFIX (owner 12/14: "that plan builder doesn't work and it's very confusing") — the index.html side of maintbuild.js.

  1. 🛠 Maintenance → 🏗 Plan builder draws from window._gcPlanBuilder (maintbuild.js): a step bar
     (1 Property · 2 Services · 3 Plan level · 4 Review & save), one screen at a time, Next / Save plan, Back on every step,
     staff-entered prices only ("Price needed" otherwise). The tab hands its helpers in (PBK) and passes its clicks / changes /
     typing in the builder to it. The old builder code stays in place as the fallback if maintbuild.js does not load.
  2. Active plans also lists the plans waiting for the customer to sign (saved plans were shown nowhere before).
  3. window._gcMaintTab.build(pid) opens the builder for a job; the job page's 🛠 Maintenance button opens that same builder
     (patch x9 openMaint). A job with signed plans still opens its plan card (next visit, visit done, end plan), and its
     quote part becomes one "Quote more plans in the Plan builder" button.
  4. <script src="maintbuild.js" defer> right after the Maintenance tab script.
  tools/mainttab.js is the older source copy of the tab (index.html has moved on since: MAINTSETTINGS); it is not rewritten here.
Idempotent: every anchor is asserted to be there exactly once (inside its own script); a second run prints "already patched".
Usage: python3 tools/patch_PLANBUILDERFIX.py [index.html]"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
MARK = '__GC_PATCH_PLANBUILDERFIX__'
src = open(P, encoding='utf-8').read()
if MARK in src:
    print('PLANBUILDERFIX: already patched'); sys.exit(0)

def block(open_tag):
    i = src.index(open_tag); j = src.index('</script>', i)
    return i, j

def rep_in(i, j, old, new, tag):
    """replace old → new exactly once inside src[i:j]; returns the new end index"""
    global src
    part = src[i:j]
    n = part.count(old)
    assert n == 1, ('PLANBUILDERFIX anchor', tag, n)
    part = part.replace(old, new)
    src = src[:i] + part + src[j:]
    return i + len(part)

# ── 1–3: the Maintenance tab ──
i, j = block('<script id="gc-patch-mainttab">')
j = rep_in(i, j, "function secBuild(){\n  var B = S.B || (S.B = {",
    "/* patch PLANBUILDERFIX: the builder is maintbuild.js (window._gcPlanBuilder); this tab hands it its helpers */\n"
    "function PBK(){ return { S: S, settings: settings, projects: projects, proj: proj, planById: planById, fn: fn, toast: toast, paint: paint, load: load, newProject: newProject }; }\n"
    "function secBuild(){\n  if (W._gcPlanBuilder) return W._gcPlanBuilder.html(PBK());   /* patch PLANBUILDERFIX */\n  var B = S.B || (S.B = {", 'secBuild')
j = rep_in(i, j, "  var sec = t.closest('[data-sec]'); if (sec) { S.sec = sec.getAttribute('data-sec'); paint(); return; }\n",
    "  var sec = t.closest('[data-sec]'); if (sec) { S.sec = sec.getAttribute('data-sec'); paint(); return; }\n"
    "  if (S.sec === 'build' && W._gcPlanBuilder && W._gcPlanBuilder.click(e, PBK())) return;   /* patch PLANBUILDERFIX */\n", 'onClick')
j = rep_in(i, j, "function onChange(e){\n  var t = e.target; if (!t || !t.getAttribute) return;\n",
    "function onChange(e){\n  var t = e.target; if (!t || !t.getAttribute) return;\n"
    "  if (S.sec === 'build' && W._gcPlanBuilder && W._gcPlanBuilder.change(e, PBK())) return;   /* patch PLANBUILDERFIX */\n", 'onChange')
j = rep_in(i, j, "el.addEventListener('click', onClick); el.addEventListener('change', onChange); paint(); load(); },\n  go: function(sec){ S.sec = sec; paint(); }, state: function(){ return S; }, reload: load\n",
    "el.addEventListener('click', onClick); el.addEventListener('change', onChange); el.addEventListener('input', function(e){ if (S.sec === 'build' && W._gcPlanBuilder) W._gcPlanBuilder.input(e, PBK()); }); paint(); load(); },\n"
    "  go: function(sec){ S.sec = sec; paint(); }, state: function(){ return S; }, reload: load,\n"
    "  build: function(pid, o){ if (W._gcPlanBuilder) W._gcPlanBuilder.start(PBK(), Object.assign({ pid: pid }, o || {})); else { S.B = null; S.sec = 'build'; paint(); } }   /* patch PLANBUILDERFIX */\n", 'mount + build')
j = rep_in(i, j, "  if (!L.length) return '<div class=\"card mut\">No signed plans yet. Build one in 🏗 Plan builder, or quote plans on a job (🛠 Maintenance on the job).</div>';\n  return head + ledg + L.map(",
    "  var PW = W._gcPlanBuilder ? W._gcPlanBuilder.waiting(PBK()) : '';   /* patch PLANBUILDERFIX: plans waiting for the customer to sign */\n"
    "  if (!L.length) return PW + '<div class=\"card mut\">No signed plans yet. Make one in 🏗 Plan builder.</div>';\n  return PW + head + ledg + L.map(", 'secActive')
# 4. the script tag, right after the tab's script
src = src[:j] + '</script>\n<script src="maintbuild.js" defer></script>   <!-- ' + MARK + ': the 🏗 Plan builder (Maintenance) — one screen at a time, staff prices only -->' + src[j + len('</script>'):]

# ── 3b: the job page's 🛠 Maintenance (patch x9 openMaint) ──
i = src.index('function openMaint(pid){   /* patch MAINTPLANS')
j = src.index('\nfunction ', i + 30)
j = rep_in(i, j, "function openMaint(pid){   /* patch MAINTPLANS: every plan in the catalog, pick one or more, one Send quote */\n",
    "function openMaint(pid){   /* patch MAINTPLANS: every plan in the catalog, pick one or more, one Send quote */\n"
    "  if (W._gcPlanBuilderFromJob && W._gcPlanBuilderFromJob(pid)) return;   /* patch PLANBUILDERFIX: the one plan builder (🛠 Maintenance) */\n"
    "  var PBX = function(){ try { return !!(W._gcPlanBuilderFromJob && W._gcMaintTab && W._gcMaintCanSee && W._gcMaintCanSee()); } catch (e) { return false; } };\n", 'openMaint')
j = rep_in(i, j, "    return { cs: cs, plans: plans };\n",
    "    if (PBX()) plans = plans.filter(function(pl){ var c = active(cs, pl.id); return c && c.status === 'signed'; });   /* patch PLANBUILDERFIX: quoting is in the Plan builder */\n"
    "    return { cs: cs, plans: plans };\n", 'rows')
j = rep_in(i, j, "  O.body.addEventListener('change', function(e){\n",
    "  var paint0 = paint; paint = function(){ paint0(); if (!PBX()) return;   /* patch PLANBUILDERFIX */\n"
    "    try { var al = O.body.querySelector('[data-allplans]'), q = O.body.querySelector('[data-sendq]'), r = q && q.closest('.gcx9-row'); if (al && al.closest('.gcx9-row')) al.closest('.gcx9-row').remove();\n"
    "      if (r) r.innerHTML = '<button type=\"button\" class=\"gcx9-btn g\" data-pbopen=\"1\">🏗 Quote more plans in the Plan builder</button>'; } catch (e) {} };\n"
    "  O.body.addEventListener('change', function(e){\n", 'paint wrap')
j = rep_in(i, j, "    if (b.hasAttribute('data-allplans')) { showAll = !showAll; paint(); return; }\n",
    "    if (b.hasAttribute('data-allplans')) { showAll = !showAll; paint(); return; }\n"
    "    if (b.hasAttribute('data-pbopen')) { W._gcPlanBuilderFromJob(pid, true); return; }   /* patch PLANBUILDERFIX */\n", 'pbopen')

open(P, 'w', encoding='utf-8').write(src)
print('PLANBUILDERFIX: patched')
