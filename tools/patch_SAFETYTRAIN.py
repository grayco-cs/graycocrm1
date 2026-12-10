#!/usr/bin/env python3
"""patch SAFETYTRAIN — GrayCo Restoration Safety Program in the CRM (courses, job safety docs, papers EN/ES).
Idempotent: asserts each anchor once, adds marker id="gc-patch-safetytrain", prints "already patched" on rerun.
Usage: python3 tools/patch_SAFETYTRAIN.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = 'id="gc-patch-safetytrain"'
if MARK in src:
    print('already patched'); sys.exit(0)
def once(a, b):
    global src
    n = src.count(a)
    assert n == 1, 'anchor found %d times: %r' % (n, a[:90])
    src = src.replace(a, b)
# 1 · TRAIN: keep the safety course's extra fields when RESTOTRAIN's list is mapped into modules
once("order: 70 + i, parts: x.parts, cos: x.cos });",
     "order: 70 + i, parts: x.parts, cos: x.cos, safety: x.safety, files: x.files, encouraged: x.encouraged, gate: x.gate, lang: x.lang });   /* patch SAFETYTRAIN */")
# 2 · the course card top: EN / ES, the PDFs, encouraged / before the first restoration job
once("if (m.intro) h += '<div class=\"gctr-intro\">' + md(m.intro) + '</div>';",
     "if (m.safety && W._gcSafety) h += W._gcSafety.courseTop(m);   /* patch SAFETYTRAIN */\n    if (m.intro) h += '<div class=\"gctr-intro\">' + md(m.intro) + '</div>';")
# 3 · the acknowledgment part is ticked by signing, not by the box
once("(p.quiz && !dn ? ' disabled title=\"Pass the quiz to tick this\"' : '')",
     "(p.quiz && !dn ? ' disabled title=\"Pass the quiz to tick this\"' : p.ack && !dn ? ' disabled title=\"Sign below to tick this\"' : '')")
# 4 · after each part: signing, the trainer's sign-off, yearly refreshers
once("(p.quiz && W.__GC_TRAIN_QUIZ__ ? W.__GC_TRAIN_QUIZ__(key, p.quiz, dn) : '')",
     "(p.quiz && W.__GC_TRAIN_QUIZ__ ? W.__GC_TRAIN_QUIZ__(key, p.quiz, dn) : '') + (m.safety && W._gcSafety ? W._gcSafety.partExtra(m, p, key, dn, r) : '')")
# 5 · the Training header: EN / ES + 🦺 Safety program
once("tb.innerHTML = h;", "tb.innerHTML = h; try { if (W._gcSafety) W._gcSafety.trainDecor(tb); } catch (e) {}   /* patch SAFETYTRAIN */")
# 6 · 👥 Team roles: the Safety Coordinator seat
once("+ (typeof W._gcOwnersHtml === 'function' ? W._gcOwnersHtml() : '')",
     "+ (typeof W._gcOwnersHtml === 'function' ? W._gcOwnersHtml() : '') + (typeof W._gcSafetyRoleHtml === 'function' ? W._gcSafetyRoleHtml() : '')")
# 7 · field ⏱ clock-in / start on a job: Block or Warn
once("var go = function(q){ var d = dayOf(q.id); if (!d.started) {",
     "var go = function(q, sfOk){ if (!sfOk && W._gcSafety && W._gcSafety.startGuard && W._gcSafety.startGuard(q, function(x){ go(x, true); })) return;   /* patch SAFETYTRAIN */\n        var d = dayOf(q.id); if (!d.started) {")
# 8 · the daily log: a "Safety" section (the commercial daily safety check, stored on the log as safetyCheck)
once("'portalPostedBy', 'vlSavedAt'];   /* VOICELOG */ return setIn(pid, 'logs', id",
     "'portalPostedBy', 'vlSavedAt', 'safetyCheck'];   /* VOICELOG + SAFETYTRAIN */ return setIn(pid, 'logs', id")
once("f('safety', 'Safety notes', lg.safety, 'textarea', dis) + '</div>' +",
     "f('safety', 'Safety notes', lg.safety, 'textarea', dis) + '</div>' + (W._gcSafetyLogHtml ? W._gcSafetyLogHtml(p, lg) : '') + /* SAFETYTRAIN */")
# 9 · 📁 Company documents → Safety: the owner's two PDFs (appended, so the existing entries keep their ids)
once('"What to buy for one portable decon unit; vendors and prices to fill in."]].forEach(function(x, i){ E.push({ id: \'envdocs_\' + i',
     '"What to buy for one portable decon unit; vendors and prices to fill in."], ["safety", "/company-docs/5b7e2c90d41a8f36/GrayCo_Restoration_Safety_Program.pdf", "GrayCo Restoration Safety Program (owner 12/10)", "Water, fire and mold restoration: JHA, PPE, respirators, HazCom, bloodborne pathogens, lead / asbestos / mold, site safety, emergencies, incidents, records. The 🎓 course follows it section by section."], ["safety", "/company-docs/5b7e2c90d41a8f36/HST_Study_Guide.pdf", "HST Study Guide (IICRC Health & Safety Technician prep)", "Optional study guide with 18 practice questions — the 🎓 HST Study Guide course."]].forEach(function(x, i){ E.push({ id: \'envdocs_\' + i')
block = open(os.path.join(HERE, 'safetytrain_block.js'), encoding='utf-8').read()
assert '</script' not in block
src = src.rstrip('\n') + '\n<script src="safety-core.js"></script>   <!-- SAFETYTRAIN: the content, papers and job rules (the server requires the same file) -->\n<script ' + MARK + '>\n/* __GC_PATCH_SAFETYTRAIN__ */\n' + block.rstrip('\n') + '\n</script>\n'
open(path, 'w', encoding='utf-8').write(src)
print('patched SAFETYTRAIN')
