/* __GC_PATCH_FIELDWATCH__ — 📡 Field watch (owner 12/16: "Are we testing everyone's computers apps every employee while they use it so
   we see what breaks for them and fixes it"). One file for every app: the staff CRM (index.html carries a word-for-word copy, put there
   by tools/patch_FIELDWATCH.py — desktop, phone, the installed desk / phone app), the customer / sub portal (portal.html) and the bid site
   (subportal/index.html). It notices, silently, what breaks for the person in front of it:
     · a page error / an unhandled promise rejection                       (k error / rejection)
     · a call to our own functions or Supabase that failed: 4xx / 5xx / no answer (k save for a write, k api for a read; the expected
     "signed out" 401 and "already there" 409 are not failures)
     · a slow open: usable after more than 12 s (with the full-load time)  (k slow)
     · a tap on a button / link that did nothing for 2.5 s                 (k deadtap)
     · a blank screen: nothing usable 20 s after the page loaded           (k blank)
   PRIVACY (hard rule): no customer, sub or job data. Every text and address is scrubbed here AND again on the server (the same code: the
   function requires this file): e-mails, phone numbers, any run of 4+ digits, money amounts and names are taken out; query strings and
   hashes are dropped. A report holds ONLY: the scrubbed message, file:line:col (our own files; other sites = "external"), the
   screen / tab name, the ROLE (never a name), the app, phone / tablet / pc, the browser and OS family, the build, a count — and, for a
   signed-in member of staff, an opaque random id of this device (gc_fw_id: not the CRM's device id, never tied to a name); everyone else
   gets a random id for this one page load.
   SENDING: navigator.sendBeacon (fetch keepalive if there is none) to /.netlify/functions/fieldwatch — when the page is hidden / left,
   and at once on the first problem of a page load; after that at most once per 60 s, and only from an event (an error, a failed call,
   a tap, the page being hidden). No timer ever calls the cloud (the 0.5 s "is it usable yet" look and the 2.5 s dead-tap look are local
   and only queue). 20 items and 8 KB per send at most. Once per build per device a tiny "this build is live here" note rides along, so
   the server can tell when a newer build went out (that is how "fixed in rNNN" is found by itself).
   Never breaks the page: every hook is wrapped in try / catch; no alert / confirm / prompt; fetch answers are passed through untouched.
   Off on this device: localStorage gc_fw_off = '1'. Console: _gcFieldWatch.state()   Server: netlify/functions/fieldwatch.js
   Docs: docs/FIELDWATCH.md */
(function(root){
'use strict';

/* ═════════ the core: the scrubber and the field rules (the browser AND the server use these) ═════════ */
var CORE = (function(){
  function s(v){ return v == null ? '' : String(v); }
  /* words that may stay capitalized (error words, products, places in the app) — any other Capitalized word is taken for a name */
  var KEEP = {};
  ('Cannot Can Could Failed Fail Uncaught Unexpected Invalid Unable Not No None The A An This That These It Its Is Are Was Be Has Have Had Of In On At To For From By With Without Or And If Else Then When While Did Does Do ' +
   'Network Load Loading Loaded Script Scripts Error Errors Request Requests Response Responses Maximum Minimum Object Array Function String Number Boolean Symbol Promise Timeout Timed Time ' +
   'Access Denied Permission Permissions Unauthorized Forbidden Internal Server Service Unavailable Bad Gateway Too Many Missing Unknown Something Please Try Again Sign Signed Save Saved Saving ' +
   'Upload Uploaded Download File Files Page Pages Blank Slow Tap Dead Read Write Quota Exceeded Exceed Storage Null Undefined True False NaN Infinity Document Window Element Node Event Events ' +
   'Fetch Abort Aborted Type Reference Syntax Range Security Operation Data Clone Message Chunk Import Module Dynamic Resize Observer Loop Completed Undelivered Notifications Notification Non ' +
   'Safari Chrome Firefox Edge Samsung Android Windows Mac Linux Desk Field Portal Bids Bid CRM GrayCo Supabase Netlify React Minified Visit Rendered Render Hooks Hook Database Row Rows Column ' +
   'Table Key Keys Value Values Duplicate Violates Constraint Payload Large Body Status Code JSON Parse Position Token Unterminated Expected Property Properties Method Call Calls Stack Size Out ' +
   'Memory Unhandled Rejection Deadline Connection Reset Refused Closed Lost Offline Online Home Jobs Job Pay Papers Photos Docs Messages Settings Admin Leads Lead Estimate Estimates Invoice ' +
   'Invoices Schedule Projects Project Customers Customer Subs Sub Approvals Dashboard Reports Report Login Logout Update Updated Version New Open Close Back Next Done Add Edit Delete Remove ' +
   'Send Sent Submit Cancel OK Yes Ok Script Mobile Desktop Tablet Phone Unsupported Supported Already Exists Empty Request Illegal Invocation Violation Policy Content Frame Origin Cross Blocked ' +
   'Worker Service Cache Quota HTML URL URI API UTF Max Min Get Post Put Patch Head Options Bearer Content-Type Accept Authorization Firebase Google Drive Maps Apple Microsoft WebKit Gecko ' +
   'Mozilla Version Unknown Retry January February March April May June July August September October November December Monday Tuesday Wednesday Thursday Friday Saturday Sunday Today Yesterday Tomorrow').split(/\s+/).forEach(function(w){ if (w) KEEP[w] = 1; });

  /* the text scrubber: secrets, e-mails, money, phones, 4+ digit runs, names; at most n characters (160) */
  function scrub(t, n){
    var x = s(t)
      .replace(/[\u0000-\u001f\u007f]+/g, ' ')
      .replace(/eyJ[\w-]{6,}\.[\w-]{6,}\.[\w-]*/g, '[removed]')                                   /* a JWT (a sign-in token, a key) */
      .replace(/\bbearer\s+\S+/gi, 'bearer [removed]')
      .replace(/\b(token|apikey|api_key|access_token|refresh_token|password|passwd|pwd|pw|secret|code|sig|signature|key)\s*[:=]\s*\S+/gi, '$1=[removed]')
      .replace(/\b((?:https?|wss?):\/\/[^\s'"<>]+)/gi, function(u){ return url(u); })            /* a web address: host + scrubbed path, no query */
      .replace(/[^\s@"'<>(),;:]+@[^\s@"'<>(),;:]+\.[a-z]{2,}/gi, '[email]')                      /* an e-mail address */
      .replace(/[A-Za-z0-9+/_-]{32,}={0,2}/g, '[removed]')                                       /* a long key-shaped string */
      .replace(/(?:[$€£]\s?-?\d[\d,]*(?:\.\d+)?|-?\d[\d,]*\.\d\d(?!\d)|\b\d[\d,]*(?:\.\d+)?\s?(?:dollars|usd|bucks)\b)/gi, '[amount]')   /* money */
      .replace(/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '[phone]')              /* a phone number */
      .replace(/\+?\d[\d ().-]{6,}\d/g, function(m){ return m.replace(/\D/g, '').length >= 7 ? '[phone]' : m; })
      .replace(/\d{4,}/g, '[n]');                                                                /* any run of 4 or more digits */
    x = names(x);
    return x.replace(/\s+/g, ' ').trim().slice(0, n || 160);
  }
  /* names: a Capitalized word that is not on the KEEP list (O'Brien, Mary-Ann, José …) — never a code word (camelCase, TypeError,
     ALLCAPS stay) — becomes [name]; the very first word of the text stays when the next one is not a name too */
  function names(x){
    var re = /(^|[^A-Za-zÀ-ɏ\-\[\]_.\/#])([A-ZÀ-Þ][a-zß-ɏ]+(?:['’\-][A-Za-zÀ-ɏ]+)*)(?=$|[^A-Za-zÀ-ɏ_\]])/g;
    var out = x.replace(re, function(all, pre, w, at){
      var bare = w.replace(/['’]s$/, '');
      if (KEEP[bare] || KEEP[w]) return all;
      if (at === 0 && pre === '') {   /* first word: keep it unless the next word is a name-looking word too */
        var rest = x.slice(w.length), nx = /^\s+([A-ZÀ-Þ][a-zß-ɏ]+)/.exec(rest);
        if (!nx || KEEP[nx[1]]) return all;
      }
      return pre + '[name]';
    });
    return out.replace(/\[name\](?:\s+\[name\])+/g, '[name]');
  }
  /* one path segment kept as is only when it is a plain lowercase word (functions, rest, v1, gc_kv, portal-access) */
  function seg(p){ p = s(p); try { p = decodeURIComponent(p); } catch (e) {} return /^\.?[a-z][a-z0-9_.-]{0,40}$/.test(p) && !/\d{4,}/.test(p) && !/@/.test(p) ? p : ':x'; }
  function path(p){ return s(p).replace(/[?#].*$/, '').split('/').map(function(x, i){ return i === 0 && x === '' ? '' : x === '' ? '' : seg(x); }).join('/').replace(/(\/:x)+/g, '/:x').slice(0, 80) || '/'; }
  function url(u){
    var m = /^((?:https?|wss?):\/\/)([^\/?#\s]+)([^?#\s]*)/i.exec(s(u));
    if (!m) return '[link]';
    var host = m[2].toLowerCase().replace(/^[^@]*@/, '');
    if (!/^[a-z0-9.-]{1,80}(:\d{1,5})?$/.test(host)) host = '[host]';
    return host + path(m[3] || '/');
  }
  /* the file of a stack frame / an error: ours → its file name; anyone else's → "external" */
  var OURS = /(^|\.)grayco-cs\.com$|^graycocrm1\.netlify\.app$|--graycocrm1\.netlify\.app$|^app\.local$|^localhost$|^127\.0\.0\.1$/i;
  function fileOf(u, host){
    u = s(u); if (!u) return '';
    var m = /^(?:https?:)?\/\/([^\/?#]+)([^?#]*)/i.exec(u);
    if (m) { var h = m[1].toLowerCase().replace(/:\d+$/, ''); if (!(OURS.test(h) || (host && h === s(host).toLowerCase()))) return 'external'; u = m[2]; }
    else if (/^[a-z-]+:/i.test(u)) return 'external';   /* chrome-extension:, blob:, … */
    var f = u.replace(/[?#].*$/, '').split('/').pop() || 'index.html';
    return /^[A-Za-z0-9_.-]{1,60}$/.test(f) && !/\d{6,}/.test(f) ? f : 'external';
  }
  function fileOk(f){ f = s(f); return f === 'external' || (/^[A-Za-z0-9_.-]{1,60}$/.test(f) && !/\d{6,}/.test(f)) ? f : ''; }
  var KINDS = ['error', 'rejection', 'api', 'save', 'slow', 'deadtap', 'blank', 'boot'];
  var APPS = ['crm', 'desk-app', 'portal-customer', 'portal-sub', 'bids'];
  var DEVS = ['phone', 'tablet', 'pc'];
  var BRS = ['chrome', 'safari', 'edge', 'firefox', 'samsung', 'other'];
  var OSS = ['ios', 'android', 'windows', 'mac', 'linux', 'chromeos', 'other'];
  function pick(v, list, d){ v = s(v).toLowerCase(); return list.indexOf(v) > -1 ? v : d; }
  function role(v){ v = s(v).toLowerCase().replace(/[^a-z -]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30); return v || 'unknown'; }
  function screen(v){ v = s(v).toLowerCase().replace(/[^a-z0-9 _:-]/g, ' ').replace(/\d{2,}/g, '').replace(/\s+/g, ' ').trim().slice(0, 40); return /^[a-z]/.test(v) ? v : (v ? 'other' : ''); }
  function build(v){ v = s(v).replace(/[^\w.-]/g, '').slice(0, 40); return v; }
  function family(ua){
    ua = s(ua);
    var os = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && /Mobile\//.test(ua)) ? 'ios' : /Android/.test(ua) ? 'android' : /CrOS/.test(ua) ? 'chromeos' : /Windows/.test(ua) ? 'windows' : /Macintosh|Mac OS X/.test(ua) ? 'mac' : /Linux/.test(ua) ? 'linux' : 'other';
    var br = /SamsungBrowser/.test(ua) ? 'samsung' : /Edg(e|A|iOS)?\//.test(ua) ? 'edge' : /FxiOS|Firefox\//.test(ua) ? 'firefox' : /CriOS|Chrome\//.test(ua) ? 'chrome' : /Safari\//.test(ua) ? 'safari' : 'other';
    var dt = /iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua)) ? 'tablet' : /iPhone|iPod|Mobile|Android/.test(ua) ? 'phone' : 'pc';
    return { dt: dt, br: br, os: os };
  }
  /* "r265" from "33.558-2026-12-16-r265"; any other build as it is (short) */
  function rel(b){ b = s(b); var m = /-(r\d+[a-z0-9]*)$/i.exec(b); return m ? m[1] : b.slice(0, 24); }
  return { scrub: scrub, names: names, url: url, path: path, fileOf: fileOf, fileOk: fileOk, KINDS: KINDS, APPS: APPS, DEVS: DEVS, BRS: BRS, OSS: OSS, pick: pick, role: role, screen: screen, build: build, family: family, rel: rel, KEEP: KEEP };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = CORE;

/* ═════════ the browser part ═════════ */
var W = root;
if (!W || !W.document || W.__GC_FIELDWATCH__) return;
try {
  W.__GC_FIELDWATCH__ = true;
  var D = W.document, NAV = W.navigator || {}, LOC = W.location || {};
  var LS = null; try { LS = W.localStorage; } catch (e) {}
  var get = function(k){ try { return LS ? LS.getItem(k) : null; } catch (e) { return null; } };
  var set = function(k, v){ try { if (LS) LS.setItem(k, v); } catch (e) {} };
  if (get('gc_fw_off') === '1') return;
  var s = function(v){ return v == null ? '' : String(v); };
  var NST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;   /* local looks only — never a cloud call */
  var NF = W.fetch;
  var FN = '/.netlify/functions/fieldwatch', MAX_ITEMS = 20, MAX_BYTES = 8000, GAP = 60000, SLOW_MS = 12000, BLANK_MS = 20000;
  var PF = W.performance, pnow = function(){ try { return Math.round(PF.now()); } catch (e) { return 0; } };
  var host = s(LOC.hostname).toLowerCase(), pth = s(LOC.pathname);
  var KIND0 = /(^|\.)portal\.grayco-cs\.com$/.test(host) || /\/portal\.html$/i.test(pth) ? 'portal' : /(^|\.)bids\.grayco-cs\.com$/.test(host) || /\/subportal(\/|$)/i.test(pth) ? 'bids' : 'crm';
  var CTX = { app: '', role: '', view: '' };   /* what the page tells us (_gcFieldWatch.set) */
  var Q = {}, QN = 0, sentN = 0, lastSend = 0, hiddenSeen = !!D.hidden, usableAt = 0, loadAt = 0, blankDone = false, slowDone = false, log = [], LIS = [];   /* LIS: patch CRMWATCH — listeners fed every problem (the CRM's 🩺 App problems) */
  var PAGE = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  var FAM = CORE.family(NAV.userAgent);

  var standalone = function(){ try { return NAV.standalone === true || !!(W.matchMedia && W.matchMedia('(display-mode: standalone)').matches); } catch (e) { return false; } };
  var staffSignedIn = function(){ try { return KIND0 === 'crm' && !!(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return false; } };
  function app(){
    if (CTX.app && CORE.APPS.indexOf(CTX.app) > -1) return CTX.app;
    if (KIND0 === 'portal') { try { if (W.GCPartner && W.__gcFwSub) return 'portal-sub'; } catch (e) {} return 'portal-customer'; }
    if (KIND0 === 'bids') return 'bids';
    return standalone() ? 'desk-app' : 'crm';
  }
  function role(){
    if (CTX.role) return CORE.role(CTX.role);
    if (KIND0 === 'crm') {
      if (!staffSignedIn()) return 'signed-out';
      try { var me = W._gcMeNow; var r = me && typeof W._gcRoleOf === 'function' ? W._gcRoleOf(me) : me && me.role; if (r) return CORE.role(r); } catch (e) {}
      try { if (W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return 'admin'; } catch (e) {}
      return 'staff';
    }
    if (KIND0 === 'bids') { try { if (W.__gcBidOwner === true) return 'owner'; } catch (e) {} return 'visitor'; }
    return app() === 'portal-sub' ? 'sub' : 'customer';
  }
  function view(){
    var v = '';
    try {
      if (CTX.view) v = CTX.view;
      else if (KIND0 === 'crm') {
        var H = D.documentElement;
        if (D.getElementById('gc-auth-email')) v = 'sign-in';
        else if (H.classList.contains('_fieldmode')) v = D.getElementById('_gcJobDash') ? 'field job' : 'field home';
        else v = 'desk ' + s(get('grayco_view') || 'dashboard');
      } else {
        var hm = /^#([a-z][a-z-]{1,20})(?:[=\/&]|$)/i.exec(s(LOC.hash)); v = hm ? hm[1] : 'home';
      }
    } catch (e) {}
    return CORE.screen(v) || 'other';
  }
  function build(){
    try { if (W.__GC_BUILD_ID__) return CORE.build(W.__GC_BUILD_ID__); } catch (e) {}
    try { var sc = D.querySelector('script[type=module][src*="/assets/index-"]'); if (sc) return CORE.build(s(sc.getAttribute('src')).replace(/^.*\/assets\//, '').replace(/\.js$/, '')); } catch (e) {}
    try { var m = D.querySelector('meta[name="gc-build"]'); if (m) return CORE.build(m.getAttribute('content')); } catch (e) {}
    return '';
  }
  function devId(){
    if (!staffSignedIn()) return '';
    var d = get('gc_fw_id');
    if (!d || !/^f[a-z0-9]{8,16}$/.test(d)) { d = 'f' + Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 8); set('gc_fw_id', d); }
    return d;
  }

  /* ── the queue: one entry per signature, counted ── */
  function add(it, fromTimer){
    try {
      if (!it || CORE.KINDS.indexOf(it.k) < 0) return;
      it.m = CORE.scrub(it.m, 160); it.f = CORE.fileOk(it.f) || ''; it.s = view();
      for (var li = 0; li < LIS.length; li++) { try { LIS[li]({ k: it.k, m: it.m, s: it.s }, !!fromTimer); } catch (e) {} }   /* patch CRMWATCH: the same hooks feed 🩺 App problems (no second handler) */
      var key = [it.k, it.m, it.f, it.l || 0].join('|');
      var q = Q[key];
      if (q) { q.n++; if (it.ms && it.ms > (q.ms || 0)) q.ms = it.ms; }
      else { if (QN >= 60) return; it.n = 1; it.key = key; Q[key] = it; QN++; }
      if (log.length < 50) log.push({ k: it.k, m: it.m, at: pnow() });
      if (!fromTimer) trigger('event');
    } catch (e) {}
  }
  /* sends only from an event: the first problem of this page load at once, then at most once per 60 s; hidden / left → always */
  function trigger(why){
    try {
      var now = Date.now();
      if (why === 'hide') return send(true);
      if (!QN) return;
      if (sentN === 0 || now - lastSend >= GAP) send(false);
    } catch (e) {}
  }
  function hello(){ var k = 'gc_fw_hello', v = app() + '|' + build(); if (!build() || get(k) === v) return false; return v; }
  function send(final){
    try {
      var hv = hello();
      if (!QN && !hv) return false;
      var keys = Object.keys(Q), items = [];
      var sentKeys = keys.slice(0, MAX_ITEMS);
      sentKeys.forEach(function(k){ var q = Q[k]; var o = { k: q.k, m: q.m, s: q.s, n: q.n }; if (q.f) { o.f = q.f; o.l = q.l || 0; o.c = q.c || 0; } if (q.ms) o.ms = q.ms; if (q.fl) o.fl = q.fl; items.push(o); });
      var body = { v: 1, app: app(), role: role(), dt: FAM.dt, br: FAM.br, os: FAM.os, b: build(), items: items };
      var d = devId(); if (d) body.d = d; else body.p = PAGE;
      if (hv) body.hello = 1;
      var txt = JSON.stringify(body);
      while (txt.length > MAX_BYTES && items.length) { items.pop(); sentKeys.pop(); txt = JSON.stringify(body); }
      var ok = false;
      try { if (NAV.sendBeacon) ok = NAV.sendBeacon(FN, new Blob([txt], { type: 'text/plain' })); } catch (e) { ok = false; }
      if (!ok && typeof NF === 'function') { try { NF.call(W, FN, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: txt, keepalive: true, credentials: 'same-origin' }).catch(function(){}); ok = true; } catch (e) {} }
      if (!ok) return false;
      sentKeys.forEach(function(k){ if (Q[k]) { delete Q[k]; QN--; } });
      if (hv) set('gc_fw_hello', hv);
      sentN++; lastSend = Date.now();
      return true;
    } catch (e) { return false; }
  }

  /* ── 1. page errors and unhandled rejections ── */
  /* the CRM's published page runs most of index.html from /gcb/ files; each such script names the index.html line it starts on
     ("…/index.html?gcbL=<line>", tools/build_split.mjs): the line reported is the line in index.html */
  function lineAt(u, l){ var m = /[?&]gcbL=(\d{1,7}|x[0-9a-f]{8})(?![\da-f])/.exec(s(u)), a = m ? (m[1].charAt(0) === 'x' ? +((root && root.__gcbL) || {})[m[1]] || 0 : +m[1]) : 0; return a && l > 0 ? a + l - 1 : l; }   /* patch FRESH6: x<hash> → the page's list of lines */
  function frameOf(st){ var m = /((?:https?:)?\/\/[^\s()]+|\/[^\s():]+\.(?:js|html|mjs)[^\s():]*):(\d+):(\d+)/.exec(s(st)); return m ? { f: CORE.fileOf(m[1], host), l: lineAt(m[1], +m[2]), c: +m[3] } : null; }
  try { W.addEventListener('error', function(ev){
    try {
      var t = ev && ev.target;
      if (t && t !== W && t.tagName) {   /* a file that did not load (a script / a stylesheet; not pictures) */
        if (!/^(SCRIPT|LINK)$/.test(t.tagName)) return;
        var u = s(t.src || t.href); add({ k: 'error', m: 'file did not load: ' + CORE.url(/^https?:/i.test(u) ? u : 'https://' + host + u), f: CORE.fileOf(u, host), l: 0, c: 0 }); return;
      }
      var msg = s(ev && ev.message) || 'error', f = CORE.fileOf(ev && ev.filename, host), l = lineAt(ev && ev.filename, +(ev && ev.lineno) || 0), c = +(ev && ev.colno) || 0;
      if (!f && ev && ev.error) { var fr = frameOf(ev.error.stack); if (fr) { f = fr.f; l = fr.l; c = fr.c; } }
      if (/^Script error\.?$/i.test(msg) && !f) f = 'external';
      add({ k: 'error', m: msg, f: f, l: l, c: c });
    } catch (e) {}
  }, true); } catch (e) {}
  try { W.addEventListener('unhandledrejection', function(ev){
    try {
      var r = ev && ev.reason; if (r && r.name === 'AbortError') return;
      var msg = s(r && (r.message || (r.name ? r.name : '')) || r).slice(0, 300) || 'rejection', fr = frameOf(r && r.stack);
      add({ k: 'rejection', m: msg, f: fr ? fr.f : '', l: fr ? fr.l : 0, c: fr ? fr.c : 0 });
    } catch (e) {}
  }); } catch (e) {}

  /* ── 2. failed calls to our functions and Supabase (the answer is passed through untouched) ── */
  var SKIP = /\/\.netlify\/functions\/(fieldwatch|bootwatch|portalwatch|problem-report|crm-errlog)\b/;   /* patch CRMWATCH: + crm-errlog (its own reports never loop back) */
  function callName(u, m, body){
    var x = s(u), hostPart = '', p = x;
    var mm = /^https?:\/\/([^\/?#]+)([^?#]*)/i.exec(x); if (mm) { hostPart = mm[1].toLowerCase(); p = mm[2]; }
    p = p.replace(/[?#].*$/, '');
    var name;
    if (/supabase\.co$/.test(hostPart)) {
      name = 'supabase ' + CORE.path(p);
      var kq = /[?&]key=(?:eq\.)?([a-z]+_[a-z]+)/i.exec(x);
      if (!kq && typeof body === 'string') kq = /^\[?\{\s*"key"\s*:\s*"([a-z]+_[a-z]+)/i.exec(body.slice(0, 200));   /* an upsert names its row in the body */
      if (kq && /\/gc_kv$/.test(p)) name += ' (' + kq[1].toLowerCase() + ')';
    } else {
      name = CORE.path(p);
      try { if (typeof body === 'string' && body.length < 4000 && body.charAt(0) === '{') { var j = JSON.parse(body); var a = s(j && (j.action || j.op)); if (/^[a-z][a-z0-9_-]{0,30}$/i.test(a)) name += ' ' + a.toLowerCase(); } } catch (e) {}
    }
    return m + ' ' + name;
  }
  if (typeof NF === 'function') {
    var wrapped = function(input, init){
      var pr = NF.apply(this, arguments);
      try {
        var u = typeof input === 'string' ? input : s(input && input.url);
        var abs = /^https?:/i.test(u) ? u : (u.charAt(0) === '/' ? s(LOC.origin) + u : '');
        var watch = abs && !SKIP.test(abs) && (/^https?:\/\/[^\/]*supabase\.co\//i.test(abs) || (abs.indexOf(s(LOC.origin) + '/.netlify/functions/') === 0));
        if (watch) {
          var m = s((init && init.method) || (input && input.method) || 'GET').toUpperCase(), body = init && init.body;
          var kind = /^(POST|PUT|PATCH|DELETE)$/.test(m) ? 'save' : 'api';
          if (/\/auth\/v1\/token/.test(abs) || /\/rest\/v1\/rpc\//.test(abs) && m === 'POST') kind = 'api';
          pr.then(function(r){
            try { if (r && !r.ok && r.status !== 304 && r.status !== 401 && r.status !== 409 && r.status !== 0) add({ k: kind, m: callName(abs, m, body) + ' → ' + r.status }); } catch (e) {}
          }, function(err){
            try { if (err && err.name === 'AbortError') return; if (NAV.onLine === false) return; add({ k: kind, m: callName(abs, m, body) + ' → no answer' }); } catch (e) {}
          });
        }
      } catch (e) {}
      return pr;
    };
    try { wrapped.__gcFieldWatch = true; W.fetch = wrapped; } catch (e) {}
  }

  /* ── 3 + 5. slow open / blank screen: a local look every 0.5 s until the page is usable (60 s at most) ── */
  function visibleEl(e){ try { if (!e) return false; var r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; var c = W.getComputedStyle(e); return c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity !== 0; } catch (x) { return false; } }
  function usable(){
    try {
      if (CTX.ready) return true;
      var sign = D.querySelector('#gc-auth-email, input[type=password], input[type=email]'); if (sign && visibleEl(sign)) return true;
      if (KIND0 === 'crm') {
        if (D.getElementById('_gcJobPick') || D.getElementById('_gcJobDash') || D.getElementById('_gcFieldHomeOv')) return true;
        var r = D.getElementById('root'), c = r && r.firstElementChild;
        if (c) for (var k = c.firstElementChild; k; k = k.nextElementSibling) if (k.tagName === 'ASIDE') return true;
        return false;
      }
      var box = D.getElementById('root') || D.getElementById('main') || D.querySelector('main');
      if (!box) return false;
      var txt = s(box.innerText || box.textContent).replace(/\s+/g, ' ').trim();
      if (txt.length < 20) return false;
      var ctl = box.querySelectorAll('button, a[href], input, select, textarea, [role=button]');
      for (var i = 0; i < ctl.length && i < 40; i++) if (visibleEl(ctl[i])) return true;
      return false;
    } catch (e) { return false; }
  }
  function fullLoad(){ try { var n = PF.getEntriesByType && PF.getEntriesByType('navigation')[0]; if (n && n.loadEventEnd > 0) return Math.round(n.loadEventEnd); } catch (e) {} return loadAt || 0; }
  function look(){
    try {
      if (usableAt || D.hidden) { if (D.hidden) hiddenSeen = true; }
      if (!usableAt && usable()) {
        usableAt = pnow();
        if (!hiddenSeen && usableAt > SLOW_MS && !slowDone) { slowDone = true; add({ k: 'slow', m: 'slow open: usable after ' + Math.round(usableAt / 1000) + ' s', ms: usableAt, fl: fullLoad() }, true); }
        return;
      }
      if (!usableAt && loadAt && !blankDone && !hiddenSeen && pnow() - loadAt >= BLANK_MS) { blankDone = true; add({ k: 'blank', m: 'blank screen: nothing usable 20 s after the page loaded', ms: pnow() }, true); }
      if (!usableAt && pnow() < 60000) NST.call(W, look, 500);
    } catch (e) {}
  }
  try { W.addEventListener('load', function(){ try { loadAt = pnow(); } catch (e) {} }); } catch (e) {}
  try { NST.call(W, look, 500); } catch (e) {}

  /* ── 4. a tap that did nothing for 2.5 s (local look only) ── */
  function label(el){
    var t = s(el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('data-a') || el.textContent).replace(/\s+/g, ' ').trim().slice(0, 40).replace(/\d/g, '#');
    return CORE.scrub(t, 40) || el.tagName.toLowerCase();
  }
  /* the CRM: PERFREP3 already judges every tap (it knows the CRM's own busy screen); its dead verdicts are taken from there */
  var P3SEEN = null, p3Pending = false;
  function p3Dead(){ try { var R = W._gcPerfRep && W._gcPerfRep.report ? W._gcPerfRep.report() : null; return R && R.taps && R.taps.deadBy ? R.taps.deadBy : null; } catch (e) { return null; } }
  function p3Check(){
    p3Pending = false;
    try {
      var by = p3Dead(); if (!by) return;
      Object.keys(by).forEach(function(k){ var e = by[k] || {}, was = P3SEEN && P3SEEN[k] || 0; if ((+e.n || 0) > was) add({ k: 'deadtap', m: 'tap did nothing: ' + CORE.scrub(s(e.t).replace(/\d/g, '#'), 40) }, true); P3SEEN[k] = +e.n || 0; });
    } catch (e) {}
  }
  try { D.addEventListener('click', function(ev){
    try {
      if (!ev || ev.isTrusted === false) return;
      if (KIND0 === 'crm' && W._gcPerfRep && W._gcPerfRep.report) {
        if (!P3SEEN) { P3SEEN = {}; var b0 = p3Dead() || {}; Object.keys(b0).forEach(function(k){ P3SEEN[k] = +(b0[k] || {}).n || 0; }); }
        if (!p3Pending) { p3Pending = true; NST.call(W, p3Check, 11000); }   /* PERFREP3 waits up to 10 s for a call's answer */
        return;
      }
      var el = ev.target && ev.target.closest ? ev.target.closest('button, [role=button], a, [data-a]') : null;
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
      if (el.tagName === 'A') { var hr = s(el.getAttribute('href')); if (hr && hr !== '#' && hr.indexOf('javascript:') !== 0) return; if (el.target === '_blank' || el.hasAttribute('download')) return; }
      if ((el.form && el.type === 'submit') || (el.closest && el.closest('label, summary'))) return;   /* a form's submit button: the form answers */
      var changed = false, mo = null, h0 = s(LOC.href), f0 = D.activeElement, y0 = W.scrollY;
      var calls0 = callsN;
      try { mo = new MutationObserver(function(){ changed = true; try { mo.disconnect(); } catch (e) {} }); mo.observe(D.documentElement, { childList: true, subtree: true, attributes: true, characterData: true }); } catch (e) {}
      var lab = label(el);
      NST.call(W, function(){
        try {
          if (mo) mo.disconnect();
          if (changed || D.hidden || s(LOC.href) !== h0 || (D.activeElement !== f0 && D.activeElement !== el) || W.scrollY !== y0 || callsN !== calls0) return;
          add({ k: 'deadtap', m: 'tap did nothing: ' + lab }, true);
        } catch (e) {}
      }, 2500);
    } catch (e) {}
  }, true); } catch (e) {}
  var callsN = 0;
  try { if (W.fetch && W.fetch.__gcFieldWatch) { var inner = W.fetch; var counting = function(){ callsN++; return inner.apply(this, arguments); }; counting.__gcFieldWatch = true; W.fetch = counting; } } catch (e) {}

  /* ── sending: the page hidden / left ── */
  try { D.addEventListener('visibilitychange', function(){ try { if (D.hidden) { hiddenSeen = true; trigger('hide'); } } catch (e) {} }); } catch (e) {}
  try { W.addEventListener('pagehide', function(){ trigger('hide'); }); } catch (e) {}
  /* the black screen after coming back (owner 12/22, his iPhone): the phone dropped the app from memory while it was away (the next open finds
     the mark a normal close takes off), or the app is awake and nothing is drawn for 5 s. Only written down — nothing is reloaded here. */
  try {
    var AK = 'gc_fw_away', LSO = W.localStorage, aw = JSON.parse(LSO.getItem(AK) || 'null'); LSO.removeItem(AK);
    if (aw && aw.at && Date.now() - aw.at < 432e5) { var am = Math.round((Date.now() - aw.at) / 60000); add({ k: 'blank', m: 'the phone dropped the app while it was in the background, the page opened from the start again (away ' + (am < 2 ? 'under 2' : am < 15 ? 'under 15' : 'over 15') + ' min)', ms: pnow() }, true); }
    D.addEventListener('visibilitychange', function(){ try {
      if (D.hidden) { LSO.setItem(AK, JSON.stringify({ at: Date.now() })); return; }
      LSO.removeItem(AK); var drew = false; try { W.requestAnimationFrame(function(){ drew = true; }); } catch (e) { drew = true; }
      NST.call(W, function(){ if (!drew && !D.hidden) add({ k: 'blank', m: 'came back to the app and nothing was drawn for 5 s', ms: 5000 }, true); }, 5000);
    } catch (e) {} });
    W.addEventListener('pagehide', function(){ try { LSO.removeItem(AK); } catch (e) {} });
  } catch (e) {}
  /* a tap is an event too: a queued problem (a slow open, a dead tap) goes out with it once 60 s have passed */
  try { D.addEventListener('pointerdown', function(){ try { if (QN && (sentN === 0 || Date.now() - lastSend >= GAP)) send(false); } catch (e) {} }, true); } catch (e) {}

  W._gcFieldWatch = {
    set: function(o){ try { if (o && typeof o === 'object') { if (o.app) CTX.app = s(o.app); if (o.role) CTX.role = s(o.role); if (o.view != null) CTX.view = s(o.view); if (o.ready) CTX.ready = true; } } catch (e) {} },
    state: function(){ return { app: app(), role: role(), view: view(), build: build(), queued: QN, sent: sentN, usableAt: usableAt, log: log.slice() }; },
    on: function(fn){ try { if (typeof fn === 'function' && LIS.length < 5) LIS.push(fn); } catch (e) {} },   /* patch CRMWATCH: fn({ k, m, s }, fromTimer) for every problem */
    add: function(it){ add(it); },   /* patch DATALOAD: a page's own finding (counts only, scrubbed like every other) */
    queue: function(){ return Object.keys(Q).map(function(k){ var q = Q[k]; return { k: q.k, m: q.m, n: q.n }; }); },
    core: CORE
  };
} catch (e) { try { console.warn('[GC] FIELDWATCH not installed:', e && e.message || e); } catch (x) {} }
})(typeof window !== 'undefined' ? window : null);
