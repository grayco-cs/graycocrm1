#!/usr/bin/env python3
"""patch PLANHASJOB: plans built in PlanBuilder have a job matched to them, and if there is none one is made.
index.html: PB.savePlan keeps a plan that is on no job yet in the cloud too (no estimate, never over a plan that is on a job; the same line in
tools/patch_PBEST.block.js); tools/patch_PLANHASJOB.block.js after the PBEST block; the 3D design window of a job lists all its plans by name.
Usage: python3 tools/patch_PLANHASJOB.py [index.html]   (a second run says so and changes nothing)"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'; s = open(p, encoding='utf-8').read()
if '__GC_PLANHASJOB__' in s:
    print('PLANHASJOB: already patched'); sys.exit(0)


def once(t, a, b):
    assert t.count(a) == 1, (t.count(a), a[:100])
    return t.replace(a, b)


SAVE = [("  if (!rec || !rec.id || !rec.pid) return Promise.resolve({ ok: false, why: 'the plan is not tied to a job' });",
         "  if (!rec || !rec.id || !(rec.pid || rec.loose)) return Promise.resolve({ ok: false, why: 'the plan is not tied to a job' });   /* patch PLANHASJOB: loose = on no job yet, kept in the cloud without an estimate */"),
        ("    var i = list.findIndex(function(p){ return p.id === rec.id; }), ex = i >= 0 ? list[i] : null;\n",
         "    var i = list.findIndex(function(p){ return p.id === rec.id; }), ex = i >= 0 ? list[i] : null;\n    if (!rec.pid && ex && s(ex.pid)) return { skip: true, value: { onJob: ex } };   /* patch PLANHASJOB: a job keeps its plan */\n"),
        ("    return PB.upsertEstimate(saved).then(function(est){ return { ok: true, plan:",
         "    if (saved && saved.onJob) return { ok: false, onJob: { id: s(saved.onJob.pid), name: s(saved.onJob.jobName), kind: s(saved.onJob.kind) }, why: 'the plan is on a job already' };\n    if (!saved || !s(saved.pid)) return { ok: !!saved, plan: saved ? { id: saved.id, updatedAt: saved.updatedAt } : undefined };   /* patch PLANHASJOB */\n    return PB.upsertEstimate(saved).then(function(est){ return { ok: true, plan:")]
f = os.path.join(here, 'patch_PBEST.block.js'); b = open(f, encoding='utf-8').read(); new = 'patch PLANHASJOB' not in b
for x, y in SAVE:
    s = once(s, x, y)
    if new:
        b = once(b, x, y)
block = open(os.path.join(here, 'patch_PLANHASJOB.block.js'), encoding='utf-8').read().strip()
i = s.index('</script>', s.index('<script id="gc-patch-pbest">')) + len('</script>'); s = s[:i] + '\n' + block + s[i:]
s = once(s, "    if (cand.length) h += '<div style=\"font-weight:800;font-size:13px;color:#8A5A00;margin:14px 0 2px\">ALREADY IN THIS JOB’S DOCUMENTS</div>'",
         "    if (S.all.length > 1) h += '<div data-d3-plans=\"1\" style=\"font-weight:800;font-size:13px;color:#8A5A00;margin:14px 0 2px\">PLANS ON THIS JOB (' + S.all.length + ')</div>' + S.all.map(function(q){ return row('📐', q.name || 'Plan', (q.by ? 'Saved by ' + who(q.by) + ' · ' : '') + day(q.updatedAt || q.savedAt), null, '<button type=\"button\" data-pb-openplan-id=\"' + esc(q.id) + '\" data-pb-pid=\"' + esc(pid) + '\" style=\"' + B + '\">Open plan</button>'); }).join('');   /* patch PLANHASJOB */\n"
         "    if (cand.length) h += '<div style=\"font-weight:800;font-size:13px;color:#8A5A00;margin:14px 0 2px\">ALREADY IN THIS JOB’S DOCUMENTS</div>'")
s = once(s, "      S.docs = r[0]; S.srv = r[2]; var ids = idsOf(p),", "      S.docs = r[0]; S.srv = r[2]; var ids = idsOf(p); S.all = arr(r[1]).filter(function(q){ return q && !q.archived && s(q.pid) && ids.indexOf(s(q.pid)) >= 0; }).sort(function(a, b){ return s(b.updatedAt).localeCompare(s(a.updatedAt)); }); var")
s = once(s, "S = { docs: [], pick: null, model: null, srv: null };\n  sh.ov.setAttribute", "S = { docs: [], all: [], pick: null, model: null, srv: null };\n  sh.ov.setAttribute")
open(p, 'w', encoding='utf-8').write(s)
if new:
    open(f, 'w', encoding='utf-8').write(b)
print('PLANHASJOB: patched')
