#!/usr/bin/env python3
"""patch PORTLAG (owner 12/9, desktop: "lots of lag here" on a job's 👷 Subs & portal screen -- 📋 Scopes for subs, Customer --
<client> with Call / Text / Email, the Login strip, 📨 Welcome note, SUBS ON THIS JOB, ➕ Add a sub, 📍 Site notes, 📎 Add scope files).

Profiled offline (Playwright + the CPU profiler, made-up data: 1,000 jobs, 2,000 customers, 300 subs). The screen's own code is
cheap (its paint is ~5 ms); the lag is the work that keeps running behind it, three O(n x m) scans:
  1. AUT1 customer <-> job contact sync (every 30 s): for EVERY open job, customerFor() merged the whole customer list again and
     ran normName() over all 2,000 customers -- 1,000 x 2,000. One pass froze the page 1.3-1.6 s, every 30 s.
     Now the pass merges the customer list once and looks customers up by id / by name from one index built per pass
     (the same answer: the same first match, the same tie rule).
  2. PROPTERMS (after every CRM render, 600 ms later): stampInvoices() looked each invoice's job up by a linear scan of the job
     list, and placeStop() ran one document.querySelectorAll('[data-pid="..."]') PER JOB (1,000 selector scans of the page).
     Now: one job index per pass, one querySelectorAll('[data-pid]') grouped by job (applied in the same job order).
  3. The 👷 Subs & portal sheet repainted itself (innerHTML) on every minute check and on each late answer even when nothing had
     changed -- dropping the "📋 Scopes for subs" card and the sub schedule lines that other patches add, until their timers put
     them back (a jump). An identical paint is now skipped.
Nothing on the screen changes (same words, same buttons, same order); no new timers, no new cloud calls.

Idempotent: every anchor must occur exactly once; a second run prints "already patched".
Usage: python3 tools/patch_PORTLAG.py [index.html]
"""
import sys

path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/*PORTLAG*/'
if MARK in src:
    print('already patched')
    sys.exit(0)

EDITS = []


def edit(old, new):
    EDITS.append((old, new))


# ── 1. AUT1 csync1p: one customer index per pass ─────────────────────────────────────────────────────────────────────
edit(
    "function customerFor(p){\n"
    "  if (!p) return null;\n"
    "  var cs = customers();\n"
    "  if (p.customerId) { var c0 = cs.filter(function(c){ return c && String(c.id) === String(p.customerId); })[0]; if (c0) return c0; }\n"
    "  var keys = [normName(p.client), normName(p.company), normName(p.customer)].filter(function(k){ return k.length >= 3; });\n"
    "  if (!keys.length) return null;\n"
    "  var hits = cs.filter(function(c){ return c && (keys.indexOf(normName(c.name)) >= 0 || (c.company && keys.indexOf(normName(c.company)) >= 0)); });\n",
    "/*PORTLAG*/ /* the customer list indexed once (by id: the first row; by normName of name / company: the rows in list order) */\n"
    "function custIndex(cs){\n"
    "  var ix = { cs: cs, id: Object.create(null), nm: Object.create(null) };\n"
    "  cs.forEach(function(c, i){\n"
    "    if (!c) return; var k = String(c.id); if (!(k in ix.id)) ix.id[k] = i;\n"
    "    var a = normName(c.name); (ix.nm[a] = ix.nm[a] || []).push(i);\n"
    "    if (c.company) { var b = normName(c.company); if (b !== a) (ix.nm[b] = ix.nm[b] || []).push(i); }\n"
    "  });\n"
    "  return ix;\n"
    "}\n"
    "function customerFor(p, ix){\n"
    "  if (!p) return null;\n"
    "  var cs = ix ? ix.cs : customers();\n"
    "  if (p.customerId) { var c0 = ix ? (String(p.customerId) in ix.id ? cs[ix.id[String(p.customerId)]] : null) : cs.filter(function(c){ return c && String(c.id) === String(p.customerId); })[0]; if (c0) return c0; }\n"
    "  var keys = [normName(p.client), normName(p.company), normName(p.customer)].filter(function(k){ return k.length >= 3; });\n"
    "  if (!keys.length) return null;\n"
    "  var hits;\n"
    "  if (ix) { var at = {}, il = []; keys.forEach(function(k){ (ix.nm[k] || []).forEach(function(i){ if (!at[i]) { at[i] = 1; il.push(i); } }); }); il.sort(function(a, b){ return a - b; }); hits = il.map(function(i){ return cs[i]; }); }\n"
    "  else hits = cs.filter(function(c){ return c && (keys.indexOf(normName(c.name)) >= 0 || (c.company && keys.indexOf(normName(c.company)) >= 0)); });\n",
)
edit(
    "  ps.forEach(function(p){ if (!openJob(p)) return; var c = customerFor(p); if (c) (jobsFor[c.id] = jobsFor[c.id] || []).push(p); });\n",
    "  var cix = custIndex(cs);   /*PORTLAG*/\n"
    "  ps.forEach(function(p){ if (!openJob(p)) return; var c = customerFor(p, cix); if (c) (jobsFor[c.id] = jobsFor[c.id] || []).push(p); });\n",
)

# ── 2. PROPTERMS: stampInvoices (job index) and placeStop (one selector scan) ────────────────────────────────────────────
edit(
    "  var ch = {};\n"
    "  arr(C().invoices).forEach(function(iv){\n"
    "    if (!iv || iv.termsStamp || iv.dueBy || low(iv.type) !== 'client' || /paid|void/i.test(s(iv.status))) return;\n"
    "    var p = proj(iv.pid); if (!p || p.payTermsDays == null || !s(p.payTermsAt)) return;\n",
    "  var ch = {}, PX = null;   /*PORTLAG*/ /* the jobs indexed once per pass (the first job with the id, as proj()) */\n"
    "  arr(C().invoices).forEach(function(iv){\n"
    "    if (!iv || iv.termsStamp || iv.dueBy || low(iv.type) !== 'client' || /paid|void/i.test(s(iv.status))) return;\n"
    "    if (!PX) { PX = Object.create(null); arr(C().projects).forEach(function(q){ if (q) { var k = s(q.id); if (!(k in PX)) PX[k] = q; } }); }\n"
    "    var pk = s(iv.pid), p = pk && pk in PX ? PX[pk] : null; if (!p || p.payTermsDays == null || !s(p.payTermsAt)) return;\n",
)
edit(
    "    arr(C().projects).forEach(function(q){ if (!q) return; var on = stopped(q);\n"
    "      Array.prototype.forEach.call(D.querySelectorAll('[data-pid=\"' + String(q.id).replace(/\"/g, '') + '\"]'), function(r){",
    "    var RW = Object.create(null); Array.prototype.forEach.call(D.querySelectorAll('[data-pid]'), function(r){ var k = r.getAttribute('data-pid'); (RW[k] = RW[k] || []).push(r); });   /*PORTLAG*/ /* one scan of the page, grouped by job */\n"
    "    arr(C().projects).forEach(function(q){ if (!q) return; var on = stopped(q), qk = String(q.id).replace(/\"/g, '');\n"
    "      (qk in RW ? RW[qk] : []).forEach(function(r){",
)

# ── 3. the 👷 Subs & portal sheet: an identical paint is skipped ────────────────────────────────────────────────────────
edit(
    "    sh.body.innerHTML = h;\n"
    "  }\n"
    "  function bidJob(){ try {\n",
    "    if (h === lastH && sh.body.firstChild) return;   /*PORTLAG*/ /* nothing changed: keep the sheet (and what other patches added to it) */\n"
    "    lastH = h; sh.body.innerHTML = h;\n"
    "  }\n"
    "  var lastH = null;\n"
    "  function bidJob(){ try {\n",
)

for old, new in EDITS:
    n = src.count(old)
    assert n == 1, ('anchor found %d times' % n, old[:160])
for old, new in EDITS:
    src = src.replace(old, new, 1)
open(path, 'w', encoding='utf-8').write(src)
print('patched: %d edits' % len(EDITS))
