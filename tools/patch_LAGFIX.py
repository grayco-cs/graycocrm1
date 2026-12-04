#!/usr/bin/env python3
"""patch LAGFIX (training day 12/4: "Biffle clicked field view Annandale and it lagged back"; Glenn / Nick: the Projects page
froze 12-51 s; Biffle's iPhone re-saved whole lists every 1-2 minutes and rewrote two big localStorage logs ~5 times a minute).

Idempotent: every anchor must occur exactly once; a second run prints "already patched".
Usage: python3 tools/patch_LAGFIX.py [index.html]
"""
import sys

path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/*LAGFIX*/'
if MARK in src:
    print('already patched')
    sys.exit(0)

EDITS = []


def edit(old, new):
    EDITS.append((old, new))


# ── 1. AUT1 customer <-> job contact sync (csync1, every 30 s): one office to-do list read / write per pass ──────────────
# officeTodo() parsed the whole gc_office_tasks list (768 KB live), and for every new to-do stringified and wrote it back
# through the localStorage guards and pushed it to the cloud -- once PER job with a mismatched phone / e-mail. On the live
# data one pass was 12-51 s of frozen screen (LoAF: a setTimeout callback, invoker TimerHandler:setTimeout).
edit(
    "function officeTodo(id, label, note){\n"
    "  var l = jget('gc_office_tasks', []); if (typeof l === 'string') l = jget('gc_office_tasks', []);\n",
    "/*LAGFIX*/ var OTB = null;   /* a pass in progress (csync1): its new to-dos, written once at the end */\n"
    "function otRead(){ var l = jget('gc_office_tasks', []); if (typeof l === 'string') { try { l = JSON.parse(l); } catch (e) { l = []; } } return Array.isArray(l) ? l : []; }\n"
    "function otBatch(fn){\n"
    "  if (OTB) return fn();\n"
    "  var b = OTB = { ids: null, add: [] };\n"
    "  try { return fn(); } finally {\n"
    "    OTB = null;\n"
    "    if (b.add.length) {\n"
    "      var cur = otRead(), have = {}; cur.forEach(function(t){ if (t && t.id) have[t.id] = 1; });   /* read again: what another script wrote meanwhile stays */\n"
    "      var n = 0; b.add.forEach(function(t){ if (!have[t.id]) { have[t.id] = 1; cur.push(t); n++; } });\n"
    "      if (n) { jset('gc_office_tasks', cur); try { if (W._gcOfficeTasksPush) W._gcOfficeTasksPush(); } catch (e) {} }\n"
    "    }\n"
    "  }\n"
    "}\n"
    "function officeTodo(id, label, note){\n"
    "  if (OTB) {   /* LAGFIX: inside a pass -- the list is read once, nothing is written per to-do */\n"
    "    if (!OTB.ids) { OTB.ids = {}; otRead().forEach(function(t){ if (t && t.id) OTB.ids[t.id] = 1; }); }\n"
    "    if (OTB.ids[id]) return false;\n"
    "    OTB.ids[id] = 1; OTB.add.push({ id: id, label: s(label).slice(0, 200), note: s(note).slice(0, 600), addedBy: 'Automations', addedAt: nowIso(), updatedAt: nowIso(), done: false });\n"
    "    return true;\n"
    "  }\n"
    "  var l = jget('gc_office_tasks', []); if (typeof l === 'string') l = jget('gc_office_tasks', []);\n",
)
edit(
    "function csync(){ return loadCustomers().then(csync1); }\nfunction csync1(){\n",
    "function csync(){ return loadCustomers().then(csync1); }\n"
    "function csync1(){ return otBatch(csync1p); }   /* LAGFIX: one to-do list write per pass */\n"
    "function csync1p(){\n",
)

# ── 2. gc_person_edits (patch RTSTAMP's "which records a PERSON changed here"): rewritten only when it says something new ──
# Every list write within a minute of a tap re-stamped the same records and the 20 KB map was rewritten every 3 s (Biffle's
# iPhone: 81 times / 1.6 M characters in 30 min). The map in memory is still updated at once (the sync reads that); the
# stored copy is written at once for a record not marked in the last 2 minutes, otherwise at most once a minute, and when
# the page is hidden.
edit(
    "RI.call(window, function(){ if(!peDirty) return; peDirty = false; var cut",
    "/*LAGFIX*/ var peNew = false, peWroteAt = 0;\n"
    "function peFlush(){ if(!peDirty) return; peDirty = false; peNew = false; peWroteAt = Date.now(); var cut",
)
edit(
    "lsWrite('gc_person_edits', JSON.stringify(personEdit)); }, 3000);\n",
    "lsWrite('gc_person_edits', JSON.stringify(personEdit)); }\n"
    "RI.call(window, function(){ if(peDirty && (peNew || Date.now() - peWroteAt > 60000)) peFlush(); }, 3000);   /* LAGFIX */\n"
    "try{ window.addEventListener('pagehide', peFlush); document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'hidden') peFlush(); }); }catch(e){}\n",
)
edit(
    "    changed.forEach(function(id){ m[id] = now; }); peDirty = true;\n",
    "    changed.forEach(function(id){ if(!(m[id] > now - 120000)) peNew = true; m[id] = now; }); peDirty = true;   /* LAGFIX */\n",
)
edit(
    "      if(mine){ var m = personEdit[type] || (personEdit[type] = {}); m[id] = now; peDirty = true; }\n",
    "      if(mine){ var m = personEdit[type] || (personEdit[type] = {}); m[id] = now; peDirty = true; peNew = true; }\n",
)

# ── 3. gc_kept_log (KEEP-FOREVER's repair log): the same repair again is counted, and the log is written at most every 30 s ──
# Biffle's iPhone: 162 writes of the 300-entry log (6.4 M characters) in 30 min -- the same "N record(s) took the newer of
# the two copies" on the same list over and over. Every repair is still made (and listed by _gcWhatWasKept); a repeat
# within 10 minutes adds to the last entry's count instead of a new entry.
edit(
    "  var rec={ at:new Date().toISOString(), key:key, kind:kind, count:howMany, detail:detail||'' };\n"
    "  REPAIRS.push(rec); if(REPAIRS.length>300) REPAIRS.shift();\n",
    "  var rec={ at:new Date().toISOString(), key:key, kind:kind, count:howMany, detail:detail||'' };\n"
    "  /*LAGFIX*/ var _lr = REPAIRS[REPAIRS.length-1];\n"
    "  if(_lr && _lr.key===key && _lr.kind===kind && _lr.detail===rec.detail && Date.now() - Date.parse(_lr.first || _lr.at) < 600000){ if(!_lr.first) _lr.first = _lr.at; _lr.at = rec.at; _lr.times = (_lr.times || 1) + 1; return; }\n"
    "  REPAIRS.push(rec); if(REPAIRS.length>300) REPAIRS.shift();\n",
)
edit(
    "    if(!keptT) keptT = (window.__GC_NATIVE_SETTIMEOUT__ || setTimeout).call(window, flushKept, 5000);\n",
    "    if(!keptT) keptT = (window.__GC_NATIVE_SETTIMEOUT__ || setTimeout).call(window, flushKept, Math.max(5000, 30000 - (Date.now() - keptAt)));   /* LAGFIX: at most every 30 s */\n",
)
edit(
    "var keptPend = [], keptT = 0;\nfunction flushKept(){\n  keptT = 0; if(!keptPend.length) return;\n",
    "var keptPend = [], keptT = 0, keptAt = 0;\nfunction flushKept(){\n  keptT = 0; if(!keptPend.length) return; keptAt = Date.now();\n",
)

# ── 4. CONTRACTAMT (r114, "contract amounts filled from past signed papers"): a job's plan looks only at that job's papers ──
# run() / the backfill counts went through every job, and for each job plan() walked the WHOLE document list three times
# (signed papers, unread papers, the estimate paper): 492 jobs x 2,273 documents on the live data, in one task, each time
# the Projects list / a job page was drawn. Every one of those walks keeps only the job's own papers (docPid(d) === job), so
# the list is grouped by job once and plan() gets that job's papers -- the same answer.
edit(
    "function plan(p, docs){\n  var reads = (p && p.contractDocReads) || {};\n",
    "/*LAGFIX*/ var JD = { a: null, n: -1, at: 0, m: null };\n"
    "function jobDocs(docs, pid){\n"
    "  if (!Array.isArray(docs)) return docs;\n"
    "  var t = Date.now();\n"
    "  if (JD.a !== docs || JD.n !== docs.length || t - JD.at > 2000) { var m = {}; docs.forEach(function(d){ var k = docPid(d); (m[k] || (m[k] = [])).push(d); }); JD = { a: docs, n: docs.length, at: t, m: m }; }\n"
    "  return JD.m[s(pid)] || [];\n"
    "}\n"
    "function plan(p, docs){\n  docs = jobDocs(docs, p && p.id);   /* LAGFIX: only this job's papers (every use below keeps only those) */\n  var reads = (p && p.contractDocReads) || {};\n",
)

# ── 5. the accounting register sweep: the adds of a pass land as one write, not one write per row ─────────────────────
# The de-dup wrapper of _gcAddToRegister ran each add only after the one before it was WRITTEN, and the register batcher
# (REGBATCH) holds a write ~250 ms to gather the adds behind it -- so the two waited on each other: one row, one full
# register read + write, every ~265 ms. The reconcile pass offers every invoice / bill / expense (1,200 on the office's
# data): minutes of 1 MB register writes on the iPhone, and the sync uploaded the growing register every ~15 s (Biffle's
# "re-saves whole tables" with no edits). Now the chain waits for the de-dup CHECKS only (they read the held copy, which
# already has every row let through); each caller's promise still settles when its row is written. A row let through but
# not written yet stays in the held copy when it is read again.
edit(
    "  regCache.rows = Array.isArray(rows) ? rows.slice() : rows;\n",
    "  regCache.rows = Array.isArray(rows) ? rows.slice() : rows;\n"
    "  /*LAGFIX*/ try{ if(Array.isArray(regCache.rows)) inflight.forEach(function(e){ var k = e.srcInvId || e._id; if(!regCache.rows.some(function(r){ return r && ((e.srcInvId && r.srcInvId === e.srcInvId) || (e._id && r._id === e._id)); }) && k) regCache.rows.push(e); }); }catch(e){}\n",
)
edit(
    "  try{ if(Array.isArray(regCache.rows)) regCache.rows.push(exp); }catch(e){}\n",
    "  try{ if(Array.isArray(regCache.rows)) regCache.rows.push(exp); }catch(e){}\n"
    "  inflight.push(exp);   /* LAGFIX: until it is written */\n",
)
edit(
    "      registerGained(exp);\n"
    "      return f.apply(self, args);\n"
    "    };\n"
    "    var w=function(exp){\n"
    "      var self=this, args=arguments;\n"
    "      var run=function(){ return one(exp, self, args); };\n"
    "      addChain = addChain.then(run, run);\n"
    "      return addChain;\n"
    "    };\n",
    "      registerGained(exp);\n"
    "      return { __lagfix: Promise.resolve(f.apply(self, args)), e: exp };   /* LAGFIX: the write, not waited for by the next add */\n"
    "    };\n"
    "    var w=function(exp){\n"
    "      var self=this, args=arguments, done;\n"
    "      var fin=new Promise(function(r){ done=r; });\n"
    "      var drop=function(e){ var i=inflight.indexOf(e); if(i>=0) inflight.splice(i, 1); };\n"
    "      var run=function(){ return Promise.resolve(one(exp, self, args)).then(function(x){\n"
    "        if(x && x.__lagfix){ x.__lagfix.then(function(v){ drop(x.e); done(v); }, function(){ drop(x.e); done(undefined); }); } else done(x);\n"
    "      }, function(){ done(undefined); }); };\n"
    "      addChain = addChain.then(run, run);   /* the next add waits for these checks only */\n"
    "      return fin;\n"
    "    };\n",
)
edit(
    "var regCache = {t:0, rows:null};\n",
    "var regCache = {t:0, rows:null}, inflight = [];   /* LAGFIX: rows let through, not written yet */\n",
)

# ── apply ──────────────────────────────────────────────────────────────────────────────────────────────────────────
for old, new in EDITS:
    n = src.count(old)
    assert n == 1, ('anchor must occur exactly once', n, old[:90])
for old, new in EDITS:
    src = src.replace(old, new, 1)
assert MARK in src
open(path, 'w', encoding='utf-8').write(src)
print('patched: %d edits' % len(EDITS))
