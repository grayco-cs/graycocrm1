#!/usr/bin/env python3
"""PHONEPERF: "Lots of lags here still on everyone's phone" (owner 12/9, iPhone).
Measured (tools/tests/test_PHONEPERF.mjs, iPhone 13 emulation, CPU x4, offline harness, made-up data):

1. Wrappers re-wrapping each other forever (the TILEDUP bug, in many more places). About a dozen add-ons each wrap
   window._setView (and buildTodoItems, _gcMarkEstimateWinner, _gcOpenCheckRun, _gcQueueCommissionForJob, the
   register dedupers, doSave, idbSet) and re-check every 1-6 s whether THEIR mark is on the top function. Each new
   wrapper hides the marks of the ones under it, so they wrap again, and again: on a phone left open the chain grew
   by ~25 layers a minute on _setView alone, and every tab / tile tap ran through all of them.
   Fix: (a) an early script keeps the marks visible: when a MARKED wrapper replaces one of those window functions,
   the marks of the chain under it are copied onto it (a plain function with no mark -- the app's own, a fresh
   definition -- is left alone, so wrappers still wrap a fresh one); (b) doSave (a global function the early script
   cannot watch) and idbSet (re-defined by its own fixes) carry the inner marks at each wrapper.
2. SCHEDSYNC's 2 s tick walked the whole schedule once per active job (jobs x rows): ~2 s of every idle minute on a
   phone with a real schedule. The Tentative-paper rows are now grouped by job once per tick (same rows, same order).
3. PERFREP3's dead-tap watcher read visibility inside the page observer while a tap's screen was being drawn (a
   forced layout per change, 100-180 ms per tap at CPU x4): the change is judged right after the next frame.
4. TIMEOFF's 1 s strip (📅 My schedule, under the Home buttons) walked the whole schedule twice a second: a person's
   work for a day is kept until the schedule, the jobs or the company filter change (30 s at most).
5. QUIET (phones only): the add-ons' fast re-check timers (<= 2 s) are paced as the SYNCCPU list already is -- at most
   every max(3 s, 2 x their period) while nobody has touched the screen for 3 s; a touch brings them back at once.
   Saves, sync, sign-in, the clock and everything QUIET keeps: untouched. Desk computers: unchanged.
Kill switch for 1 and 5: localStorage gc_phoneperf_off = '1'. Console: __gcPhonePerf.state()
"""
import sys, os
P = os.path.join(sys.argv[1] if len(sys.argv) > 1 else '.', 'index.html')
s = open(P, encoding='utf-8').read()
MARK = '__GC_PATCH_PHONEPERF__'
if MARK in s:
    print('already patched'); sys.exit(0)

EARLY = r'''<script id="gc-patch-phoneperf-early">
/* __GC_PATCH_PHONEPERF__ (patch PHONEPERF, owner 12/9: "Lots of lags here still on everyone's phone") -- wrappers stop
   re-wrapping each other. Each add-on below wraps one of these window functions and checks for ITS mark on the top function;
   the next wrapper hid it, so it wrapped again -- forever (measured: _setView ~25 layers a minute on an idle phone; every
   tap ran through all of them). Here a MARKED wrapper put over one of these gets the marks of the chain under it, so every
   add-on sees itself already in and wraps once. A function with no mark (the app's own, a fresh one) is left as it is.
   Off: localStorage gc_phoneperf_off = '1'. Console: __gcPhonePerf.state() */
(function(){
'use strict';
var W = window; if (W.__gcPhonePerf) return;
var off = false; try { off = W.localStorage.getItem('gc_phoneperf_off') === '1'; } catch (e) {}
var S = { off: off, sets: {}, carried: {}, kept: {} };
W.__gcPhonePerf = { state: function(){ return JSON.parse(JSON.stringify(S)); } };
if (off) return;
var NAMES = ['_setView', 'buildTodoItems', '_gcMarkEstimateWinner', '_gcOpenCheckRun', '_gcQueueCommissionForJob', '_gcDedupeRegister',
  '_gcDedupeSubInvoices', '_gcPurgeZeroRegister', '_gcJobDashboard'];
function mark(k, x){ return k.length > 2 && k.charCodeAt(0) === 95 && k.charCodeAt(1) === 95 && !!x && (x === true || typeof x === 'number' || typeof x === 'string'); }
function marked(f){ try { var ks = Object.keys(f); for (var i = 0; i < ks.length; i++) if (mark(ks[i], f[ks[i]])) return true; } catch (e) {} return false; }
function carry(name, v, old){
  var n = 0;
  try { for (var k in old) { var x = old[k]; if (mark(k, x) && !Object.prototype.hasOwnProperty.call(v, k)) { v[k] = x; n++; } } } catch (e) {}
  if (n) S.carried[name] = (S.carried[name] || 0) + 1;
}
NAMES.forEach(function(name){
  if (Object.prototype.hasOwnProperty.call(W, name)) return;
  var val;
  try {
    Object.defineProperty(W, name, { configurable: true, enumerable: true,
      get: function(){ return val; },
      set: function(v){
        var old = val; val = v; S.sets[name] = (S.sets[name] || 0) + 1;
        if (typeof v !== 'function' || typeof old !== 'function' || v === old) return;
        if (marked(v)) { carry(name, v, old); return; }
        /* (a wrapper that puts its mark on right after: once that line has run) */
        try { Promise.resolve().then(function(){ if (val === v && marked(v)) carry(name, v, old); }); } catch (e) {}
      } });
  } catch (e) {}
});
})();
</script>
'''
CP = "for (var _k in {F}) {{ var _x = {F}[_k]; if (_k.slice(0, 2) === '__' && (_x === true || typeof _x === 'number' || typeof _x === 'string') && !({W} && Object.prototype.hasOwnProperty.call({W}, _k))) {W}[_k] = _x; }} "
def cp(F, Wn):
    return "try { " + CP.format(F=F, W=Wn).replace("!(" + Wn + " && ", "!(") + "} catch (_e) {} "

R = [
  # 0 -- the early script, before every other script
  ('<head>\n<script id="gc-patch-po4">', '<head>\n' + EARLY + '<script id="gc-patch-po4">'),
  # 1b -- doSave / idbSet wrappers carry the inner marks (PHONEPERF)
  ("  w.__gcEST = true; window.doSave = w;",
   "  " + cp('f', 'w') + "w.__gcEST = true; window.doSave = w;   /* PHONEPERF: the inner marks stay visible */"),
  ("  w.__rp = true; W.doSave = w;",
   "  " + cp('f', 'w') + "w.__rp = true; W.doSave = w;   /* PHONEPERF */"),
  ("wS2.__est3 = true; wS2.__rp = true; W.doSave = wS2; }",
   cp('oS2', 'wS2') + "wS2.__est3 = true; wS2.__rp = true; W.doSave = wS2; }"),
  ("w3.__gcMatOrder = true; try { W.doSave = w3; } catch (e) {} }",
   cp('ds', 'w3') + "w3.__gcMatOrder = true; try { W.doSave = w3; } catch (e) {} }"),
  ("      g.__gcVault = true; try { window.idbSet = g; } catch (e) {}",
   "      " + cp('f', 'g') + "g.__gcVault = true; try { window.idbSet = g; } catch (e) {}   /* PHONEPERF */"),
  ("    w.__nodupes=true; w.__raw=f;\n    try{ window.idbSet=w; }catch(e){}",
   "    " + cp('f', 'w') + "w.__nodupes=true; w.__raw=f;   /* PHONEPERF */\n    try{ window.idbSet=w; }catch(e){}"),
  # 2 -- SCHEDSYNC: the Tentative rows by job, once per tick
  ("""    var rows = sched().filter(function(r){ return pidOf(r) === s(p.id) && r.source === 'sched-doc' && live(r) && isTent(r); }); if (!rows.length) return;""",
   """    if (!TB) { TB = {}; sched().forEach(function(r){ if (r.source === 'sched-doc' && live(r) && isTent(r)) { var k = pidOf(r); (TB[k] || (TB[k] = [])).push(r); } }); }   /* PHONEPERF: once per tick (was the whole schedule per active job) */
    var rows = TB[s(p.id)] || []; if (!rows.length) return;"""),
  ("  var was = STAT0; STAT0 = now;\n  projects().forEach(function(p){\n    if (!active(p)) return;\n    if (!TB)",
   "  var was = STAT0, TB = null; STAT0 = now;\n  projects().forEach(function(p){\n    if (!active(p)) return;\n    if (!TB)"),
  ("finish(c); return; }\n  }\n  function arm(){", "finish(c); return; } }\n  }\n  function arm(){"),
  # 3 -- PERFREP3: judged after the next frame
  ("""  function onMut(list){
    var c = cur; if (!c || c.done) { disarm(); return; }
    for (var i = 0; i < list.length; i++) if (visMut(list[i])) { c.change = now(); try {""",
   """  function onMut(list){
    var c = cur; if (!c || c.done) { disarm(); return; }
    /* patch PHONEPERF: judged right after the next frame (the layout is fresh then): reading visibility here made the
       browser lay the page out in the middle of drawing what the tap opened (100-180 ms a tap on a phone) */
    (c.q || (c.q = [])).push([list, now()]); if (c.q.length > 400) c.q.shift();
    if (c.qT) return; c.qT = 1;
    var go = function(){ if (c.qT !== 1) return; c.qT = 0; var q = c.q; c.q = []; if (!c.done && cur === c) judge(c, q); };
    try { if (W.requestAnimationFrame && !D.hidden) { W.requestAnimationFrame(function(){ ST.call(W, go, 0); }); ST.call(W, go, 600); } else ST.call(W, go, 0); } catch (e) { go(); }
  }
  function judge(c, q){
    for (var j = 0; j < q.length; j++) { var list = q[j][0]; for (var i = 0; i < list.length; i++) if (visMut(list[i])) { c.change = q[j][1]; try {"""),
  # 4 -- TIMEOFF: a person's work for a day, kept until the schedule / jobs / filter change (30 s at most)
  ("function jobsOn(u, day){\n  if (!u) return [];\n  var n = low(u.name), e = low(u.email), out = [], seen = {};",
   """var JOC = { at: 0, m: {} };   /* patch PHONEPERF: the strip under the Home buttons asked this twice a second (the whole schedule each time) */
function jobsOn(u, day){
  if (!u) return [];
  var c = C(), cf = '', t = Date.now(); try { cf = String(W.localStorage.getItem('gc_co_filter') || ''); } catch (e) {}
  if (JOC.s !== c.schedule || JOC.p !== c.projects || JOC.f !== W._gcSchedVisible || JOC.cf !== cf || !(t - JOC.at < 30000 && t >= JOC.at)) JOC = { s: c.schedule, p: c.projects, f: W._gcSchedVisible, cf: cf, at: t, m: {} };
  var k = low(u.name) + '|' + low(u.email) + '|' + day, v = JOC.m[k];
  if (!v) v = JOC.m[k] = jobsOn0(u, day);
  return v.slice();
}
function jobsOn0(u, day){
  var n = low(u.name), e = low(u.email), out = [], seen = {};"""),
  ("W.addEventListener('gc-co-filter', function(){ var el = D.getElementById('gc-to-schedbar'); if (el) el.__h = '';",
   "W.addEventListener('gc-co-filter', function(){ JOC = { at: 0, m: {} }; var el = D.getElementById('gc-to-schedbar'); if (el) el.__h = '';"),
  # 5 -- QUIET: on a phone, every add-on's fast re-check timer is paced like the SYNCCPU list
  ("    var pace = repeat && +ms > 0 && +ms <= 2000 && !!PACE[o], slow = Math.max(3000, 2 * ms), ranAt = 0;   /* SYNCCPU (IDLEPACE) */",
   "    var pace = repeat && +ms > 0 && +ms <= 2000 && (!!PACE[o] || (pqClass(o) === 'park' && !PQ_KEEP.test(o))), slow = Math.max(3000, 2 * ms), ranAt = 0, own = !!PACE[o];   /* SYNCCPU (IDLEPACE) + PHONEPERF: every add-on's on a phone */"),
  ("      if (pace) { var pn = Date.now(); if (pn - lastIn > IDLE_MS && pn - ranAt < slow - 50) {",
   "      if (pace && (own || ppPhone())) { var pn = Date.now(); if (pn - lastIn > IDLE_MS && pn - ranAt < slow - 50) {"),
  ("var lastIn = Date.now(), IDLE_MS = 3000;",
   """var lastIn = Date.now(), IDLE_MS = 3000;
/* PHONEPERF: a phone (the same test the Field uses; until it is known: an iPhone / Android with touch). Off: gc_phoneperf_off */
var ppOff = false; try { ppOff = W.localStorage.getItem('gc_phoneperf_off') === '1'; } catch (e) {}
var ppAt = 0, ppV = false;
function ppPhone(){
  if (ppOff) return false;
  var n = Date.now(); if (n - ppAt < 5000) return ppV; ppAt = n;
  try { ppV = W._gcDevice && typeof W._gcDevice.phone === 'function' ? !!W._gcDevice.phone() : (/iPhone|iPod|Android.+Mobile/i.test(navigator.userAgent || '') && (navigator.maxTouchPoints || 0) > 0); } catch (e) { ppV = false; }
  return ppV;
}"""),
]
for a, b in R:
    n = s.count(a)
    assert n == 1, (n, a[:90])
    s = s.replace(a, b)
open(P, 'w', encoding='utf-8').write(s)
print('patched')
