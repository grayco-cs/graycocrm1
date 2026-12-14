/* patch ROWFIX (owner, live: a Projects row showed one job's PO with another job's name, and the click opened a third job).
   Every Projects row, every decoration on it and every click resolve by the job's own stable id:
   · the React row carries data-pid = its job's id (key = the same id; a list with two copies of one id draws it once — two
     rows with the same React key let React hand one row's DOM to the other job);
   · the decorations other scripts add to a row (💬 messages, 📸 photos, 🗑 bin, ✕, ★) read that data-pid, not the PO / name text
     (two jobs can share a PO or a name);
   · on every paint of the list, a decoration whose job id is not the row's id is re-pointed at the row's job in place (a ★ is
     removed and redrawn by its script) and logged once; a click on such a decoration is pointed at the row's job first.
   No timers, nothing saved, nothing sent. window._gcRowFix = { uniq, job, pidOf, jobAt, check, state } */
(function(W, D){
'use strict';
if (W._gcRowFix) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
var ST = { dups: 0, fixed: 0, clicks: 0, checks: 0, logged: {} };
function logOnce(k, msg){ if (ST.logged[k]) return; ST.logged[k] = 1; try { console.warn('[GC ROWFIX] ' + msg); } catch (e) {} }

/* one row per job id (the first copy wins); jobs with no id keep their place */
var UQ = { src: null, out: null };
function uniq(list){
  if (!Array.isArray(list)) return list;
  if (UQ.src === list && UQ.out) return UQ.out;
  var seen = {}, out = [], d = 0;
  for (var i = 0; i < list.length; i++) {
    var p = list[i], id = p && s(p.id);
    if (id) { if (seen[id]) { d++; continue; } seen[id] = 1; }
    out.push(p);
  }
  if (d) { ST.dups += d; logOnce('dup', d + ' duplicate job id(s) in the Projects list - each drawn once'); }
  UQ.src = list; UQ.out = d ? out : list;
  return UQ.out;
}
var BY = { src: null, map: null };
function job(id){
  id = s(id); if (!id) return null;
  var ps = arr(W._crm && W._crm.projects);
  if (BY.src !== ps || !BY.map) { BY.map = {}; BY.src = ps; for (var i = 0; i < ps.length; i++) { var p = ps[i]; if (p && s(p.id) && !BY.map[s(p.id)]) BY.map[s(p.id)] = p; } }
  return BY.map[id] || null;
}
function rowOf(el){ var r = el && el.closest ? el.closest('tr[data-pid]') : null; return r; }
function pidOf(el){ var r = rowOf(el); return r ? s(r.getAttribute('data-pid')) : ''; }
function jobAt(el){ var id = pidOf(el); return id ? (job(id) || { id: id, name: '' }) : null; }   /* a row's id always wins, even before the job list catches up */

/* the decorations other scripts put on a row, and the attribute that names their job */
var DECOR = [
  ['.__gcListMsgBtn', 'data-pid'],
  ['.gcu-rowcam', 'data-gcu-open'],
  ['.gcx-bin2', 'data-id'],
  ['[data-gcx-del]', 'data-gcx-del'],
  ['[data-del-job]', 'data-del-job'],
  ['[data-gc-wonpost-star]', 'data-gc-wonpost-star']
];
function stale(row){
  var id = s(row.getAttribute('data-pid')), bad = [];
  if (!id) return bad;
  for (var i = 0; i < DECOR.length; i++) {
    var ns = row.querySelectorAll(DECOR[i][0]);
    for (var k = 0; k < ns.length; k++) {
      var v = s(ns[k].getAttribute(DECOR[i][1]));
      if (v && v !== id && rowOf(ns[k]) === row) bad.push(ns[k]);
    }
  }
  return bad;
}
/* the dev self-check: a decoration naming another job than its row is taken off (its script redraws it for this row) */
function check(root){
  ST.checks++;
  var rows = (root || D).querySelectorAll('tbody > tr[data-pid]'), n = 0;
  for (var i = 0; i < rows.length; i++) {
    var bad = stale(rows[i]);
    for (var k = 0; k < bad.length; k++) {
      n++; var b = bad[k], id = s(rows[i].getAttribute('data-pid')), p = job(id), nm = s(p && p.name);
      if (b.hasAttribute('data-gc-wonpost-star')) { if (b.parentNode) b.parentNode.removeChild(b); continue; }   /* ★ depends on the job: its script redraws it */
      /* the rest is re-pointed at the row's job in place (no flicker, no wait for the script that drew it) */
      for (var q = 0; q < DECOR.length; q++) if (b.matches(DECOR[q][0])) b.setAttribute(DECOR[q][1], id);
      [].forEach.call(b.querySelectorAll('[data-gcx-del]'), function(x){ x.setAttribute('data-gcx-del', id); });
      if (b.classList.contains('__gcListMsgBtn')) b.title = 'Message about ' + (nm || id);
      if (b.classList.contains('gcu-rowcam')) b.setAttribute('aria-label', 'Open ' + (nm || id) + ' in GrayCo Photos');
    }
    if (bad.length) logOnce('row:' + rows[i].getAttribute('data-pid'), 'row ' + rows[i].getAttribute('data-pid') + ': a decoration named another job - re-pointed at this row\'s job');
  }
  ST.fixed += n;
  return n;
}
/* a click on a decoration is pointed at its row's job before any other handler reads it (window capture runs first) */
W.addEventListener('click', function(ev){
  try {
    var t = ev.target; if (!t || !t.closest) return;
    var row = rowOf(t); if (!row) return;
    var id = s(row.getAttribute('data-pid'));
    for (var i = 0; i < DECOR.length; i++) {
      var d = t.closest(DECOR[i][0]); if (!d || rowOf(d) !== row) continue;
      if (DECOR[i][1] === 'data-gcu-open' || DECOR[i][1] === 'data-pid' || DECOR[i][1] === 'data-id' || DECOR[i][1] === 'data-gcx-del' || DECOR[i][1] === 'data-del-job') {
        var v = s(d.getAttribute(DECOR[i][1]));
        if (v && v !== id) { d.setAttribute(DECOR[i][1], id); ST.clicks++; logOnce('click:' + id, 'a click on row ' + id + ' named job ' + v + ' - opened the row\'s job'); }
      }
    }
  } catch (e) {}
}, true);

/* watch the Projects table (only while it is on screen): a paint → one check on the next frame */
/* the browser's own MutationObserver: the page's observer governors hold wrapped callbacks back while anyone is busy (or forever
   on some screens); this one watches only the Projects tbody and does a few attribute reads per row */
function nativeMO(){
  try { var f = D.createElement('iframe'); f.style.display = 'none'; f.setAttribute('aria-hidden', 'true'); f.setAttribute('data-gc-keep', '1'); (D.body || D.documentElement).appendChild(f);
    var M = f.contentWindow && f.contentWindow.MutationObserver; if (typeof M === 'function') return M; } catch (e) {}
  return W.MutationObserver;
}
var MO = null, TB = null, OBS = null, PEND = false;
function soon(){ try { if (TB && TB.isConnected) check(TB); } catch (e) {} }   /* in the observer's callback (the page's observer governor already batches them) */
function watch(){
  try {
    var tb = D.querySelector('#root tbody > tr[data-pid]'); tb = tb && tb.parentNode;
    if (tb === TB) return;
    if (OBS) { OBS.disconnect(); OBS = null; }
    TB = tb; if (!TB || !MO) return;
    OBS = new MO(function(ms){
      for (var i = 0; i < ms.length; i++) { var a = ms[i].attributeName; if (a && a !== 'data-pid' && a !== 'data-gcu-open' && a !== 'data-id' && a !== 'data-del-job' && a !== 'data-gc-wonpost-star') continue; soon(); return; }
    });
    OBS.observe(TB, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-pid', 'data-gcu-open', 'data-id', 'data-gcx-del', 'data-del-job', 'data-gc-wonpost-star'] });
    soon();
  } catch (e) {}
}
/* the list appears / is swapped by React: one light observer on #root's child list finds the tbody again */
function boot(){
  if (!MO && D.body) MO = nativeMO();
  var root = D.getElementById('root'); if (!root || !MO) { if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot); return; }
  var t = null;
  new MO(function(){ if (t || D.hidden) return; t = (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ t = null; watch(); }, 300); }).observe(root, { childList: true, subtree: true });   /* ROWFIXLITE: 300ms batch (was 50ms), paused while the tab is hidden (speed) */
  D.addEventListener('visibilitychange', function(){ if (!D.hidden) watch(); });
  W.addEventListener('hashchange', function(){ (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, watch, 300); });
  watch();
}
boot();
W._gcRowFix = { uniq: uniq, job: job, pidOf: pidOf, jobAt: jobAt, check: check, stale: stale, state: function(){ return { dups: ST.dups, fixed: ST.fixed, clicks: ST.clicks, checks: ST.checks, watching: !!(TB && TB.isConnected && OBS) }; } };
try { console.log('[GC] Projects rows resolve by job id (patch ROWFIX) - _gcRowFix.state()'); } catch (e) {}
})(window, document);
