#!/usr/bin/env python3
"""Idempotent patch CTRFIX2 — after CTRFIX. An old build's copy of a job can never win over a newer one.

Why the Dashboard's Contracted flipped (owner 12/10): job copies meet in the merges (the union merge and the job-list merge:
the whole job wins by updatedAt) and in the whole-list write. An old device's start-up sweeps stamp every job "updated now",
so its OLD copy (status "bidding", contract 0, no signed date) looked newer and won. SYNC-A's field guard only knows a
PERSON's edits (_fe): a status set by a rule (statusLog) or a contract filled by the contract reader (contractLog) was not
protected. Measured: a PM phone on r152 / r176 (12/8, 12/9 builds) put "bidding" back on a job that had been active since 12/2.

1. NEWEST STAMP WINS, FIELD BY FIELD (receiving side: every projects merge — _gcxFieldMerge — and the whole-list write, against
   the cloud's copy read right before it): the contract fields come from the copy with the newest contract-log entry (the log
   only grows; an Undo is a new entry); the status (+ statusChangedAt / statusLog) from the copy with the newest status stamp
   when the older copy's status is one that newer history replaced (or it has no stamp at all). Nothing else changes.
2. STALE BUILD: while /version.txt is newer than this page's build, the job list (projects, its chunks / manifest) is never
   uploaded, not even right after a tap (other lists keep STALEGATE's rule). A small "Updating…" note shows and the update
   runs (BOOTWATCH); no alert. Fixes this build and every later one; builds already installed update themselves the next time
   they check, and their old copies meet rule 1 everywhere else.
3. The Dashboard's money tiles (CTRFIX) wait only for the JOB LIST from the first pull (it was the whole pull): ready when the
   pull finds the jobs unchanged or has applied them; 20 s fallback (was 60 s).
Usage: python3 tools/patch_CTRFIX2.py [index.html]"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_CTRFIX2__'
if MARK in t:
    print('CTRFIX2: already patched'); sys.exit(0)
assert '__GC_PATCH_CTRFIX__' in t, 'CTRFIX2 needs CTRFIX'

def once(old, new):
    global t
    n = t.count(old); assert n == 1, ('CTRFIX2 anchor', n, old[:120]); t = t.replace(old, new)

# 3. the jobs-pulled mark
once("window._gcPullsDone = function(){ return __gcPullDoneN; };",
     "window._gcPullsDone = function(){ return __gcPullDoneN; };\n"
     "var __gcJobsPulledAt = 0; window._gcJobsPulled = function(){ return __gcJobsPulledAt; };   /* " + MARK + " the job list of the first pull is in */")
once("    if(_changed.length){\n      var _chList",
     "    if(!__gcJobsPulledAt && !_changed.some(function(h){ return h && h.key === 'projects'; })) __gcJobsPulledAt = Date.now();   /* CTRFIX2: the jobs here are the cloud's */\n"
     "    if(_changed.length){\n      var _chList")
once("    if(updated){\n      // Trigger React to re-render by dispatching a storage event\n",
     "    if(!__gcJobsPulledAt) __gcJobsPulledAt = Date.now();   /* CTRFIX2: the cloud's jobs are applied */\n"
     "    if(updated){\n      // Trigger React to re-render by dispatching a storage event\n")
once("function ready(){ try { if (typeof W._gcPullsDone !== 'function') return true; return W._gcPullsDone() > 0 || Date.now() - T0 > 60000; } catch (e) { return true; } }\n",
     "function ready(){ try {   /* CTRFIX2: the job list of the first pull (not the whole pull); 20 s fallback */\n"
     "  if (typeof W._gcJobsPulled === 'function') return W._gcJobsPulled() > 0 || W._gcPullsDone() > 0 || Date.now() - (W.__GC_CTR_T0__ || T0) > 20000;\n"
     "  if (typeof W._gcPullsDone !== 'function') return true; return W._gcPullsDone() > 0 || Date.now() - (W.__GC_CTR_T0__ || T0) > 20000; } catch (e) { return true; } }\n")

# 1. newest stamp wins, field by field (inside SYNC-A)
once("window._gcxFieldMerge = function(key, out, a, b){\n  if(String(key) !== KEY && String(key) !== 'projects') return out;\n  learnAll(a); learnAll(b);\n  var g = guard(out); if(g !== out) stats.merges++;\n",
     "/* patch CTRFIX2: NEWEST STAMP WINS for the contract fields (newest contract-log entry) and the status (newest status stamp, when\n"
     "   the older copy shows a status that newer history replaced, or has no stamp). An old device re-stamps updatedAt on every job,\n"
     "   so the whole-job merge by updatedAt let its old copy win; a rule's status change or the reader's contract fill has no _fe. */\n"
     "var CGRP = ['contract','contractAmount','contractFrom','contractSignedAt','contractSigned','estSigned','contractStatus','contractTypedAt',\n"
     "  'contractOverride','contractLog','soldAt','contractSkip','contractKeep','contractDocReads','contractSignUndone','contractSignUndoneAt','contractSignUndoneLog','paperSigned'];\n"
     "function isoT(v){ if(v == null || v === '') return ''; if(typeof v === 'number'){ var d = new Date(v); return isFinite(d.getTime()) ? d.toISOString() : ''; } return String(v); }\n"
     "function sigStamps(p){ var o = [], add = function(v){ if (v == null || v === '') return; if (typeof v === 'number') { var d = new Date(v); if (isFinite(d.getTime())) o.push(d.toISOString()); return; } o.push(String(v)); };   /* AUTOSTAGE counts a signed amount: its stamps are contract state too */ var cs = p.contractSigned, es = p.estSigned, ps = p.paperSigned && p.paperSigned.contract; if (cs && typeof cs === 'object') add(cs.at); if (es && typeof es === 'object') add(es.at); if (ps && typeof ps === 'object') { add(ps.at); if (ps.undone) add(ps.undone.at); } add(p.contractSignUndoneAt); return o; }\n"
     "function cHeadOf(p){ var t = '', n = 0; (Array.isArray(p.contractLog) ? p.contractLog : []).forEach(function(x){ n++; var a = x ? isoT(x.at) : ''; if(a > t) t = a; }); sigStamps(p).forEach(function(a){ n++; if(a > t) t = a; }); return { t:t, n:n }; }\n"
     "function cnum(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\\s]/g, '')); return isFinite(x) ? x : 0; }\n"
     "function lastNowOf(p){ var best = null, t = ''; (Array.isArray(p.contractLog) ? p.contractLog : []).forEach(function(x){ var a = x ? isoT(x.at) : ''; if(x && x.now && typeof x.now === 'object' && 'contract' in x.now && a >= t){ t = a; var v = parseFloat(String(x.now.contract == null ? '' : x.now.contract).replace(/[$,\\s]/g, '')); best = isFinite(v) ? v : 0; } }); return best; }\n"
     "function cNewer(x, y){ var a = cHeadOf(x), b = cHeadOf(y); return a.t > b.t || (a.t === b.t && a.n > b.n); }\n"
     "function sStampOf(p){ var t = isoT(p.statusChangedAt); (Array.isArray(p.statusLog) ? p.statusLog : []).forEach(function(x){ var a = x ? isoT(x.at) : ''; if(a > t) t = a; });\n"
     "  var fe = p._fe && p._fe.status; if(fe && fe.at){ var b2 = isoT(fe.at); if(b2 > t) t = b2; } return t; }\n"
     "function replacedBy(S, v){ var n = norm(v); if(!n) return true;\n"
     "  if((Array.isArray(S.statusLog) ? S.statusLog : []).some(function(x){ return x && (norm(x.from) === n || norm(x.to) === n); })) return true;\n"
     "  var fe = S._fe && S._fe.status; return !!(fe && Array.isArray(fe.was) && fe.was.some(function(w){ return norm(w) === n; })); }\n"
     "function stampFix(list, others, self){   /* self: the list is this computer's own copy (a write), not a merge's output */\n"
     "  if(!Array.isArray(list) || !list.length || !Array.isArray(others) || !others.length) return list;\n"
     "  var BY = {};\n"
     "  others.forEach(function(r){ var id = idOf(r); if(id && r && typeof r === 'object') (BY[id] = BY[id] || []).push(r); });\n"
     "  var out = null;\n"
     "  for(var i = 0; i < list.length; i++){\n"
     "    var r = list[i], id = idOf(r); if(!id || !r || typeof r !== 'object' || !BY[id]) continue;\n"
     "    var cp = self && BY[id].indexOf(r) < 0 ? BY[id].concat([r]) : BY[id], o = null;   /* a write: this computer's own record is one of the copies (a merge's output is not: it can be half of each) */\n"
     "    /* the contract: the copy with the newest contract-log entry; the value shown came from the copies that show it */\n"
     "    var C = null; cp.forEach(function(x){ if(cHeadOf(x).t && (!C || cNewer(x, C))) C = x; });\n"
     "    if(C && !(same(C.contract, r.contract) && same(C.contractSignedAt, r.contractSignedAt) && cHeadOf(C).t === cHeadOf(r).t)){\n"
     "      var own = null, rT = cHeadOf(r).t; cp.forEach(function(x){ if(same(x.contract, r.contract) && same(x.contractSignedAt, r.contractSignedAt) && cHeadOf(x).t === rT && (!own || cNewer(x, own))) own = x; });   /* the copies the shown contract state came from (log and signature stamps too) */\n"
     "      var lnC = lastNowOf(C), mixed = !cNewer(C, r) && !cNewer(r, C) && lnC != null && cnum(r.contract) !== lnC && cnum(C.contract) === lnC;   /* half an old copy */\n"
     "      if(cNewer(C, own || r) || mixed){ o = Object.assign({}, r); CGRP.forEach(function(f){ if(Object.prototype.hasOwnProperty.call(C, f)) o[f] = C[f]; else delete o[f]; }); }\n"
     "    }\n"
     "    /* the status: the copy with the newest status stamp, when the status shown came only from older copies */\n"
     "    var S = null; cp.forEach(function(x){ var st = sStampOf(x); if(st && (!S || st > sStampOf(S))) S = x; });\n"
     "    if(S && !same(S.status, r.status)){\n"
     "      var ownT = ''; cp.forEach(function(x){ if(same(x.status, r.status)){ var t2 = sStampOf(x); if(t2 > ownT) ownT = t2; } });\n"
     "      if(sStampOf(S) > ownT && (!ownT || replacedBy(S, r.status))){\n"
     "        o = o || Object.assign({}, r); o.status = S.status;\n"
     "        ['statusChangedAt','statusLog'].forEach(function(f){ if(Object.prototype.hasOwnProperty.call(S, f)) o[f] = S[f]; });\n"
     "        if(S._fe && S._fe.status){ o._fe = Object.assign({}, o._fe || {}); o._fe.status = S._fe.status; }\n"
     "      }\n"
     "    }\n"
     "    if(o){ out = out || list.slice(); out[i] = o; stats.stampFix = (stats.stampFix || 0) + 1; }\n"
     "  }\n"
     "  return out || list;\n"
     "}\n"
     "window._gcxStampFix = stampFix;\n"
     "window._gcxFieldMerge = function(key, out, a, b){\n  if(String(key) !== KEY && String(key) !== 'projects') return out;\n  learnAll(a); learnAll(b);\n  var g = guard(out); if(g !== out) stats.merges++;\n"
     "  try{ g = stampFix(g, [].concat(Array.isArray(a) ? a : [], Array.isArray(b) ? b : [])); }catch(e){}   /* CTRFIX2 */\n")
once("                  try{ keepCloudOnly(b, cloud); fixBody(b); ini = Object.assign({}, ini, { body: JSON.stringify(b) }); }catch(e){}\n",
     "                  try{ keepCloudOnly(b, cloud); fixBody(b);\n"
     "                    /* CTRFIX2: a job copy older than the cloud's (contract log / status stamp) never replaces it */\n"
     "                    if(Array.isArray(cloud)) (Array.isArray(b) ? b : [b]).forEach(function(row){ if(!row || row.key !== KEY) return; var v = row.value, tx = false; if(typeof v === 'string'){ v = jparse(v, null); tx = true; } if(!Array.isArray(v)) return; var g2 = stampFix(v, cloud, true); if(g2 !== v){ row.value = tx ? JSON.stringify(g2) : g2; stats.wireStamp = (stats.wireStamp || 0) + 1; } });\n"
     "                    ini = Object.assign({}, ini, { body: JSON.stringify(b) }); }catch(e){}\n")

# 2. a stale build never uploads the job list
once("function gateUpload(f, self, args){\n  var key = s(args[0]);\n",
     "/* patch CTRFIX2: the job list is never uploaded from an out-of-date build, not even right after a tap — its whole list carries\n"
     "   old copies of every job. A small \"Updating…\" note (no alert); BOOTWATCH updates the page by itself, as always. */\n"
     "var JOBS = /^projects(__chunk\\d+|__manifest)?$/;\n"
     "function updatingNote(){\n"
     "  try { var D = W.document; if (!D || !D.body || D.getElementById('gc-ctr-updating')) return;\n"
     "    var n = D.createElement('div'); n.id = 'gc-ctr-updating'; n.setAttribute('data-gc-keep', '1'); n.setAttribute('role', 'status');\n"
     "    n.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483646;background:#0f2440;color:#fff;padding:6px 12px;border-radius:999px;font:600 12px/1.3 -apple-system,Segoe UI,Arial,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.25)';\n"
     "    n.textContent = 'Updating…'; D.body.appendChild(n); } catch (e) {}\n"
     "}\n"
     "function gateUpload(f, self, args){\n  var key = s(args[0]);\n"
     "  if (!off && ST.state === 'stale' && JOBS.test(key)) { ST.held++; ST.heldKeys[key] = Date.now(); ST.jobsHeld = (ST.jobsHeld || 0) + 1; updatingNote();   /* " + MARK + " */\n"
     "    var pj = Promise.reject(new Error('held: this copy of the CRM is out of date — the job list is saved after it updates')); pj.catch(function(){}); return pj; }\n")

# 2b. ... by any path: the sync's own sbWrite posts to gc_kv without _supaUpsert, so the gc_kv write hook holds it too
once("  _gate: gateUpload, _older: older, _person: function(t){ lastPerson = t == null ? Date.now() : t; }, _set: setState",
     "  _gate: gateUpload, _older: older, _person: function(t){ lastPerson = t == null ? Date.now() : t; }, _set: setState,\n  /* CTRFIX2: the job list is never sent from an out-of-date copy, by any path (the sync's own sbWrite goes to gc_kv without _supaUpsert) */\n  holdJobs: function(keys){ if (off || ST.state !== 'stale') return false; var hit = (Array.isArray(keys) ? keys : [keys]).filter(function(k){ return JOBS.test(s(k)); });\n    if (!hit.length) return false; ST.held++; ST.jobsHeld = (ST.jobsHeld || 0) + 1; hit.forEach(function(k){ ST.heldKeys[k] = Date.now(); }); updatingNote(); return true; }")
once("          var nf2 = function(inp, ini){\n            var self2 = this;\n            try{\n",
     "          var nf2 = function(inp, ini){\n            var self2 = this;\n            try{   /* CTRFIX2: an out-of-date copy never sends the job list (\"Updating…\" — it goes after the reload, through the merges) */\n              if(ini && typeof ini.body === 'string' && window._gcStaleGate && typeof window._gcStaleGate.holdJobs === 'function'){\n                var jk = []; ini.body.replace(/\"key\"\\s*:\\s*\"(projects(?:__chunk\\d+|__manifest)?)\"/g, function(_, k){ jk.push(k); return _; });\n                if(jk.length && window._gcStaleGate.holdJobs(jk)) return Promise.reject(new Error('held: this copy of the CRM is out of date — the job list is saved after it updates'));\n              }\n            }catch(e){}\n            try{\n")

# 2c. the sync's own push loop and sbWrite: held at the source (not "unsent", nothing in flight), so the automatic update is not held up
once("      var _s = _sig || JSON.stringify(_v);\n",
     "      /* CTRFIX2: an out-of-date copy keeps its job list (\"Updating…\"): not sent, not counted as unsent — the update is not held up by it */\n      try{ if(window._gcStaleGate && typeof window._gcStaleGate.holdJobs === 'function' && window._gcStaleGate.holdJobs(_k)){ delete _gcsvBad[_k]; delete _gcsvFly[_k]; continue; } }catch(e){}\n      var _s = _sig || JSON.stringify(_v);\n")
once("async function sbWrite(key, value){\n  if(!key || value===undefined) return false;\n",
     "async function sbWrite(key, value){\n  if(!key || value===undefined) return false;\n  try{ if(window._gcStaleGate && typeof window._gcStaleGate.holdJobs === 'function' && window._gcStaleGate.holdJobs(key)) return false; }catch(e){}   /* CTRFIX2: never from an out-of-date copy */\n")

# 2d. the screen-hold park merge (__gcSafePark / __gcSafeSetter): a held job list older than the screen keeps nothing older than its stamps
once("      var u = toUpdate(a0);\n",
     "      var u = toUpdate(a0, name);\n")
once("    var u = toUpdate(v);\n    if(!u){ stats.plain++;",
     "    var u = toUpdate(v, name);\n    if(!u){ stats.plain++;")
once("function toUpdate(v){\n  var pl = null; try{ pl = plan(v); }catch(e){ pl = null; }\n",
     "/* patch CTRFIX2: a held job list older than the screen it is merged onto looks as if it edited every field that changed since,\n   so its older status / contract won. The job fields with their own stamps (contract log, signature, status log) keep the newest\n   copy's state, per record (SYNC-A's _gcxStampFix, the rule the cloud merges use). */\nfunction newestJobs(name, out, prev, list){\n  if(name !== '_setProjects' || !Array.isArray(out) || typeof window._gcxStampFix !== 'function') return out;\n  try{ return window._gcxStampFix(out, [].concat(Array.isArray(prev) ? prev : [], Array.isArray(list) ? list : [])); }catch(e){ return out; }\n}\nfunction toUpdate(v, name){\n  var pl = null; try{ pl = plan(v); }catch(e){ pl = null; }\n")
once("  var u = function(prev){ try{ return merge(pl, v, prev); }catch(e){ return v; } };\n",
     "  var u = function(prev){ var m; try{ m = merge(pl, v, prev); }catch(e){ return v; } return newestJobs(name, m, prev, v); };   /* CTRFIX2 */\n")

open(p, 'w', encoding='utf-8').write(t)
print('CTRFIX2: patched')
