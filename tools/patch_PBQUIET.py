#!/usr/bin/env python3
"""patch PBQUIET (owner 12/2): "PlanBuilder is lagging badly" (desktop, ~1530 px).

PlanBuilder runs as a same-origin iframe in the CRM's 📐 PlanBuilder tab, so it shares ONE main thread with the CRM page.
Measured with PlanBuilder sitting idle (tools/tests/test_PBQUIET.mjs world, 60 s profile): the CRM page used ~105-145 ms of
CPU per second and froze the thread every few seconds for 60-370 ms -- ~300 background loops (badge counts, the To-Do build,
the envcomp / envdocs sweeps, the field-desk list check, the approvals record check, the screen sweeps, the page scans...)
each waking every 0.25-3 s, plus their cloud reads (spSend).

Fix, in the central timer layer every later script's timers go through (gc-patch-quiet's tagged timers):
1. "Background work gate": while the 📐 PlanBuilder tab is the CRM view on screen (its frame is what shows -- not while
   the Estimate Builder or another CRM window is open over it), or the CRM page is hidden, the
   repeating timers (period < 60 s) of the screen / badge / sweep scripts are PARKED (their browser timer is stopped:
   no wake-ups at all), and their delayed one-shot timers (>= 1 s) are held. Leaving the tab restarts every parked loop
   and runs each held / parked job once, one per idle slice (requestIdleCallback), so the badges, the To-Do and the
   sweeps catch up at once without a freeze. Coming back to a page that was only hidden restarts the loops on their own
   pace and runs only the held one-shots (a return must answer at once -- patch RESUME).
2. Kept as they are: saves, the outbox and every sync engine (their own scripts: *sync*, *save*, the company sync,
   the cross-browser sync, the push / retry flushers, sign-in, PlanBuilder's own bridges pbest / pbmanual / mitws),
   emergency routing, time tracking. Events, the live feed and phone push (service worker) are not timers: untouched.
3. Notices that come from a poll (the nudge card, admin messages, approvals-away, alert routing, message routing), the
   field-desk list check and the cross-browser sync's 12 s backstop push keep running, but at most once per 60 s,
   inside an idle slice (a save's own upload is not on a timer: it goes at once, as before).
4. Timers of scripts without an id are now tagged by their header (so the gate can tell them apart): the sync / sign-in /
   files / typed-text / timer-layer ones keep their timers, the rest (screen and automation scripts) are parked too.
   The spread scheduler (THE LAG, FOUND), which runs most setInterval jobs from one 250 ms tick, asks the gate per job;
   a timed cloud read there (pull…) waits too (the live feed and the governor's 3-minute sync still bring changes in).
5. iPhone (planbuilder/css/app.css, not this patch): at <= 820 px PlanBuilder stacks its panels in a column with no
   height of its own, and the plan column kept flex: 1 (basis 0) -- the 2D plan pane was 0 px tall (in the CRM's 📐 tab
   and on its own). It now has 70vh (at least 360 px): 380 px on an iPhone 13.
Measured (desktop 1530 px, the 📐 tab with the job's plan sitting idle, 60 s, after the tab change's own sync):
   before: whole page 104-110 ms CPU/s (CRM JavaScript 75-84 ms/s), 3-4 long tasks, worst 233-274 ms;
   after:  whole page 21-22 ms CPU/s (CRM JavaScript 10 ms/s), no long task.
Off: localStorage gc_pbquiet_off = '1'.  Console: __gcPBQuiet.state()
Usage: python3 tools/patch_PBQUIET.py [index.html]
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* PBQUIET: background work gate'
if MARK in src:
    print('PBQUIET already applied'); sys.exit(0)


def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('anchor found %d times' % n, old[:120])
    src = src.replace(old, new)


# ── 1. untagged scripts get a tag from their header ──
rep("""function owner(){ if (cur) return cur; try { var s = D.currentScript; return (s && s.id) || ''; } catch (e) { return ''; } }""",
    """function owner(){ if (cur) return cur; try { var s = D.currentScript; return (s && (s.id || anonTag(s))) || ''; } catch (e) { return ''; } }
/* PBQUIET: a script without an id is named by its first words ("anon:GrayCo A DELETE IS FOR GOOD ...") */
function anonTag(s){
  if (s.__gcTag !== undefined) return s.__gcTag;
  var t = ''; try { t = s.getAttribute('data-gc-patch') || String(s.text || '').slice(0, 600); } catch (e) {}
  t = t.replace(/[^A-Za-z0-9 ,.:'()&-]+/g, ' ').replace(/\\s+/g, ' ').trim().slice(0, 70);
  s.__gcTag = t ? 'anon:' + t : '';
  return s.__gcTag;
}""")

# ── 2. the gate, in the tagged timer ──
rep("""function run(o, f, self, args){ var prev = cur; cur = o; try { return f.apply(self, args); } finally { cur = prev; } }
/* timers: tagged; a desk-only script's fast repeating timer skips its tick on Field home (the last one is kept) */
function timer(native, repeat){""",
    """function run(o, f, self, args){ var prev = cur; cur = o; try { return f.apply(self, args); } finally { cur = prev; } }
""" + MARK + """ (patch PBQUIET, owner 12/2: "PlanBuilder is lagging badly"). PlanBuilder shares
   this page's one thread. While the 📐 PlanBuilder tab is the view on screen (or the page is hidden) the screen / badge /
   sweep scripts' repeating timers are parked (no wake-ups) and their delayed one-shots held; leaving runs each once, one
   per idle slice. Saves, the outbox, every sync engine, sign-in and PlanBuilder's bridges: as before. Polled notices: at
   most once per 60 s. Off: localStorage gc_pbquiet_off = '1'. Console: __gcPBQuiet.state() */
var PQ = { off: false, on: false, pb: false, onAt: 0, onMs: 0, at: 0, parked: 0, heldT: 0, slowRuns: 0, flushes: 0, flushed: 0, by: {} };
try { PQ.off = W.localStorage.getItem('gc_pbquiet_off') === '1'; } catch (e) {}
/* kept (never parked): saves, outbox, sync engines, sign-in, PlanBuilder's bridges, emergencies, time tracking, the timer layers */
var PQ_KEEP = /sync|save|keep|outbox|push|auth|boot|signin|lsfull|samekv|storecut|stalegate|pbest|pbmanual|mitws|emerg|mitto|callchain|smsalert|teamact|timeclock|pause|perfclick|perfrep|quiet|resume|fieldguard|fieldfast|devmode|acctstick/i;
/* polled notices: at most once per 60 s, in an idle slice */
var PQ_SLOW = /^gc-patch-(nudge|adm|away|alertto|msgroute|apprphone)$|^anon:.*(CROSS-BROWSER SYNC|FIELD AND DESK SHARE|DELETE IS FOR GOOD|JOBS STAY PUT|NEVER ALLOW DUPLICATES|NOTIFICATION|ALERT)/i;
/* scripts without an id that keep running: sign-in, the sync engines, files, typed text, the timer layers, the app itself */
var PQ_KEEP_ANON = /^anon:.*(SIGN-?IN|NO OLDER LIST|FILE STORAGE|FILES \\(patch G\\)|GOVERNOR|data-critical|THE LAG, FOUND|FORM IS OPEN|HEAVY WORK NEVER|use strict function up|TIME CLOCK|STAYS TYPED|THE KEY LIVES|OWNER-ONLY|NEVER UNDONE|SAFETY NET|BACKUP|RECOVER|HOW MUCH MONEY|Throttle the repeated)/i;
var PQ_KEEP_LS = null; try { var kls = W.localStorage.getItem('gc_pbquiet_keep'); if (kls) PQ_KEEP_LS = new RegExp(kls); } catch (e) {}   /* a script name pattern to keep running (support) */
var pqCls = {};
function pqClass(o){
  var c = pqCls[o]; if (c) return c;
  c = (PQ_KEEP_LS && PQ_KEEP_LS.test(o)) ? 'keep' : PQ_SLOW.test(o) ? 'slow' : (PQ_KEEP.test(o) || PQ_KEEP_ANON.test(o)) ? 'keep' : /^(gc-(patch|fix)-|anon:)/.test(o) ? 'park' : 'keep';
  return (pqCls[o] = c);
}
W.__gcPBQuiet = { state: function(){ var o = JSON.parse(JSON.stringify(PQ)); o.nowOn = pqOn(); o.held = pqHeld.size; o.reg = pqReg.size; o.heldWhat = {}; pqHeld.forEach(function(b){ if (!b.repeat) o.heldWhat[b.o + ' ' + b.ms] = (o.heldWhat[b.o + ' ' + b.ms] || 0) + 1; }); return o; }, cls: pqClass,
  on: function(){ return pqOn(); }, flush: function(){ pqFlush(true); } };
var pqOnAt = 0, pqOnV = false;
function pqOn(){
  if (PQ.off) return false;
  var n = Date.now(); if (n - pqOnAt < 200) return pqOnV; pqOnAt = n;
  try { pqOnV = D.visibilityState === 'hidden' || pqPBUp(); } catch (e) { pqOnV = false; }
  return pqOnV;
}
/* the 📐 tab's frame is what is on screen: not while the CRM's Estimate Builder (or any CRM window) is open over it */
function pqPBUp(){
  var f = D.querySelector('#gc-pb-mount iframe'); if (!f) return false;
  try { if (W._gcPBMANUAL && typeof W._gcPBMANUAL.isOpen === 'function' && W._gcPBMANUAL.isOpen()) return false; } catch (e) {}
  var r = f.getBoundingClientRect(); if (r.width < 40 || r.height < 40) return false;
  var vh = W.innerHeight || 0, top = Math.max(r.top, 0), bot = Math.min(r.bottom, vh || r.bottom); if (bot - top < 20) return false;
  var e = D.elementFromPoint(r.left + r.width / 2, (top + bot) / 2);
  return !e || e === f;
}
var pqReg = new Map();    /* id given out → its repeating timer { nat: the browser timer now, parked } */
var pqHeld = new Map();   /* held one-shots and parked loops: one run each when the gate opens */
var nCI0 = W.clearInterval, nCT0 = W.clearTimeout;
function pqClear(nat){ return function(id){ try { var b = pqReg.get(id); if (b) { pqReg.delete(id); b.dead = 1; pqHeld.delete(b); return b.parked ? undefined : nCI0.call(W, b.nat); } if (pqHeld.size) pqHeld.forEach(function(v, k){ if (k.id === id) { pqHeld.delete(k); k.dead = 1; } }); } catch (e) {} return nat.apply(W, arguments); }; }
if (!PQ.off) { W.clearInterval = pqClear(nCI0); W.clearTimeout = pqClear(nCT0); }
function pqPark(b){ if (b.parked || b.dead) return; nCI0.call(W, b.nat); b.parked = 1; PQ.parked++; PQ.by[b.o] = (PQ.by[b.o] || 0) + 1; pqHeld.set(b, b); }
function pqUnpark(b){ if (!b.parked || b.dead) return; b.parked = 0; PQ.parked--; b.nat = b.native.apply(W, b.a); }
var RIC = W.requestIdleCallback ? function(f){ W.requestIdleCallback.call(W, f, { timeout: 2000 }); } : function(f){ nST.call(W, f, 40); };
/* the gate opens: every parked loop restarts; each held / parked job runs once, one per idle slice */
function pqFlush(pb){
  pqReg.forEach(function(b){ pqUnpark(b); });
  if (!pqHeld.size) return;
  /* back from a hidden page (not the 📐 tab): the loops simply restart on their own pace and only the held one-shots
     run -- a return must answer at once (patch RESUME), not run every loop's tick */
  var items = []; pqHeld.forEach(function(v){ if (pb || !v.repeat) items.push(v); }); pqHeld.clear(); PQ.flushes++;
  var i = 0;
  (function next(){
    if (i >= items.length) return;
    if (pqOn()) { for (; i < items.length; i++) if (!items[i].dead) pqHeld.set(items[i], items[i]); return; }   /* back on the tab: kept for the next leave */
    var it = items[i++];
    if (!it.dead) { PQ.flushed++; try { if (!it.repeat) it.dead = 1; run(it.o, it.f, it.self, it.args || []); } catch (e) { try { nST.call(W, function(){ throw e; }, 0); } catch (x) {} } }
    RIC(next);
  })();
}
if (!PQ.off) nSI.call(W, function(){
  var on = pqOn(), n = Date.now();
  if (on && !PQ.on) { PQ.on = true; PQ.pb = false; PQ.at = n; pqReg.forEach(function(b){ if (b.cls === 'park' && b.ms < 60000) pqPark(b); }); }
  else if (!on && PQ.on) { PQ.on = false; PQ.onMs += n - PQ.at; pqFlush(PQ.pb); }
  if (on && !PQ.pb) { try { PQ.pb = pqPBUp(); } catch (e) {} }   /* the 📐 tab (not only a hidden page) */
}, 400);
/* timers: tagged; a desk-only script's fast repeating timer skips its tick on Field home (the last one is kept) */
function timer(native, repeat){""")

rep("""    var pace = repeat && +ms > 0 && +ms <= 2000 && !!PACE[o], slow = Math.max(3000, 2 * ms), ranAt = 0;   /* SYNCCPU (IDLEPACE) */
    a[0] = function(){
      if (gate && home()) { held.set(box, { o: o, f: f, self: this, args: arguments }); S.skips[o] = (S.skips[o] || 0) + 1; return; }""",
    """    var pace = repeat && +ms > 0 && +ms <= 2000 && !!PACE[o], slow = Math.max(3000, 2 * ms), ranAt = 0;   /* SYNCCPU (IDLEPACE) */
    var pc = PQ.off ? 'keep' : pqClass(o), pb = { o: o, f: f, repeat: repeat, ms: +ms || 0, cls: pc, native: native, a: a, ran: 0 };   /* PBQUIET */
    a[0] = function(){
      if (pc !== 'keep' && PQ.on && pqOn()) {   /* PBQUIET: the 📐 tab is up */
        if (pc === 'slow') { if (repeat) { var sn = Date.now(); if (sn - pb.ran >= 60000) { pb.ran = sn; PQ.slowRuns++; var sa = arguments, ss = this; RIC(function(){ run(o, f, ss, sa); }); } return; } }
        else if (repeat ? pb.ms < 60000 : pb.ms >= 1000) { pb.self = this; pb.args = arguments; if (repeat) pqPark(pb); else { PQ.heldT++; pqHeld.set(pb, pb); } return; }
      }
      if (gate && home()) { held.set(box, { o: o, f: f, self: this, args: arguments }); S.skips[o] = (S.skips[o] || 0) + 1; return; }""")

rep("""      return run(o, f, this, arguments);
    };
    return native.apply(W, a);
  };
}
var qST = timer(nST, false), qSI = timer(nSI, true);""",
    """      return run(o, f, this, arguments);
    };
    var id = native.apply(W, a); pb.id = id;
    if (repeat && pc !== 'keep') { pb.nat = id; pqReg.set(id, pb); if (pc === 'park' && pb.ms < 60000 && PQ.on && pqOn()) pqPark(pb); }   /* PBQUIET */
    return id;
  };
}
var qST = timer(nST, false), qSI = timer(nSI, true);""")

# ── 3. the gate's helpers for the spread scheduler (THE LAG, FOUND): its jobs are run by one 250 ms tick ──
rep("""W.__gcPBQuiet = { state: function(){""",
    """/* PBQUIET: for the spread scheduler, which runs most `setInterval` jobs from its own tick: the job's script, whether
   it waits now (parked: until the gate opens; polled notices: once per 60 s), and running it as its own script */
function pqWait(o, j){
  if (!o || PQ.off || !PQ.on || !pqOn()) return false;
  var c = pqClass(o);
  if (c !== 'park' && j.src && /\\bpull/i.test(j.src) && !/push|save|flush|upsert/i.test(j.src)) c = 'park';   /* a cloud read on a timer: waits (the live feed and the 3-minute sync still bring changes; it runs on leaving) */
  if (c === 'keep' || !(j.ms < 60000)) return false;
  if (c === 'slow') { var n = Date.now(); if (n - (j.pqRan || 0) >= 60000) { j.pqRan = n; PQ.slowRuns++; return false; } return true; }
  if (!j.pqHeld) { j.pqHeld = 1; PQ.spreadHeld = (PQ.spreadHeld || 0) + 1; PQ.by[o] = (PQ.by[o] || 0) + 1; }
  return true;
}
W.__gcPBQuiet = { owner: function(){ return owner(); }, wait: pqWait, run: function(o, f, self, args){ return o ? run(o, f, self, args) : f.apply(self, args); }, state: function(){""")
rep("""    fn: fn, ms: ms, args: extra, src: src, n:0, total:0, max:0,""",
    """    fn: fn, ms: ms, args: extra, src: src, n:0, total:0, max:0, o: (window.__gcPBQuiet && window.__gcPBQuiet.owner()) || '',   /* PBQUIET: whose job */""")
rep("""    if(!j || j.running) continue;
    if(j.due > t) continue;""",
    """    if(!j || j.running) continue;
    if(j.due > t) continue;
    if(j.o && window.__gcPBQuiet && window.__gcPBQuiet.wait(j.o, j)) continue;   /* PBQUIET: the 📐 tab is up — it waits (due at once when the tab is left) */
    if(j.pqHeld){ j.pqHeld = 0; }""")
rep("""              try{ job.fn.apply(window, job.args); }catch(e){}
              finally{
                var dd = now() - s0;""",
    """              try{ if(window.__gcPBQuiet) window.__gcPBQuiet.run(job.o, job.fn, window, job.args); else job.fn.apply(window, job.args); }catch(e){}   /* PBQUIET: as its own script */
              finally{
                var dd = now() - s0;""")
rep("""      try{ j.fn.apply(window, j.args); }
      catch(e){}""",
    """      try{ if(window.__gcPBQuiet) window.__gcPBQuiet.run(j.o, j.fn, window, j.args); else j.fn.apply(window, j.args); }   /* PBQUIET: as its own script */
      catch(e){}""")

rep("""    return {ms:j.ms, n:j.n, total:j.total, max:j.max, src:j.src}; })""",
    """    return {ms:j.ms, n:j.n, total:j.total, max:j.max, src:j.src, o:j.o}; })   /* PBQUIET: + whose job */""")

open(path, 'w', encoding='utf-8').write(src)
print('PBQUIET applied')
