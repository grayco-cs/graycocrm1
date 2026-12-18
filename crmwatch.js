/* __GC_PATCH_CRMWATCH__ — 🩺 App problems, the page side (owner 12/18: "Make sure [the testing PM's] app is being tested and shows us the
   issues and fixes them automatically when he has issues … he is the most active on the app"). For every SIGNED-IN member of staff in the
   CRM, the PM role first — by role, never a name (the server decides the role from gc_staff and the people list).
   It adds NO error handler of its own: the 📡 field watch (fieldwatch.js, the first script in <head>) already hears page errors, unhandled
   rejections, failed calls to our functions / Supabase (≥ 400 or no answer) and PERFREP3's "tap did nothing" verdicts; it hands each one
   to the listener here (_gcFieldWatch.on). What is kept:
     · kind 'error'  a page error / an unhandled rejection
     · kind 'call'   a call to our own function or Supabase that failed: the call name (method + path + action) and the status
     · kind 'stuck'  a tap that threw (an error right after a button tap — the label rides along) or a tap that did nothing
   Usage: how often each screen was opened and each button tapped (counts only — no ids, labels scrubbed, digits → #).
   SENDING: navigator.sendBeacon (fetch keepalive when there is none) to /.netlify/functions/crm-errlog — only when something failed (at
   once; then at most once per 4 s (the server takes one a person every 3 s), always from that event) and once when the page is hidden / left (with the usage counts). No timer
   ever calls the cloud. The sign-in token rides in the body (a beacon cannot carry headers); the server checks it with Supabase.
   Never breaks the page: everything is in try / catch; no alert / confirm / prompt. Off on this device: localStorage gc_cw_off = '1'.
   Console: _gcCrmWatch.state()   Server: netlify/functions/crm-errlog.js   Admin: ⚙ Admin → 🩺 App problems (crmwatch-ui.js) */
(function(W){
'use strict';
if (!W || !W.document || W.__GC_CRMWATCH__) return;
W.__GC_CRMWATCH__ = true;
try {
  var D = W.document, NAV = W.navigator || {};
  var LS = null; try { LS = W.localStorage; } catch (e) {}
  var get = function(k){ try { return LS ? LS.getItem(k) : null; } catch (e) { return null; } };
  if (get('gc_cw_off') === '1') return;
  var s = function(v){ return v == null ? '' : String(v); };
  var FN = '/.netlify/functions/crm-errlog', GAP = 4000, MAX_ITEMS = 20, MAX_BYTES = 7800, TAP_MS = 1500;
  var NF = W.fetch;
  var Q = [], QK = {}, USE = {}, BTN = {}, useN = 0, lastSend = 0, sentN = 0, lastClick = null, lastView = '';
  var scrub = function(t, n){ try { return W._gcFieldWatch && W._gcFieldWatch.core ? W._gcFieldWatch.core.scrub(t, n) : s(t).slice(0, n); } catch (e) { return ''; } };

  function staff(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return false; } }
  function token(){ try { var a = JSON.parse(get('gc_auth_v1') || 'null'); return a && a.access_token ? s(a.access_token) : ''; } catch (e) { return ''; } }
  function view(){ try { return s(W._gcFieldWatch.state().view).slice(0, 40) || 'other'; } catch (e) { return 'other'; } }
  function build(){ try { return s(W.__GC_BUILD_ID__).replace(/[^\w.-]/g, '').slice(0, 40); } catch (e) { return ''; } }
  function dev(){ var ua = s(NAV.userAgent); return /iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua)) ? 'tablet' : /iPhone|iPod|Mobile|Android/.test(ua) ? 'phone' : 'pc'; }
  function label(el){
    var t = s(el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent).replace(/\s+/g, ' ').trim().slice(0, 50).replace(/\d/g, '#');
    return scrub(t, 40).replace(/\[(name|email|phone|amount|n|removed|link)\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30);
  }
  function countView(){ var v = view(); if (v && v !== lastView) { lastView = v; if (USE[v] || Object.keys(USE).length < 40) { USE[v] = (USE[v] || 0) + 1; useN++; } } }

  /* ── what the field watch heard → one item ── */
  function itemOf(p){
    var k = s(p && p.k), m = s(p && p.m), v = s(p && p.s) || view(), now = Date.now();
    if (k === 'error' || k === 'rejection') {
      if (lastClick && now - lastClick.at <= TAP_MS) return { kind: 'stuck', view: lastClick.view || v, btn: lastClick.lab, msg: 'tap threw: ' + m.replace(/^Uncaught\s+/, '') };
      return { kind: 'error', view: v, msg: m };
    }
    if (k === 'api' || k === 'save') {
      var mm = /^([A-Z]+)\s+(.+?)\s+→\s+(\d{3}|no answer)$/.exec(m);
      return { kind: 'call', view: v, call: mm ? mm[1] + ' ' + mm[2] : m.slice(0, 60), status: mm && /^\d+$/.test(mm[3]) ? +mm[3] : 0, msg: m };
    }
    if (k === 'deadtap') return { kind: 'stuck', view: v, btn: m.replace(/^tap did nothing:\s*/, ''), msg: 'tap did nothing' };
    return null;   /* slow opens / blank screens stay with the field watch */
  }
  function onProblem(p, fromTimer){
    try {
      if (!staff()) return;
      var it = itemOf(p); if (!it) return;
      var key = [it.kind, it.call || '', it.status || 0, it.msg, it.btn || ''].join('|');
      if (QK[key]) return;   /* the same problem once per send */
      if (Q.length >= MAX_ITEMS) return;
      QK[key] = 1; Q.push(it);
      if (!fromTimer && (sentN === 0 || Date.now() - lastSend >= GAP)) send(false);
    } catch (e) {}
  }

  function send(final){
    try {
      if (!staff()) return false;
      var tk = token(); if (!tk) return false;
      var body = { v: 1, tk: tk, b: build(), dt: dev(), items: Q.slice(0, MAX_ITEMS) };
      if (final && useN) { body.use = USE; body.btn = BTN; }
      if (!body.items.length && !body.use) return false;
      var txt = JSON.stringify(body);
      while (txt.length > MAX_BYTES && body.items.length) { body.items.pop(); txt = JSON.stringify(body); }
      if (txt.length > MAX_BYTES && body.use) { delete body.btn; txt = JSON.stringify(body); }
      var ok = false;
      try { if (NAV.sendBeacon) ok = NAV.sendBeacon(FN, new Blob([txt], { type: 'text/plain' })); } catch (e) { ok = false; }
      if (!ok && typeof NF === 'function') { try { NF.call(W, FN, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: txt, keepalive: true, credentials: 'same-origin' }).catch(function(){}); ok = true; } catch (e) {} }
      if (!ok) return false;
      var sentItems = body.items.length; Q.splice(0, sentItems); QK = {}; Q.forEach(function(x){ QK[[x.kind, x.call || '', x.status || 0, x.msg, x.btn || ''].join('|')] = 1; });
      if (body.use) { USE = {}; BTN = {}; useN = 0; }
      sentN++; lastSend = Date.now();
      return true;
    } catch (e) { return false; }
  }

  /* ── the taps: the label (for "a tap that threw") and the usage counts — local only ── */
  try { D.addEventListener('click', function(ev){
    try {
      if (!ev || ev.isTrusted === false || !staff()) return;
      countView();
      var el = ev.target && ev.target.closest ? ev.target.closest('button, [role=button], a, [data-a]') : null;
      if (!el) { lastClick = null; return; }
      var lab = label(el), v = view();
      lastClick = { lab: lab, view: v, at: Date.now() };
      if (lab) { var bk = v + '|' + lab; if (BTN[bk] || Object.keys(BTN).length < 60) { BTN[bk] = (BTN[bk] || 0) + 1; useN++; } }
    } catch (e) {}
  }, true); } catch (e) {}

  /* ── the page hidden / left: one send (problems not sent yet + the usage counts) ── */
  var hid = false;
  function onHide(){ try { if (hid) return; hid = true; countView(); send(true); } catch (e) {} }
  try { D.addEventListener('visibilitychange', function(){ try { if (D.hidden) onHide(); else hid = false; } catch (e) {} }); } catch (e) {}
  try { W.addEventListener('pagehide', onHide); } catch (e) {}
  try { W.addEventListener('pageshow', function(){ hid = false; }); } catch (e) {}

  /* ── the field watch feeds us; what it heard before this file loaded is in its log ── */
  function hook(){
    try {
      if (!W._gcFieldWatch || typeof W._gcFieldWatch.on !== 'function') return false;
      W._gcFieldWatch.on(onProblem);
      try { (W._gcFieldWatch.state().log || []).forEach(function(x){ if (x && x.k !== 'slow' && x.k !== 'blank' && x.k !== 'boot') onProblem({ k: x.k, m: x.m }, true); }); } catch (e) {}
      return true;
    } catch (e) { return false; }
  }
  hook();

  W._gcCrmWatch = {
    state: function(){ return { staff: staff(), view: view(), queued: Q.length, sent: sentN, use: JSON.parse(JSON.stringify(USE)), btn: JSON.parse(JSON.stringify(BTN)) }; },
    queue: function(){ return Q.slice(); }
  };
} catch (e) { try { console.warn('[GC] CRMWATCH not installed:', e && e.message || e); } catch (x) {} }
})(typeof window !== 'undefined' ? window : null);
