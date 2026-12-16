/* __GC_PATCH_PORTALWATCH__ — patch PORTALWATCH (owner 12/15: "Watch all subs entering it the next month and if anything fails for them
   notify crm and fix right away it's public it has to work"). Loaded by the bid site (bids.grayco-cs.com, subportal/index.html) and the
   portal (portal.grayco-cs.com, portal.html) before their app.
   It watches, and sends a small report to /.netlify/functions/portalwatch ONLY when something failed for the person in front of it:
     · a page error / an unhandled promise rejection (js)
     · the page that never drew: the app area still blank 15 s after the page loaded, or a page file (the app script) that did not load (boot)
     · a call to our functions (/.netlify/functions/…) that answered 400+ or never answered (call) — the expected "signed out" (401) and
       "already there" (409) answers are not failures
     · a sign-in / sign-up / password reset that failed (signin; a wrong e-mail / password is kept apart: signin-denied)
     · a plan file (a signed storage link / the file-url / plans-zip calls) that did not open (plan-file)
     · a tap on a Google Drive / Docs link: the server checks once (at most every 6 h per file) whether anyone with the link may open it —
       a link that answers "Request access" is a failure (drive)
   What is sent: the kind, where (a function + its action name, a storage bucket, a page path — never a query string), the status, a short
   error text with anything shaped like an e-mail / token / key / phone / amount removed (the server scrubs again), the build, a job id when
   the failed call named one, a random device id. Never a password, a token, a file, or anything typed. Who it was is known ONLY from the
   person's own sign-in token, sent as the request's Authorization header and checked by the server; the body never says who.
   Each failure at most once per page load, 10 reports per page load at most. No timers polling the cloud: one 15 s look at the page (local).
   Ends by itself after 2027-01-15 (the server may move the date: PORTALWATCH_UNTIL; its answer is remembered here).
   Every hook is wrapped: a problem here never changes what the page does. Off on this device: localStorage gc_pw_off = '1'.
   Console: _gcPortalWatch.state() */
(function(W){
'use strict';
try {
  if (!W || W.__GC_PORTALWATCH__) return; W.__GC_PORTALWATCH__ = true;
  var D = W.document, NAV = W.navigator || {}, LOC = W.location || {};
  var LS = null; try { LS = W.localStorage; } catch (e) {}
  var get = function(k){ try { return LS ? LS.getItem(k) : null; } catch (e) { return null; } };
  var set = function(k, v){ try { if (LS) LS.setItem(k, v); } catch (e) {} };
  if (get('gc_pw_off') === '1') return;
  var UNTIL = '2027-01-15';
  var saved = get('gc_pw_until'); if (saved && /^\d{4}-\d\d-\d\d$/.test(saved)) UNTIL = saved;
  function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  if (today() > UNTIL) return;

  var FN = '/.netlify/functions/portalwatch', MAX = 10, BOOT_MS = 15000;
  var APP = /portal\.grayco-cs\.com$/i.test(String(LOC.hostname || '')) || /\/portal\.html$/i.test(String(LOC.pathname || '')) ? 'portal' : 'bids';
  var NF = W.fetch, NST = W.setTimeout;
  var sent = {}, nSent = 0, stopped = false, T0 = Date.now(), driveSeen = {}, log = [];

  function s(v){ return v == null ? '' : String(v); }
  function clip(v, n){ v = s(v).replace(/\s+/g, ' ').trim(); return v.length > n ? v.slice(0, n) : v; }
  function scrub(t){
    return clip(s(t).replace(/eyJ[\w-]{6,}\.[\w-]{6,}\.[\w-]*/g, '[removed]').replace(/\bbearer\s+\S+/gi, 'bearer [removed]')
      .replace(/(https?:\/\/[^\s?#'"]+)[?#][^\s'"]*/g, '$1').replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}/gi, '@')
      .replace(/\$\s?\d[\d,]*(?:\.\d+)?/g, '$[n]').replace(/\+?\d[\d ().-]{6,}\d/g, '[n]').replace(/[A-Za-z0-9+/_-]{32,}={0,2}/g, '[removed]'), 160);
  }
  function devId(){
    var d = get('gc_pw_dev');
    if (!d || !/^[A-Za-z0-9_-]{6,40}$/.test(d)) { d = 'pw' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); set('gc_pw_dev', d); }
    return d;
  }
  function build(){
    try { var sc = D.querySelector('script[type=module][src*="/assets/index-"]'); if (sc) return s(sc.getAttribute('src')).replace(/^.*\/assets\//, '').replace(/\.js$/, ''); } catch (e) {}
    try { var m = D.querySelector('meta[name="gc-build"]'); if (m) return s(m.getAttribute('content')); } catch (e) {}
    return '';
  }
  /* the person's own sign-in token — only as the request header (the server checks it); never in the body */
  function token(){
    try { var a = JSON.parse(get('gc_auth_v1') || 'null'); if (a && a.access_token) return s(a.access_token); } catch (e) {}
    return '';
  }
  function post(body, cb){
    var txt = JSON.stringify(body), tok = token();
    try {
      if (tok && typeof NF === 'function') {
        NF.call(W, FN, { method: 'POST', headers: { 'Content-Type': 'text/plain', Authorization: 'Bearer ' + tok }, body: txt, keepalive: true, credentials: 'same-origin' })
          .then(function(r){ return r.json().catch(function(){ return null; }); }, function(){ return null; }).then(function(j){ answer(j); if (cb) cb(j); });
        return;
      }
      if (!cb && NAV.sendBeacon && NAV.sendBeacon(FN, new Blob([txt], { type: 'text/plain' }))) return;
      if (typeof NF === 'function') NF.call(W, FN, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: txt, keepalive: true, credentials: 'same-origin' })
        .then(function(r){ return r.json().catch(function(){ return null; }); }, function(){ return null; }).then(function(j){ answer(j); if (cb) cb(j); });
    } catch (e) {}
  }
  function answer(j){
    try {
      if (!j) return;
      if (j.until && /^\d{4}-\d\d-\d\d$/.test(j.until)) { set('gc_pw_until', j.until); UNTIL = j.until; }
      if (j.off) stopped = true;
    } catch (e) {}
  }
  function report(kind, where, status, msg, job){
    try {
      if (stopped || nSent >= MAX || today() > UNTIL) return false;
      where = clip(s(where).replace(/[?#].*$/, ''), 80) || 'page';
      var key = kind + '|' + where + '|' + (status || 0);
      if (sent[key]) return false; sent[key] = 1; nSent++;
      var body = { v: 1, app: APP, dev: devId(), kind: kind, where: where, status: +status || 0, msg: scrub(msg), build: build(),
        path: clip(s(LOC.pathname || '/'), 60), t: Date.now() - T0, on: NAV.onLine !== false };
      if (job && /^[A-Za-z0-9_-]{4,64}$/.test(job)) body.job = job;
      log.push({ kind: kind, where: where, status: body.status });
      post(body);
      return true;
    } catch (e) { return false; }
  }

  /* ── which calls we watch ── */
  function fnName(u){ var m = /\/\.netlify\/functions\/([a-z0-9-]+)/i.exec(u); return m ? m[1].toLowerCase() : ''; }
  function bodyBits(init){
    var out = {};
    try {
      var b = init && init.body; if (typeof b !== 'string' || b.length > 200000 || b.charAt(0) !== '{') return out;
      var j = JSON.parse(b);
      if (j && typeof j.action === 'string' && /^[\w:-]{1,40}$/.test(j.action)) out.action = j.action;
      else if (j && typeof j.op === 'string' && /^[\w:-]{1,40}$/.test(j.op)) out.action = j.op;
      var id = j && (j.jobId || j.job); if (typeof id === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(id)) out.job = id;
    } catch (e) {}
    return out;
  }
  function classify(input, init){
    var u = typeof input === 'string' ? input : (input && input.url) || s(input);
    if (!u) return null;
    var full; try { full = new URL(u, LOC.href); } catch (e) { return null; }
    var path = full.pathname;
    var f = fnName(path);
    if (f) {
      if (f === 'portalwatch' || f === 'bootwatch') return null;
      var bb = bodyBits(init);
      if (bb.action === 'client-error' || bb.action === 'client-errors') return null;
      var signAct = /^(register|reset-password|password-reset|signup[\w-]*|invite-info)$/.test(bb.action || '') || f === 'password-reset';
      var plan = /^(file-url|plans-zip|plan-url)$/.test(bb.action || '');
      return { kind: signAct ? 'signin' : plan ? 'plan-file' : 'call', where: f + (bb.action ? ':' + bb.action : ''), job: bb.job, read: true, sign: signAct };
    }
    if (/\/auth\/v1\//.test(path) && /supabase\.co$/i.test(full.hostname)) {
      var a = path.replace(/^.*\/auth\/v1\//, '').split('/')[0] || 'auth', g = full.searchParams.get('grant_type');
      if (a === 'user' || (a === 'token' && g === 'refresh_token') || a === 'logout') return null;   /* a session check / renewal: not a sign-in the person made */
      return { kind: 'signin', where: 'auth:' + a + (g ? '-' + g.replace(/[^a-z_]/g, '') : ''), read: true, sign: true };
    }
    if (/\/storage\/v1\/object\//.test(path)) {
      var parts = path.replace(/^.*\/storage\/v1\/object\/(sign|public|authenticated)?\/?/, '').split('/');
      var bucket = (parts[0] || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40), seg = parts[1] || '';
      return { kind: 'plan-file', where: 'storage:' + (bucket || 'file'), job: /^[A-Za-z0-9_-]{4,64}$/.test(seg) ? seg : '' };
    }
    return null;
  }
  var DENIED = /invalid (login )?credentials|invalid (e-?mail|password)|wrong password|do(es)? not match|email not confirmed|user not found|invalid_grant/i;
  function expected(info, status, msg){
    if (status === 401 && !info.sign) return true;      /* signed out — the page asks them to sign in */
    if (status === 409) return true;                     /* "already there" */
    if (status === 403 && /^Your bid can.t go through until GrayCo has a valid /.test(msg || '')) return true;   /* the papers hold (shown to them on purpose) */
    if (status === 403 && /^Check your e-mail/.test(msg || '')) return true;   /* a sign-up waiting for its e-mail to be confirmed (told to them) */
    return false;
  }
  function failed(info, status, msg){
    try {
      if (expected(info, status, msg)) return;
      var kind = info.kind;
      if (kind === 'signin' && status >= 400 && status < 500 && status !== 429 && (DENIED.test(msg || '') || /^auth:/.test(info.where))) kind = 'signin-denied';   /* a wrong e-mail / password: kept apart, never a notice */
      report(kind, info.where, status, msg || ('HTTP ' + status), info.job);
    } catch (e) {}
  }
  function readMsg(r, cb){
    try {
      r.clone().text().then(function(t){
        var m = ''; try { var j = JSON.parse(t); m = s(j && (j.error_description || j.msg || j.message || j.error)); } catch (e) { m = ''; }
        cb(m);
      }, function(){ cb(''); });
    } catch (e) { cb(''); }
  }
  /* patch BIDRETRY (owner 12/16): a dropped request is reported only if the same call did not answer on its quiet retry within 6 s,
     and never while the page is hidden / being left (the phone cancels requests then) */
  var NETP = {}, LEAVING = false;
  try { W.addEventListener('pagehide', function(){ LEAVING = true; }); } catch (e) {}
  function answered(info){ try { var k = info && info.where; if (k && NETP[k]) { W.clearTimeout(NETP[k]); delete NETP[k]; } } catch (e) {} }
  function netFail(info, err){
    try {
      if (NAV.onLine === false || LEAVING || D.hidden) return;   /* no signal / the page is hidden or being left — not the portal's failure */
      var k = info.where; if (NETP[k]) return;
      NETP[k] = NST.call(W, function(){ delete NETP[k]; if (!LEAVING && !D.hidden) netFail2(info, err); }, 6000);
    } catch (e) {}
  }
  /* patch BIDPATH LOADRETRY: a read call that answered 502 / 503 / 504 is asked again by the app (auth.js) — reported only when that same
     call has not answered within 8 s (the retry failed too), never while the page is hidden / being left */
  function busyFail(info, status){
    try {
      if (LEAVING || D.hidden) return;
      var k = info.where; if (NETP[k]) return;
      NETP[k] = NST.call(W, function(){ delete NETP[k]; if (!LEAVING && !D.hidden) report(info.kind, info.where, status, 'busy (' + status + ') — the retry did not answer either', info.job); }, 8000);
    } catch (e) {}
  }
  function netFail2(info, err){
    try {
      var name = s(err && err.name);
      report(info.kind === 'signin-denied' ? 'signin' : info.kind, info.where, 0, name === 'AbortError' ? 'no answer (timed out)' : 'no answer: ' + s(err && err.message), info.job);
    } catch (e) {}
  }

  /* ── fetch: the answer goes to the page exactly as before; we only look at it ── */
  if (typeof NF === 'function') {
    var wrapped = function(input, init){
      var p = NF.apply(W, arguments);   /* as window.fetch: never "Illegal invocation" whatever it was called on */
      try {
        var info = classify(input, init);
        if (info && p && typeof p.then === 'function') {
          p.then(function(r){
            try {
              if (r) answered(info);   /* patch BIDRETRY */
              if (!r || r.status < 400) return;
              if (info.read && (r.status === 502 || r.status === 503 || r.status === 504) && info.kind === 'call') { busyFail(info, r.status); return; }   /* patch BIDPATH LOADRETRY */
              if (info.read || info.kind === 'plan-file') readMsg(r, function(m){ failed(info, r.status, m); });
              else failed(info, r.status, '');
            } catch (e) {}
          }, function(err){ netFail(info, err); });
        }
      } catch (e) {}
      return p;
    };
    try { W.fetch = wrapped; } catch (e) {}
  }
  /* ── XMLHttpRequest (a plan viewer may load files this way) ── */
  try {
    var XP = W.XMLHttpRequest && W.XMLHttpRequest.prototype;
    if (XP && XP.open && XP.send) {
      var XO = XP.open, XS = XP.send;
      XP.open = function(m, u){ try { this.__gcPw = classify(s(u), null); } catch (e) {} return XO.apply(this, arguments); };
      XP.send = function(body){
        try {
          var x = this, info = x.__gcPw;
          if (info) {
            if (typeof body === 'string') { var bb = bodyBits({ body: body }); if (bb.action && info.where.indexOf(':') < 0) info.where += ':' + bb.action; if (bb.job && !info.job) info.job = bb.job; }
            x.addEventListener('loadend', function(){
              try {
                if (x.status >= 400) { var m = ''; try { if (!x.responseType || x.responseType === 'text') { var j = JSON.parse(x.responseText); m = s(j && (j.error_description || j.msg || j.message || j.error)); } } catch (e) {} failed(info, x.status, m); }
                else if (x.status === 0 && x.readyState === 4) netFail(info, { name: 'NetworkError', message: 'request failed' });
              } catch (e) {}
            });
          }
        } catch (e) {}
        return XS.apply(this, arguments);
      };
    }
  } catch (e) {}

  /* ── page errors ── */
  W.addEventListener('error', function(ev){
    try {
      var t = ev && ev.target;
      if (t && t !== W && t.tagName) {   /* a page file that did not load */
        var src = s(t.src || t.href);
        if (t.tagName === 'SCRIPT' && /\/assets\/index-|portal-app\.js|\/subportal\//.test(src)) { var p = ''; try { p = new URL(src, LOC.href).pathname; } catch (e) { p = src; } var heal = false; try { heal = /\/assets\/index-/.test(src) && /\bbids\./.test(LOC.hostname) && !(Date.now() - (+sessionStorage.getItem('gcBidBoot') || 0) < 600000); } catch (e) {} /* patch BIDBOOT: the first miss reloads itself (subportal/index.html); only a second miss is reported */ if (!heal) report('boot', 'asset:' + p, 0, 'the app script did not load'); }
        return;
      }
      var f = s(ev && ev.filename);
      if (/^(chrome|moz|safari)(-web)?-extension:/i.test(f)) return;   /* a browser add-on, not our page */
      var w = 'page'; try { if (f) w = 'js:' + new URL(f, LOC.href).pathname.replace(/^.*\//, '').slice(0, 60); } catch (e) {}
      report('js', w, 0, s(ev && ev.message) || 'Script error');
    } catch (e) {}
  }, true);
  W.addEventListener('unhandledrejection', function(ev){
    try {
      var r = ev && ev.reason, m = r && (r.message || r.name) ? s(r.name ? r.name + ': ' : '') + s(r.message) : s(r);
      if (/^AbortError/.test(m)) return;
      report('js', 'promise', 0, m || 'unhandled rejection');
    } catch (e) {}
  });

  /* ── the page that never drew (one local look, 15 s after load) ── */
  function bootCheck(){
    try {
      if (D.hidden) { D.addEventListener('visibilitychange', function once(){ if (!D.hidden) { D.removeEventListener('visibilitychange', once); NST.call(W, bootCheck, 4000); } }); return; }
      var root = APP === 'bids' ? D.getElementById('root') : null;
      if (APP === 'bids' && root) {
        var txt = s(root.textContent).replace(/\s+/g, '');
        if (!root.children.length || (!txt && !root.querySelector('img,svg,canvas,input,button'))) report('boot', 'page:blank', 0, 'the app area is still empty 15 s after the page loaded');
      }
    } catch (e) {}
  }
  if (D.readyState === 'complete') NST.call(W, bootCheck, BOOT_MS);
  else W.addEventListener('load', function(){ try { NST.call(W, bootCheck, BOOT_MS); } catch (e) {} });

  /* ── a tap on a Google Drive / Docs link: does it open for anyone with the link? ── */
  function driveOf(href){
    try {
      var u = new URL(href, LOC.href); if (!/^(drive|docs)\.google\.com$/i.test(u.hostname)) return null;
      var m = /\/(file|document|spreadsheets|presentation)\/d\/([A-Za-z0-9_-]{10,100})/.exec(u.pathname) || /\/drive\/(?:u\/\d+\/)?(folders)\/([A-Za-z0-9_-]{10,100})/.exec(u.pathname);
      if (m) return { type: m[1] === 'folders' ? 'folder' : m[1], id: m[2] };
      var q = u.searchParams.get('id'); return q && /^[A-Za-z0-9_-]{10,100}$/.test(q) ? { type: 'file', id: q } : null;
    } catch (e) { return null; }
  }
  D.addEventListener('click', function(ev){
    try {
      var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null; if (!a) return;
      var d = driveOf(a.getAttribute('href')); if (!d || driveSeen[d.id] || stopped || nSent >= MAX) return;
      driveSeen[d.id] = 1; nSent++;
      log.push({ kind: 'drive-check', where: d.type });
      post({ v: 1, app: APP, dev: devId(), op: 'drive', type: d.type, id: d.id, build: build(), path: clip(s(LOC.pathname || '/'), 60) });
    } catch (e) {}
  }, true);

  W._gcPortalWatch = { state: function(){ return { app: APP, until: UNTIL, sent: nSent, stopped: stopped, log: log.slice() }; }, report: report, _classify: classify };
} catch (e) {}
})(typeof window !== 'undefined' ? window : null);
