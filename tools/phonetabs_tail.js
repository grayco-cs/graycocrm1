/* __GC_PATCH_PHONETABS__ — patch PHONETABS (owner 12/7, iPhone, the phone app): "Don't like my tabs feeling like they need back
   buttons or are popups — they are tabs and need to be fairly useful"; "make sure on the app all PMs see their own jobs only".
   1. The bottom bar's tabs (✅ Approvals · ◫ Jobs · 🏠 Home · 📅 My Schedule · ☰ More; ☑ To-dos is Home's) are tab pages: no ‹ Back
      in their header (the title only), no empty band above it (the header bar already sits under the status bar), no floating
      ‹ Back, the tab is highlighted in the bar. A tab tap leaves the page that was open (it used to open UNDER the My Schedule
      sheet, which stayed on top). Things opened FROM a tab (a job, a detail, a form) keep their ‹ Back.
   2. A page that got its header bar after the safe-area padding was put on it (My Approvals) no longer has the status-bar inset
      twice (the "big empty band" at the top).
   3. A PM (role Project Manager / the PM role app — never the admin, owner, office or an estimator; by role, never by name) sees
      the jobs PROJLEAK's window._gcProjScope gives him (the jobs he is the PM of) in Pick a Job, 🔍 Search Everything and My
      Schedule (window._gcPtScope / _gcPtPMPhone). The desk is unchanged.
   No timers of its own beyond one-shot re-checks after a change; nothing reaches the cloud. API: window._gcPhoneTabs.state() */
(function(){
'use strict';
if (window.__GC_PATCH_PHONETABS__) return; window.__GC_PATCH_PHONETABS__ = true;
var W = window, D = document, H = D.documentElement;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function app(){ return H.classList.contains('gc-pu-app'); }
function phoneField(){ return app() || H.classList.contains('gc-fs-ph') || H.classList.contains('_fieldmode'); }

/* ── who: a PM (by role) ── */
function seesAll(){ try { return typeof W._gcProjSeesAll === 'function' ? !!W._gcProjSeesAll() : true; } catch (e) { return true; } }
function role(){ try { return W._gcRP && typeof W._gcRP.role === 'function' ? s(W._gcRP.role()) : ''; } catch (e) { return ''; } }
function raApp(){ try { return W._gcRA && typeof W._gcRA.app === 'function' ? s(W._gcRA.app()) : ''; } catch (e) { return ''; } }
function isPM(){
  if (seesAll()) return false;
  var r = role().toLowerCase(); if (/estimat|admin|office|owner/.test(r)) return false;
  return /^(project manager|pm|assistant project manager|assistant pm|apm)$/.test(r) || raApp() === 'pm';
}
function scope(list){
  list = Array.isArray(list) ? list : [];
  if (!isPM()) return list;
  try { if (typeof W._gcProjScope === 'function') return W._gcProjScope(list); } catch (e) {}
  return list;
}
W._gcPtPMPhone = function(){ return phoneField() && isPM(); };
W._gcPtScope = function(list){ return phoneField() ? scope(list) : (Array.isArray(list) ? list : []); };

/* ── the tab pages ── */
var LAYER = '.gc-pu-page,.gc-pu-sheet,.gc-ra-sheet,.gc-fh-sheet,.gc-fs-sheet,.gcji-page,[data-gc-pu-own],#_gcJobPick,#_gcJobDash';
var LEAVE = 'body > .gc-pu-page, body > .gc-pu-sheet, body > .gc-ra-sheet, body > .gc-fh-sheet, body > .gc-fs-sheet, body > .gcji-page, body > [data-gc-pu-own]';
var KEYS = ['appr', 'jobs', 'home', 'ra-sched', 'more', 'photos', 'msgs', 'sched'];
var TAP = { t: '', at: 0, done: true }, PT = { taps: 0, left: 0, marked: 0, unpad: 0, err: '' };
function cs(e){ return getComputedStyle(e); }
function shown(e){ if (!e || !e.isConnected) return false; var c = cs(e); return c.display !== 'none' && c.visibility !== 'hidden' && e.getClientRects().length > 0; }
function txt(e){ return s(e && (e.innerText || e.textContent)).replace(/\s+/g, ' '); }
function css(){
  if (D.getElementById('gc-pt-css')) return;
  var on = KEYS.map(function(k){ return 'html.gc-pu-app[data-pt-tab="' + k + '"] #gc-fh-tabs [data-t="' + k + '"]'; }).join(',');
  var st = D.createElement('style'); st.id = 'gc-pt-css';
  st.textContent =
    /* a tab page: the title only — no ‹ Back, no floating Back */
    'html.gc-pu-app [data-pt-tab] .gc-pu-back,html.gc-pu-app [data-pt-tab] .gc-pt-x{display:none!important}' +
    'html.gc-pu-app [data-pt-tab] > .gc-pu-bar,html.gc-pu-app [data-pt-tab] > .in > .gc-pu-bar,html.gc-pu-app [data-pt-tab] > .in > .hd{padding-left:16px!important}' +
    'html.gc-pu-app .gc-pu-page[data-pt-tab]{padding-bottom:0!important}' +   /* the page already ends at the bar */
    'html.gc-pu-app[data-pt-top] #gc-fs-tback,html.gc-pu-app[data-pt-top] #_gcNavBk{display:none!important}' +
    /* the tab you are on is the one lit in the bar */
    'html.gc-pu-app[data-pt-tab] #gc-fh-tabs [data-t]{color:#6b7280!important}' +
    on + '{color:#2563eb!important;font-weight:800!important}' +
    /* Pick a Job (the Jobs tab): the list scrolls the whole height; its end clears the bottom bar */
    'html.gc-pu-app #_gcJobPick:not(.gc-fh){padding-bottom:0!important}' +
    'html.gc-pu-app #_gcJobPick:not(.gc-fh)::after{content:none!important;display:none!important}' +
    'html.gc-pu-app #_gcJobPick:not(.gc-fh) > div:last-child{min-height:0!important;padding-bottom:calc(var(--gc-pu-tabs,0px) + 24px)!important}';
  (D.head || H).appendChild(st);
}
function title(L){
  var t = L.querySelector('.gc-pu-bar .gc-pu-t, :scope > .in > .hd b, :scope > .in > .hd h3, .hd b, h3, h2');
  return t ? txt(t) : '';
}
function kindOf(L){
  if (L.id === '_gcJobPick') return L.classList.contains('gc-fh') ? 'home' : 'jobs';
  if (L.id === '_gcJobDash') return '';
  var k = L.getAttribute('data-pt-tab'); if (k) return k;
  if (L.matches('.gc-pmf-sheet[data-pmf-sheet="sched"]')) return 'ra-sched';
  if (L.hasAttribute('data-fs-todo')) return 'home';
  var t = title(L);
  if (/^(✅\s*)?My Approvals\b/.test(t)) return 'appr';
  if (/^☰\s*More$/.test(t)) return 'more';
  return '';
}
function layers(){ return Array.prototype.filter.call(D.body ? D.body.children : [], function(e){ return e.matches && e.matches(LAYER) && shown(e); }); }
function topLayer(L){
  var best = null, bz = -1e9;
  (L || layers()).forEach(function(e){ var z = parseInt(cs(e).zIndex, 10); if (isNaN(z)) z = 0; if (z >= bz) { bz = z; best = e; } });
  return best;
}
function refresh(){
  try {
    if (!app() || !D.body) { if (H.hasAttribute('data-pt-top')) H.removeAttribute('data-pt-top'); return; }
    css();
    var now = Date.now();
    var L0 = layers(), T0 = topLayer(L0);   /* patch APPRPHONESEC: the pages are measured once, before the marks below (each look after a mark styled the whole page again) */
    L0.forEach(function(L){
      var k = kindOf(L);
      if (!k && !TAP.done && TAP.t && L.__ptAdded && L.__ptAdded >= TAP.at && L.__ptAdded - TAP.at < 2500 && L.id !== '_gcJobDash') { k = TAP.t; TAP.done = true; }   /* the page a tab tap opened */
      if (k && L.getAttribute('data-pt-tab') !== k) { L.setAttribute('data-pt-tab', k); PT.marked++; }
      /* a tab page closes by tapping another tab: its own Close / ✕ buttons (left from when it was a pop-up) are not shown */
      if (k && L.id !== '_gcJobPick') Array.prototype.forEach.call(L.querySelectorAll('button'), function(x){ if (!x.classList.contains('gc-pt-x') && x.textContent.length < 40 && !x.closest('.gc-pu-bar') && /^(close|✕|×|done)$/i.test(txt(x))) x.classList.add('gc-pt-x'); });
      /* no band: a tab page whose header bar (with the status-bar inset in it) is at its top starts at the top */
      if (k && L.id !== '_gcJobPick' && L.querySelector(':scope > .gc-pu-bar, :scope > .in > .gc-pu-bar, :scope > .in > .hd') && L.style.getPropertyValue('padding-top') !== '0px') { L.style.setProperty('padding-top', '0px', 'important'); PT.unpad++; }
    });
    if (!TAP.done && now - TAP.at > 2500) TAP.done = true;
    /* the inset twice: PHONEUI padded the page before it got its own header bar (which carries the inset) */
    Array.prototype.forEach.call(D.querySelectorAll('body > .gc-pu-page[data-gc-pu-bar][data-gc-sa]'), function(L){ if (L.style.getPropertyValue('padding-top') && L.style.getPropertyValue('padding-top') !== '0px') { L.style.removeProperty('padding-top'); PT.unpad++; } });
    var T = T0 && T0.isConnected ? T0 : topLayer(), k = T ? s(T.getAttribute('data-pt-tab')) : '';
    if (k) { if (H.getAttribute('data-pt-top') !== k) H.setAttribute('data-pt-top', k); if (H.getAttribute('data-pt-tab') !== k) H.setAttribute('data-pt-tab', k); }
    else if (H.hasAttribute('data-pt-top')) H.removeAttribute('data-pt-top');
    if (!H.hasAttribute('data-pt-tab')) H.setAttribute('data-pt-tab', 'home');
  } catch (e) { PT.err = s(e && e.message || e).slice(0, 120); }
}
var pend = 0;
/* a change: now, and a few one-shot looks while the page settles (never while the page is still being read — boot stays fast) */
function soon(){
  if (D.readyState === 'loading') return;
  refresh(); if (pend) return; pend = 1;
  ST.call(W, refresh, 60); ST.call(W, refresh, 400); ST.call(W, refresh, 1300); ST.call(W, function(){ pend = 0; refresh(); }, 2700);
}
/* a tab tap: what was open is left (the way 🏠 Home already does it), then the tab opens its page */
function leave(){
  try { if (W._gcPhotos && W._gcPhotos.state && W._gcPhotos.state.open && W._gcPhotos.close) W._gcPhotos.close(); } catch (e) {}
  Array.prototype.forEach.call(D.querySelectorAll(LEAVE), function(L){
    try { L.remove(); PT.left++; } catch (e) {}
  });
}
W.addEventListener('click', function(ev){
  try {
    var b = ev.target && ev.target.closest ? ev.target.closest('#gc-fh-tabs [data-t]') : null;
    if (!b || !app()) return;
    var t = b.getAttribute('data-t'); PT.taps++;
    TAP = { t: t, at: Date.now(), done: false };
    H.setAttribute('data-pt-tab', t);
    if (t !== 'home') leave();   /* 🏠 Home: PHONEUI closes what is open and brings the Field home back */
    soon();
  } catch (e) { PT.err = s(e && e.message || e).slice(0, 120); }
}, true);
function watch(){
  if (!D.body) { ST.call(W, watch, 200); return; }
  try {
    new MutationObserver(function(ms){
      var hit = false, now = Date.now();
      for (var i = 0; i < ms.length; i++) { var a = ms[i].addedNodes, r = ms[i].removedNodes, j; for (j = 0; j < a.length; j++) if (a[j].nodeType === 1 && !/^(SCRIPT|STYLE|LINK)$/.test(a[j].tagName)) { if (!a[j].__ptAdded) a[j].__ptAdded = now; hit = true; } for (j = 0; j < r.length; j++) if (r[j].nodeType === 1 && !/^(SCRIPT|STYLE|LINK)$/.test(r[j].tagName)) hit = true; }
      if (hit) soon();
    }).observe(D.body, { childList: true });
  } catch (e) { PT.err = s(e && e.message || e).slice(0, 120); }
  soon();
}
watch();
D.addEventListener('DOMContentLoaded', function(){ soon(); });
W._gcPhoneTabs = { state: function(){ var T = topLayer(); return { app: app(), pm: isPM(), tab: H.getAttribute('data-pt-tab'), top: H.getAttribute('data-pt-top'), topId: T ? (T.id || s(T.className).slice(0, 60)) : '', taps: PT.taps, left: PT.left, marked: PT.marked, unpad: PT.unpad, err: PT.err }; }, refresh: refresh };
try { console.log('[GC] PHONETABS: the bottom bar\'s tabs are tab pages; a PM sees his own jobs — _gcPhoneTabs.state()'); } catch (e) {}
})();
