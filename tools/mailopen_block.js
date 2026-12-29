<script id="gc-patch-mailopen">
/* ══ patch MAILOPEN — the button in a staff e-mail lands on the thing itself (owner 12/28: "This should open into it directly not a sign in page").
   ?bidjob=<id>&bidtab=qa|bids|details|msg[&bidq=<question>][&msgpid=<thread>] · ?approvals=1 · ?bidportal=1. Not signed in yet: it opens right after the sign-in. ══ */
(function(W, D){
'use strict';
var KEY = 'gc_mailopen', KEEP = 30 * 60000, RI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
function s(v){ return v == null ? '' : String(v).trim(); }
function store(v){ try { if (v) sessionStorage.setItem(KEY, JSON.stringify(v)); else sessionStorage.removeItem(KEY); } catch (e) {} }
function wanted(){
  var q; try { q = new URLSearchParams(location.search); } catch (e) { return null; }
  var id = s(q.get('bidjob')), tab = s(q.get('bidtab')), w = /^[A-Za-z0-9_.:-]{1,120}$/.test(id) ? { job: id, tab: /^(qa|bids|details|msg)$/.test(tab) ? tab : 'details', q: s(q.get('bidq')), pid: /^[A-Za-z0-9_.:-]{1,140}$/.test(s(q.get('msgpid'))) ? s(q.get('msgpid')) : '' } : q.get('approvals') === '1' ? { go: 'approvals' } : q.get('bidportal') === '1' ? { go: 'bidportal' } : null;
  if (w) {
    w.at = Date.now(); store(w);
    ['bidjob', 'bidtab', 'bidq', 'msgpid', 'approvals', 'bidportal'].forEach(function(k){ q.delete(k); });
    try { var r = q.toString(); history.replaceState(history.state, '', location.pathname + (r ? '?' + r : '') + location.hash); } catch (e) {}
    return w;
  }
  try { w = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { w = null; }
  return w && Date.now() - w.at < KEEP ? w : null;
}
function inside(){ try { return !D.getElementById('gc-auth-gate') && !!(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()) && !!W._crm; } catch (e) { return false; } }
function show(w){
  if (w.go === 'approvals') { if (typeof W._gcOpenApprovals !== 'function') return false; W._gcOpenApprovals(); return true; }
  if (w.go === 'bidportal') { if (typeof W._setView !== 'function') return false; W._setView('bidportal'); return true; }
  if (w.tab === 'bids') { if (!(W._gcSys && W._gcSys.bp && W._gcSys.bp.bids)) return false; W._gcSys.bp.bids(w.job); return true; }
  if (w.tab === 'msg') {   /* the messages of that job: the CRM job's (or lead's) thread, else the bid job's own */
    if (typeof W._gcOpenJobMessages !== 'function') return false;
    var pid = w.pid, g = []; if (!pid) { try { g = W._gcMsgRoute.groups().filter(function(x){ return x.jobId === w.job && x.pid; }); } catch (e) {} pid = g[0] ? g[0].pid : 'bidjob:' + w.job; }
    if (!/^bidjob:/.test(pid) && !((W._crm || {}).projects || []).length && Date.now() - t0 < 20000) return false;   /* the jobs are still loading */
    W._gcOpenJobMessages(pid); return true;
  }
  if (!(W._gcSys2 && W._gcSys2.open)) return false;
  W._gcSys2.open(w.job, w.tab);
  if (w.q) {   /* hold on that question while the page is still growing (about 4 seconds); the first touch, key or wheel of the person ends it */
    var n = 0, held = 0, evs = ['wheel', 'touchstart', 'pointerdown', 'keydown'], iv = RI.call(W, function(){
      var c = [].filter.call(D.querySelectorAll('#gcsys2 [data-q]'), function(x){ return x.getAttribute('data-q') === w.q; })[0];
      if (++n > 60 || held >= 16) return stop();
      if (!c) return;
      held++; var r = c.getBoundingClientRect(); if (held === 1 || r.top < 60 || r.top > W.innerHeight * .6) c.scrollIntoView({ block: 'center' });
    }, 250), stop = function(){ clearInterval(iv); evs.forEach(function(k){ D.removeEventListener(k, stop, true); }); };
    evs.forEach(function(k){ D.addEventListener(k, stop, true); });
  }
  return true;
}
var want = wanted(), t0 = Date.now(), seen = 0;
if (want) var iv0 = RI.call(W, function(){
  if (Date.now() - t0 > KEEP) { clearInterval(iv0); return store(null); }
  if (!inside()) { seen = 0; return; }
  if (++seen < 3) return;   /* the app's own start is over */
  try { if (show(want)) { clearInterval(iv0); store(null); } } catch (e) { clearInterval(iv0); store(null); }
}, 400);
W._gcMailOpen = { wanted: function(){ return want; } };
})(window, document);
</script>
