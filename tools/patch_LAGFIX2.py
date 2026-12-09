#!/usr/bin/env python3
"""patch LAGFIX2 (owner 12/9, desktop: "lots of lag here" -- the long tasks left after PORTLAG, measured offline with made-up
data: 1,000 jobs, 2,000 customers, 300 subs, 1,800 invoices, 600 sub bills in the approvals queue, 600 expenses).

  1. THE ACCOUNTING REGISTER (no layout: only the computation functions).
     · the add guard (_gcAddToRegister, ~1,800 offers per reconcile pass every 2 min): every offer worked out bucket() -- the
       wording + day -- of EVERY register row again, then compared the money of each row in the same bucket. Now the rows of the
       held register are put in their buckets once (and the rows added since, on the way), and only that bucket is compared.
     · _gcRegDiffSources (inside every money comparison): two linear .find()s over all invoices and two over all expenses, per
       pair. Now, in one pass of the sweep / the add guard, each list is indexed by id once (checked against the list at the start
       of each pass and built again when anything differs).
     · the duplicate sweep (every 8 s when something was written, and a full pass every 2 min): a list whose rows are exactly
       the rows of the last pass that found nothing, read against the same invoice / expense / sub lists (word for word), is not collapsed
       again -- the answer is the same (nothing). It runs only when its inputs changed.
  2. THE APPROVALS FEED (feed -> rows -> rowSub -> _gcSubPayBlocked -> the pay check): each check parsed the whole
     gc_sub_approvals list out of localStorage again (rowOf), scanned every invoice (invOf, the billed total), every job and
     every sub. Now, in one run of code, the queue is read once and the invoices / jobs / subs are indexed once (reset after
     that run, and at once when the queue is written here).
  3. THE TO-DO COUNTS (TD2 state, rebuilt on every change): see the edits below (job look-ups by index in one pass).
Same answers (tools/tests/test_LAGFIX2.mjs compares the old and the new code on made-up data); no new timers, no cloud calls,
no layout change.

Idempotent: every anchor must occur exactly once; a second run prints "already patched".
Usage: python3 tools/patch_LAGFIX2.py [index.html]
"""
import os
import sys

path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/*LAGFIX2*/'
DONE = MARK in src

EDITS = []


def edit(old, new, count=1):
    EDITS.append((old, new, count))


def edit_all(old, new, count):
    EDITS.append((old, new, count))


# ── 1a. the add guard: the held register's rows by bucket, once ─────────────────────────────────────────────────────────
edit(
    "function registerGained(exp){\n",
    "/*LAGFIX2*/ /* the held register's rows by bucket (wording + day), built once per held copy; rows added to it since are put\n"
    "   in their bucket on the next look. In list order, so the first clash found is the same row as before. A row that was\n"
    "   swapped, or whose wording or day fields changed in place since, and the index is built again: the same rows as before. */\n"
    "var regIx = null;\n"
    "function rawD(r){ return r.desc||r.description||r.what||r.memo||r.note||''; }\n"
    "function rawT(r){ return r.date||r.recvDate||r.paidDate||r.createdAt||''; }\n"
    "function regBucket(rows, b){\n"
    "  var X = regIx, n = rows.length, i, r;\n"
    "  if(X && X.rows === rows && X.n <= n){\n"
    "    for(i = 0; i < X.n; i++){ r = rows[i]; if(r !== X.r[i] || (r && (rawD(r) !== X.d[i] || rawT(r) !== X.t[i]))){ X = null; break; } }\n"
    "  } else X = null;\n"
    "  if(!X) X = { rows:rows, n:0, m:new Map(), r:[], d:[], t:[] };\n"
    "  try{\n"
    "    for(i = X.n; i < n; i++){ r = rows[i]; X.r[i] = r; X.d[i] = X.t[i] = undefined; if(!r) continue; X.d[i] = rawD(r); X.t[i] = rawT(r);\n"
    "      var k = bucket(r), l = X.m.get(k); if(!l){ l = []; X.m.set(k, l); } l.push(r); }\n"
    "  }catch(e){ regIx = null; throw e; }\n"
    "  X.n = n; regIx = X;\n"
    "  return X.m.get(b) || [];\n"
    "}\n"
    "function registerGained(exp){\n",
)
edit(
    "            var b=bucket(exp);\n"
    "            var clash=rows.filter(function(r){\n"
    "              return r && bucket(r)===b && sameMoney(r, exp);\n"
    "            })[0];\n",
    "            var b=bucket(exp);\n"
    "            var _cl=function(){ return regBucket(rows, b).filter(function(r){   /*LAGFIX2*/ /* only the rows in the same bucket */\n"
    "              return sameMoney(r, exp);\n"
    "            })[0]; };\n"
    "            var clash=window._gcRegDiffScope ? window._gcRegDiffScope(_cl) : _cl();\n",
)
# ── 1b. _gcRegDiffSources: the invoice / expense lists by id, once ─────────────────────────────────────────────────────
edit(
    "window._gcRegDiffSources = function(a, b){\n"
    "  var ra=s(a.srcInvId).replace(/^(EXPENSE_|SUB_|SUPPLIER_)/,''), rb=s(b.srcInvId).replace(/^(EXPENSE_|SUB_|SUPPLIER_)/,'');\n"
    "  if(!ra || !rb || ra===rb) return false;\n"
    "  var I=(crm().invs&&crm().invs.length?crm().invs:(crm().invoices||[]));\n"
    "  var ia=I.find(function(x){ return x && x.id===ra; }), ib=I.find(function(x){ return x && x.id===rb; });\n"
    "  if(ia && ib) return !sameInvoice(ia, ib);\n"
    "  var E=crm().expenses||[];\n"
    "  var ea=E.find(function(x){ return x && x.id===ra; }), eb=E.find(function(x){ return x && x.id===rb; });\n",
    "/*LAGFIX2*/ /* the first row with an id, from a list indexed once per run of the sweep / the add guard (_gcRegDiffScope: one\n"
    "   synchronous pass, in which nothing changes the invoice / expense lists). The index is checked against the list, row by row,\n"
    "   at the start of each pass, and built again when anything differs. Outside a pass: .find, as before. The same row\n"
    "   .find(x => x && x.id === id) gives. */\n"
    "var IDX = [], IDXrun = 0, IDXdepth = 0;\n"
    "window._gcRegDiffScope = function(f){ if(IDXdepth++ === 0) IDXrun++; try{ return f(); } finally { IDXdepth--; } };\n"
    "function idFind(L, id){\n"
    "  if(!IDXdepth || !Array.isArray(L) || id !== id) return L.find(function(x){ return x && x.id===id; });\n"
    "  var X = null, i, x; for(var k=0; k<IDX.length; k++) if(IDX[k].l===L){ X=IDX[k]; break; }\n"
    "  if(!X || X.run !== IDXrun){\n"
    "    var ok = !!X && X.n === L.length;\n"
    "    if(ok) for(i=0; i<L.length; i++){ x=L[i]; if(x !== X.r[i] || (x && x.id !== X.ids[i])){ ok=false; break; } }\n"
    "    if(!ok){\n"
    "      if(X) IDX.splice(IDX.indexOf(X), 1);\n"
    "      X = { l:L, n:L.length, r:L.slice(), ids:[], m:new Map() };\n"
    "      for(i=0; i<L.length; i++){ x=L[i]; X.ids[i] = x ? x.id : undefined; if(x && !X.m.has(x.id)) X.m.set(x.id, i); }\n"
    "      IDX.unshift(X); if(IDX.length>4) IDX.length=4;\n"
    "    }\n"
    "    X.run = IDXrun;\n"
    "  }\n"
    "  var j = X.m.get(id); return j===undefined ? undefined : L[j];\n"
    "}\n"
    "window._gcRegDiffSources = function(a, b){\n"
    "  var ra=s(a.srcInvId).replace(/^(EXPENSE_|SUB_|SUPPLIER_)/,''), rb=s(b.srcInvId).replace(/^(EXPENSE_|SUB_|SUPPLIER_)/,'');\n"
    "  if(!ra || !rb || ra===rb) return false;\n"
    "  var I=(crm().invs&&crm().invs.length?crm().invs:(crm().invoices||[]));\n"
    "  var ia=idFind(I, ra), ib=idFind(I, rb);   /*LAGFIX2*/\n"
    "  if(ia && ib) return !sameInvoice(ia, ib);\n"
    "  var E=crm().expenses||[];\n"
    "  var ea=idFind(E, ra), eb=idFind(E, rb);\n",
)
# ── 1c. the duplicate sweep: only when its inputs changed ─────────────────────────────────────────────────────────────
edit(
    "      var res=collapse(rows, K.label);\n"
    "      if(!res) continue;\n",
    "      /*LAGFIX2*/ /* the same rows (word for word) read against the same lists as the last pass that found nothing in this\n"
    "         list: the same answer -- nothing -- without collapsing it again */\n"
    "      var _sg=null, _dp=null; try{ _sg=JSON.stringify(rows); }catch(e){ _sg=null; } if(_sg!==null) _dp=sweepDeps();\n"
    "      var _was=_swSeen[K.idb];\n"
    "      if(_sg!==null && _was && _was.sig===_sg && sameDeps(_was.dep, _dp)) continue;\n"
    "      var res=window._gcRegDiffScope ? window._gcRegDiffScope(function(){ return collapse(rows, K.label); }) : collapse(rows, K.label);\n"
    "      if(!res){ if(_sg!==null && _dp) _swSeen[K.idb]={ sig:_sg, dep:_dp }; continue; }\n"
    "      delete _swSeen[K.idb];\n",
)
edit(
    "async function doSweep(quiet){\n  if(running) return {skipped:true};\n  if(_swClean === _swGen",
    "/*LAGFIX2*/ var _swSeen = {};\n"
    "/* what the answer is read against: the invoice / expense / sub lists word for word (a row changed in place counts), and the rules */\n"
    "function sweepDeps(){ var c=window._crm||{}, t; try{ t=JSON.stringify([c.invs, c.invoices, c.expenses, c.subs, c.vendors]); }catch(e){ return null; }\n"
    "  return [t, window._gcSweepAllows, window._gcSweepOrder, window._gcIsIncome, window._gcRegDiffSources]; }\n"
    "function sameDeps(a, b){ if(!a || !b || a.length!==b.length) return false; for(var i=0;i<a.length;i++) if(a[i]!==b[i]) return false; return true; }\n"
    "async function doSweep(quiet){\n  if(running) return {skipped:true};\n  if(_swClean === _swGen",
)

# ── 2. the pay check (AUTO6): one read of the queue, one index of the invoices / jobs / subs per run of code ─────────────
edit(
    "function queue(){ return arr(lsGet(QK)); }\n"
    "function invoices(){ return arr(crm().invoices || crm().invs); }\n"
    "function rowOf(invId){ return queue().filter(function(a){ return s(a.invId || a.id) === s(invId); })[0] || null; }\n"
    "function invOf(invId){ return invoices().filter(function(iv){ return s(iv.id) === s(invId); })[0] || null; }\n",
    "function queue(){ return arr(lsGet(QK)); }\n"
    "function invoices(){ return arr(crm().invoices || crm().invs); }\n"
    "/*LAGFIX2*/ /* one run of code (reset right after it, and when the queue is written here): the approvals queue is parsed once\n"
    "   (again if its stored text changed), the invoices / jobs / subs are indexed once (again if the CRM swaps a list or its\n"
    "   length changes meanwhile). First match wins, as the scans did. */\n"
    "var PASS = null;\n"
    "function pass(){ if (!PASS) { PASS = {}; Promise.resolve().then(function(){ PASS = null; }); } return PASS; }\n"
    "function firstBy(list, key){ var m = Object.create(null); list.forEach(function(x){ var k = key(x); if (!(k in m)) m[k] = x; }); return m; }\n"
    "function qIdx(){ var P = pass(), raw = lsGet(QK); if (!P.q || P.qr !== raw) { P.q = firstBy(arr(raw), function(a){ return s(a.invId || a.id); }); P.qr = raw; } return P.q; }\n"
    "function invIdx(){\n"
    "  var P = pass(), src = crm().invoices || crm().invs;\n"
    "  if (!P.iv || P.iv.src !== src || P.iv.n !== (src && src.length)) { var L = arr(src), byPid = Object.create(null); L.forEach(function(x){ var k = s(x.pid || x.jobId); (byPid[k] = byPid[k] || []).push(x); }); P.iv = { src: src, n: src && src.length, byId: firstBy(L, function(x){ return s(x.id); }), byPid: byPid }; }\n"
    "  return P.iv;\n"
    "}\n"
    "function jobIdx(){ var P = pass(), src = crm().projects; if (!P.pj || P.pj.src !== src || P.pj.n !== (src && src.length)) P.pj = { src: src, n: src && src.length, m: firstBy(arr(src), function(p){ return s(p.id); }) }; return P.pj.m; }\n"
    "function subIdx(){\n"
    "  var P = pass(), a = crm().subs, b = crm().vendors;\n"
    "  if (!P.sb || P.sb.a !== a || P.sb.b !== b || P.sb.na !== (a && a.length) || P.sb.nb !== (b && b.length)) { var all = arr(a).concat(arr(b)), nm = Object.create(null); all.forEach(function(x){ [norm(x.name), norm(x.company)].forEach(function(k){ if (!(k in nm)) nm[k] = x; }); }); P.sb = { a: a, b: b, na: a && a.length, nb: b && b.length, all: all, id: firstBy(all, function(x){ return s(x.id); }), nm: nm }; }\n"
    "  return P.sb;\n"
    "}\n"
    "function rowOf(invId){ return qIdx()[s(invId)] || null; }\n"
    "function invOf(invId){ return invIdx().byId[s(invId)] || null; }\n",
)
edit(
    "function subRec(name){\n"
    "  var n = norm(name); if (!n) return null;\n"
    "  var all = arr(crm().subs).concat(arr(crm().vendors));\n"
    "  return all.filter(function(x){ return norm(x.name) === n || norm(x.company) === n; })[0]\n",
    "function subRec(name){\n"
    "  var n = norm(name); if (!n) return null;\n"
    "  var X = subIdx(), all = X.all;   /*LAGFIX2*/\n"
    "  return X.nm[n]\n",
)
edit(
    "  var job = arr(crm().projects).filter(function(p){ return s(p.id) === pid; })[0] || null;\n",
    "  var job = jobIdx()[pid] || null;   /*LAGFIX2*/\n",
)
edit(
    "    invoices().forEach(function(x){\n"
    "      if (!x || s(x.id) === s(invId) || seen[x.id]) return;\n",
    "    (invIdx().byPid[pid] || []).forEach(function(x){   /*LAGFIX2*/ /* only this job's invoices, in list order */\n"
    "      if (!x || s(x.id) === s(invId) || seen[x.id]) return;\n",
)
edit(
    "function subById(id){ id = s(id); if (!id) return null; return arr(crm().subs).concat(arr(crm().vendors)).filter(function(x){ return s(x.id) === id; })[0] || null; }\n",
    "function subById(id){ id = s(id); if (!id) return null; return subIdx().id[id] || null; }   /*LAGFIX2*/\n",
)
edit(
    "    lsSet(QK, JSON.stringify(q));\n",
    "    lsSet(QK, JSON.stringify(q)); if (PASS) PASS.q = null;   /*LAGFIX2*/\n",
)

# ── 3. the To-Do (TD2 state): job look-ups by index, once per build ─────────────────────────────────────────────────────
# TD2's proj() cached each job it found, but every new id scanned the whole job list (1,000 jobs x ~1,000 ids per build).
edit(
    "function proj(pid){ if (!pid) return null; if (PJ[pid] !== undefined) return PJ[pid]; var p = projects().filter(function(x){ return x && x.id === pid; })[0] || null; PJ[pid] = p; return p; }\n",
    "/*LAGFIX2*/ var PJX = null;   /* the job list by id, built once per build (PJ is new each build) -- the first job with the id, as the scan */\n"
    "function proj(pid){ if (!pid) return null; if (PJ[pid] !== undefined) return PJ[pid];\n"
    "  if (!PJX || PJX.pj !== PJ) { var m = new Map(); projects().forEach(function(x){ if (x && !m.has(x.id)) m.set(x.id, x); }); PJX = { pj: PJ, m: m }; }\n"
    "  var p = PJX.m.get(pid) || null; PJ[pid] = p; return p; }\n",
)
# LEADWATCH (TD2 calls filterRaw on every build): keep() / srcDay() scanned the job list per To-Do row.
edit(
    "function leadDay(id){",
    "/*LAGFIX2*/ /* the CRM's job list by id for one run of code (reset right after it; again if the list is swapped) -- the first\n"
    "   job with the id, as .find() */\n"
    "var PJF = null;\n"
    "function projFind(pid){\n"
    "  var R = W._crm && W._crm.projects, n = R ? R.length : -1;   /* keyed on the CRM's own list (arr() copies) */\n"
    "  if (!PJF || PJF.r !== R || PJF.n !== n) { if (!PJF) Promise.resolve().then(function(){ PJF = null; }); var m = Object.create(null); arr(R).forEach(function(x){ if (x) { var k = s(x.id); if (!(k in m)) m[k] = x; } }); PJF = { r: R, n: n, m: m }; }\n"
    "  return PJF.m[pid];\n"
    "}\n"
    "function leadDay(id){",
)
edit(
    "    var pid = pidOf(r), p = pid && arr(W._crm && W._crm.projects).find(function(x){ return x && s(x.id) === pid; });\n",
    "    var pid = pidOf(r), p = pid && projFind(pid);   /*LAGFIX2*/\n",
)
edit(
    "  if (pid) { var p = (typeof pj === 'function' ? pj(pid) : null) || arr(W._crm && W._crm.projects).find(function(x){ return x && s(x.id) === pid; });\n",
    "  if (pid) { var p = (typeof pj === 'function' ? pj(pid) : null) || projFind(pid);   /*LAGFIX2*/\n",
)

# TD2: invoice by id / by job and customer by name, indexed once per build (with PJ; again if the invoice / customer list changes)
edit(
    "function invById(id){ return invoices().filter(function(i){ return i && String(i.id) === String(id); })[0] || null; }\n",
    "/*LAGFIX2*/ var IVX = null;\n"
    "function invIx(){ var c = crm(), a = c.invoices, b = c.invs, na = a ? a.length : -1, nb = b ? b.length : -1;   /* keyed on the CRM's own lists (arr() copies) */\n"
    "  if (!IVX || IVX.pj !== PJ || IVX.a !== a || IVX.b !== b || IVX.na !== na || IVX.nb !== nb) { var id = new Map(), pid = new Map(); invoices().forEach(function(i){ if (!i) return; var k = String(i.id); if (!id.has(k)) id.set(k, i); var q = pid.get(i.pid); if (!q) { q = []; pid.set(i.pid, q); } q.push(i); }); IVX = { pj: PJ, a: a, b: b, na: na, nb: nb, id: id, pid: pid }; } return IVX; }\n"
    "function invsOfJob(pid){ return invIx().pid.get(pid) || []; }\n"
    "function invById(id){ var X = invIx(), k = String(id); return X.id.has(k) ? X.id.get(k) : null; }\n",
)
edit(
    "      var inv = invoices().filter(function(i){ return i && i.pid === it.pid && i.type === 'client' && Math.abs((parseFloat(i.amt) || 0) - amt) < 1 && !invPaid(i); })[0];\n",
    "      var inv = invsOfJob(it.pid).filter(function(i){ return i && i.pid === it.pid && i.type === 'client' && Math.abs((parseFloat(i.amt) || 0) - amt) < 1 && !invPaid(i); })[0];   /*LAGFIX2*/\n",
)
edit(
    "      var dr = invoices().filter(function(i){ return i && i.pid === it.pid && i.type === 'client' && low(i.status) === 'draft'; });\n",
    "      var dr = invsOfJob(it.pid).filter(function(i){ return i && i.pid === it.pid && i.type === 'client' && low(i.status) === 'draft'; });   /*LAGFIX2*/\n",
)
edit(
    "  var c = arr(crm().customers).filter(function(x){ return x && (low(x.name) === n || low(x.company) === n); })[0];\n",
    "  var CR = crm().customers, CN = CR ? CR.length : -1;   /*LAGFIX2*/ /* the customers by name / company, once per build (keyed on the CRM's own list): the first one either fits */\n"
    "  if (!CUX || CUX.pj !== PJ || CUX.l !== CR || CUX.n !== CN) { var cm = new Map(); arr(CR).forEach(function(x){ if (!x) return; [low(x.name), low(x.company)].forEach(function(k){ if (!cm.has(k)) cm.set(k, x); }); }); CUX = { pj: PJ, l: CR, n: CN, m: cm }; }\n"
    "  var c = CUX.m.get(n);\n",
)
edit(
    "function phoneOf(pid, name){\n",
    "var CUX = null;   /*LAGFIX2*/\n"
    "function phoneOf(pid, name){\n",
)
# QBFACT's filter on the owner's To-Do items: each "Overdue invoice" item scanned every invoice
edit(
    "        var hit = invs().filter(function(i){ return i && s(i.pid) === s(it.pid) && Math.abs((parseFloat(i.amt) || 0) - amt) < 1; });\n",
    "        if (!byPid) { byPid = Object.create(null); invs().forEach(function(i){ if (i) { var k = s(i.pid); (byPid[k] = byPid[k] || []).push(i); } }); }   /*LAGFIX2*/ /* the invoices by job, once per call */\n"
    "        var hit = (byPid[s(it.pid)] || []).filter(function(i){ return i && s(i.pid) === s(it.pid) && Math.abs((parseFloat(i.amt) || 0) - amt) < 1; });\n",
)
edit(
    "    var l = f.apply(this, arguments);\n"
    "    try {\n"
    "      if (Array.isArray(l)) return l.filter(function(it){\n"
    "        if (!it || s(it.tag) !== 'Invoice' || !/^Overdue invoice/i.test(s(it.text))) return true;\n",
    "    var l = f.apply(this, arguments), byPid = null;   /*LAGFIX2*/\n"
    "    try {\n"
    "      if (Array.isArray(l)) return l.filter(function(it){\n"
    "        if (!it || s(it.tag) !== 'Invoice' || !/^Overdue invoice/i.test(s(it.text))) return true;\n",
)
# Business Brain (the owner's To-Do list runs it): jobs x invoices
edit(
    "    var _invs=(window._crm&&window._crm.invoices)||[];\n",
    "    var _invs=(window._crm&&window._crm.invoices)||[];\n"
    "    var _CBP=null;   /*LAGFIX2*/ /* the client invoices by job, once per scan (list order) */\n"
    "    function _cbp(id){ if(!_CBP){ _CBP=new Map(); _invs.forEach(function(iv){ if(iv&&iv.type==='client'){ var l=_CBP.get(iv.pid); if(!l){ l=[]; _CBP.set(iv.pid,l); } l.push(iv); } }); } return _CBP.get(id)||[]; }\n",
)
edit(
    "        _invs.forEach(function(iv){ if(iv&&iv.pid===p.id&&iv.type==='client'){ billed+=parseFloat(iv.amt||iv.amount)||0; } });\n",
    "        _cbp(p.id).forEach(function(iv){ if(iv&&iv.pid===p.id&&iv.type==='client'){ billed+=parseFloat(iv.amt||iv.amount)||0; } });   /*LAGFIX2*/\n",
)
edit_all(
    "        var cInvs=_invs.filter(function(iv){return iv&&iv.pid===p.id&&iv.type==='client';});\n",
    "        var cInvs=_cbp(p.id).filter(function(iv){return iv&&iv.pid===p.id&&iv.type==='client';});   /*LAGFIX2*/\n", 2,
)
edit(
    "    function _pid2proj(pid){ return projs.find(function(x){return x&&x.id===pid;}); }\n",
    "    var _P2P=null;   /*LAGFIX2*/\n"
    "    function _pid2proj(pid){ if(!_P2P){ _P2P=new Map(); projs.forEach(function(x){ if(x && !_P2P.has(x.id)) _P2P.set(x.id, x); }); } return _P2P.get(pid); }\n",
)



def tail():
    """tools/qbfact_tail.js is the QBFACT block word for word (test_APPRLAG checks it): the edits inside it go in there too."""
    t_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'qbfact_tail.js')
    if not os.path.exists(t_path):
        return
    t = open(t_path, encoding='utf-8').read()
    if MARK in t:
        return
    hit = [(o, n, c) for o, n, c in EDITS if o in t]
    assert hit, 'qbfact_tail.js: no LAGFIX2 edit inside it'
    for o, n, c in hit:
        assert t.count(o) == c, ('qbfact_tail.js: anchor found %d times' % t.count(o), o[:160])
        t = t.replace(o, n, c)
    open(t_path, 'w', encoding='utf-8').write(t)
    print('tools/qbfact_tail.js: %d edits' % len(hit))


if DONE:
    tail()
    print('already patched')
    sys.exit(0)
for old, new, cnt in EDITS:
    n = src.count(old)
    assert n == cnt, ('anchor found %d times' % n, old[:160])
for old, new, cnt in EDITS:
    src = src.replace(old, new, cnt)
open(path, 'w', encoding='utf-8').write(src)
tail()
print('patched: %d edits' % len(EDITS))
