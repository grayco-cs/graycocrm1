/* patch LATEBOOT, part 2 (tools/lateboot_gate.js — inlined into the published page at the start-up boundary by
   tools/build_split.mjs). OFF (the default): this does nothing and the page reads on exactly as before.
   ON (part 1 decided): the page stops reading here (the rest becomes text), so the first screen is drawn now; then the rest
   runs in the SAME order, each script as its own element (id, text, document.currentScript; its promise jobs and observers
   run before the next one), right after the first paint, in idle-sized batches (up to 40 ms, then the page gets a turn):
     • until everything has run: the page still says it is loading (document.readyState), its "loaded" moments
       (DOMContentLoaded, load, readystatechange) wait and then happen once, in order, after the last script — so every script
       sees them as before; taps wait (the last few taps are done afterwards, in order); a thin "Getting ready…" pill
       shows; requests to the cloud wait in memory (part 1);
     • the "Loading the CRM…" cover goes when the first screen is drawn. No timer here calls the cloud. */
(function(){
'use strict';
var W = window, D = document, L = W.__gcLate;
if (!L || !L.on || L.gate) return;
L.gate = 1; L.t0 = Date.now();
L.readyP = new Promise(function(r){ L.readyR = r; });   /* the LOADSPLIT block's worker request waits for this (patch_LATEBOOT.py) */
var released = false, gotLoad = false, started = false, taps = [];
var MC = new MessageChannel(), mq = [];
MC.port1.onmessage = function(){ var f = mq.shift(); if (f) f(); };
function tick(){ return new Promise(function(r){ mq.push(r); MC.port2.postMessage(0); }); }
/* idle-sized batches: scripts run back to back (each one's promise jobs and observers first) for up to 40 ms — the most the
   browser ever gives an idle callback — then the page gets a turn (a new task: input, drawing). Not requestIdleCallback
   itself: this page is never idle while it starts (its own timers), so idle callbacks would only come on their timeout. */
var BUD = +L.budget || 40, B0 = 0;
function step(){ var n = performance.now(); if (!B0) B0 = n; if (n - B0 < BUD) return Promise.resolve(); L.batches = (L.batches || 0) + 1; return tick().then(function(){ B0 = performance.now(); }); }
function painted(){ return new Promise(function(r){ var d = false, f = function(){ if (!d) { d = true; r(); } }; try { requestAnimationFrame(function(){ tick().then(f); }); } catch (e) {} L.st(f, 250); }); }
try { Object.defineProperty(D, 'readyState', { configurable: true, get: function(){ return 'loading'; } }); } catch (e) {}
W.addEventListener('DOMContentLoaded', function(e){ if (released) return; e.stopImmediatePropagation(); if (!started) { started = true; L.dclAt = Date.now(); start(); } }, true);
W.addEventListener('readystatechange', function(e){ if (released) return; e.stopImmediatePropagation(); }, true);
W.addEventListener('load', function(e){ if (released) return; e.stopImmediatePropagation(); gotLoad = true; }, true);
/* taps wait; typing is left alone (a key handler that has not run yet is simply not there); the sign-in screen is part of the
   start-up scripts (already working), so it is never held */
function early(t){ try { return !!(t && t.closest && t.closest('#gc-auth-gate')); } catch (e) { return false; } }
['click', 'dblclick', 'auxclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'submit', 'contextmenu'].forEach(function(t){
  W.addEventListener(t, function(e){
    if (L.ready || !e.isTrusted || early(e.target)) return;
    if (t === 'click' && e.target && taps.length < 3) taps.push(e.target);
    if (t !== 'pointerdown' && t !== 'pointerup') { try { e.preventDefault(); } catch (x) {} }
    e.stopImmediatePropagation();
  }, true);
});
var bar = D.createElement('div');
bar.id = 'gc-late-bar'; bar.setAttribute('data-gc-keep', '1'); bar.setAttribute('role', 'status'); bar.setAttribute('aria-live', 'polite');
bar.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:2147483646;background:#0f2440;color:#fff;font:600 12px/1.2 Inter,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;padding:6px 12px;border-radius:999px;box-shadow:0 2px 10px rgba(0,0,0,.25);pointer-events:none;opacity:.92';
bar.textContent = 'Getting ready…';
var DW = D.write, DWL = D.writeln;
D.write('<plaintext id="gc-late-tail" style="display:none">');

function start(){
  try { if (W._gcBootCoverDone) W._gcBootCoverDone(); } catch (e) {}
  try { D.documentElement.appendChild(bar); } catch (e) {}
  var pt = D.getElementById('gc-late-tail'), src = pt ? pt.textContent : '';
  var mark = D.createComment('gc-late');
  if (pt && pt.parentNode) pt.parentNode.replaceChild(mark, pt); else (D.body || D.documentElement).appendChild(mark);
  var tpl = D.createElement('template'); tpl.innerHTML = src;
  var items = [];
  [].slice.call(tpl.content.childNodes).forEach(function(n){
    if (n.nodeName === 'SCRIPT') {
      var ph = D.createComment('gc-late-s'); mark.parentNode.insertBefore(ph, mark);
      var s = n.getAttribute('src') || '';
      var it = { ph: ph, el: n }; if (/^\/gcb\/[0-9a-f]{20}\.js$/.test(s)) it.gcb = s; items.push(it);
    } else mark.parentNode.insertBefore(n, mark);   /* the page's own HTML and styles: in place now */
  });
  /* a document.write from a script that now runs after the page was read inserts in place instead of replacing the page;
     a build file's one write hands its markup to the run below */
  D.write = D.writeln = function(){ var h = [].join.call(arguments, ''), cs = D.currentScript;
    if (cs && cs.__gcLateRes) { cs.__gcLateGot = 1; cs.__gcLateRes(h); return; }
    var t = D.createElement('template'); t.innerHTML = h;
    [].slice.call(t.content.childNodes).forEach(function(n){ var x = n.nodeName === 'SCRIPT' ? clone(n) : n; if (cs && cs.parentNode) cs.parentNode.insertBefore(x, cs.nextSibling); else mark.parentNode.insertBefore(x, mark); }); };
  items.forEach(function(it){ if (it.gcb) it.p = get(it.gcb); else if (it.el.getAttribute('src')) preload(it.el); });   /* every download starts now, side by side */
  painted().then(function(){ return run(items); }).then(finish, function(e){ try { console.error('[GC] LATEBOOT', e); } catch (x) {} finish(); });
}
/* a build file is loaded as the script it is (the same request as with this off: the browser's look-ahead download, the service
   worker's copy) and its one document.write is caught: it hands back the markup instead of writing it */
function get(u){
  return new Promise(function(res, rej){
    var s = D.createElement('script'); s.src = u; s.async = false; s.__gcLateRes = res;
    s.onload = function(){ if (!s.__gcLateGot) rej(new Error('empty ' + u)); s.remove(); };
    s.onerror = function(){ rej(new Error('load ' + u)); s.remove(); };
    (D.head || D.documentElement).appendChild(s);
  });
}
function preload(n){
  try { var l = D.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = n.getAttribute('src'); if (n.hasAttribute('crossorigin')) l.crossOrigin = n.getAttribute('crossorigin'); (D.head || D.documentElement).appendChild(l); } catch (e) {}
}
function clone(n){
  var s = D.createElement('script');
  for (var k = 0; k < n.attributes.length; k++) { var a = n.attributes[k]; s.setAttribute(a.name, a.value); }
  if (!s.hasAttribute('src')) s.text = n.text;
  return s;
}
function exec(n, ph){
  var s = clone(n);
  if (s.hasAttribute('src')) {
    s.async = false;
    return new Promise(function(r){ var d = function(){ r(); }; s.addEventListener('load', d); s.addEventListener('error', d); ph.parentNode.insertBefore(s, ph); }).then(step);
  }
  ph.parentNode.insertBefore(s, ph);   /* an inline script runs right here */
  L.n = (L.n || 0) + 1;
  return step();
}
function run(items){
  var defers = [], i = 0;
  function next(){
    if (i >= items.length) return later(0);
    var it = items[i++];
    if (it.gcb) return it.p.then(function(markup){
      var t = D.createElement('template'); t.innerHTML = markup;
      var nodes = [].slice.call(t.content.childNodes), j = 0;
      function one(){ if (j >= nodes.length) { it.ph.remove(); return next(); } var n = nodes[j++];
        if (n.nodeName === 'SCRIPT') return exec(n, it.ph).then(one); it.ph.parentNode.insertBefore(n, it.ph); return one(); }
      return one();
    }, function(e){ try { console.error('[GC] LATEBOOT file', e); } catch (x) {} try { if (W.__gcbFail) W.__gcbFail({ src: it.gcb }); } catch (x) {} it.ph.remove(); return next(); });
    if (it.el.hasAttribute('src') && it.el.hasAttribute('defer')) { defers.push(it); return next(); }
    return exec(it.el, it.ph).then(function(){ it.ph.remove(); return next(); });
  }
  function later(k){ if (k >= defers.length) return; var it = defers[k]; return exec(it.el, it.ph).then(function(){ it.ph.remove(); return later(k + 1); }); }
  return next();
}
function finish(){
  try { delete D.readyState; } catch (e) {}
  try { delete D.write; delete D.writeln; } catch (e) {} if (D.write !== DW) { D.write = DW; D.writeln = DWL; }
  released = true;
  try { D.dispatchEvent(new Event('readystatechange')); } catch (e) {}
  try { D.dispatchEvent(new Event('DOMContentLoaded', { bubbles: true })); } catch (e) {}
  if (gotLoad) { try { D.dispatchEvent(new Event('readystatechange')); } catch (e) {} try { W.dispatchEvent(new Event('load')); } catch (e) {} }
  L.ready = true; L.doneAt = Date.now(); try { L.doneP = Math.round(performance.now()); } catch (e) {}
  try { bar.remove(); } catch (e) {}
  try { L.release(); } catch (e) {}
  try { L.readyR(); } catch (e) {}
  taps.forEach(function(t){ try { if (t.isConnected && t.click) t.click(); } catch (e) {} });
}
})();
