/* GrayCo website — New Year (December 28 to January 2; loaded on those days only, by the lines in <head>).
   Like the Christmas version the owner liked: the whole site takes the day's colors (night blue and gold), a patterned
   banner runs across the very top with a countdown to midnight January 1 in Memphis (the head lines draw it, this file
   keeps it going; its digits turn with a small flip and glow in the last minute), a small star sits beside the logo.
   The big thing is the fireworks (holiday/fireworks.js, asked for only after the page's first picture and words are
   there): once per visit a show of about fifteen seconds over the whole window while the page dims to night, then gold
   confetti as the sky clears; a short welcome of two shells on the next pages; "Light the fireworks" in the banner plays
   it again; a press on the empty top of the page opens a shell right there. December 31 and January 1: shells over the
   top of the page again and again, more in the last hour, the last ten seconds counted huge with a shell each, at
   midnight the biggest show with the year and "Happy New Year" drawn by sparks; all of January 1 the page opens with
   the year drawn by sparks. A press, a key or scrolling makes a show step back; typing ends it at once.
   Also: the year-round Memphis line (landing/skyline.mjs) in gold under the top photo and in the footer, a page change
   that opens from the spot that was pressed, a few sparks under a pressed button, a gold hairline on photos. Nothing here is a picture file or an emoji. Nothing takes a tap. "Reduce motion"
   gets the same look standing still, with a countdown that changes once a minute and no fireworks. */
(function(w, d){
  'use strict';
  var G = w.GCHoliday; if (!G || !G.day) return;
  var GOLD = '#EBC56E', PALE = '#FFF3D0', ICE = '#C9D8FF', NIGHT = '#0C1030', h = d.documentElement;
  var H = 'html[data-holiday=newyear]', M = H + '.gc-m';
  h.classList.add('gc-sky1');   /* this file draws no city of its own: the shared line may show */
  var svg = function(box, body){ return 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + box + '" fill="none" stroke="' + GOLD + '" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>') + '")'; };
  var P = function(dd, o){ return '<path vector-effect="non-scaling-stroke" stroke-width="' + (o || 1.15) + '" d="' + dd + '"/>'; };
  /* a spark: eight fine rays, long and short */
  var RAYS = svg('0 0 64 64', P('M32 4V20M32 44V60M4 32H20M44 32H60', 1.3) + P('M13 13L22 22M51 13L42 22M13 51L22 42M51 51L42 42', .9));
  /* a rocket going up and opening: the mark of "Light the fireworks" */
  var UP = svg('0 0 24 24', P('M12 22C12 17 11 14 12 10', 1.5) + P('M12 6V2M7.5 7.5L4.5 4.5M16.5 7.5L19.5 4.5M6 12H2.5M18 12H21.5', 1.4));
  var STAR = 'polygon(50% 0,59% 41%,100% 50%,59% 59%,50% 100%,41% 59%,0 50%,41% 41%)';

  var css =
    /* night and gold where the page is dark; the deep gold of the head lines stays where the page is light */
    H + ' .top2 .tr2{position:relative;border-top-color:rgba(235,197,110,.5)}' +
    H + ' .top2 .tr2 li::before{color:' + GOLD + '}' +
    H + ' .top2 .k2::before,' + H + ' .kicker::before,' + H + ' .head .kicker::after{background:' + GOLD + ';clip-path:' + STAR + ';transform:scale(1.7)}' +
    H + ' .kicker::before,' + H + ' .head .kicker::after{background:var(--accent)}' +
    H + ' .hero .btn.g{border-color:rgba(235,197,110,.7)}' +
    H + ' .cta{background:#161C4C;border-top:1px solid rgba(235,197,110,.55)}' + H + ' .cta .btn{background:' + GOLD + ';border-color:' + GOLD + ';color:' + NIGHT + '}' +
    H + ' .cta .btn.o{background:' + GOLD + ';color:' + NIGHT + '}' +
    H + ' .cta .btn:hover{background:#fff;border-color:#fff;color:' + NIGHT + '}' +
    H + ' .t2 .tg{background:' + GOLD + ';color:' + NIGHT + '}' +
    H + ' .t2::after{background:linear-gradient(0deg,rgba(8,11,36,.92),rgba(8,11,36,.08) 60%)}' +
    H + ' footer ul a:hover{color:' + GOLD + '}' +
    /* the banner: a spark before the words, a gold hairline under it */
    H + ' #gcHoliday{box-shadow:inset 0 -1px rgba(235,197,110,.45)}' +
    H + ' #gcHoliday::before{content:"";display:inline-block;width:17px;height:17px;margin:0 9px -3px 0;background:' + RAYS + ' center/contain no-repeat}' +
    /* logo touch: one small spark over the roof */
    H + ' header .brand,' + H + ' header.top a[aria-label]{position:relative}' +
    H + ' header .brand::after,' + H + ' header.top a[aria-label]::after{content:"";position:absolute;left:calc(100% - 2px);top:-3px;width:15px;height:15px;background:var(--accent);clip-path:' + STAR + ';pointer-events:none}' +
    M + ' header .brand::after,' + M + ' header.top a[aria-label]::after{animation:ny-wink 9s ease-in-out 2s infinite}' +
    H + '.gc-bg header .brand::after,' + H + '.gc-bg header.top a[aria-label]::after{animation-play-state:paused}' +
    '@keyframes ny-wink{0%,86%,100%{transform:none;opacity:1}90%{transform:scale(.3) rotate(45deg);opacity:.4}94%{transform:scale(1.5) rotate(90deg);opacity:1}}' +
    /* photo frames: a gold hairline just inside the edge; it is drawn as the photo comes into view */
    H + ' .t2::before,' + H + ' .pw::after,' + H + ' main .ph::after{content:"";position:absolute;inset:9px;width:auto;height:auto;background:none;border:1px solid rgba(235,197,110,.78);border-radius:2px;z-index:1;pointer-events:none}' +
    H + ' main .ph::after{z-index:2}' + H + ' .ph .tag{z-index:3}' + H + ' .pw span{z-index:2}' +
    M + ' .t2.gb:not(.gb0)::before,' + M + ' .pw.gb:not(.gb0)::after,' + M + ' main .ph.gb:not(.gb0)::after{animation:ny-line 1.1s cubic-bezier(.16,1,.3,1) .45s backwards}' +
    '@keyframes ny-line{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}' +
    /* dividers: the mark at the end of a rule turns once as the rule is drawn */
    M + ' .head.gb:not(.gb0) .kicker::after{animation:ny-turn 1.2s cubic-bezier(.16,1,.3,1) .5s backwards}' +
    '@keyframes ny-turn{from{transform:scale(0) rotate(-90deg);opacity:0}60%{transform:scale(2.6) rotate(0deg);opacity:1}to{transform:scale(1.7)}}' +
    /* the year over the top photo, in the headline type, as an outline */
    H + ' .top2 .wrap,' + H + ' main>.hero>.w{position:relative;z-index:2}' + H + ' main>.hero{position:relative}' +
    '.ny-sky{position:absolute;inset:0;z-index:1;overflow:hidden;pointer-events:none}' +
    /* December 31 and January 1: the top photo is a night sky */
    H + '.ny-live .top2::after{background:linear-gradient(90deg,rgba(8,11,36,.95) 0%,rgba(8,11,36,.82) 42%,rgba(8,11,36,.56) 100%),linear-gradient(0deg,rgba(8,11,36,.88),transparent 45%)}' +
    '.ny-sky.ny-still{background:' + RAYS + ' 12% 30px/62px no-repeat,' + RAYS + ' 36% 84px/32px no-repeat,' + RAYS + ' 4% 104px/24px no-repeat}' +
    '.ny-yr{position:absolute;right:max(22px,calc(50% - 640px));top:clamp(26px,7vh,70px);display:flex;font:800 clamp(72px,12.5vw,190px)/1 var(--display,"Archivo",sans-serif);font-variation-settings:"wdth" 63;letter-spacing:.01em;color:transparent;-webkit-text-stroke:1.2px ' + GOLD + ';opacity:.62;pointer-events:none;user-select:none;transition:opacity 1.2s ease-out}' +
    /* the year is here: filled; while a show plays the sky is left to the sparks */
    H + '.ny-show .ny-yr{opacity:0}' +
    '.ny-yr.ny-now{color:' + GOLD + ';opacity:.92}' +
    '.ny-l .ny-yr{opacity:0;top:14px;font-size:clamp(64px,9vw,120px)}.ny-l .ny-yr.ny-now.ny-pop{opacity:.9}' +
    '.ny-yr span{display:block;transform-origin:100% 40%}.ny-pop span{animation:ny-here 1.6s cubic-bezier(.16,1,.3,1) both}' +
    '@keyframes ny-here{from{transform:scale(1.9);opacity:0}25%{opacity:1}to{transform:none}}' +
    '@media (max-width:820px){.ny-yr{top:18px;font-size:86px;-webkit-text-stroke-width:1px;opacity:.5}}' +
    /* the last ten seconds: one huge number in the middle of the window, under the sparks, each arriving with a beat */
    '#nyCount{position:fixed;inset:0;display:grid;place-items:center;pointer-events:none;z-index:2147483001;font:800 min(62vw,64vh)/1 var(--display,"Archivo",system-ui,sans-serif);font-variation-settings:"wdth" 63;color:' + PALE + ';text-shadow:0 0 .1em rgba(235,197,110,.6)}' +
    '#nyCount span{display:block;animation:ny-beat .98s cubic-bezier(.16,1,.3,1) both}' +
    '@keyframes ny-beat{from{transform:scale(1.5);opacity:0}22%{opacity:.95}70%{opacity:.9}to{transform:scale(.96);opacity:.3}}' +
    /* "Light the fireworks" in the banner: a small clear control on the left (its words are for screen readers on a narrow screen) */
    '#gcHoliday #gcHolF{left:8px;right:auto;width:auto;height:30px;padding:0 11px 0 7px;display:flex;align-items:center;gap:5px;font:700 12.5px/1 system-ui,-apple-system,"Segoe UI",Arial,sans-serif;letter-spacing:.02em;color:#F3DFA2;border:1px solid rgba(235,197,110,.62);border-radius:99px;background:rgba(235,197,110,.12)}' +
    '#gcHolF i{width:18px;height:18px;background:' + UP + ' center/contain no-repeat}#gcHolF:hover{background:rgba(235,197,110,.26)}#gcHolF:focus-visible{outline:2px solid #fff;outline-offset:2px}' +
    '@media (max-width:1040px){#gcHoliday #gcHolF{width:36px;height:32px;padding:0;justify-content:center}#gcHolF span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}' + H + ' #gcHoliday.ny-b::before{visibility:hidden}}' +
    /* the countdown: a digit that changed turns in; in the last minute the digits glow */
    M + ' #gcHolC i.ny-f{animation:ny-flip .5s cubic-bezier(.2,.8,.2,1) both;transform-origin:50% 62%}' +
    '@keyframes ny-flip{from{transform:perspective(70px) rotateX(-86deg);opacity:.15}to{transform:none;opacity:1}}' +
    '#gcHoliday.ny-min #gcHolC i{color:#FFE9A8;text-shadow:0 0 10px rgba(235,197,110,.95),0 0 2px #fff}' +
    /* footer: a spark now and then over the shared line while it is on the screen */
    H + ' #footer .wm-row,' + H + ' body>footer{position:relative}' +
    '.ny-foot{position:absolute;right:0;bottom:0;width:min(58%,560px);aspect-ratio:10/1;pointer-events:none}' +
    'body>footer>.ny-foot{right:max(16px,calc(50% - 544px));width:min(70%,420px)}' +
    /* the city is the shared line (landing/skyline.mjs): gold from --hHi, a pale gold light */
    H + '{--sky-hi:' + PALE + '}' +
    '.ny-foot i{position:absolute;width:54px;height:54px;margin:-27px;background:' + RAYS + ' center/contain no-repeat;opacity:0}' +
    '.ny-foot i:first-child{left:31%;top:-58%}.ny-foot i+i{left:72%;top:-110%;width:38px;height:38px;margin:-19px}' +
    H + '.gc-m:not(.gc-bg) .ny-foot.gc-on i{animation:ny-pop 11s ease-out 1.5s infinite}' + H + '.gc-m:not(.gc-bg) .ny-foot.gc-on i+i{animation-duration:17s;animation-delay:6s}' +
    '@keyframes ny-pop{0%{transform:scale(.15);opacity:0}2%{opacity:1}9%{transform:scale(1);opacity:.9}14%,100%{transform:scale(1.12);opacity:0}}' +
    /* page change: the next page opens from the spot that was pressed (not the project window, not for "reduce motion") */
    '@media (prefers-reduced-motion:no-preference){' +
    H + ':not(.gc-vm)::view-transition-old(root){animation:ny-stay .6s linear both}' +
    H + ':not(.gc-vm)::view-transition-new(root){animation:ny-open .6s cubic-bezier(.3,.1,.2,1) both}}' +
    '@keyframes ny-stay{to{opacity:.55}}' +
    '@keyframes ny-open{from{clip-path:circle(0 at var(--hx,50%) var(--hy,40%))}to{clip-path:circle(150vmax at var(--hx,50%) var(--hy,40%))}}';

  /* ── sparks under a pressed button and at a page change: fine bright lines on the shared drawing sheet ── */
  function spark(x, y, vx, vy, life, col, wd, drag, g, tail){ var t = 0;
    return { step: function(dt, c){ t += dt; if (t >= life) return false;
      var k = Math.exp(-drag * dt); vx *= k; vy = vy * k + g * dt; x += vx * dt; y += vy * dt;
      var a = 1 - t / life; a = a < .3 ? a / .3 * (Math.random() > .45 ? 1 : .35) : 1;   /* the end of a spark glitters */
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = wd; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x - vx * tail, y - vy * tail); c.lineTo(x, y); c.stroke(); } }; }

  /* ── the gentle pass over the whole page: gold and silver confetti (strips, squares, dots, small stars), drawn ── */
  var endFall = null;
  function confetti(api){ var a = d.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;   /* never over someone typing */
    var G1 = 'linear-gradient(135deg,#FFF3D0,#EBC56E 45%,#B8862B)', S1 = 'linear-gradient(135deg,#fff,#C9D2E6 50%,#8E9AB8)';
    endFall = api.fall(w.innerWidth < 700 ? 26 : 44, function(i, el){ var k = i % 4, z = k === 0 ? [13, 5] : k === 1 ? [7, 7] : k === 2 ? [6, 6] : [12, 12];
      el.style.cssText += ';width:' + z[0] + 'px;height:' + z[1] + 'px;background:' + (i % 3 ? G1 : S1) + (k === 2 ? ';border-radius:50%' : k === 3 ? ';clip-path:' + STAR : ';border-radius:1px') + (k < 3 ? ';box-shadow:0 0 0 .5px rgba(90,66,12,.3)' : ''); }, 12.5); }

  /* ── the fireworks: their file is asked for once the page's first picture and words are there ── */
  var FW = null, waits = [], asked = false, guard = null, hero = null, cnt = null, calm = false;
  function need(fn){ if (FW) return fn(FW); waits.push(fn); if (asked) return; asked = true;
    G.fwReady = function(f){ FW = f; f.river(line); var l = waits; waits = []; l.forEach(function(g){ g(f); }); };
    var go = function(){ var s = d.createElement('script'); s.src = '/holiday/fireworks.js'; s.async = true; d.head.appendChild(s); };
    if (d.readyState === 'complete') go(); else w.addEventListener('load', go); }
  var CTL = 'a,button,input,select,textarea,label,summary,[role=button]', used = false;
  function typing(t){ return !!(t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '')); }
  /* where the river is: under the gold line at the foot of the top photo (the sky is mirrored there) */
  function line(sky){ var el = d.querySelector('.top2 .tr2'); if (!el || !el.offsetParent) return null; return el.getBoundingClientRect().top + (sky ? w.scrollY : 0); }
  function unguard(){ if (guard) guard(); guard = null; }
  /* a show over the whole window. A press on anything that does something, a key or scrolling on makes it step back in
     about half a second (a touch on the empty top adds a shell instead); typing ends it at once; nothing of it
     ever takes a tap. ok() is asked again when the file has arrived. */
  function play(name, ok, after){ if (calm || d.hidden || typing(d.activeElement)) return;
    need(function(f){ if ((f.on() && !(name === 'night' && f.on() === 'count')) || d.hidden || typing(d.activeElement) || (ok && !ok())) return;
      var y0 = w.scrollY, ev = ['pointerdown', 'keydown', 'focusin'],
        stop = function(e){ var t = e.target, ty = typing(t), c = t && t.closest && t.closest(CTL); if (e.type === 'focusin' ? !ty : (c && c.id === 'gcHolF') || (e.type === 'pointerdown' && !c && !ty && hero && hero.contains(t))) return; f.back(ty); },
        far = function(){ if (Math.abs(w.scrollY - y0) > 90) f.back(); },
        done = function(){ unguard(); h.classList.remove('ny-show'); if (after) after(); };
      unguard(); ev.forEach(function(n){ d.addEventListener(n, stop, true); }); w.addEventListener('scroll', far, { passive: true });
      guard = function(){ ev.forEach(function(n){ d.removeEventListener(n, stop, true); }); w.removeEventListener('scroll', far); };
      if (name === 'night' ? f.night(done) : f.run(name, done)) h.classList.add('ny-show'); else unguard(); }); }
  function which(){ var s = G.ny()[1]; return s <= 0 && s > -86400 ? 'jan1' : 'open'; }

  /* ── the year over the top photo; the count; the moment ── */
  var skyNode = null, last = null, tmr = 0, wired = false, prev = [];
  function yr(){ return skyNode && skyNode.isConnected ? skyNode.querySelector('.ny-yr') : null; }
  function show(cls, text){ var n = yr(); if (!n) return; n.className = 'ny-yr ' + cls; n.innerHTML = '<span>' + text + '</span>'; }
  function count(s){ if (!s) { if (cnt) cnt.remove(); cnt = null; return; }
    if (!cnt) { cnt = d.createElement('div'); cnt.id = 'nyCount'; cnt.className = 'gc-hd'; cnt.setAttribute('aria-hidden', 'true'); d.body.appendChild(cnt); }
    cnt.innerHTML = '<span>' + s + '</span>'; }
  function moment(api, a){ count(0); show('ny-now ny-pop', a[0]); play('night', null, function(){ confetti(api); }); }
  /* a digit of the countdown that changed turns in */
  function flip(){ var c = d.getElementById('gcHolC'), l, i; if (!c || calm) return; l = c.getElementsByTagName('i');
    for (i = 0; i < l.length; i++) { if (prev.length === l.length && prev[i] !== l[i].textContent) l[i].className = 'ny-f'; prev[i] = l[i].textContent; } prev.length = l.length; }
  /* once a second while the page is in front (once a minute for "reduce motion"): the banner's countdown, the sky of
     December 31 and January 1 (Memphis time), the last ten seconds, the moment itself */
  function second(api){ tmr = 0; if (d.hidden) return; G.tick();
    if (G.active() !== 'newyear') { h.classList.remove('ny-live'); if (FW && FW.stop) FW.stop(); return; }   /* the days are over, or the CRM turned it off: nothing goes on */
    flip();
    var a = G.ny(), s = a[1], live = s <= 86400 && s > -86400, ms = Date.now(), b = d.getElementById('gcHoliday');
    h.classList.toggle('ny-live', live); if (b) b.classList.toggle('ny-min', s > 0 && s <= 60);
    if (!api.calm) {
      if (live && hero) need(function(f){ f.sky(hero, true, s <= 3600 && s > -3600); });
      if (s > 0 && s <= 10 && FW && !typing(d.activeElement)) { count(s); FW.count(s); } else if (cnt && !(s > 0 && s <= 10)) count(0);
      if (last !== null && last > 0 && s <= 0 && s > -20) moment(api, a);
      else if (s <= 0 && last > 0) show('ny-now', a[0]); }   /* the phone slept over midnight: the year stands there */
    else { if (skyNode) skyNode.classList.toggle('ny-still', live); if (s <= 0 && last !== null && last > 0) show('ny-now', a[0]); }
    last = s; tmr = setTimeout(function(){ second(api); }, (api.calm ? 60000 - ms % 60000 : 1000 - ms % 1000) + 15); }

  G.day('newyear', {
    css: css,
    hero: function(el, api){ var a = G.ny(), n = d.createElement('div'), y = d.createElement('div'); n.className = 'ny-sky' + (el.classList.contains('top2') ? '' : ' ny-l');
      y.className = 'ny-yr' + (a[1] > 0 ? '' : ' ny-now'); y.innerHTML = '<span>' + a[0] + '</span>'; n.appendChild(y);
      skyNode = n; hero = el; calm = api.calm; last = null;
      if (!wired) { wired = true;
        /* someone types: whatever burns, counts or falls ends at once; someone already pressed something: no opening show over it */
        d.addEventListener('focusin', function(e){ if (!typing(e.target)) return; used = true; count(0); if (FW) FW.back(true); if (endFall) endFall(); });
        d.addEventListener('pointerdown', function(e){ if (e.target && e.target.closest && e.target.closest(CTL)) used = true; }, true);
        w.addEventListener('popstate', function(){ if (FW) FW.back(); });
        d.addEventListener('visibilitychange', function(){ if (!d.hidden && !tmr) second(api); });
        /* a press on the empty top of the page (not a link, a button or a field, not while marking words): a shell right there */
        d.addEventListener('click', function(e){ var t = e.target; if (calm || !hero || !t || !t.closest || !hero.contains(t) || t.closest(CTL)) return;
          if (w.getSelection && String(w.getSelection())) return; need(function(f){ f.tap(e.clientX, e.clientY); }); }); }
      clearTimeout(tmr); second(api);
      return n; },
    footer: function(){ var n = d.createElement('div'); n.className = 'ny-foot'; n.innerHTML = '<i></i><i></i>'; return n; },
    /* "Light the fireworks": plays the show again; a real button, so the keyboard and screen readers have it too */
    banner: function(b, api){
      /* portal: no big photo here, so the countdown and midnight start with the banner */
      if (!wired) { wired = true; calm = api.calm; G.nyTap = function(x, y){ if (!calm && !h.classList.contains('ny-show')) need(function(f){ f.tap(x, y); }); };
        d.addEventListener('focusin', function(e){ if (!typing(e.target)) return; used = true; count(0); if (FW) FW.back(true); if (endFall) endFall(); });
        d.addEventListener('pointerdown', function(e){ if (e.target && e.target.closest && e.target.closest(CTL)) used = true; }, true);
        d.addEventListener('visibilitychange', function(){ if (!d.hidden && !tmr) second(api); }); second(api); }
      if (!b || api.calm || d.getElementById('gcHolF')) return; var n = d.createElement('button'); n.id = 'gcHolF'; n.type = 'button';
      n.innerHTML = '<i aria-hidden="true"></i><span>Light the fireworks</span>'; n.onclick = function(){ play(which()); }; b.insertBefore(n, b.lastChild); b.classList.add('ny-b'); },
    /* once per visit: the show over the whole window, then gold confetti as the sky clears (not when the visitor has
       already pressed or scrolled on: then the page is theirs) */
    opening: function(api){ var s = G.ny()[1], mine = function(){ return !used && w.scrollY < 160; }; calm = api.calm;
      /* someone with water, fire or mold in the house needs the phone number, not a long show: two shells there */
      if (/^\/(water|fire|mold)-/.test(w.location.pathname)) { if (!(s > 0 && s <= 30)) play('again', mine); return function(typing){ if (typing && endFall) endFall(); }; }
      if (!(s > 0 && s <= 30)) play(which() === 'jan1' ? 'jan1' : 'again', mine);   /* portal: two big shells; January 1 the year */
      return function(typing){ if (typing && endFall) endFall(); }; },
    /* the next pages of the visit: a short welcome of two big shells */
    again: function(api){ var s = G.ny()[1]; calm = api.calm; if (!(s > 0 && s <= 30)) play('again', function(){ return !used && w.scrollY < 160; }); },
    press: function(x, y, el, api){ var st = api.stage(), i, a, s; if (st.count() > 90) return;
      for (i = 0; i < 9; i++) { a = -Math.PI * (.08 + .84 * (i + Math.random() * .6) / 9); s = 130 + Math.random() * 120;
        st.add(spark(x, y, Math.cos(a) * s, Math.sin(a) * s, .38 + Math.random() * .22, i % 3 ? GOLD : PALE, 1.2, 3.2, 260, .05)); } },
    change: function(x, y, api){ var st = api.stage(), i, a, s, n = 26;
      for (i = 0; i < n; i++) { a = (i + Math.random() * .6) / n * 6.2832; s = 620 + Math.random() * 520;
        st.add(spark(x, y, Math.cos(a) * s, Math.sin(a) * s, .42 + Math.random() * .2, i % 3 ? GOLD : PALE, 1.2, 2.2, 0, .045)); } }
  });
})(window, document);
