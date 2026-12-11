#!/usr/bin/env python3
"""Idempotent patch CTRFIX — the Dashboard's Contracted / Backlog flipped (owner 12/10: "was 1.6 what happened",
then "did it again ... AND ITS BACK ALREADY"): Company view, 2026, Contracted dropped ~30% and Backlog ~97% for a while and came
back, with Billed unchanged. The cloud's job list was right the whole time; the drop was exactly the jobs whose contract the
contract reader (CONTRACTAMT) filled from their signed papers on 12/8-12/9 — the page was, for a while, adding up an OLDER copy
of those jobs (contract 0 / no signed date / an old status) that a reload, a merge or an old device's copy had put back on the
screen, until the next pull or the field guard put the current copy back.

1. CONTOTAL counts each job from its NEWEST contract state seen on this page: a job's contract fields (contract, the paper it
   came from, the signed date, the override, the log) come from the copy with the newest contract-log entry, and its status from
   the copy with the newest status stamp (statusChangedAt / statusLog / the person's status edit). The contract log only grows
   (an ↩ Undo is a new entry), so an older copy can never take a filled contract away from the tiles; a real change (a newer
   entry, a newer status) still wins at once. Display only — nothing stored changes, no write.
2. The money tiles (Collected, Billed, Contracted, Backlog, Job Costs, Gross Profit, Gross Margin) say "loading…" until this
   page's first pull from the cloud has finished (window._gcPullsDone(), new), instead of drawing totals from the device's own
   older copy right after an open / an automatic update. After 60 s they draw anyway (offline).
Usage: python3 tools/patch_CTRFIX.py [index.html]"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_CTRFIX__'
if MARK in t:
    print('CTRFIX: already patched'); sys.exit(0)
for need in ('<script id="gc-patch-contotal">', '__gcPullDoneN'):
    assert need in t, ('CTRFIX needs', need)

def once(old, new):
    global t
    n = t.count(old); assert n == 1, ('CTRFIX anchor', n, old[:120]); t = t.replace(old, new)

# 0. the pull counter, readable by the page
once("var __gcLastTrueFull = Date.now(), _pmFlight = null, __gcPullStart = 0, __gcPullDoneN = 0;\n",
     "var __gcLastTrueFull = Date.now(), _pmFlight = null, __gcPullStart = 0, __gcPullDoneN = 0;\n"
     "window._gcPullsDone = function(){ return __gcPullDoneN; };   /* patch CTRFIX: the Dashboard's money waits for the first pull */\n")

# 1. CONTOTAL: the newest contract state of each job
once("function invList(invs){ if (invs) return invs;",
     "/* " + MARK + " patch CTRFIX (owner 12/10: Contracted 1.6M -> 1.14M -> back): each job counted from its NEWEST contract state\n"
     "   seen on this page — the contract fields from the copy with the newest contract-log entry, the status from the copy with the\n"
     "   newest status stamp. An older copy (a reload's disk copy, an old device's merge) can not take a filled contract off the tiles. */\n"
     "var CF = ['contract', 'contractAmount', 'contractFrom', 'contractSignedAt', 'contractSigned', 'estSigned', 'contractStatus', 'contractTypedAt',\n"
     "  'contractOverride', 'contractLog', 'soldAt', 'paperSigned', 'contractSignUndone', 'contractSignUndoneAt'];\n"
     "var HEAD = {};\n"
     "function lastNow(p){ var best = null, t = ''; arr(p.contractLog).forEach(function(x){ var a = x && x.at != null ? String(x.at) : ''; if (x && x.now && typeof x.now === 'object' && 'contract' in x.now && a >= t) { t = a; best = num(x.now.contract); } }); return best; }   /* the contract the newest log entry left */\n"
     "function sigStamps(p){ var o = [], add = function(v){ if (v == null || v === '') return; if (typeof v === 'number') { var d = new Date(v); if (isFinite(d.getTime())) o.push(d.toISOString()); return; } o.push(String(v)); };   /* AUTOSTAGE counts a signed amount: its stamps are contract state too */ var cs = p.contractSigned, es = p.estSigned, ps = p.paperSigned && p.paperSigned.contract; if (cs && typeof cs === 'object') add(cs.at); if (es && typeof es === 'object') add(es.at); if (ps && typeof ps === 'object') { add(ps.at); if (ps.undone) add(ps.undone.at); } add(p.contractSignUndoneAt); return o; }\n"
     "function cHead(p){ var t = '', n = 0; arr(p.contractLog).forEach(function(x){ n++; var a = x && x.at != null ? String(x.at) : ''; if (a > t) t = a; }); sigStamps(p).forEach(function(a){ n++; if (a > t) t = a; }); return { t: t, n: n }; }\n"
     "function isoOf(v){ if (v == null || v === '') return ''; if (typeof v === 'number') { var d = new Date(v); return isFinite(d.getTime()) ? d.toISOString() : ''; } return String(v); }\n"
     "function sStamp(p){ var t = isoOf(p.statusChangedAt); arr(p.statusLog).forEach(function(x){ var a = x ? isoOf(x.at) : ''; if (a > t) t = a; });\n"
     "  var fe = p._fe && p._fe.status; if (fe && fe.at) { var b = isoOf(fe.at); if (b > t) t = b; } return t; }\n"
     "function learn(p){\n"
     "  if (!p || typeof p !== 'object' || p.id == null || p.id === '') return;\n"
     "  var k = String(p.id), h = HEAD[k] || (HEAD[k] = { c: null, s: null }), c = cHead(p), st = sStamp(p);\n"
     "  if (c.t && (!h.c || c.t > h.c.t || (c.t === h.c.t && c.n > h.c.n))) { var f = {}; CF.forEach(function(x){ f[x] = Object.prototype.hasOwnProperty.call(p, x) ? p[x] : undefined; }); h.c = { t: c.t, n: c.n, f: f }; }\n"
     "  if (st && (!h.s || st > h.s.t)) h.s = { t: st, v: p.status };\n"
     "}\n"
     "function newest(p){\n"
     "  if (!p || typeof p !== 'object' || p.id == null || p.id === '') return p;\n"
     "  learn(p); var h = HEAD[String(p.id)], o = null;\n"
     "  if (h.c) { var c = cHead(p), ln = lastNow(p), mixed = c.t === h.c.t && c.n === h.c.n && ln != null && num(p.contract) !== ln && num(h.c.f.contract) === ln;   /* CTRFIX2: half an old copy */\n"
     "    if (c.t < h.c.t || (c.t === h.c.t && c.n < h.c.n) || mixed) { o = Object.assign({}, p); CF.forEach(function(x){ if (h.c.f[x] === undefined) delete o[x]; else o[x] = h.c.f[x]; }); } }\n"
     "  if (h.s && sStamp(p) < h.s.t && low(h.s.v) !== low(p.status)) { o = o || Object.assign({}, p); o.status = h.s.v; }\n"
     "  return o || p;\n"
     "}\n"
     "function freshJobs(jobs){\n"
     "  try { arr(crm().projects).forEach(learn); } catch (e) {}\n"
     "  return arr(jobs).map(newest);\n"
     "}\n"
     "var T0 = Date.now();\n"
     "function ready(){ try { if (typeof W._gcPullsDone !== 'function') return true; return W._gcPullsDone() > 0 || Date.now() - T0 > 60000; } catch (e) { return true; } }\n"
     "function invList(invs){ if (invs) return invs;")
once("function contracted(jobs, year, month){\n  var t = 0, ids = {}, rows = [];\n  arr(jobs).forEach(function(p){",
     "function contracted(jobs, year, month){\n  var t = 0, ids = {}, rows = [];\n  freshJobs(jobs).forEach(function(p){   /* CTRFIX */")
once("  var end = String(year) + '-12-31', ids = {}, open = [];\n  arr(jobs).forEach(function(p){",
     "  var end = String(year) + '-12-31', ids = {}, open = [];\n  freshJobs(jobs).forEach(function(p){   /* CTRFIX */")
once("W._gcYearMoney = W._gcDashMoney = {\n",
     "W._gcYearMoney = W._gcDashMoney = {\n"
     "  ready: ready, freshJobs: freshJobs,   /* patch CTRFIX */\n")

# 2. the tiles wait for the first pull
R = '(window._gcDashMoney&&window._gcDashMoney.ready&&!window._gcDashMoney.ready())'
once('{l:"Collected (cash in)",v:ue(_cash)},{l:"Billed (invoices sent)",v:ue(_billedY)}',
     '{l:"Collected (cash in)",v:' + R + '?"loading…":ue(_cash)},{l:"Billed (invoices sent)",v:' + R + '?"loading…":ue(_billedY)}')
once('{l:"Contracted",v:ue(_contracted)}',
     '{l:"Contracted",v:' + R + '?"loading…":ue(_contracted)}/* CTRFIX */')
once('[{l:"Backlog (unbilled)",v:ue(window._gcDashMoney.backlog(_allMyJobs,_yr,_cBa))}]',
     '[{l:"Backlog (unbilled)",v:' + R + '?"loading…":ue(window._gcDashMoney.backlog(_allMyJobs,_yr,_cBa))}]')
once('[{l:"Job Costs",v:ue(U)},{l:"Gross Profit",v:ue(_cash-U),c:_cash-U>=0?u.grn:u.red},{l:"Gross Margin",v:(_cash>0?(Math.round((_cash-U)/_cash*1000)/10)+"%":"—"),c:_cash-U>=0?u.grn:u.red}]',
     '[{l:"Job Costs",v:' + R + '?"loading…":ue(U)},{l:"Gross Profit",v:' + R + '?"loading…":ue(_cash-U),c:_cash-U>=0?u.grn:u.red},{l:"Gross Margin",v:' + R + '?"loading…":(_cash>0?(Math.round((_cash-U)/_cash*1000)/10)+"%":"—"),c:_cash-U>=0?u.grn:u.red}]')

open(p, 'w', encoding='utf-8').write(t)
print('CTRFIX: patched')
