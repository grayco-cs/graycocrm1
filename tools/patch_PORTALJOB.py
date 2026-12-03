#!/usr/bin/env python3
"""Idempotent patch PORTALJOB (owner 12/3): "If I change a customer's portal, that means for all the customer's jobs. If I want to
edit only the job and not all the customer's portal with that feature, let me click a little button when editing it."
- 👤 What the customer sees (✏️ Edit portal): changes go to ALL of the customer's jobs (gc_kv gc_portal_cust, server
  netlify/functions/portal-cfg.js); the "Only this job" switch saves the job's own pick (project.portalOverrides = {key: value,
  by, at}), a "Job only" chip, "↺ Use the customer's setting" (kept in project.portalOverrideLog, never purged).
- The job's 🏠 Customer portal sheet (SUBJOBS) gets the same panel, "Only this job" ON there.
- The portal servers resolve job pick > customer pick > Automatic (netlify/functions/_lib/portalcfg.js) where they read the
  switches (portal.js portalShowFor; 'portalsee' asks for Automatic alone).
Runtime: tools/portaljob_tail.js (appended). Console: window._gcPortalJob.state()
Usage: python3 tools/patch_PORTALJOB.py [index.html] [netlify/functions/portal.js] [tools/subjobs_tail.js]"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
pf = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'netlify', 'functions', 'portal.js')
sj = sys.argv[3] if len(sys.argv) > 3 else os.path.join(HERE, 'subjobs_tail.js')
MARK = '__GC_PATCH_PORTALJOB__'

def once(t, old, new, what):
    n = t.count(old); assert n == 1, ('PORTALJOB anchor', what, n, old[:100]); return t.replace(old, new)

SJ_OLD = "+ '<div class=\"gcsj-muted\">The preview shows exactly what the customer sees — read only (nothing is signed, paid or sent).</div>';"
SJ_NEW = ("+ '<div class=\"gcsj-muted\">The preview shows exactly what the customer sees — read only (nothing is signed, paid or sent).</div>'"
          "\n      + (W._gcPortalJob ? W._gcPortalJob.sheetHtml(pid) : '');   /* patch PORTALJOB: 👤 What the customer sees (Only this job ON here) */")

# ── index.html ──
t = open(p, encoding='utf-8').read()
if MARK in t: print('PORTALJOB: index.html already patched')
else:
    # 1. the job's own picks are person edits, field by field (SYNC A), like portalShow
    t = once(t, "          /* patch PORTALSEE: the job's \"What the customer sees\" switches */\n          'portalShow',\n",
             "          /* patch PORTALSEE: the job's \"What the customer sees\" switches */\n          'portalShow',\n"
             "          /* patch PORTALJOB: the job-only picks (+ their history) */\n          'portalOverrides', 'portalOverrideLog',\n", 'SYNC A fields')
    # 2. ✏️ Edit portal → 👤 What the customer sees: the panel (all of the customer's jobs, or Only this job)
    t = once(t, "function seeSec(p){\n",
             "function seeSec(p){\n  if (W._gcPortalJob) return sec('see', '👤 What the customer sees', 'Turn sections of ' + esc(first(p.client) || 'the customer') + '’s portal on or off — for all of their jobs, or only this one.', W._gcPortalJob.panel(p.id, 'editor'));   /* patch PORTALJOB */\n",
             'PORTALED seeSec')
    # 3. the job's 🏠 Customer portal sheet (SUBJOBS)
    t = once(t, SJ_OLD, SJ_NEW, 'SUBJOBS custSheet')
    # 4. PORTALED's own list (used when the panel is not loaded): My home / My property is residential only now
    t = once(t, "['myhome', '🏠 My home / 🏢 My property record', 'Automatic: shown (not on a GC job).'],",
             "['myhome', '🏠 My home / 🏢 My property record', 'Automatic: shown on a residential job, hidden on a commercial job.'],   /* patch PORTALJOB */", 'PORTALED myhome words')
    # 5. ✏️ Edit portal: an empty feature is one compact row (opens to its editor); with content it stays open
    t = once(t, "  return sec('tasks', '✅ Checklist', 'Tasks on the customer’s \"Your project checklist\".', h);\n",
             "  var pjx = sec('tasks', '✅ Checklist', 'Tasks on the customer’s \"Your project checklist\".', h);   /* patch PORTALJOB: empty → one row */\n"
             "  return W._gcPortalJob ? W._gcPortalJob.fold(pjx, !live(l).length, '✅ Checklist — not shown (nothing added) · ➕ Add a task') : pjx;\n", 'PORTALED tasks fold')
    t = once(t, "  return sec('needs', '📎 We need from you', 'The customer’s to-dos: they answer or upload in the portal.', h);\n",
             "  var pjx = sec('needs', '📎 We need from you', 'The customer’s to-dos: they answer or upload in the portal.', h);   /* patch PORTALJOB */\n"
             "  return W._gcPortalJob ? W._gcPortalJob.fold(pjx, Array.isArray(CUR.needs) && !CUR.needs.some(function(x){ return x && x.status !== 'cancelled'; }), '📎 We need from you — not shown (nothing asked) · ➕ Ask the customer') : pjx;\n", 'PORTALED needs fold')
    t = once(t, "  return sec('posts', '📣 Updates & photos', 'The customer sees new updates on their Home page.', h);\n",
             "  var pjx = sec('posts', '📣 Updates & photos', 'The customer sees new updates on their Home page.', h);   /* patch PORTALJOB */\n"
             "  return W._gcPortalJob ? W._gcPortalJob.fold(pjx, !posts.some(function(x){ return !x.hidden; }), '📣 Updates & photos — not shown (nothing posted) · ➕ Post an update') : pjx;\n", 'PORTALED posts fold')
    # 6. the runtime
    tail = open(os.path.join(HERE, 'portaljob_tail.js'), encoding='utf-8').read()
    assert '</script>' not in tail and MARK in tail
    t = t.rstrip('\n') + '\n<script>\n' + tail + '</script>\n'
    assert t.count(MARK) == 1
    open(p, 'w', encoding='utf-8').write(t)
    print('PORTALJOB: index.html patched')

# ── tools/subjobs_tail.js (the SUBJOBS source, kept in step with index.html) ──
s = open(sj, encoding='utf-8').read()
if 'patch PORTALJOB:' in s: print('PORTALJOB: subjobs_tail.js already patched')
else:
    s = once(s, SJ_OLD, SJ_NEW, 'subjobs_tail custSheet'); open(sj, 'w', encoding='utf-8').write(s); print('PORTALJOB: subjobs_tail.js patched')

# ── the servers: each edit once (skipped when it is already in) ──
FNDIR = os.path.dirname(pf)
def edit(path, old, new, what):
    x = open(path, encoding='utf-8').read()
    if new in x: print('PORTALJOB: ' + what + ' already in'); return
    x = once(x, old, new, what); open(path, 'w', encoding='utf-8').write(x); print('PORTALJOB: ' + what)
# portal.js: the read site (job pick > customer pick > Automatic), 'portalsee' (Automatic alone), a hidden content feature sends nothing
edit(pf, "  const st = await settingsGet();\n  return PS().resolve(p, { gc: portalStyle(data, p).gc,",
     "  const st = await settingsGet();\n  p = await require('./_lib/portalcfg.js').jobView(data, p);   /* patch PORTALJOB: the job's own pick > the customer's pick > Automatic */\n  return PS().resolve(p, { gc: portalStyle(data, p).gc,",
     'portal.js portalShowFor')
edit(pf, "const a = await portalShowFor(data, Object.assign({}, p, { portalShow: {} }));",
     "const a = await portalShowFor(data, Object.assign({}, p, { portalShow: {}, portalOverrides: null, _pcfgAuto: true }));   /* patch PORTALJOB: Automatic alone */",
     'portal.js portalsee')
edit(pf, "  view.show = PS().forPage(sh);\n",
     "  view.show = PS().forPage(sh);\n  require('./_lib/portalcfg.js').strip(view, sh);   /* patch PORTALJOB: a hidden checklist / updates is not sent */\n",
     'portal.js showApply')
# cust-care.js: 📎 We need from you — Hide on the job (or the customer) sends nothing
edit(os.path.join(FNDIR, 'cust-care.js'), "  if (action === 'needs') return reply(200, headers, { ok: true, items: await CARE.needsFor(pid, true) });",
     "  if (action === 'needs') return reply(200, headers, { ok: true, items: (await require('./_lib/portalcfg.js').hiddenFor(pid, 'needs')) ? [] : await CARE.needsFor(pid, true) });   /* patch PORTALJOB */",
     'cust-care.js needs')
# selections.js: 🎨 Your selections — the same
edit(os.path.join(FNDIR, 'selections.js'), "  if (action === 'view') return reply(200, headers, await view(J));",
     "  if (action === 'view') return reply(200, headers, (await require('./_lib/portalcfg.js').hiddenFor(s(row.project_id), 'choices')) ? { ok: true, items: [], docs: [] } : await view(J));   /* patch PORTALJOB */",
     'selections.js view')
