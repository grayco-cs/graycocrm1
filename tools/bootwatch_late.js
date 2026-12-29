/* tools/bootwatch_late.js — patch BOOTWATCH, the part of tools/bootwatch_early.js that is compiled only when first needed
   (eval'd inside that script, so it shares its variables): what was on screen, the "Opening GrayCo Field…" progress screen,
   the "Tap to update" banner and its update, the version check, and sending. tools/patch_BOOTWATCH.py puts it in the page just
   before the early script as <script type="text/plain" id="gc-bw-late"> (not compiled until needed; its notes dropped). */
  onScreenImpl = function(){ var u = under(); return cov ? 'the Opening progress screen (' + stage()[1] + ') over ' + u : u; };
  var under = function(){
    try {
      if (D.getElementById('gc-bootsafe')) return 'the "has not opened yet" panel';
      if (H.classList.contains('gc-boot-field')) return 'spinner (the GrayCo Field splash)';
      if (D.getElementById('gc-boot-cover')) return 'spinner (Loading the CRM…)';
      if (H.classList.contains('gc-applogin')) return 'the app\'s own sign-in screen';
      var r = D.getElementById('root'), tx = r ? s(r.textContent).replace(/\s+/g, ' ').trim() : '';
      if (!r || !r.firstElementChild || tx.length < 20) return 'blank' + (tx ? ': ' + clean(tx, 40) : '');
      if (/loading|please wait/i.test(tx.slice(0, 200))) return 'spinner: ' + clean(tx, 60);
      return 'other: ' + clean(tx, 60);
    } catch (e) { return '?'; }
  };
  var stage = function(){
    var nsT = +get(NS_K) || 900, mb = (+get(BY_K) || 0) / 1048576;
    if (D.readyState === 'loading') { var p = Math.max(3, Math.min(88, Math.round(D.scripts.length / nsT * 88)));
      return [p, 'Downloading the app' + (mb > 0.5 ? ' — ' + Math.round(p / 88 * 100) + '% of about ' + mb.toFixed(1) + ' MB' : ' — ' + Math.round(p / 88 * 100) + '%')]; }
    if (B.m.load == null) return [92, 'Starting the app…'];
    return [97, 'Loading your jobs…'];
  };
  drawImpl = function(since){
    try {
      var fld = true; try { fld = W._gcDevice && W._gcDevice.fieldDevice ? !!W._gcDevice.fieldDevice() : /iPhone|iPod|iPad|Android/i.test(UA); } catch (e) {}
      if (!cov) {
        cov = D.createElement('div'); cov.id = 'gc-bw-opening'; cov.setAttribute('data-gc-keep', '1'); cov.setAttribute('data-gcnav-ignore', '1'); cov.setAttribute('role', 'status'); cov.setAttribute('aria-live', 'polite');
        cov.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;margin:0;padding:24px;box-sizing:border-box;z-index:2147483646;background:#fff;color:#0f2440;display:flex;flex-direction:column;' +
          'align-items:center;justify-content:center;gap:14px;font:600 15px/1.4 -apple-system,BlinkMacSystemFont,Segoe UI,Inter,sans-serif;text-align:center;-webkit-user-select:none;user-select:none';
        cov.innerHTML = '<img src="grayco-logo.jpg" alt="" style="width:84px;height:84px;border-radius:20px;object-fit:contain;box-shadow:0 6px 24px rgba(15,36,64,.14)" onerror="this.style.display=\'none\'">' +
          '<div id="gc-bw-op-t" style="font-size:22px;font-weight:800">' + (fld ? 'Opening GrayCo…' : 'Opening the CRM…') + '</div>' +
          '<div style="width:min(320px,80vw);height:8px;border-radius:4px;background:#e2e8f0;overflow:hidden"><div id="gc-bw-op-bar" style="height:100%;width:3%;background:#2563eb;border-radius:4px;transition:width .4s"></div></div>' +
          '<div id="gc-bw-op-s" style="color:#475569;font-size:14px;min-height:20px"></div>';
        cov.addEventListener('click', function(){ if (!covSlow) return; B.retry = ms(); dirty = true; send('retry', true); W.__GC_USER_WANTS_RELOAD__ = true; try { if (typeof W._gcReloadNow === 'function') W._gcReloadNow(); else W.location.reload(); } catch (e) {} });
        H.appendChild(cov); mark('cover'); dirty = true;
      }
      var st = stage(), bar = D.getElementById('gc-bw-op-bar'), sub = D.getElementById('gc-bw-op-s');
      if (bar) bar.style.width = st[0] + '%';
      if (ms() - since > 45000 && !covSlow) {
        covSlow = true; mark('slow'); stuck('slow', 'signed in, not ready after 45 s: ' + st[1] + (NAV.onLine === false ? ' (offline)' : ''));
        var t = D.getElementById('gc-bw-op-t'); if (t) t.textContent = 'Still loading — weak signal?';
        cov.style.cursor = 'pointer';
      }
      if (sub) {
        /* slow: the "Tap to retry" button stays, with the stage under it */
        var h = covSlow ? '<b style="display:inline-block;margin-top:6px;padding:10px 22px;border-radius:8px;background:#2563eb;color:#fff">Tap to retry</b><br><span style="font-size:12px">' + st[1] + '</span>' : '';
        if (covSlow) { if (sub.getAttribute('data-s') !== h) { sub.innerHTML = h; sub.setAttribute('data-s', h); } } else sub.textContent = st[1];
      }
    } catch (e) {}
  };
  bannerImpl = function(live){
    try {
      if (bar && bar.isConnected) return;
      var old = D.getElementById('gc-update-bar'); if (old) old.remove();
      bar = D.createElement('div'); bar.id = 'gc-bw-update'; bar.setAttribute('data-gc-keep', '1'); bar.setAttribute('role', 'alert');
      bar.style.cssText = 'position:fixed;left:0;right:0;top:0;bottom:auto;height:auto;overflow:visible;z-index:2147483647;margin:0;border:0;width:100%;max-width:none;box-sizing:border-box;padding:calc(10px + env(safe-area-inset-top,0px)) 16px 10px;' +
        'background:#2563eb;color:#fff;font:700 15px/1.3 -apple-system,BlinkMacSystemFont,Segoe UI,Inter,sans-serif;text-align:center;cursor:pointer;';
      bar.innerHTML = '<button type="button" id="gc-bw-update-btn" style="all:unset;cursor:pointer;display:block;width:100%">A newer version is ready — Tap to update</button>';
      bar.title = 'This copy: ' + B.build + ' · on the server: ' + live;
      bar.addEventListener('click', function(ev){ try { ev.preventDefault(); ev.stopPropagation(); } catch (e) {} update(); }, true);
      try { bar.setAttribute('popover', 'manual'); } catch (e) {}
      H.appendChild(bar);   /* after <body>: above the sign-in screen even without the top layer */
      try { if (bar.showPopover) bar.showPopover(); } catch (e) {}
      B.banner = ms(); dirty = true;
    } catch (e) {}
  };
  /* Tap to update: this site's caches emptied, its old service workers removed (the AWAY rule: never /crm-push-sw.js, the
     phone notifications — it has no cache and no fetch handler), then ONE reload. At most once per 10 minutes. */
  var updating = false;
  var bust = function(v){ try { var L0 = W.location, p = s(L0.pathname); if (p !== '/' && p !== '/index.html') return ''; var q = s(L0.search).replace(/([?&])gcv=[^&]*(&|$)/, function(m, a, b){ return b ? a : ''; }).replace(/[?&]$/, ''); return p + q + (q ? '&' : '?') + 'gcv=' + encodeURIComponent(s(v) || String(Date.now())) + (L0.hash || ''); } catch (e) { return ''; } };   /* patch STALEAPP: the same page with ?gcv=<live build> (the STALEAPP block takes it off the address again) */
  updateImpl = function(soft){   /* patch UPDSOON: soft = by itself at a tap / a return: looked at once more right before the reload */
    var last = +get(HEAL_K) || 0;
    if (updating || (last && Date.now() - last < 10 * 60e3)) {
      try { var b = D.getElementById('gc-bw-update-btn'); if (b) b.textContent = 'Just updated — if this stays, close the app and open it again.'; } catch (e) {}
      return false;
    }
    updating = true; set(HEAL_K, String(Date.now())); set('gc_bw_heal_for', s(LIVE.v));   /* patch STALEAPP: one automatic update per live build */ B.heal = ms(); B.p.heal = 1; dirty = true; send('update');
    try { var b2 = D.getElementById('gc-bw-update-btn'); if (b2) b2.textContent = 'Updating…'; } catch (e) {}
    var jobs = [];
    try { if (NAV.serviceWorker && NAV.serviceWorker.getRegistrations) jobs.push(NAV.serviceWorker.getRegistrations().then(function(rs){
      return Promise.all(rs.map(function(w){ var u = ''; try { u = s((w.active || w.waiting || w.installing || {}).scriptURL); } catch (e) {} return /\/crm-push-sw\.js(\?|$)/.test(u) ? null : w.unregister(); })); })); } catch (e) {}
    try { if (typeof caches !== 'undefined' && caches.keys) jobs.push(caches.keys().then(function(k){ return Promise.all(k.map(function(n){
      if (/^gc-crm-gcb-/.test(n)) return null;   /* patch FRESH6: the script files are named by their content: never old, never thrown away here */
      if (/^gc-crm-shell-/.test(n) && W._gcFastOpen && W._gcFastOpen.sw && W._gcFastOpen.sw.keep) return W._gcFastOpen.sw.keep(n, LIVE.v);   /* patch FASTOPEN */
      return caches.delete(n); })); })); } catch (e) {}
    var go = false, reload = function(){
      if (go) return; if (soft && openWork()) { updating = false; del(HEAL_K); del('gc_bw_heal_for'); sched(CFG.tick); return; }
      go = true;
      try { if (B.soon) sessionStorage.setItem('gc_upd_to', JSON.stringify({ v: s(get('grayco_view')), at: Date.now() })); } catch (e) {}   /* patch UPDSOON: the page he tapped (every start goes to the Dashboard otherwise) */
      W.__GC_USER_WANTS_RELOAD__ = true;   /* a person asked: the CRM's reload guard lets it through */
      try { var bu = bust(LIVE.v); if (bu) { W.location.replace(bu); return; } } catch (e) {}   /* patch STALEAPP: a new address (?gcv=) — no cache can answer with the old page */
      try { if (typeof W._gcReloadNow === 'function') W._gcReloadNow(); else W.location.reload(); } catch (e) { try { W.location.reload(); } catch (x) {} }
    };
    Promise.all(jobs).then(reload, reload); NST.call(W, reload, 2500);
    return true;
  };

  var kind = function(){ try { var k = W._gcDevice && W._gcDevice.kind ? W._gcDevice.kind() : ''; if (k) return k === 'computer' ? 'pc' : k; } catch (e) {} return /iPhone|iPod|Android.*Mobile/i.test(UA) ? 'phone' : /iPad|Android/i.test(UA) ? 'tablet' : 'pc'; };
  var prevBoot = function(){ var v = get(PEND_K); if (!v || v.length > 3500) return null; try { var pv = JSON.parse(v); return pv && pv.id && pv.id !== B.id ? pv : null; } catch (e) { del(PEND_K); return null; } };
  var savePend = function(){ try { var j = JSON.stringify(B); if (j.length < 3500) set(PEND_K, j); } catch (e) {} };
  function payload(why){
    B.kind = kind(); B.on = NAV.onLine !== false; B.sw = swUrl() || B.sw; B.why = why; B.t = ms();
    if (!B.build) B.build = s(W.__GC_BUILD_ID__).slice(0, 40);
    if (hbDue) B.hb = day();
    var o = { v: 1, dev: DEV, boot: B }, pv = prevBoot(); if (pv) o.prevBoot = pv;
    var j = JSON.stringify(o);
    if (j.length > 7800) { delete o.prevBoot; B.errs = B.errs.slice(0, 3); B.stuck = B.stuck.slice(0, 3); B.si = B.si.slice(-2); j = JSON.stringify(o); }
    return { o: o, j: j };
  }
  /* the function's limits, kept here too: a new open 30 s after this device's last send; the same open again after 3 s, 6 times */
  var mayNow = function(){
    var t = Date.now(); if (sentN >= 6) return -1;
    if (!sentN) { var la = +get(LAST_K) || 0; return !la || la > t || t - la >= 30000 ? 0 : 30000 - (t - la); }
    return t - lastSent >= 3000 ? 0 : 3000 - (t - lastSent);
  };
  sendImpl = function(why, final){
    try {
      var hb = hbDue, pv = prevDue && !!get(PEND_K);
      if (!hb && !pv && !(dirty && isProblem())) return false;
      if (NAV.onLine === false) { if (isProblem()) savePend(); return false; }   /* sent when the signal is back, or with the next open */
      var wait = mayNow();
      if (wait < 0) return false;
      if (wait > 0 && !final) { if (!timer) timer = NST.call(W, function(){ timer = null; send(why); }, wait + 50); return false; }
      var p = payload(why), body = p.j, ok = false;
      dirty = false; prevDue = false; lastSent = Date.now(); sentN++; set(LAST_K, String(lastSent));
      var done = function(){ if (hb) { set(HB_K, day()); hbDue = false; } del(PEND_K); };
      var fail = function(){ dirty = true; if (hb) hbDue = true; if (isProblem()) savePend(); };
      if (hb) hbDue = false;
      /* signed in: fetch (the sign-in layer adds the token, so the function knows who); else — and when the page is being
         left, where only a beacon is sure to get out — a beacon */
      if (!final && authed() && typeof W.fetch === 'function') {
        try { W.fetch(URL_FN, { method: 'POST', body: body, keepalive: true, headers: { 'Content-Type': 'text/plain;charset=UTF-8' } })
          .then(function(r){ if (r && r.ok) done(); else fail(); }, fail); ok = true; } catch (e) { ok = false; }
      }
      if (!ok && NAV.sendBeacon) { try { ok = NAV.sendBeacon(URL_FN, body); if (ok) done(); } catch (e) { ok = false; } }
      if (!ok && typeof NF === 'function') { try { NF.call(W, URL_FN, { method: 'POST', body: body, keepalive: true, headers: { 'Content-Type': 'text/plain;charset=UTF-8' } }).then(function(r){ if (r && r.ok) done(); else fail(); }, fail); ok = true; } catch (e) {} }
      if (!ok) fail();
      return ok;
    } catch (e) { return false; }
  };

  /* ── an old build: /version.txt (no-store) against this page's build ── */
  var num = function(v){ var m = /^(\d+)\.(\d+)(?:-(\d{4}-\d\d-\d\d))?(.*)$/.exec(s(v).trim()); return m ? [+m[1], +m[2], m[3] || '', m[4] || ''] : null; };
  olderImpl = function(mine, live){
    mine = s(mine).trim(); live = s(live).trim(); if (!mine || !live || mine === live) return false;
    var a = num(mine), b = num(live); if (!a || !b) return false;
    for (var i = 0; i < 4; i++) { if (a[i] < b[i]) return true; if (a[i] > b[i]) return false; }
    return false;
  };
  var checking = null;
  var fetchLive = function(){
    if (checking) return checking;
    checking = NF.call(W, '/version.txt?t=' + Date.now(), { cache: 'no-store' }).then(function(r){ return r && r.ok ? r.text() : ''; }, function(){ return ''; })
      .then(function(v){ checking = null; v = s(v).trim().slice(0, 60); if (v) LIVE = { v: v, at: Date.now() }; return v; });
    return checking;
  };
  /* AUTOUPD (owner 11/19: "automatic update as soon as the CRM updates … so everyone is on the same version always") —
     UPDSAFE (owner 11/20: "it timed away from that screen so I have to redo it": the 📢 bid-portal sheet was open while he
     looked for plans in his file picker, and the update reloaded the page): an OLD copy still updates by itself, no bar, a
     2-second "Updating…" note — but ONLY when nothing can be lost. It waits while any of these is true:
       the page is hidden (it goes once it is back on screen AND idle); a file picker is (or may be) open: a file box clicked
       in the last 10 min, or the window lost focus right after one; a write is on its way (any non-GET fetch / XHR, the
       CRM's uploads _gcSending, saves not sent yet _gcUnsent); a real tap / key in the last 2 min (or back on screen < 60 s);
       a sheet / dialog / drawer / modal is open (role=dialog, aria-modal, <dialog open>, any large fixed panel over the page:
       the bid-portal sheet, the estimate / invoice editors, Fix dialogs, forms …; the form hold __GC_FORM_OPEN__); a box
       with text in it that was typed in or differs from how it was drawn (search boxes aside); a file chosen; and the screen
       is not a main list / home (Desk: Dashboard, Jobs, Leads, … lists; Field: home or a job; the sign-in screen; a page
       still opening that nobody has touched).
     After 30 min of waiting: a small white "New version ready — tap to update" pill (never a popup, never forced). An old copy
     may keep running meanwhile: the stale gate (REGFIX) holds only its automatic background writes; a person's own Save
     still goes. updateImpl keeps it to one update per 10 minutes (never a loop). Console: _gcBootWatch.upd() → why it waits */
  var autoT = null, lastType = 0, autoN = 0, autoT0 = 0, pill = null;
  var CFG = U.cfg;
  var HOME_V = /^(dashboard|projects|leads|invoices|expenses|estimates|schedule|approvals|subs|payments|files|customers|vendors|todo|allphotos|documents|changeorders|insurance|bidportal|mastercrm|list)$/;
  var OK_ID = /^(gc-bw-|gc-upd-pill$|gc-boot-cover$|gc-bootsafe$|_gcFieldHomeOv$|_gcJobPick$|_gcJobDash$|_gcReloadAsk$|gc-auth-gate$|_gcHelpWelcome$)/;   /* patch OLDTESTS: the 👋 Welcome card holds no work (its boxes still count as unsaved) */
  var seen = function(e){ try { if (!e || !e.isConnected) return null; var r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 ? r : null; } catch (x) { return null; } };
  var mine = function(e){ for (var k = e, i = 0; k && k.nodeType === 1 && i < 30; k = k.parentNode, i++) if (k.id && OK_ID.test(k.id)) return true; return false; };
  var nameOf = function(e){ return s(e.id || e.getAttribute('aria-label') || e.className || e.tagName).slice(0, 40); };
  var sheet = function(){
    try {
      var q = D.querySelectorAll('[role="dialog"],[role="alertdialog"],[aria-modal="true"],dialog[open]');
      for (var i = 0; i < q.length && i < 50; i++) if (seen(q[i]) && !mine(q[i])) return 'dialog ' + nameOf(q[i]);
      var vw = W.innerWidth || 1, vh = W.innerHeight || 1, c = [];
      [D.body, H].forEach(function(p){ for (var k = p && p.firstElementChild; k; k = k.nextElementSibling) c.push(k); });
      var rq = D.querySelectorAll('#root [style*="position: fixed"],#root [style*="position:fixed"]');
      for (var j = 0; j < rq.length && j < 80; j++) c.push(rq[j]);
      for (var n = 0; n < c.length && n < 400; n++) {
        var e = c[n]; if (/^(SCRIPT|STYLE|LINK|META|HEAD|BODY|NOSCRIPT|TEMPLATE)$/.test(e.tagName) || e.id === 'root' || mine(e)) continue;
        var r = seen(e); if (!r) continue;
        var cs = W.getComputedStyle(e); if (cs.position !== 'fixed' || cs.visibility === 'hidden' || cs.pointerEvents === 'none' || +cs.opacity === 0) continue;
        var a = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
        if (a > 0.3 * vw * vh) return 'panel ' + nameOf(e);
      }
    } catch (x) {}
    return '';
  };
  var SEARCHY = /search|filter|find|lookup/i;
  var unsaved = function(){
    try {
      var q = D.querySelectorAll('input,textarea,select,[contenteditable=""],[contenteditable="true"]');
      for (var i = 0; i < q.length && i < 800; i++) {
        var e = q[i], t = s(e.type).toLowerCase(), tg = e.tagName, tch = !!(U.touched && U.touched.has(e));
        if (/^(hidden|button|submit|reset|image|search)$/.test(t) || !seen(e)) continue;
        if (SEARCHY.test(s(e.id) + ' ' + s(e.name) + ' ' + s(e.placeholder) + ' ' + s(e.getAttribute && e.getAttribute('aria-label')))) continue;
        var gate = e.closest && e.closest('#gc-auth-gate'), inForm = !!(e.form || (e.closest && e.closest('form')));
        if (t === 'file') { if (e.files && e.files.length) return 'a file chosen'; continue; }
        if (tg === 'SELECT' || t === 'checkbox' || t === 'radio') {
          if (!inForm || gate) continue;   /* list filters / toggles are not work; a form's own choices are */
          if (tg === 'SELECT') { for (var o = 0; o < e.options.length; o++) if (e.options[o].selected !== e.options[o].defaultSelected && (tch || e.options[o].defaultSelected)) return 'a choice in ' + nameOf(e); }
          else if (e.checked !== e.defaultChecked) return 'a box ticked in ' + nameOf(e);
          continue;
        }
        var v = e.isContentEditable && tg !== 'INPUT' && tg !== 'TEXTAREA' ? s(e.textContent) : s(e.value);
        if (!v.trim()) continue;
        if (tch || (!gate && !e.isContentEditable && v !== s(e.defaultValue))) return 'text in ' + nameOf(e);
      }
    } catch (x) {}
    return '';
  };
  var screenOk = function(){
    if (gateUp()) return '';
    var fs = firstScreen();
    if (!fs) return B.m.paint == null && !U.act ? '' : 'not a main screen';
    if (/^field (home|job)$/.test(fs)) return '';
    if (Date.now() - Math.max(U.act || 0, U.vis || 0) > 180000) return '';   /* patch QUIETCRM: any screen, 3 idle minutes (an open form / unsaved text was ruled out above) */
    var m = /^desk (.*)$/.exec(fs); return m && HOME_V.test(m[1]) ? '' : 'not a main screen (' + fs + ')';
  };
  /* patch FRESH6: put away (a phone 15 s, a computer 10 min; 1 – 6 AM Central: 2 min) is the best moment there is, and at night also a locked screen */
  var hidAt = D.visibilityState === 'hidden' ? Date.now() : 0;
  var night = function(){ try { var h = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }).format(new Date()) % 24; return h >= 1 && h < 6; } catch (e) { return false; } };
  var away = function(t){ return !!hidAt && t - hidAt >= (night() ? CFG.night : kind() === 'pc' ? CFG.awayPc : CFG.awayPhone); };
  CFG.night = CFG.night || 120000; CFG.awayPc = CFG.awayPc || 600000; CFG.awayPhone = CFG.awayPhone || 15000; CFG.young = CFG.young || 180000;
  try { D.addEventListener('visibilitychange', function(){ hidAt = D.visibilityState === 'hidden' ? Date.now() : 0; if (hidAt && autoT0 && !going) sched(Math.min(night() ? CFG.night : 1e9, kind() === 'pc' ? CFG.awayPc : CFG.awayPhone) + 300); else if (!hidAt && autoT0 && !going) sched(500); }); } catch (e) {}
  /* at most a day behind, and usable: it can wait for a quiet moment */
  var dayNo = function(v){ var m = /(\d{4}-\d\d-\d\d)/.exec(s(v)); return m ? Date.parse(m[1]) / 864e5 : 0; };
  var heldWork = function(){ try { var L = W._gcLocalSafe; return !!(L && L.pending && L.pending().some(function(e){ return e && e.why === 'held'; })); } catch (e) { return false; } };   /* patch HELDSEND: changes made on this copy wait for the update: then it does not wait for a quiet moment */
  var young = function(){ if (heldWork()) return false; var a = dayNo(W.__GC_BUILD_ID__ || B.build), b = dayNo(LIVE.v); return !!a && !!b && b - a <= 1 && (B.m.paint != null || ms() < 60000); };
  /* the new version's files come first (FASTOPEN keeps them): the reload then downloads nothing. 4 min at most, three tries */
  var askAt = 0, prepV = '', prepAt = 0, prepOk = false, prepN = 0;
  var ready = function(){
    try {
      var F = W._gcFastOpen && W._gcFastOpen.sw; if (!F || !F.refresh || !(NAV.serviceWorker && NAV.serviceWorker.controller)) return true;
      var t = Date.now(); if (prepV !== LIVE.v) { prepV = LIVE.v; prepAt = 0; prepN = 0; prepOk = false; }
      if (!prepOk && prepN < 3 && t - prepAt > 60000) { if (!hidAt && kind() !== 'pc' && ms() < 30000) return false; prepAt = t; prepN++; var v = prepV; F.refresh('update').then(function(ok){ if (ok && v === prepV) prepOk = true; }, function(){}); }
      return prepOk || (prepN >= 3 && t - prepAt > 60000);
    } catch (e) { return true; }
  };
  var whyBusy = function(){
    try {
      var t = Date.now(), aw = away(t);
      if (D.visibilityState === 'hidden' && !aw) return 'hidden';
      var fr = front(t);   /* patch AUTOUPD: just opened / back to the front: no wait for idle minutes */
      if (U.picker || (U.file && t - U.file < CFG.file)) return 'file picker';
      if (recording()) return 'recording';
      for (var k in U.fly) { if (t - U.fly[k] < 300000) return 'saving'; delete U.fly[k]; }
      if (W._gcSending && W._gcSending().length) return 'uploading';
      /* a save that failed is kept on this computer (IndexedDB) and sent again by the new copy; only one being retried right now, while
         signed in, waits — for 10 min at most (a write the stale gate held, a refused one, never: that would wait for good) */
      if (authed() && t - (autoT0 || t) < 600000 && W._gcUnsent && W._gcUnsent().some(function(x){ return x && !/held/i.test(s(x.why)) && !/^(401|403|413)$/.test(s(x.status)) && t - (+x.at || 0) < 60000; })) return 'not sent yet';
      if (!fr && !aw && U.act && t - U.act < Math.max(CFG.act, CFG.idle)) return 'in use';
      if (t - Math.max(lastType, lastKey) < 3000) return 'typing';
      if (!fr && !aw && t - U.vis < CFG.idle && (U.act || B.m.paint != null) && U.vis > T0 + 1000) return 'just back on screen';
      var a = D.activeElement;
      if (a && a !== D.body && ((/^(INPUT|TEXTAREA)$/.test(a.tagName) && s(a.value).trim()) || (a.isContentEditable && s(a.textContent).trim()))) return 'editing';
      var sh = sheet(); if (sh) return 'open: ' + sh;
      if (W.__GC_FORM_OPEN__ === true && !gateUp()) return 'a form is open';   /* (the sign-in screen's own focused box is no form) */
      var un = unsaved(); if (un) return 'unsaved: ' + un;
      if (fr) return '';
      if (young()) { if (!aw && !gateUp() && t - Math.max(T0, U.act || 0, U.vis || 0) < CFG.young) return 'waits for a quiet moment'; if (!ready()) return 'getting the new version'; }
      return aw && (night() || kind() === 'pc') ? '' : screenOk();
    } catch (e) { return 'error'; }
  };
  whyImpl = whyBusy;
  var saveEp = -1, saveUntil = 0;   /* a save on its way when the window opened: it is waited for (at most 20 s more) */
  var front = function(t){ t = t || Date.now(); return D.visibilityState !== 'hidden' && !young() && (t - Math.max(T0, U.vis || 0) < (CFG.front || 0) || t < saveUntil); };
  var flushedAt = 0;
  var flush = function(){
    var t = Date.now(); if (t - flushedAt < 5000) return; flushedAt = t; B.flush = ms();
    try { if (typeof W._gcFlushSyncNow === 'function') W._gcFlushSyncNow(); else if (typeof W._gcPushAll === 'function') W._gcPushAll(); } catch (e) {}
  };
  var gen = 0, going = false;
  var sched = function(wait){ var g = ++gen; autoT = NST.call(W, function(){ if (g === gen) tick(); }, wait); };
  var tick = function(){
    autoT = null; autoN++; if (going) { sched(CFG.tick); return; }
    if (!LIVE.v) { B.updWait = 'which version?'; if (Date.now() - askAt > 15000) { askAt = Date.now(); fetchLive(); } sched(1000); return; }   /* patch FRESH6: told by the page's own check before this one had its answer: never a reload on a guess */
    var t = Date.now(), fr = front(t), why = whyBusy(); B.updWait = why; if (why && young()) ready();   /* patch FRESH6: fetched meanwhile */
    if (!why) {
      B.autoUpd = ms(); if (fr) B.fg = ms(); dirty = true; autoToast(); going = true;
      /* looked at again just before the reload: a sheet or typing in that moment stops it */
      NST.call(W, function(){
        going = false;
        var w2 = whyBusy();
        if (w2) { B.updWait = w2; try { var tt = D.getElementById('gc-bw-updating'); if (tt) tt.remove(); } catch (e) {} sched(front() ? 500 : CFG.tick); return; }
        if (!update()) { autoT0 = 0; }
      }, fr ? 700 : 2000);
      return;
    }
    if (hidAt && away(t) && /^not sent/.test(why)) flush();   /* patch FRESH6: put away with something not sent: sent first */
    if (fr && /^(saving|uploading|not sent)/.test(why)) {   /* a save on its way: send it now, then reload once it landed */
      var ep = Math.max(T0, U.vis || 0); if (saveEp !== ep) { saveEp = ep; saveUntil = t + 20000; }
      flush();
    }
    line();
    sched(fr ? 500 : (t - autoT0 > 600000 ? Math.max(CFG.tick, 5000) : CFG.tick));
  };
  var autoUpdate = function(){
    if (going) return;
    if (!autoN && !autoT) { try { ['keydown', 'input', 'compositionupdate'].forEach(function(ty){ D.addEventListener(ty, function(){ lastType = Date.now(); }, true); }); } catch (e) {} }
    autoT0 = autoT0 || Date.now();
    if (autoT && !front()) return;   /* waiting already; back at the front it is looked at again right away */
    sched(300);
  };
  var autoToast = function(){
    try { var t = D.getElementById('gc-bw-updating'); if (t) return; t = D.createElement('div'); t.id = 'gc-bw-updating'; t.setAttribute('role', 'status'); t.setAttribute('data-gc-keep', '1');
      t.style.cssText = 'position:fixed;left:50%;bottom:calc(90px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483647;background:#1e293b;color:#fff;padding:8px 16px;border-radius:999px;font:700 14px -apple-system,Segoe UI,Arial,sans-serif;pointer-events:none;box-shadow:0 4px 14px rgba(0,0,0,.25)';
      t.textContent = 'Updating…'; (D.body || H).appendChild(t); NST.call(W, function(){ try { t.remove(); } catch (e) {} }, 4000); } catch (e) {}
  };
  autoImpl = autoUpdate;
  /* patch UPDSOON (owner 12/28: his copy was hours behind: "I told you not to change the nav tab and top bar" was already put back, his page did not
     have it yet). The quiet moment hardly comes on a computer in use all day, so two moments more:
       · a tap on a tab of the left menu, or on a company in the switch at the logo: the page he leaves is done with; he lands on the one he tapped
       · back at the window after a minute or more elsewhere
     only when nothing is open, typed, chosen, recording or on its way (openWork). While something is: one quiet line in the top bar,
     "New version ready · Update"; after a day it says how old this copy is. Never twice within 10 minutes, never twice for one version. */
  var LIVEM = [], RECS = [], TALK = 0;
  var recording = function(){
    try {
      LIVEM = LIVEM.filter(function(m){ return m.getTracks().some(function(k){ return k.readyState === 'live'; }); });
      RECS = RECS.filter(function(r){ return r.state !== 'inactive'; });
      return LIVEM.length > 0 || RECS.length > 0 || (!!TALK && Date.now() - TALK < 600000);
    } catch (e) { return false; }
  };
  try {
    var MD = NAV.mediaDevices, gum = MD && MD.getUserMedia;
    if (typeof gum === 'function') MD.getUserMedia = function(){ return gum.apply(MD, arguments).then(function(m){ if (m && m.getTracks) LIVEM.push(m); return m; }); };
    var RP = W.MediaRecorder && W.MediaRecorder.prototype, rs = RP && RP.start;
    if (typeof rs === 'function') RP.start = function(){ RECS.push(this); return rs.apply(this, arguments); };
    ['SpeechRecognition', 'webkitSpeechRecognition'].forEach(function(n){ var P = W[n] && W[n].prototype, f = P && P.start; if (typeof f !== 'function' || f.__upd) return;
      P.start = function(){ TALK = Date.now(); try { this.addEventListener('end', function(){ TALK = 0; }); } catch (e) {} return f.apply(this, arguments); }; P.start.__upd = 1; });
  } catch (e) {}
  CFG.gone = CFG.gone || 60000; CFG.day = CFG.day || 86400000; CFG.fileSoon = CFG.fileSoon || 60000;
  /* an "Undo" that is still offered for something just done: a reload would take it away (and send the thing at once) */
  var undoUp = function(){ var q = D.querySelectorAll('button,[role="button"],a'); for (var i = 0; i < q.length && i < 3000; i++) if (/^\W*undo\b/i.test(s(q[i].textContent).slice(0, 12)) && q[i].closest('[data-gc-toast],[role="status"],[role="alert"],[class*="toast" i],[id*="toast" i],[id*="undo" i],[class*="undo" i],[style*="position: fixed"],[style*="position:fixed"]') && seen(q[i])) return true; return false; };
  /* a change written on this computer that has not started on its way yet: it goes now, and is waited for (3 s at most: it is kept here and sent after the update too) */
  var owing = function(){ try { var d = W._gcSyncDebug && W._gcSyncDebug(); return !!(d && d.written && d.written.length); } catch (e) { return false; } };
  var sendNow = function(){ flush(); try { if (typeof W._gcPushAll === 'function') W._gcPushAll(); } catch (e) {} };
  /* what a reload would lose or cut off; '' = nothing */
  var openWork = function(){
    try {
      var t = Date.now();
      if (U.picker || (U.file && t - U.file < (kind() === 'pc' ? CFG.fileSoon : CFG.file))) return 'file picker';
      if (recording()) return 'recording';
      for (var k in U.fly) if (t - U.fly[k] < 300000) return 'saving';
      if (W._gcSending && W._gcSending().length) return 'uploading';
      if (authed() && W._gcUnsent && W._gcUnsent().some(function(x){ return x && !/held/i.test(s(x.why)) && !/^(401|403|413)$/.test(s(x.status)); })) return 'not sent yet';
      var L0 = W._gcLocalSafe; if (L0 && L0.pending && L0.pending().some(function(e){ return e && e.why !== 'held' && t - (+e.t || 0) < 600000; })) return 'not sent yet';   /* (kept on this device and sent after any reload: older ones do not hold it up) */
      if (t - Math.max(lastType, lastKey) < 1500) return 'typing';
      if (undoUp()) return 'undo';
      var a = D.activeElement; if (a && a !== D.body && !SEARCHY.test(s(a.id) + ' ' + s(a.placeholder) + ' ' + s(a.getAttribute && a.getAttribute('aria-label'))) && ((/^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(checkbox|radio|button|submit)$/.test(a.type) && s(a.value).trim()) || (a.isContentEditable && s(a.textContent).trim()))) return 'editing';
      var sh = sheet(); if (sh) return 'open: ' + sh;
      if (W.__GC_FORM_OPEN__ === true && !gateUp()) return 'a form is open';
      var un = unsaved(); return un ? 'unsaved: ' + un : '';
    } catch (e) { return 'error'; }
  };
  var WAITS = /^(saving|uploading|not sent|typing|undo)/;
  var behind = function(){ return !!LIVE.v && olderImpl(s(W.__GC_BUILD_ID__ || B.build), LIVE.v); };
  var recent = function(){ var h = +get(HEAL_K) || 0; return !!h && (Date.now() - h < 10 * 60e3 || get('gc_bw_heal_for') === LIVE.v); };
  var canSoon = function(){ return !!autoT0 && !updating && !going && !!authed() && NAV.onLine !== false && !recent() && behind(); };
  var went = 0; ['pointerdown', 'keydown', 'touchstart'].forEach(function(ty){ W.addEventListener(ty, function(e){ if (!e || e.isTrusted !== false) went = Date.now(); }, true); });
  /* tried for a few seconds only, and given up as soon as he does something else */
  var soon2 = function(how, at, arrived){
    var n = 0, sent = 0, step = function(){
      if (went > at + 400 || !canSoon()) { line(); return; }
      var w = arrived() ? openWork() : 'not there yet';
      if (w) { if ((w === 'not there yet' && n < 8) || (WAITS.test(w) && n < 24)) { if (n === 4 && WAITS.test(w)) flush(); n++; NST.call(W, step, 250); } else line(); return; }
      if (sent < 12 && owing()) { if (!sent++) sendNow(); NST.call(W, step, 250); return; }
      if (!ready()) return;   /* the new version is fetched first; the next tap takes it */
      autoToast(); B.autoUpd = ms(); B.soon = how; dirty = true; updateImpl(true);
    };
    NST.call(W, step, 350);
  };
  D.addEventListener('click', function(ev){
    try {
      if (ev.isTrusted === false || !canSoon()) return;
      var el = ev.target && ev.target.closest ? ev.target.closest('#root aside nav button,#root aside nav a,[data-co-f],[data-gc-co-brand]') : null; if (!el) return;
      if (openWork() && !WAITS.test(openWork())) { line(); return; }   /* something open on the page he leaves: not now */
      var v = s(get('grayco_view')), co = el.hasAttribute('data-co-f'), logo = el.hasAttribute('data-gc-co-brand');
      soon2('tap', Date.now(), function(){ if (logo && D.getElementById('gc-co-pop')) return false; return co || s(get('grayco_view')) !== v || (!logo && /inset/.test(W.getComputedStyle(el).boxShadow)); });
    } catch (e) {}
  }, true);
  var goneAt = D.visibilityState === 'hidden' ? Date.now() : 0;
  var leave = function(){ if (!goneAt && !(D.activeElement && D.activeElement.tagName === 'IFRAME' && D.visibilityState !== 'hidden')) goneAt = Date.now(); };   /* (a click into a frame of this page is not leaving) */
  var back = function(){ if (D.visibilityState === 'hidden') return; var g = goneAt, t = Date.now(); goneAt = 0; if (g && t - g >= CFG.gone) { var n = 0, look = function(){ if (canSoon()) soon2('back', t, function(){ return true; }); else if (n++ < 8 && went <= t + 400) NST.call(W, look, 700); }; NST.call(W, look, 400); } };   /* (the page asks for the version itself when he comes back) */
  W.addEventListener('blur', function(e){ if (!e || e.isTrusted !== false) leave(); }); W.addEventListener('focus', function(e){ if (!e || e.isTrusted !== false) back(); });
  D.addEventListener('visibilitychange', function(){ if (D.visibilityState === 'hidden') leave(); else back(); });
  /* the quiet line */
  var plain = function(w){ return w === 'file picker' ? 'a photo or file you are adding' : w === 'recording' ? 'a recording or a call' : /^open: /.test(w) ? 'a window on this page' : w === 'a form is open' ? 'a form' : 'something typed that is not saved'; };
  var say = function(t){ try { var o = D.getElementById('gc-upd-say'); if (o) o.remove(); if (!t) return; var l = D.getElementById('gc-upd-line'), r = l && l.getBoundingClientRect(); o = D.createElement('div'); o.id = 'gc-upd-say'; o.setAttribute('role', 'status'); o.setAttribute('data-gc-keep', '1');
    o.style.cssText = 'position:fixed;z-index:10002;max-width:300px;background:#fff;color:#1c1917;border:1px solid #E2DCCD;border-radius:10px;padding:9px 12px;font:600 13px/1.4 Inter,Arial,sans-serif;box-shadow:0 8px 24px rgba(28,25,23,.2);' + (r && r.top < 60 ? 'top:52px;left:' + Math.max(8, Math.min(r.left, W.innerWidth - 316)) + 'px' : 'left:16px;bottom:calc(130px + env(safe-area-inset-bottom,0px))');
    o.textContent = t; D.body.appendChild(o); NST.call(W, function(){ if (o.isConnected) o.remove(); }, 7000); } catch (e) {} };
  var asked = false;
  var byHand = function(){   /* what is on its way goes first; what is open is named; then the update */
    if (asked || updating) return; asked = true; sendNow(); var t0 = Date.now(), l = D.getElementById('gc-upd-line');
    var go = function(){
      var w = openWork(), wait = WAITS.test(w); if (!w && owing() && Date.now() - t0 < 3000) { wait = true; w = 'saving'; }
      if (wait && Date.now() - t0 < 20000) { if (l) l.textContent = 'Saving first…'; NST.call(W, go, 400); return; }
      asked = false;
      if (w) { line(); say(wait ? 'Your last change is still on its way. Try again in a minute.' : 'Still open: ' + plain(w) + '. Save or close it, then tap Update.'); return; }
      B.soon = 'line'; if (!updateImpl()) { line(); say('This copy was just updated. Try again in a few minutes.'); }
    };
    NST.call(W, go, 60);
  };
  var line = function(){
    try {
      var l = D.getElementById('gc-upd-line'), t = Date.now(), days = dayNo(LIVE.v) - dayNo(W.__GC_BUILD_ID__ || B.build), old = days >= 2 || (!!autoT0 && t - autoT0 > CFG.day);
      var host = D.getElementById('_masterSearch'), hr = host && seen(host), show = canSoon() && !gateUp() && (old || (!!hr && !!openWork()));
      if (!show) { if (l && !asked) { l.remove(); say(''); } return; }
      if (!l) { l = D.createElement('button'); l.type = 'button'; l.id = 'gc-upd-line'; l.setAttribute('data-gc-keep', '1'); l.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); byHand(); }); }
      var css = 'cursor:pointer;white-space:nowrap;font:600 13px/1.3 Inter,Arial,sans-serif;' + (hr ? 'flex:0 0 auto;margin:0 4px 0 8px;' : 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(88px + env(safe-area-inset-bottom,0px));z-index:9998;box-shadow:0 2px 10px rgba(0,0,0,.25);')
        + (old ? 'background:#fbbf24;color:#1c1917;border:0;border-radius:999px;padding:7px 12px' : 'background:transparent;color:#dbe6f2;border:0;padding:7px 4px');
      if (l.__css !== css) { l.style.cssText = css; l.__css = css; }
      if (!asked) { var tx = old ? (days >= 2 ? 'This copy is ' + days + ' days old' : 'This copy is more than a day old') : 'New version ready'; if (l.getAttribute('data-t') !== tx || !l.querySelector('u')) { l.setAttribute('data-t', tx); l.textContent = tx + ' · '; var u = D.createElement('u'); u.textContent = 'Update'; l.appendChild(u); } }
      if (hr) { var tb = D.getElementById('gc-topbar'), bf = tb && tb.parentNode === host ? tb : null; if (l.parentNode !== host || (bf && l.nextSibling !== bf)) host.insertBefore(l, bf); } else if (l.parentNode !== D.body) D.body.appendChild(l);
    } catch (e) {}
  };
  /* once a night, at this device's own minute (4:00 – 5:30 AM Central: after the night's release), asked by the page's own once-a-minute version check: → true when it is time to look */
  W._gcNightLook = function(){
    try {
      if (!night()) return false; var k = 'gc_night_look', o = {}; try { o = JSON.parse(get(k) || '{}') || {}; } catch (e) {}
      if (!(o.m >= 180 && o.m < 270)) o.m = 180 + Math.floor(Math.random() * 90);
      var f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: 'numeric', hour12: false, day: 'numeric' }).formatToParts(new Date()), g = {}; f.forEach(function(x){ g[x.type] = +x.value; });
      if (o.d === g.day || (g.hour % 24 - 1) * 60 + g.minute < o.m) { set(k, JSON.stringify(o)); return false; }
      o.d = g.day; set(k, JSON.stringify(o));
      checkImpl(false); try { if (typeof W._gcPullNow === 'function') W._gcPullNow(); } catch (e) {}   /* the changes since the last pull, so the morning has nothing to wait for */
      return true;
    } catch (e) { return false; }
  };
  checkImpl = function(resumed){
    return fetchLive().then(function(live){
      var mine = B.build = s(W.__GC_BUILD_ID__ || B.build).slice(0, 40);
      if (!older(mine, live)) return false;
      var src = fromCache();
      var healed = +get(HEAL_K) || 0, recent = healed && Date.now() - healed < 10 * 60e3;
      B.old = { mine: mine, live: live, src: src || (resumed ? 'resumed' : 'network'), t: ms() };
      if (recent) B.old.afterUpdate = Math.round((Date.now() - healed) / 1000) + ' s after Tap to update';
      problem('old');
      /* the banner: a cached / service-worker copy, an app back from the background, or the sign-in screen (the CRM's own
         update bar cannot show over it); a fresh page while signed in gets the CRM's own bar (same update) */
      var once = !!healed && get('gc_bw_heal_for') === live;   /* patch STALEAPP: this live build was tried once already — the bar, not another reload */
      if (once) { B.old.once = 1; if (!recent) banner(live); } else if (!recent) autoUpdate();   /* AUTOUPD: no bar, no button — the update runs by itself */
      return true;
    });
  };
