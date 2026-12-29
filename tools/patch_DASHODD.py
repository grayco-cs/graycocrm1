#!/usr/bin/env python3
"""patch DASHODD + DASHYEAR (owner 12/28, his Dashboard: "Whole screen looks off ... Shouldn't we have different filters in this dashboard, we used to").
Why the tabs under the five boxes were not there: only a background timer drew them. The page puts such timers off while the mouse moves, a key is pressed
or a form is open, to every 30 seconds when nobody touches it, and longer when one look takes long. With 600 jobs a look took 1 to 4 seconds: the tabs did
not come at all. Now their place is a part of the Dashboard page and they are drawn with it (window._gcDashViews.at).
  * tools/dashviews.js (word for word in the page): the tab row stands at once; each number on its own (one that cannot be worked out says so, the others
    stay); records with an amount or date nobody can read are named; job names, job costs and margins are read once, not once for every job.
  * DASHYEAR: the year picker is back at the top right of the company Dashboard (patch FIVENUM had taken it away); it is the one year for the job list and
    every tab; the second picker in the tab row is gone.
  * Speed: overhead jobs, the job page's money and "costs to confirm" are looked up once for a list of jobs (same answers).
  * The five boxes: each number on its own as well (tools/fivenum_tail.js).
Tests: tools/tests/test_DASHODD.mjs. Idempotent: a second run says "already patched"; a changed tools copy is put in again."""
import os, sys
H = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(H), 'index.html')
rd = lambda p: open(p, encoding='utf-8', errors='surrogateescape', newline='').read()
t = t0 = rd(P); M = '/* patch DASHODD */'
def once(a, b):
    global t
    if t.count(a) != 1: sys.exit('DASHODD: %d of: %s' % (t.count(a), a[:120].replace('\n', ' / ')))
    t = t.replace(a, b)
def block(tag, code):
    global t
    if t.count(tag) != 1: sys.exit('DASHODD: %d of %s' % (t.count(tag), tag))
    i = t.index(tag); j = t.index('</script>', i) + 9; t = t[:i] + code + t[j:]
if M not in t:
    once('!(window._gcFive&&window._gcFive.on(y,H))/* the tabs have their own year */&&e.jsx("select",{value:_yr,', 'e.jsx("select",{"data-dv-year":"1","aria-label":"Year",title:"Year: for the jobs and the tabs below",value:_yr,')
    once(']},N.l))}),(xt&&ke.length>0||Ve.length>0)&&e.jsx("div",', ']},N.l))}),e.jsx("div",{id:"gc-dashviews","data-gc-keep":"1",ref:function(_d){_d&&window._gcDashViews&&window._gcDashViews.at&&window._gcDashViews.at(_d)}},"gc-dashviews")' + M + ',(xt&&ke.length>0||Ve.length>0)&&e.jsx("div",')
    # overhead jobs: looked up once per run, not searched through for every cost
    once("  function isOverhead(e){\n", """  var OHJ = { on: 0, m: null };   /* patch DASHODD */
  function ohJob(pid){
    var P = (window._crm&&window._crm.projects)||[];
    if(!OHJ.on || OHJ.p !== P){ var o = OHJ = { on: 1, p: P, m: Object.create(null) }; P.forEach(function(q){ if(!q) return; var k = String(q.id); if(!(k in o.m)) o.m[k] = q.overhead===true; }); Promise.resolve().then(function(){ o.on = 0; }); }
    return OHJ.m[pid]===true;
  }
  function isOverhead(e){
""")
    once("var _ohp=pidOf(e), _ohj=((window._crm&&window._crm.projects)||[]).filter(function(q){ return q&&String(q.id)===_ohp; })[0]; if(_ohj&&_ohj.overhead===true) return true;", "if(ohJob(pidOf(e))) return true;")
    once("function moneyOf(p){\n  var c = C(), pid = s(p.id),", "function moneyOf(p){\n  var c = (s(p.id) && W._gcFpMoney.by && W._gcFpMoney.by(s(p.id))) || C(), pid = s(p.id),   /* patch DASHODD: many jobs at once: the records already sorted by job */")
    once("function costs(pid){\n  var p = proj(pid); if (!p) return [];", """/* patch DASHODD: the same answers for many jobs, the lists read once */
function costsMany(pids){
  var X = { ex: Object.create(null), inv: Object.create(null), Q: [], dec: {} }, out = {}, put = function(m, r){ if (r) (m[s(r.pid)] = m[s(r.pid)] || []).push(r); };
  arr(crm().expenses).forEach(function(r){ put(X.ex, r); }); invoices().forEach(function(r){ put(X.inv, r); });
  try { X.Q = W._gcMatchOk && W._gcMatchOkUI && W._gcMatchOkUI.questions ? W._gcMatchOkUI.questions() : []; if (X.Q.length) { X.idx = W._gcMatchOk.index(projects()); X.usual = W._gcMatchOk.usualMap(crm().expenses, today()); } } catch (e) { warn(e); X.Q = []; }
  (Array.isArray(pids) ? pids : []).forEach(function(id){ out[s(id)] = costs(id, X); }); return out;
}
function costs(pid, X){
  var p = proj(pid); if (!p) return [];""")
    once("[['expenses', arr(crm().expenses)], ['invs', invoices()]].forEach(function(L){ L[1].forEach(function(r){\n    if (s(r.pid)", "[['expenses', X ? arr(X.ex[s(pid)]) : arr(crm().expenses)], ['invs', X ? arr(X.inv[s(pid)]) : invoices()]].forEach(function(L){ L[1].forEach(function(r){\n    if (s(r.pid)")
    once("var MO = W._gcMatchOk, Q = W._gcMatchOkUI && W._gcMatchOkUI.questions ? W._gcMatchOkUI.questions() : [];", "var MO = W._gcMatchOk, Q = X ? X.Q : W._gcMatchOkUI && W._gcMatchOkUI.questions ? W._gcMatchOkUI.questions() : [];")
    once("var idx = MO.index(projects()), usual = MO.usualMap(crm().expenses, today());\n      Q.forEach(", "var idx = X ? X.idx : MO.index(projects()), usual = X ? X.usual : MO.usualMap(crm().expenses, today());\n      Q.forEach(")
    once("        var d = MO.decide({ vendor: it.vendor, memo: it.memo, desc: it.title,", "        var d = X && X.dec[s(it.id)] || MO.decide({ vendor: it.vendor, memo: it.memo, desc: it.title,")
    once("{ idx: idx, usual: usual });\n        var hit = d.auto && s(d.pid) === s(pid)", "{ idx: idx, usual: usual }); if (X) X.dec[s(it.id)] = d;\n        var hit = d.auto && s(d.pid) === s(pid)")
    once("setExpected: setExpected, costs: costs, confirm: confirm,", "setExpected: setExpected, costs: function(pid){ return costs(pid); }, costsMany: costsMany, confirm: confirm,")
    # the five boxes: each number on its own
    once("""  RULES.bind(); var ar=computeAR(), o=null, j=computeJobs({from:'',to:''},{pm:''}), rev=pnlRows(monthR(),{basis:'cash'}).rev;
  if(EXTRA.loadedAt) o=computeOut(); else if(""", """  RULES.bind(); var t=function(f){ try{ return f(); }catch(e){ try{ console.warn('[GC] FIVENUM', e); }catch(x){} return { bad:true }; } };   /* patch DASHODD: one that cannot be worked out does not take the others along */
  if(EXTRA.loadedAt); else if(""")
    once("""  return { owed:{ total:ar.totals.all, n:ar.rows.length }, collected:{ total:sum(rev), n:rev.length }, losing:{ n:j.rows.filter(function(r){ return r.losing; }).length },
    bills: o ? { total:r2(o.totals.late+o.totals.thisFri), late:o.totals.late, n:o.all.filter(function(x){ return x.when==='late'||x.when==='thisFri'; }).length } : null };""", """  return { owed:t(function(){ var ar=computeAR(); return { total:ar.totals.all, n:ar.rows.length }; }), collected:t(function(){ var rev=pnlRows(monthR(),{basis:'cash'}).rev; return { total:sum(rev), n:rev.length }; }),
    losing:t(function(){ return { n:computeJobs({from:'',to:''},{pm:''}).rows.filter(function(r){ return r.losing; }).length }; }),
    bills: EXTRA.loadedAt ? t(function(){ var o=computeOut(); return { total:r2(o.totals.late+o.totals.thisFri), late:o.totals.late, n:o.all.filter(function(x){ return x.when==='late'||x.when==='thisFri'; }).length }; }) : null };""")
block('<script id="gc-patch-dashviews">', rd(os.path.join(H, 'dashviews.js')).strip('\n'))
block('<script id="gc-patch-fivenum">', '<script id="gc-patch-fivenum">\n' + rd(os.path.join(H, 'fivenum_tail.js')).rstrip('\n') + '\n</script>')
if t == t0: print('DASHODD: already patched'); sys.exit(0)
open(P + '.tmp', 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t); os.replace(P + '.tmp', P); print('DASHODD: patched')
