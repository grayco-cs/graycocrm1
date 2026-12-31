/* GrayCo website — holidays, the shared part. Loaded ONLY on a holiday (the few lines every page has in <head>,
   landing/holiday-head.mjs, decide the day, set its colors and banner before the first paint and ask for this file and
   the day's own file in /holiday/). A normal day never loads it.

   A day's file calls GCHoliday.day('key', { ... }) and dresses the same few places on every page:
     css       the day's own styles (frames, buttons, dividers, page change, logo touch, banner)
     hero(el)  → a node laid over the top photo (the sky)            footer(el) → a node in the footer
     opening(api) → function(typing) that calms it                   plays once per visit, never for "reduce motion"
     again(api)   the short welcome on the next pages of the visit   banner(el, api)   a control of the day's own in the banner
     api.fall(n, piece, seconds)  the gentle pass of drawn pieces over the whole page that every day opens with
     press(x, y, el, api)   a main button was pressed                change(x, y, api)   a page change began
     shown(el, api)         a block came into view (scroll)
   Rules kept here so no day can break them: decorations take no taps (pointer-events: none) and are hidden from screen
   readers; the opening never waits for anything, a tap, key or scroll calms it and it is gone the moment someone types; drawing stops when nothing moves, when
   the piece is out of sight or the page is in the background; "reduce motion" gets the still version; no sound, no timers
   that call anything, nothing from another site. Preview a day: add ?holiday=newyear to any address. */
(function(w, d){
  'use strict';
  var G = w.GCHoliday; if (!G || G.day) return;
  var h = d.documentElement, def = null, key = '', sheet = null, stage = null, seen = null, played = false, lastChange = 0, wired = false;
  var calm = !!(w.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var SPA = !!w.__GC_SPA__;
  var PLACES = { hero: SPA ? '#top' : '.hero', footer: SPA ? '#footer .wm-row' : 'footer' };
  var BTN = '.btn,.b2,.callbar a,.bar a,.top .ph,.more';
  var FALL = '#gcFall{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:2147483000;contain:strict;transition:opacity .4s linear}' +
    '#gcFall span{position:absolute;top:-28px;animation:gc-fall linear both;will-change:transform}#gcFall i{display:block;animation:gc-flip linear infinite}' +
    '.gc-bg #gcFall span,.gc-bg #gcFall i{animation-play-state:paused}' +
    '@keyframes gc-fall{to{transform:translate3d(var(--dx),calc(100vh + 60px),0)}}@keyframes gc-flip{to{transform:rotate3d(1,.35,.2,360deg)}}';

  /* one drawing sheet over the page for the moving pieces: sized for a sharp phone screen, shown only while something moves */
  function Stage(){
    var c = d.createElement('canvas'), x = c.getContext('2d'), P = [], raf = 0, t0 = 0, W = 0, H = 0, R = 1, on = false;
    c.className = 'gc-hd'; c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:45;display:none';
    function size(){ R = Math.min(w.devicePixelRatio || 1, 2); W = w.innerWidth; H = w.innerHeight; c.width = Math.round(W * R); c.height = Math.round(H * R); }
    function loop(now){ raf = 0; var dt = Math.min(.05, Math.max(0, (now - t0) / 1000)); t0 = now;
      x.setTransform(R, 0, 0, R, 0, 0); x.clearRect(0, 0, W, H);
      for (var i = P.length - 1; i >= 0; i--) if (P[i].step(dt, x) === false) P.splice(i, 1);
      x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
      if (!P.length) { on = false; c.style.display = 'none'; return; }
      if (!d.hidden) raf = requestAnimationFrame(loop); }
    function go(){ if (raf || d.hidden || !P.length || !d.body) return;
      if (!c.parentNode) d.body.appendChild(c);
      if (!on) { on = true; size(); c.style.display = 'block'; }
      t0 = performance.now(); raf = requestAnimationFrame(loop); }
    w.addEventListener('resize', function(){ if (on) size(); });
    d.addEventListener('visibilitychange', go);
    return { add: function(p){ P.push(p); go(); }, clear: function(){ P.length = 0; }, count: function(){ return P.length; },
      remove: function(){ P.length = 0; if (raf) cancelAnimationFrame(raf); raf = 0; on = false; if (c.parentNode) c.parentNode.removeChild(c); } };
  }
  var api = { calm: calm, spa: SPA,
    stage: function(){ return stage || (stage = Stage()); },
    /* the gentle pass every day opens with (the Christmas snow, for any day): n drawn pieces fall once over the whole page.
       piece(i, el) gives each its look (size, color, shape; no text). Only the compositor moves them: no work per frame.
       Returns a function that takes them away softly. */
    fall: function(n, piece, secs){ if (calm || !d.body) return function(){};
      var box = d.createElement('div'), i, a, b, gone = false; box.id = 'gcFall'; box.className = 'gc-hd'; box.setAttribute('aria-hidden', 'true');
      for (i = 0; i < n; i++) { a = d.createElement('span'); b = d.createElement('i'); a.appendChild(b);
        a.style.cssText = 'left:' + (1 + Math.random() * 97).toFixed(1) + '%;animation-duration:' + (5.5 + Math.random() * 3.5).toFixed(2) + 's;animation-delay:' + (Math.random() * (secs - 9)).toFixed(2) + 's;--dx:' + Math.round(Math.random() * 120 - 60) + 'px';
        b.style.animationDuration = (1.1 + Math.random() * 1.6).toFixed(2) + 's'; b.style.animationDelay = (-Math.random() * 2).toFixed(2) + 's';
        piece(i, b); box.appendChild(a); }
      d.body.appendChild(box);
      var end = function(){ if (gone) return; gone = true; box.style.opacity = '0'; setTimeout(function(){ box.remove(); }, 450); };
      setTimeout(end, secs * 1000); return end; },
    first: function(){ return h.classList.contains('gc-first'); } };

  /* pieces move only while they are on the screen (class gc-on) and the page is in front (no class gc-bg on <html>) */
  function watch(n){ if (!w.IntersectionObserver) { n.classList.add('gc-on'); return; }
    if (!seen) seen = new IntersectionObserver(function(es){ es.forEach(function(e){ e.target.classList.toggle('gc-on', e.isIntersecting); }); });
    seen.observe(n); }
  d.addEventListener('visibilitychange', function(){ h.classList.toggle('gc-bg', d.hidden); if (!d.hidden) G.tick(); });

  /* put the day's pieces in their places; safe to call again when a part of the page was written again */
  function dress(){ if (!def || !d.body) return;
    Object.keys(PLACES).forEach(function(p){ if (!def[p]) return;
      d.querySelectorAll(PLACES[p]).forEach(function(el){
        for (var c = el.lastElementChild; c; c = c.previousElementSibling) if (c.classList.contains('gc-hd')) return;
        var n = def[p](el, api); if (!n) return;
        n.classList.add('gc-hd'); n.setAttribute('aria-hidden', 'true'); el.appendChild(n); watch(n); }); });
    if (def.banner) def.banner(d.getElementById('gcHoliday'), api);
    if (!wired) { wired = true;
      if (w.MutationObserver) { var mo = new MutationObserver(function(){ dress(); });
        ['top', 'footer'].forEach(function(id){ var el = SPA && d.getElementById(id); if (el) mo.observe(el, { childList: true }); }); }
      var s = w.gcShown; w.gcShown = function(el){ if (s) s(el); if (def && def.shown) def.shown(el, api); };
      var v = w.gcVT; if (v) w.gcVT = function(t){ v(t); if (!h.classList.contains('gc-vm')) changed(); };
      opening(); } }

  /* the opening: once per visit, only at the top of a page that is in front, never while someone types */
  function opening(){ if (played || !def || !def.opening || calm) return;
    var a = d.activeElement, was = false, quiet = d.hidden || w.scrollY > 120 || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
    try { was = localStorage.getItem('gc_hol_day') === key + G.ymd(new Date()) || sessionStorage.getItem('gc_hol_open') === 'quiet'; } catch (e) {}   /* portal: once a day; not over a paper to sign or a payment */
    /* already played on this visit: the day may give the next pages a short welcome */
    if (was) { played = true; return; }
    if (quiet) return;
    played = true; try { localStorage.setItem('gc_hol_day', key + G.ymd(new Date())); } catch (e) {}
    var end = def.opening(api), done = 0; if (!end) return;
    /* a tap, a key or scrolling on calms it (the day decides what stays); typing in a form ends all of it at once */
    var stop = function(e){ var t = e && e.target, typing = !!(t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '')); if (done > 1 || (done && !typing)) return; done = typing ? 2 : 1; end(typing);
      if (typing) { d.removeEventListener('pointerdown', stop, true); d.removeEventListener('keydown', stop, true); d.removeEventListener('focusin', stop, true); w.removeEventListener('scroll', far); } };
    var far = function(){ if (w.scrollY > 160) stop(); };
    d.addEventListener('pointerdown', stop, true); d.addEventListener('keydown', stop, true); d.addEventListener('focusin', stop, true);
    w.addEventListener('scroll', far, { passive: true });
    setTimeout(function(){ done = 2; d.removeEventListener('pointerdown', stop, true); d.removeEventListener('keydown', stop, true); d.removeEventListener('focusin', stop, true); w.removeEventListener('scroll', far); }, 45000); }

  /* where the visitor pressed: the next page opens from that spot (the head lines read it before the first paint) */
  function spot(e){ var x = e.clientX, y = e.clientY, t = e.target;
    if (!x && !y && t && t.getBoundingClientRect) { var r = t.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
    x = Math.round(x); y = Math.round(y); h.style.setProperty('--hx', x + 'px'); h.style.setProperty('--hy', y + 'px');
    try { sessionStorage.setItem('gc_hxy', x + ',' + y); } catch (x2) {} }
  d.addEventListener('click', function(e){ if (def && e.target && e.target.closest && e.target.closest('a[href]')) spot(e); }, true);
  d.addEventListener('pointerdown', function(e){ if (true) return;   /* portal: no sparks under buttons */
    var t = e.target && e.target.closest && e.target.closest(BTN); if (t) def.press(e.clientX, e.clientY, t, api); }, { capture: true, passive: true });
  function changed(){ var now = Date.now(); if (!def || !def.change || calm || now - lastChange < 500) return; lastChange = now;
    var cs = getComputedStyle(h); def.change(parseFloat(cs.getPropertyValue('--hx')) || w.innerWidth / 2, parseFloat(cs.getPropertyValue('--hy')) || w.innerHeight * .4, api); }
  w.addEventListener('pagereveal', function(e){ if (e.viewTransition) changed(); });

  G.day = function(k, o){ if (k !== G.active() || def) return; def = o; key = k;
    sheet = d.createElement('style'); sheet.id = 'gc-holiday-day'; sheet.textContent = FALL + (o.css || ''); d.head.appendChild(sheet);
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', dress); else dress(); };
  G.dress = dress;
  /* the day ended, or the CRM turned it off while the page was open: everything goes */
  G.off = function(){ def = null; key = ''; if (sheet) sheet.remove(); sheet = null; if (stage) stage.remove(); stage = null;
    var l = d.querySelectorAll('.gc-hd'); for (var i = 0; i < l.length; i++) l[i].remove(); };
})(window, document);
