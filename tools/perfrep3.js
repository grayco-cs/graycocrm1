/* patch PERFREP3 (owner 12/7: "reporting back errors, any delays, lags, buttons not saving / not working — fix them every
   evening"): what people meet on screen rides this same report — no new cloud calls (the same 2-minute send and the
   pagehide send). Each report also carries the person's role (the CRM's own _gcRoleOf) and the device kind
   (phone / tablet / desktop).
   1. dead taps: a person's tap / click on a button, [role=button], an in-page link (# / none), [data-a] or [data-*-a]
      that in 2.5 s changes nothing on screen, opens no page / hash / dialog / window, makes no server call, moves no
      focus and scrolls nothing — counted by a short label: the control's own words (40 characters; digits → #, e-mail → @;
      a row / card → [row]; words holding a customer / lead / job / person name or an address → [name]), the screen
      (grayco_view) and a short CSS path. Never what was typed, never a field's value. Not watched: disabled controls,
      inputs / selects / text areas / labels, a tap that was part of a scroll, clicks made by code.
   2. slow taps: tap → first change on screen over 2 s, counted by the same label with the worst ms (when the tap made a
      server call — a database write within 1 s, or another call within 0.3 s (not the sync's gc_kv reads; the
      CRM's minute-by-minute function polls are not the tap) — the watch waits up to 10 s for that change). A dialog in between: not judged.
      One MutationObserver, connected only from a tap to its first change on screen (2.5 s at most; 10 s with a call).
   3. saves: every write to the database through this page (gc_kv rows, other tables): refused / failed → fail (status
      counted), no answer in 20 s → unc (an answer later → late), STUCKFIX's own held answer (x-gc-held) → held, by the
      kind of data (projects / leads / estimates / invoices / customers / schedule / kv:<key prefix> / table:<name>) —
      never what was sent. With each report: what SAVEKEEP (_gcUnsent), the save queue (_gcSyncQ) and STUCKFIX still
      hold for over 20 s, by kind (src sync / queue / held / guard — FIELDGUARD keeps a phone's background write on it).
   Read it: _gcPerfRep.report().taps / .saves / .waits.   Off (taps and saves only): localStorage gc_perfrep3_off = '1'. */
var P3 = (function(){
  var off = false; try { off = localStorage.getItem('gc_perfrep3_off') === '1'; } catch (e) {}
  var D = W.document, PN = W.performance;
  function now(){ try { return PN.now(); } catch (e) { return Date.now(); } }
  function iso(){ return new Date().toISOString(); }
  var DEAD = {}, SLOW = {}, SAVE = {}, OKN = {}, TN = { since: iso(), taps: 0, dead: 0, slow: 0 };
  function cap(m){ return Object.keys(m).length; }
  function tapRec(map, c, ms){
    var lb = labelOf(c), k = lb.t + ' | ' + c.v + ' | ' + lb.p, e = map[k];
    if (!e) { if (cap(map) >= 40) return; e = map[k] = { t: lb.t, v: c.v, p: lb.p, n: 0, first: iso() }; }
    e.n++; e.last = iso(); if (ms != null && ms > (e.worst || 0)) e.worst = ms; dirty = true;
  }

  /* ── who / which device ── */
  function role(){
    var r = '';
    try { var m = W._gcMeNow; if (m && typeof W._gcRoleOf === 'function') r = W._gcRoleOf(m); else if (m) r = m.role; } catch (e) {}
    if (!r) { try { var a = W.__GC_AUTH__; if (a && typeof a.isAdmin === 'function' && a.isAdmin()) r = 'Admin'; } catch (e) {} }
    return s(r).replace(/\S+@\S+/g, '@').slice(0, 40);
  }
  function devKind(){
    var tp = 0; try { tp = navigator.maxTouchPoints || 0; } catch (e) {}
    if (/iPad|Tablet/.test(UA) || (/Macintosh/.test(UA) && tp > 1) || (/Android/.test(UA) && !/Mobile/.test(UA))) return 'tablet';
    if (/iPhone|iPod|Android.+Mobile|Windows Phone|Mobile/.test(UA)) return 'phone';
    try { var sw = Math.min(W.screen.width || 0, W.screen.height || 0); if (sw && sw < 600 && (tp > 0 || 'ontouchstart' in W)) return 'phone'; } catch (e) {}
    return 'desktop';
  }

  /* ── the control's label: its own words (masked), never a name, an address or a row's text ── */
  var ATTR_A = /^data-(?:[a-z0-9]+-)*a$/;
  function mask(t, n){ return s(t).replace(/\s+/g, ' ').trim().replace(/\S+@\S+/g, '@').replace(/\d/g, '#').slice(0, n || 40); }
  var NM = null, NMat = 0;
  function names(){
    if (NM && Date.now() - NMat < 60000) return NM;
    NM = []; NMat = Date.now();
    var c = W._crm || {};
    ['users', 'customers', 'leads', 'projects', 'subs', 'vendors'].forEach(function(k){
      var l = c[k]; if (!Array.isArray(l)) return;
      for (var i = 0; i < l.length && NM.length < 40000; i++) {
        var r = l[i]; if (!r || typeof r !== 'object') continue;
        [r.name, r.client, r.customer, r.contact, r.address].forEach(function(v){ v = s(typeof v === 'string' ? v : '').toLowerCase().replace(/\s+/g, ' ').trim(); if (v.length >= 4) NM.push(v); });
      }
    });
    return NM;
  }
  function hasName(t){
    var lt = t.toLowerCase().replace(/\s+/g, ' '); if (lt.length < 4) return false;
    var L = names(); for (var i = 0; i < L.length; i++) if (lt.indexOf(L[i]) >= 0) return true;
    return false;
  }
  function attrA(el){ var at = el.attributes; if (!at) return ''; for (var j = 0; j < at.length && j < 40; j++) if (ATTR_A.test(at[j].name)) return at[j].name; return ''; }
  function cpath(el){
    var out = [];
    for (var i = 0; el && el.nodeType === 1 && i < 3 && el !== D.body; i++, el = el.parentElement) {
      var p = el.tagName.toLowerCase(), id = s(el.id);
      if (id && !/\d/.test(id) && id.length <= 24) p += '#' + id;
      else { var cl = s(el.getAttribute('class')).trim().split(/\s+/).filter(function(x){ return x && !/\d/.test(x) && x.length <= 24; })[0]; if (cl) p += '.' + cl; }
      var an = attrA(el); if (an) p += '[' + an + '=' + mask(el.getAttribute(an), 16) + ']';
      out.unshift(p);
    }
    return out.join('>').slice(0, 90);
  }
  function rawWords(el){
    try {
      var a = el.getAttribute('aria-label') || el.getAttribute('title') || '';
      if (a) return s(a).slice(0, 120);
      var tc = s(el.textContent);
      if (tc.length > 120 || el.getElementsByTagName('*').length > 6) return '[row]';
      return tc;
    } catch (e) { return ''; }
  }
  function labelOf(c){
    if (!c.lb) {
      var w = c.raw, t;
      if (w === '[row]') t = w;
      else if (hasName(w)) t = '[name]';
      else if (/\d{1,6}\s+[A-Za-z]{2,}\s+(st|street|ave|avenue|rd|road|dr|drive|ln|lane|ct|court|blvd|cv|cove|pl|place|way|pkwy|cir|hwy)\b/i.test(w)) t = '[name]';
      else t = mask(w, 40) || '(no words)';
      c.lb = { t: t, p: c.path };
    }
    return c.lb;
  }

  /* ── what counts as "the tap did something" ── */
  var P3MO = W.MutationObserver;   /* EVE1207 taps: the browser's own observer — the governor installed later delays (and pauses) its callbacks 1.5-3 s */
  var cur = null, mo = null, pd = null, lastScroll = -1e9, lastNav = -1e9, lastDlg = -1e9, lastHide = -1e9, lastFocus = -1e9;
  function control(t){
    for (var el = t, i = 0; el && el.nodeType === 1 && i < 8; el = el.parentElement, i++) {
      var tg = el.tagName;
      if (tg === 'BODY' || tg === 'HTML') return null;
      if (tg === 'INPUT' || tg === 'SELECT' || tg === 'TEXTAREA' || tg === 'LABEL' || tg === 'OPTION' || el.isContentEditable) return null;
      if (tg === 'BUTTON' || tg === 'A' || el.getAttribute('role') === 'button' || attrA(el)) return el;
    }
    return null;
  }
  function skip(el){
    try {
      if (el.disabled || el.getAttribute('aria-disabled') === 'true' || (el.closest && el.closest('fieldset[disabled]'))) return true;
      if (el.tagName === 'A') {
        var h = s(el.getAttribute('href')).trim();
        if (el.hasAttribute('download') || (el.getAttribute('target') && el.getAttribute('target') !== '_self')) return true;
        if (h && !/^(#|javascript:)/i.test(h)) return true;    /* goes to another page / app (tel:, mailto:, a file): not judged here */
      }
    } catch (e) {}
    return false;
  }
  function shown(el){
    if (!el || el.nodeType !== 1 || !el.isConnected) return false;
    if (el === D.body) return true;
    if (!D.body || !D.body.contains(el)) return false;
    if (typeof el.checkVisibility === 'function') { try { return el.checkVisibility(); } catch (e) {} }
    try { return el.getClientRects().length > 0; } catch (e) { return true; }
  }
  var VIS_ATTR = /^(class|style|hidden|open|src|disabled|checked|value|aria-(expanded|selected|pressed|hidden|checked))$/, NOSHOW = /^(SCRIPT|STYLE|LINK|META|TEMPLATE|HEAD|NOSCRIPT)$/;
  function visNode(n){ return n.nodeType === 3 ? /\S/.test(n.data) : n.nodeType === 1 && !NOSHOW.test(n.tagName); }
  function visMut(m){
    var t = m.target, el = t && (t.nodeType === 1 ? t : t.parentElement), i;
    if (!el || NOSHOW.test(el.tagName)) return false;
    if (m.type === 'attributes') return VIS_ATTR.test(m.attributeName || '') && m.oldValue !== el.getAttribute(m.attributeName)   /* data-* marks and */
      && (shown(el) || shown(el.parentElement));                                                                                  /* the same value again: not seen */
    if (!shown(el)) return false;
    if (m.type !== 'childList') return true;
    for (i = 0; i < m.addedNodes.length; i++) { var n = m.addedNodes[i]; if (n.nodeType === 3 ? /\S/.test(n.data) : (visNode(n) && shown(n))) return true; }
    for (i = 0; i < m.removedNodes.length; i++) if (visNode(m.removedNodes[i])) return true;
    return false;
  }
  function onMut(list){
    var c = cur; if (!c || c.done) { disarm(); return; }
    for (var i = 0; i < list.length; i++) if (visMut(list[i])) { c.change = now(); try { var m = list[i], el = m.target.nodeType === 1 ? m.target : m.target.parentElement; var an = m.addedNodes && m.addedNodes[0]; c.why = (c.why ? c.why + ', then ' : '') + m.type + (m.attributeName ? ' ' + m.attributeName : '') + ' ' + cpath(an && an.nodeType === 1 ? an : el); } catch (e) {} finish(c); return; }
  }
  function arm(){
    try { if (!mo) mo = new (P3MO || W.MutationObserver)(onMut);   /* EVE1207 taps */
          mo.observe(D.body || D.documentElement, { subtree: true, childList: true, attributes: true, characterData: true, attributeOldValue: true }); } catch (e) {}
  }
  function disarm(){ try { if (mo) { mo.takeRecords(); mo.disconnect(); } } catch (e) {} }
  function alive(c){
    return lastNav >= c.t0 ? 'nav' : lastDlg >= c.t0 ? 'dialog' : lastHide >= c.t0 ? 'hidden' : lastFocus >= c.t0 ? 'focus' : lastScroll >= c.t0 ? 'scroll'
      : c.code ? 'code' : s(W.location && W.location.href) !== c.href ? 'page' : view() !== c.v ? 'view' : '';
  }
  var LAST = [];   /* the last 12 verdicts, on this computer only (never sent): _gcPerfRep.taps() */
  function note(c, verdict){ try { LAST.push({ at: Math.round(c.t0), ms: Math.round((c.change || now()) - c.t0), verdict: verdict, why: c.why || '', p: c.path }); if (LAST.length > 12) LAST.shift(); } catch (e) {} }
  function finish(c){
    if (c.done) return; c.done = true; if (cur === c) { cur = null; disarm(); }
    TN.taps++;
    if (c.change) {
      var ms = Math.round(c.change - c.t0);
      if (ms > 2000 && lastDlg < c.t0) { TN.slow++; tapRec(SLOW, c, ms); note(c, 'slow'); } else note(c, 'ok');
      return;
    }
    var a = alive(c);
    if (a || c.net) { c.why = c.why || a || 'call'; note(c, 'ok'); return; }      /* a server call and no change in 10 s: not dead (the call is in net / saves) */
    TN.dead++; tapRec(DEAD, c, null); note(c, 'dead');
  }
  function check(c){
    if (c.done) return;
    if (alive(c)) { finish(c); return; }
    if (c.net && !c.ext) { c.ext = 1; ST.call(W, function(){ check(c); }, Math.max(0, 10000 - (now() - c.t0))); return; }
    finish(c);
  }
  function onClick(ev){
    var q = pd; pd = null;
    try {
      if (!ev.isTrusted) { if (cur) cur.code = 1; return; }      /* code clicking (a file picker, a download): the tap did something */
      var t = now(), el = control(ev.target);
      if (cur && !cur.done) {
        if (el && el === cur.el) return;                        /* the same control again: one tap */
        var p = cur; if (t - p.t0 < 1000) { p.done = true; cur = null; disarm(); } else finish(p);
      }
      if (!el || skip(el)) return;
      if (q && (q.moved || lastScroll >= q.t)) return;        /* part of a scroll */
      if (!q && t - lastScroll < 300) return;
      var c = cur = { el: el, t0: t, v: view(), href: s(W.location && W.location.href), raw: rawWords(el), path: cpath(el), change: 0 };
      arm();
      ST.call(W, function(){ check(c); }, 2500);
    } catch (e) {}
  }
  function onMove(ev){ if (pd && !pd.moved && (Math.abs(ev.clientX - pd.x) > 10 || Math.abs(ev.clientY - pd.y) > 10)) pd.moved = true; }
  if (!off) try {
    var CAP = { capture: true, passive: true };
    W.addEventListener('pointerdown', function(ev){ pd = { x: ev.clientX, y: ev.clientY, t: now(), moved: false }; }, CAP);
    W.addEventListener('pointermove', onMove, CAP);
    W.addEventListener('click', onClick, true);
    D.addEventListener('scroll', function(){ lastScroll = now(); }, CAP);
    W.addEventListener('hashchange', function(){ lastNav = now(); });
    W.addEventListener('popstate', function(){ lastNav = now(); });
    W.addEventListener('pagehide', function(){ lastHide = now(); });
    D.addEventListener('visibilitychange', function(){ if (D.hidden) lastHide = now(); });
    D.addEventListener('focusin', function(ev){ var x = ev.target; if (cur && x && (/^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName) || x.isContentEditable)) lastFocus = now(); }, true);   /* a field to type in opened */
    ['alert', 'confirm', 'prompt', 'open', 'print'].forEach(function(n){
      var f = W[n]; if (typeof f !== 'function') return;
      var g = function(){ lastDlg = now(); try { return f.apply(this, arguments); } finally { lastDlg = now(); } };
      try { Object.keys(f).forEach(function(p){ g[p] = f[p]; }); } catch (e) {}
      W[n] = g;
    });
  } catch (e) {}

  /* ── saves ── */
  var KIND = { projects: 'projects', projectDocs: 'projects', leads: 'leads', estimates: 'estimates', __est__gc_ests_v2: 'estimates',
    invs: 'invoices', invoices: 'invoices', gc_folded: 'invoices', customers: 'customers', schedule: 'schedule' };
  function kindOf(tb, key){
    if (tb && tb !== 'gc_kv') return 'table:' + s(tb).replace(/[^A-Za-z_]/g, '').slice(0, 30);
    var k = s(key).replace(/__(chunk\d+|manifest)$/, '');
    if (!k) return 'kv:?';
    if (KIND[k]) return KIND[k];
    var seg = k.split('_'), out = [];
    for (var i = 0; i < seg.length && out.length < 4; i++) { if (!/^[A-Za-z]{1,24}$/.test(seg[i])) break; out.push(seg[i]); }
    return 'kv:' + (out.join('_') || '?');
  }
  var PEND = [], svT = null;
  function sv(k, what, st){
    var e = SAVE[k];
    if (!e) { if (cap(SAVE) >= 30) return; e = SAVE[k] = { fail: 0, unc: 0, late: 0, held: 0, first: iso() }; }
    e[what]++; e.last = iso(); e.v = view();
    if (what === 'fail') { e.st = e.st || {}; var sk = s(st).slice(0, 24) || '?'; e.st[sk] = (e.st[sk] || 0) + 1; }
    if (what !== 'held') dirty = true;                          /* a held write (STUCKFIX at start-up) is routine until it is late */
  }
  function sweep(){
    svT = null; var t = now(), more = false;
    for (var i = 0; i < PEND.length; i++) { var p = PEND[i]; if (p.done || p.unc) continue; if (t - p.t >= 20000) { p.unc = 1; sv(p.k, 'unc'); } else more = true; }
    if (more) armSv();
  }
  function armSv(){ if (!svT) svT = ST.call(W, sweep, 20500); }
  function okd(r){
    OKN[r.k] = (OKN[r.k] || 0) + 1;
    for (var i = 0; i < PEND.length; i++) { var p = PEND[i]; if (p.done || (p !== r && (p.key !== r.key || p.t > r.t))) continue; p.done = 1; if (p.unc) sv(p.k, 'late'); }
  }
  function net(u, m, init, pr){
    var w = !(m === 'GET' || m === 'HEAD' || m === 'OPTIONS');
    var dt = cur && !cur.done ? now() - cur.t0 : 1e9;
    var db = /\/rest\/v1\//.test(u), kv = /\/rest\/v1\/gc_kv/.test(u);
    if ((dt < 1000 && w && db) || (dt < 300 && !(kv && !w))) { cur.net = 1; cur.why = 'call ' + m + ' ' + s(u).replace(/^https?:\/\/[^/]+/, '').replace(/\?.*$/, '').slice(0, 50); }   /* the tap's own call */
    if (off || m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return;
    var mt = /\/rest\/v1\/([A-Za-z0-9_]+)/.exec(u); if (!mt) return;
    var tb = mt[1], key = '';
    if (tb === 'gc_kv') {
      var q = /[?&]key=eq\.([^&#]{1,160})/.exec(u);
      if (q) { try { key = decodeURIComponent(q[1]); } catch (e) { key = q[1]; } key = key.replace(/^"|"$/g, ''); }
      else { var b = init && init.body; if (typeof b === 'string') { var mm = /^\s*\[?\s*\{\s*"key"\s*:\s*"([^"\\]{1,160})"/.exec(b.slice(0, 240)); if (mm) key = mm[1]; } }
      if (/^gc_perfrep_/.test(key)) return;                      /* this report itself */
    }
    var r = { k: kindOf(tb, key), key: tb + ':' + key, t: now(), done: 0, unc: 0 };
    if (PEND.length > 120) PEND = PEND.filter(function(p){ return !p.done; });
    PEND.push(r); if (PEND.length > 300) PEND.shift();
    armSv();
    pr.then(function(res){
      var held = false; try { held = !!(res && res.headers && res.headers.get && res.headers.get('x-gc-held')); } catch (e) {}
      if (held) { r.held = 1; sv(r.k, 'held'); return; }
      if (res && (res.ok || res.status === 304)) { okd(r); return; }
      r.done = 1; sv(r.k, 'fail', res ? res.status : 0);
    }, function(err){ r.done = 1; sv(r.k, 'fail', 'no answer'); });
  }
  function waits(){
    var out = {}, t = Date.now();
    function add(k, since, x){
      var age = t - since; if (!(age >= 20000)) return;
      var o = out[k] || (out[k] = { n: 0, ageS: 0 }); o.n++; o.ageS = Math.max(o.ageS, Math.round(age / 1000));
      if (x && x.refused) o.refused = +x.refused || 1; if (x && x.stopped) o.stopped = 1; if (x && x.tries) o.tries = Math.max(o.tries || 0, +x.tries || 0);
      if (x && x.src) o.src = x.src;
    }
    try { if (typeof W._gcUnsent === 'function') (W._gcUnsent() || []).forEach(function(x){ if (x && x.key) add(kindOf('gc_kv', x.key), +x.since || +x.at || t, { refused: x.refused, stopped: x.stopped, tries: x.tries, src: 'sync' }); }); } catch (e) {}
    try { if (W._gcSyncQ && typeof W._gcSyncQ.waiting === 'function') (W._gcSyncQ.waiting() || []).forEach(function(x){ if (x && x.key) add(kindOf('gc_kv', x.key), Date.parse(x.since) || t, { refused: x.refused, stopped: x.stopped, tries: x.tries, src: 'queue' }); }); } catch (e) {}
    try { var G = W.__gcFG && W.__gcFG.held; if (G) Object.keys(G).forEach(function(k){ var g = G[k]; if (g) add(kindOf('gc_kv', k), +g.at || t, { src: 'guard' }); }); } catch (e) {}   /* FIELDGUARD: kept on the phone (not the person's change) */
    try { var H = W._gcHeavy; if (H && typeof H.loaded === 'function' && !H.loaded()) { (H.state().held || []).forEach(function(x){ add(kindOf('gc_kv', x[2]), +x[0] || t, { src: 'held' }); }); } } catch (e) {}
    return out;
  }
  return {
    net: net, last: function(){ return LAST.slice(); },
    add: function(r){
      try { r.role = role(); r.kind = devKind(); } catch (e) {}
      if (off) return r;
      try { r.taps = { since: TN.since, taps: TN.taps, dead: TN.dead, slow: TN.slow, deadBy: DEAD, slowBy: SLOW };
        r.saves = SAVE; r.savesOk = OKN; r.waits = waits(); } catch (e) {}
      try {   /* EVE1207 slow: the speed watch's entries over 1 s since this report began (what froze: its kind and the first words of its code) */
        var t0s = Date.parse(TN.since) || 0, sl = W._gcSpeedLog && typeof W._gcSpeedLog.list === 'function' ? W._gcSpeedLog.list() : [];
        r.slowFn = sl.filter(function(x){ return x && x.ms >= 1000 && x.at >= t0s && x.kind !== 'long task'; }).slice(0, 8).map(function(x){ return { at: new Date(x.at).toISOString(), ms: x.ms, kind: s(x.kind).slice(0, 20), what: s(x.what).replace(/\S+@\S+/g, '@').slice(0, 120) }; });
      } catch (e) {}
      return r;
    }
  };
})();
var report2 = report; report = function(){ var r = report2(); try { P3.add(r); } catch (e) {} return r; };
