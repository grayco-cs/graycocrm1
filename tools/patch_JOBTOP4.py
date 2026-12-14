#!/usr/bin/env python3
"""patch JOBTOP4 (owner: "opening a project from the Projects list sometimes shows the job page scrolled to the middle or
bottom") — a job always opens at the very top (job title and buttons in view), and "← All Projects" brings the list back to
where you were, with the job you opened in view.

Why it happened: on the desk the page scrolls inside <main> (overflow:auto), not the window. The job page replaces the list
inside that same <main>, so it kept the list's scroll position (clamped to the job page's height), and NO-JUMP's "keep your
place" restore (it puts a scroll position back when a container is found at 0) could pull it down again.

The change (one script at the end of the page, nothing else in the app is changed apart from one guard line in NO-JUMP):
  · a native MutationObserver notices the desk job page appearing (the "← All Projects" button + its header h1) or the job
    changing, from ANY opener (Projects list rows, pipeline cards, search, Approvals "Open job", notifications, #job= links,
    _navToJob / _openJobDetail / _openProjInList): <main> and the window go to the top, once more on the next animation
    frame, and once more ~0.45 s later unless the person has scrolled / touched / typed since (late header painters).
    No repeating timers.
  · GrayCo Field / phone job screen (#_gcJobDash): when it appears or switches job, it and its scroll areas start at the top.
  · while the list is on screen, its scroll position is remembered (on scroll, and on the press that opens a job); on
    "← All Projects" (the job page goes away) the list goes back there, then the opened job's row is scrolled into view if
    it is not already visible (same rAF + one re-check).
  · NO-JUMP's restore waits while one of these moves is in progress (window.__gcJobTopHold) and forgets what it remembered.
Idempotent: run it again and nothing changes ("already patched").   Usage: python3 tools/patch_JOBTOP4.py [index.html]"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
MARK = '__GC_PATCH_JOBTOP4__'

NOJUMP_OLD = "function restore(){\n  try{\n    remembered.forEach(function(r){\n      if(r.win){ if(window.scrollY===0 && r.t>0) window.scrollTo(r.l, r.t); return; }"
NOJUMP_NEW = ("window._gcNoJumpForget=function(){ remembered=[]; };   /* " + MARK + " */\nfunction restore(){\n  if(window.__gcJobTopHold && Date.now()<window.__gcJobTopHold){ remembered=[]; return; }   /* " + MARK + ": a job page opening at the top / the list coming back */\n"
              "  try{\n    remembered.forEach(function(r){\n      if(r.win){ if(window.scrollY===0 && r.t>0) window.scrollTo(r.l, r.t); return; }")

SCRIPT = r'''
<script id="gc-patch-jobtop4">
/* __GC_PATCH_JOBTOP4__ — a job always opens at the very top; "← All Projects" returns the list to where you were (see tools/patch_JOBTOP4.py) */
(function(W, D){
if (W.__GC_PATCH_JOBTOP4__) return; W.__GC_PATCH_JOBTOP4__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var RAF = W.requestAnimationFrame ? function(f){ return W.requestAnimationFrame(f); } : function(f){ return ST.call(W, f, 16); };
var Native = null;   /* the app's governed observer waits while the person is clicking: use the browser's own (as JOBTOP does) */
try { var probe = new W.MutationObserver(function(){}); Native = probe && probe._n && probe._n.constructor; if (Native === W.MutationObserver) Native = null; } catch (e) {}
var MO = Native || W.MutationObserver;
function s(v){ return v == null ? '' : String(v); }
function warn(e){ try { console.warn('[GC JOBTOP4]', e && e.message || e); } catch (x) {} }
function main(){ return D.querySelector('main'); }
function view(){ try { return s(localStorage.getItem('grayco_view')); } catch (e) { return ''; } }
function isBack(b){ return !!b && b.tagName === 'BUTTON' && /^\s*←\s*All Projects\s*$/.test(b.textContent || ''); }
function jobPage(){   /* the desk job page: "← All Projects" + the header with the job's h1 */
  var m = main(); if (!m) return null;
  var bs = m.getElementsByTagName('button');
  for (var i = 0; i < bs.length && i < 80; i++) if (isBack(bs[i])) { var hd = bs[i].nextElementSibling, h1 = hd && hd.querySelector('h1'); return { back: bs[i], h1: h1, name: h1 ? s(h1.textContent).trim() : '' }; }
  return null;
}
function field(){ return D.getElementById('_gcJobDash'); }
var S = { job: '', jobName: '', fieldKey: '', list: null, user: 0, opened: 0, n: 0 };
W._gcJobTop = { state: function(){ return { job: S.job, list: S.list, opens: S.n, hold: W.__gcJobTopHold || 0 }; } };
function hold(ms){ W.__gcJobTopHold = Date.now() + (ms || 1500); try { if (W._gcNoJumpForget) W._gcNoJumpForget(); } catch (e) {} }   /* NO-JUMP must not put the old place back later */
['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(function(ev){ try { D.addEventListener(ev, function(){ S.user = Date.now(); }, { passive: true, capture: true }); } catch (e) {} });

/* ── to the top ── */
function scrollAreas(root){   /* root and its scrolled descendants (shallow: the containers that actually scroll) */
  var out = [root]; try { var all = root.querySelectorAll('div,section'); for (var i = 0; i < all.length && i < 400; i++) if (all[i].scrollTop > 0) out.push(all[i]); } catch (e) {}
  return out;
}
function deskTop(){
  var m = main(); if (m && m.scrollTop) m.scrollTop = 0;
  try { if (W.scrollY || W.pageYOffset) W.scrollTo(0, 0); var se = D.scrollingElement; if (se && se.scrollTop) se.scrollTop = 0; } catch (e) {}
}
function fieldTop(){ var ov = field(); if (ov) scrollAreas(ov).forEach(function(el){ if (el.scrollTop) el.scrollTop = 0; }); try { if (W.scrollY) W.scrollTo(0, 0); } catch (e) {} }
function settleTop(fn){
  var t0 = Date.now(); S.opened = t0; S.n++; hold(1600); fn();
  RAF(function(){ if (S.opened !== t0) return; fn(); });
  ST.call(W, function(){ if (S.opened !== t0 || S.user > t0) return; fn(); }, 450);   /* one re-check for late header painters — not if they have scrolled */
}

/* ── back to the list ── */
function rowFor(name){
  var m = main(); if (!m || !name) return null;
  var w = D.createTreeWalker(m, NodeFilter.SHOW_TEXT, null), n, k = 0;
  while ((n = w.nextNode()) && k++ < 20000) {
    if (s(n.nodeValue).trim() !== name) continue;
    var el = n.parentElement; if (!el || !el.offsetParent) continue;
    return el.closest('tr') || el.closest('[data-pid],[data-id]') || el;
  }
  return null;
}
function backToList(name, L){
  var t0 = Date.now(); S.opened = t0; hold(1600);
  var go = function(final){
    var m = main(); if (!m) return;
    if (L && L.view === view()) { if (Math.abs(m.scrollTop - L.ms) > 2) m.scrollTop = L.ms; try { if (L.wy && Math.abs(W.scrollY - L.wy) > 2) W.scrollTo(0, L.wy); } catch (e) {} }
    var r = rowFor(name); if (!r) return;
    var a = r.getBoundingClientRect(), b = m.getBoundingClientRect(), top = Math.max(b.top, 0), bot = Math.min(b.bottom, W.innerHeight || b.bottom);
    if (a.top < top + 4 || a.bottom > bot - 4) m.scrollTop = Math.max(0, m.scrollTop + (a.top - top) - Math.max(0, (bot - top - a.height) / 2));   /* the opened job's row, centered */
  };
  go(); RAF(function(){ if (S.opened === t0) go(); });
  ST.call(W, function(){ if (S.opened !== t0 || S.user > t0) return; go(true); }, 450);
  ST.call(W, function(){ if (S.opened !== t0 || S.user > t0) return; go(true); }, 1400);   /* r232: once more after the row decorations settle (ONEMAIL's icon group under the PO changes row heights) */
}
function remember(){
  if (S.job || field()) return;
  var m = main(); if (!m) return;
  S.list = { ms: m.scrollTop, wy: W.scrollY || 0, view: view(), at: Date.now() };
}
try { D.addEventListener('scroll', function(ev){ var m = main(); if (!S.job && m && (ev.target === m || ev.target === D)) remember(); }, { passive: true, capture: true }); } catch (e) {}
try { D.addEventListener('pointerdown', function(){ if (!S.job) remember(); }, { passive: true, capture: true }); D.addEventListener('click', function(){ if (!S.job) remember(); }, { passive: true, capture: true }); } catch (e) {}

/* ── watch: desk job page / Field job screen ── */
var Q = false;
function check(){
  Q = false;
  try {
    if (D.documentElement.classList.contains('_fieldmode') || field()) {
      var ov = field(), fk = ov ? (s(ov.getAttribute('data-gcfp')) || (W._gcCurrentJob && s(W._gcCurrentJob.id)) || '') + '|' + (ov.firstElementChild ? s(ov.firstElementChild.textContent).slice(0, 120) : '') : '';
      if (ov && (ov !== S.fieldEl || fk !== S.fieldKey)) { S.fieldEl = ov; S.fieldKey = fk; settleTop(fieldTop); }
      if (!ov) { S.fieldEl = null; S.fieldKey = ''; }
    }
    var jp = jobPage();
    if (jp && jp.name) {
      if (jp.name !== S.jobName) {   /* a job opened, or another job replaced it */
        var wasList = !S.jobName;
        S.jobName = jp.name; S.backEl = jp.back; S.job = s((W._gcOpenProject && W._gcOpenProject.id) || '') || jp.name;
        if (wasList && S.list && Date.now() - S.list.at > 600000) S.list = null;
        settleTop(deskTop);
      }
    } else if (!jp && S.jobName) {
      var nm = S.jobName, L = S.list;
      S.jobName = ''; S.job = ''; S.backEl = null;
      backToList(nm, L);
    }
  } catch (e) { warn(e); }
}
function soon(){ if (Q) return; Q = true; Promise.resolve().then(check); }
function start(){
  try { new MO(soon).observe(D.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-gcfp'] }); } catch (e) { warn(e); }
  check();
}
if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
try { console.log('[GC] ⬆ Jobs open at the top; ← All Projects returns to your place (patch JOBTOP4) — _gcJobTop.state()'); } catch (e) {}
})(window, document);
</script>
'''

t = open(path, encoding='utf-8').read()
if MARK in t:
    assert t.count('id="gc-patch-jobtop4"') == 1 and t.count(NOJUMP_NEW) == 1, 'JOBTOP4: partial patch?'
    print('JOBTOP4: already patched'); sys.exit(0)
assert t.count(NOJUMP_OLD) == 1, ('JOBTOP4: NO-JUMP restore anchor', t.count(NOJUMP_OLD))
t = t.replace(NOJUMP_OLD, NOJUMP_NEW)
t = t.rstrip('\n') + '\n' + SCRIPT.strip('\n') + '\n'
open(path, 'w', encoding='utf-8').write(t)
print('JOBTOP4: patched')
