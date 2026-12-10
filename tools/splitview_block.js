<script id="gc-patch-splitview">
/* __GC_PATCH_SPLITVIEW__ — ⧉ SPLIT SCREEN + ↗ OPEN IN NEW TAB + ONE SYNC TAB (tools/patch_SPLITVIEW.py, tools/splitview_block.js).
   Owner 12/10: "Let's make a split-screen CRM too, in the diamond, as a tool. If someone wanted to see projects and estimates next
   to each other, etc. Be able to open 2 separate tabs."

   1. 💎 → ⧉ Split screen: two panes side by side INSIDE THE ONE APP (one copy of the data, one sync, no iframes). The left pane is
      the normal screen; the right pane renders the same screens (the app's own content switch, `ch`) with its own tab, its own
      open job / estimate and its own estimate mode. How: the app's main component keeps those four pieces of state in plain
      variables (P / D = the tab, be / Pe = the open item, ee / Ae = the estimate mode). Every screen component goes through
      __gcStable's wrapper; the wrapper reads which pane it is in (a React context) and points those variables at that pane's
      state before the screen draws ("the lens"); a click / key / change inside the right pane does the same for its handlers;
      the lens goes back to the left pane (the app's own state) right after, so every timer, effect and patch outside the right
      pane sees the app exactly as before. Both panes use the person's tab list (the sidebar's, by role) and _gcViewAllowed.
      A draggable divider, ⇄ Swap, ✕ Close split. The last two picks (tab + open item, and the divider) are remembered per person
      on this computer (localStorage gc_splitview_v1:<e-mail>). Under 760 px wide the 💎 item says "Split screen needs a wider
      screen" and the split does not draw.
   2. ↗ Open in new tab: #tab=<tab>[&job=<id>|&est=<id>|&lead=<id>] — the 💎 menu (this screen, and its open job / estimate /
      lead) and the job, estimate and lead headers. On load the CRM opens that tab (the main component's first tab), the job
      (the existing #job= opener), the estimate (here) or the lead (HOT1's #lead= opener). Role gating as for a tap on the tab.
   3. One sync tab: measured on r205, two tabs of the CRM in one browser each ran the whole pull loop (≈110 gc_kv reads a minute
      EACH) and a newly opened tab re-sent 17 lists (11 identical to the cloud). Now the tab the person last used (focus, a tap, a
      key) is the sync leader (localStorage gc_sync_leader_v1, stamped as it syncs; only when that stamp is 90 s old does
      another tab check whether it is still open: Web Locks, or else one ping on a BroadcastChannel — no timer); another tab holds its
      background cloud reads of gc_kv and its background uploads (answered 503 "paused", the same soft "try later" as the
      overnight quiet hours) until the person uses it, when it takes over and catches up once. Never held: a save the person
      made in that tab just before the person switched tabs (a tap or key there in the last minute, with the reads it needs);
      the held uploads stay queued and go up when that tab is used again. With neither Web Locks nor BroadcastChannel every tab syncs as before. Nothing new runs on a timer and nothing new reaches the cloud.
   API: window._gcSplit, window._gcSplitLens, window._gcTabSync */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_SPLITVIEW__) return; W.__GC_PATCH_SPLITVIEW__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function warn(e){ try { console.warn('[GC SPLITVIEW]', e && e.message || e); } catch (x) {} }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var MINW = 760;
var KIND = { projects: 'job', estimates: 'est', estbuilder: 'est', leads: 'lead' };
var NAMES = { projects: '◫ Projects', estimates: '🧮 Estimates', leads: '◈ Leads', dashboard: '▣ Dashboard' };

/* ══ the lens ════════════════════════════════════════════════════════════════════════════════════════════ */
var L = W._gcSplitLens = { on: false, reg: null, main: null, mainRaw: null, B: null, Braw: null, cur: 'main', last: 'main', Ctx: null, R: null, e: null, Root: null };
/* The setters (D = set the tab, Pe = open a record, Ae = the estimate mode) are always these three routers: they go to the pane the
   person last touched (so the end of a save that waited on the network still lands in its own pane), else the app's own state. */
function target(){ return (L.on && L.Braw && (L.cur === 'B' || L.last === 'B')) ? L.Braw : L.mainRaw; }
var RT = {
  D: function(v){ var t = target(); return t ? t.D(v) : undefined; },
  Pe: function(v){ var t = target(); return t ? t.Pe(v) : undefined; },
  Ae: function(v){ var t = target(); return t ? t.Ae(v) : undefined; }
};
/* the main component, every time it draws: its content switch, the tab list, React, and get / set of the six variables */
L.register = function(o){
  try {
    L.reg = o; L.R = o.ce; L.e = o.e;
    if (!L.Ctx && o.ce && o.ce.createContext) L.Ctx = o.ce.createContext('main');
    var g = o.get();     /* a fresh draw = fresh variables, holding the app's own state and React's own setters */
    if (g.D !== RT.D) L.mainRaw = { D: g.D, Pe: g.Pe, Ae: g.Ae };
    L.main = { P: g.P, be: g.be, ee: g.ee, D: RT.D, Pe: RT.Pe, Ae: RT.Ae };
    o.set(L.main); L.cur = 'main';
  } catch (e) { warn(e); }
};
L.enter = function(p){
  if (!L.reg) return;
  try {
    if (p === 'B' && L.on && L.B) { if (L.cur !== 'B') { L.reg.set(L.B); L.cur = 'B'; } }
    else if (L.cur !== 'main' && L.main) { L.reg.set(L.main); L.cur = 'main'; }
  } catch (e) { warn(e); }
};
var resetQ = false;
function soonMain(){ if (resetQ) return; resetQ = true; var f = function(){ resetQ = false; L.enter('main'); }; try { (W.queueMicrotask || function(g){ Promise.resolve().then(g); })(f); } catch (e) { f(); } }
/* __gcStable's wrapper calls this before a screen draws (useContext is not a hook slot: safe when the split is off) */
L.enterCtx = function(){
  try {
    if (!L.Ctx || !L.R) return;
    var p = L.R.useContext(L.Ctx);
    L.enter(p); if (p === 'B') soonMain();
  } catch (e) {}
};
/* a person's click / key / change inside the right pane: its handlers see the right pane's state */
['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'mouseover', 'mouseout', 'input', 'change', 'beforeinput',
 'keydown', 'keyup', 'keypress', 'submit', 'reset', 'focusin', 'focusout', 'contextmenu', 'dragstart', 'dragend', 'dragover', 'drop',
 'paste', 'copy', 'cut', 'touchstart', 'touchend', 'select', 'wheel'].forEach(function(t){
  try { W.addEventListener(t, function(ev){
    if (!L.on) return;
    var p = paneOf(ev.target);
    if (p && TOUCH[t]) L.last = p;   /* a box or a sheet the right pane opened over the page keeps the pane the person was in */
    var inB = (p || L.last) === 'B';
    L.enter(inB ? 'B' : 'main'); if (inB) afterEvent();
  }, true); } catch (e) {}
  /* back to the left pane once the event has been handled (the page's own handlers run between the two) */
  try { W.addEventListener(t, function(){ if (L.cur === 'B') L.enter('main'); }, false); } catch (e) {}
});
var TOUCH = { pointerdown: 1, mousedown: 1, touchstart: 1, keydown: 1, focusin: 1, click: 1, input: 1, change: 1 };
function paneOf(x){
  try {
    if (!x || !x.closest) return '';
    if (x.closest('[data-gc-sv-pane="B"]')) return 'B';
    if (x.closest('[data-gc-sv-pane="A"], #gc-sv-root, .gc-hub-panel, #gc-hub-btn')) return 'main';
    var root = D.getElementById('root'); if (root && root.contains(x)) return 'main';
  } catch (e) {}
  return '';
}
/* not a microtask: the browser runs microtasks between one listener and the next, i.e. before React's own listener */
var afterQ = false;
function afterEvent(){ if (afterQ) return; afterQ = true; ST.call(W, function(){ afterQ = false; L.enter('main'); }, 0); }

/* ══ who may open what (by role: the sidebar's list for this person + _gcViewAllowed) ══ */
function allowed(v){ v = s(v); if (!v) return false; try { return typeof W._gcViewAllowed !== 'function' || !!W._gcViewAllowed(v); } catch (e) { return true; } }
function tabs(){
  var t = [];
  try { t = arr(L.reg && L.reg.tabs()); } catch (e) { t = []; }
  return t.filter(function(x){ return x && x.id && allowed(x.id); });
}
/* the sidebar's tabs, or a screen the app itself opens from them (Estimates' list: a job's estimate, #est=) — _gcViewAllowed decides */
function tabOk(v){ v = s(v); return !!v && allowed(v) && (tabs().some(function(x){ return x.id === v; }) || !!NAMES[v]); }
function tabLabel(v){ var t = tabs().filter(function(x){ return x.id === v; })[0]; return t ? s(t.l) : v; }
function refuse(v){ try { if (typeof W._gcViewRefused === 'function') W._gcViewRefused(v); } catch (e) {} }

/* ══ records a pane can open ══ */
function crm(){ return W._crm || {}; }
function jobs(){ return arr(crm().projects).filter(function(p){ return p && p.id && !p.deleted && !p._deleted; }); }
function ests(){ var a = W._gcEstimatesState; if (!Array.isArray(a)) a = arr(crm().estimates); return a.filter(function(x){ return x && x.id && !x.deleted; }); }
function leadsL(){ var a = W.__gcLeadsLive; if (!Array.isArray(a) || !a.length) a = arr(crm().leads); return a.filter(function(x){ return x && x.id && !x.deleted; }); }
function recsOf(kind){ return kind === 'job' ? jobs() : kind === 'est' ? ests() : kind === 'lead' ? leadsL() : []; }
function recLabel(kind, r){
  if (kind === 'job') return s(r.name || r.client || r.id) + (s(r.autoPO || r.po) ? ' · ' + s(r.autoPO || r.po) : '');
  if (kind === 'est') return s(r.name || r.client || r.id) + (s(r.client) && s(r.client) !== s(r.name) ? ' · ' + s(r.client) : '');
  return s(r.name || r.title || r.company || r.address || r.id);
}
function findRec(kind, id){ id = s(id); return recsOf(kind).filter(function(r){ return s(r.id) === id; })[0] || null; }
function leadOpen(){ try { var H = W._gcLeadsHub; var u = H && H.ui && H.ui(); return u && u.open ? s(u.open) : ''; } catch (e) { return ''; } }
/* what a pane shows: { v, k, id } */
function itemOf(st){
  if (!st) return null; var v = s(st.P), b = st.be;
  if (v === 'projects' && b && b.id) return { k: 'job', id: s(b.id) };
  if (v === 'estimates' && b && b.id && st.ee === 'edit') return { k: 'est', id: s(b.id) };
  if (v === 'estbuilder') { var id = builderEst(); if (id) return { k: 'est', id: id }; }
  return null;
}
/* the estimate open in the Estimates builder (the app opens estimates there on the main side) */
function builderEst(){ try { var x = W._gcEST3 && W._gcEST3.status(); if (x && x.view === 'estbuilder' && x.mode === 'edit' && x.session && x.session.id) return s(x.session.id); } catch (e) {} return ''; }
/* the right side has no builder (it is one screen on the page): it shows the Estimates list / editor instead */
function bView(v){ v = s(v); return v === 'estbuilder' ? 'estimates' : v; }

/* ══ ↗ deep links ══ */
function url(v, kind, id){
  var h = '#tab=' + encodeURIComponent(s(v) || 'dashboard');
  if (kind && id) h += '&' + kind + '=' + encodeURIComponent(s(id));
  return location.origin + location.pathname + location.search.replace(/[?&]$/, '') + h;
}
function openNewTab(v, kind, id){
  var u = url(v, kind, id);
  try { W.__gcSvLastUrl = u; var w = W.open(u, '_blank', 'noopener'); void w; } catch (e) { warn(e); }
  return u;
}
function currentUrlArgs(){
  var m = L.main || {}, v = s(m.P) || (function(){ try { return localStorage.getItem('grayco_view') || 'dashboard'; } catch (e) { return 'dashboard'; } })();
  var it = itemOf(m);
  if (!it && v === 'leads' && leadOpen()) it = { k: 'lead', id: leadOpen() };
  return { v: v, k: it ? it.k : '', id: it ? it.id : '' };
}
/* #tab=estimates&est=<id>: open that estimate once the estimates are there (#job= and #lead= have their own openers) */
(function deepEst(){
  var m = /[#&]est=([^&]+)/.exec(location.hash || ''); if (!m) return;
  var id = decodeURIComponent(m[1]), n = 0;
  (function go(){
    var e = findRec('est', id);
    if (!e || typeof W._gcOpenEstimateObj !== 'function') { if (++n < 240) later(go, 500); return; }   /* up to 2 min while the page loads (a local check, no cloud) */
    if (!allowed('estimates')) { refuse('estimates'); return; }
    try { asMain(); W._gcOpenEstimateObj(e); W.__gcSvDeepOpened = 'est:' + id; } catch (x) { warn(x); }
    try { history.replaceState(history.state, '', location.pathname + location.search); } catch (x) {}
  })();
})();
W.addEventListener('hashchange', function(){
  var m = /^#tab=([a-z0-9_-]+)/i.exec(location.hash || ''); if (!m || /[#&](job|lead|est)=/.test(location.hash)) return;
  if (allowed(m[1]) && typeof W._setView === 'function') { asMain(); W._setView(m[1]); } else refuse(m[1]);
});

/* ══ remembered picks (per person, this computer) ══ */
function me(){ try { var e = W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email(); if (e) return s(e).toLowerCase(); } catch (x) {} try { return s(W._gcMeNow && W._gcMeNow.email).toLowerCase() || 'me'; } catch (x) { return 'me'; } }
function pkey(){ return 'gc_splitview_v1:' + me(); }
function prefs(){ try { return JSON.parse(localStorage.getItem(pkey()) || 'null') || {}; } catch (e) { return {}; } }
function savePrefs(p){ try { localStorage.setItem(pkey(), JSON.stringify(p)); } catch (e) {} }

/* ══ the split ══ */
var CSS = '#gc-sv-root.on{display:flex;flex-direction:column;gap:8px}'
  + 'body.gc-sv-on .gc-main-in{max-width:none!important}'
  + '.gc-sv-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 10px;border:1px solid #e5e7eb;border-radius:8px;background:#f9fafb;color:#1f2937;font:600 12.5px Inter,Arial,sans-serif}'
  + '.gc-sv-top b{font-size:13px;margin-right:auto}'
  + '.gc-sv-row.on{display:flex;align-items:stretch;height:calc(100vh - 120px);min-height:420px}'
  + '.gc-sv-row.on>.gc-sv-a,.gc-sv-row.on>.gc-sv-b{min-width:0;overflow:auto;border:1px solid #e5e7eb;border-radius:8px;background:#fff}'
  + '.gc-sv-row.on>.gc-sv-b{flex:1 1 0}'
  + '.gc-sv-div{flex:0 0 12px;cursor:col-resize;display:flex;align-items:center;justify-content:center;touch-action:none;user-select:none}'
  + '.gc-sv-div:before{content:"";width:4px;height:56px;border-radius:2px;background:#cbd5e1}'
  + '.gc-sv-div:hover:before,.gc-sv-div.drag:before{background:#0f766e}'
  + '.gc-sv-bar{position:sticky;top:0;z-index:6;display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:6px 8px;background:#f3f4f6;border-bottom:1px solid #e5e7eb;font:600 12px Inter,Arial,sans-serif;color:#374151}'
  + '.gc-sv-row.on .gc-sv-body{padding:10px 12px}'
  + '.gc-sv-btn{border:1px solid #d1d5db;background:#fff;color:#1f2937;border-radius:6px;padding:4px 10px;font:600 12px Inter,Arial,sans-serif;cursor:pointer;white-space:nowrap}'
  + '.gc-sv-btn:hover{border-color:#0f766e;color:#0f766e}'
  + '.gc-sv-sel{border:1px solid #d1d5db;background:#fff;color:#1f2937;border-radius:6px;padding:4px 6px;font:12px Inter,Arial,sans-serif;max-width:220px}'
  + '.gc-sv-no{padding:24px;color:#4b5563;font:14px Inter,Arial,sans-serif}'
  + '#gc-est-bar .gc-sv-eb{margin-left:8px;background:#2a2a2a;border-color:#444;color:#ccc}'
  + '#gcl-drawer .gc-sv-lt{display:flex;justify-content:flex-end;margin:0 0 6px}';
function css(){ if (D.getElementById('gc-sv-css')) return; var st = D.createElement('style'); st.id = 'gc-sv-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st); }

var CTL = null;   /* the split's state setters (from Root's last draw) */
function Root(){
  var R = L.R, e = L.e;
  var a1 = R.useState(false), on = a1[0], sOn = a1[1];
  var a2 = R.useState(''), bv = a2[0], sBv = a2[1];
  var a3 = R.useState(null), bi = a3[0], sBi = a3[1];
  var a4 = R.useState(null), bee = a4[0], sBee = a4[1];
  var a5 = R.useState(0.5), rt = a5[0], sRt = a5[1];
  var a6 = R.useState(W.innerWidth || 1200), wd = a6[0], sWd = a6[1];
  var rowRef = R.useRef(null);
  R.useEffect(function(){ var f = function(){ sWd(W.innerWidth || 0); }; W.addEventListener('resize', f); return function(){ W.removeEventListener('resize', f); }; }, []);
  var wide = wd >= 0 && wideNow(), live = !!(on && wide && L.reg && L.Ctx);
  L.on = live;
  CTL = { on: on, sOn: sOn, bv: bv, sBv: sBv, bi: bi, sBi: sBi, bee: bee, sBee: sBee, rt: rt, sRt: sRt, wide: wide, live: live };
  R.useLayoutEffect(function(){ L.enter('main'); try { D.body.classList.toggle('gc-sv-on', live); } catch (x) {} });
  /* remember the two picks */
  var mA = L.main || {}, itA = itemOf(mA), itB = itemOf({ P: bv, be: bi, ee: bee });
  var sig = [on ? 1 : 0, s(mA.P), itA ? itA.k + itA.id : '', bv, itB ? itB.k + itB.id : '', Math.round(rt * 100)].join('|');
  R.useEffect(function(){ if (!on) return; savePrefs({ a: { v: s(mA.P), k: itA ? itA.k : '', id: itA ? itA.id : '' }, b: { v: bv, k: itB ? itB.k : '', id: itB ? itB.id : '' }, r: rt, at: new Date().toISOString() }); }, [sig]);

  L.enter('main');
  var mainEl = null; try { mainEl = L.reg.ch(); } catch (x) { warn(x); }
  if (!live) {
    return e.jsxs('div', { id: 'gc-sv-root', children: [null, e.jsxs('div', { className: 'gc-sv-row', children: [
      e.jsxs('div', { className: 'gc-sv-a', children: [null, e.jsx(R.Fragment, { children: e.jsx('div', { className: 'gc-sv-body', children: mainEl }) }, 'c')] }, 'a'), null, null] }, 'row')] });
  }
  css();
  var setViewB = function(v){
    if (typeof v === 'function') { try { v = v(bv); } catch (x) { return; } }
    v = bView(v); if (!v) return;
    if (!allowed(v)) { refuse(v); return; }
    sBv(v);
    /* window._setView (called from inside the right pane) saved this as the page's tab: the reopened page follows the left side */
    try { if (L.main && L.main.P) localStorage.setItem('grayco_view', s(L.main.P)); } catch (x) {}
  };
  L.Braw = { D: setViewB, Pe: sBi, Ae: sBee };
  L.B = { P: bv, be: bi, ee: bee, D: RT.D, Pe: RT.Pe, Ae: RT.Ae };
  var okB = tabOk(bv), bEl = null;
  if (okB) { L.enter('B'); try { bEl = L.reg.ch(); } catch (x) { warn(x); } finally { L.enter('main'); } }
  else bEl = e.jsx('div', { className: 'gc-sv-no', 'data-gc-sv-no': '1', children: (bv ? '“' + bv + '” is not on your tab list.' : 'Pick a tab for this side.') + ' Pick one of your tabs above.' });

  var T = tabs();
  function tabSel(pane, v){
    var opts = T.filter(function(t){ return pane === 'A' || t.id !== 'estbuilder'; }).map(function(t){ return e.jsx('option', { value: t.id, children: s(t.ic) + ' ' + s(t.l) }, t.id); });
    Object.keys(NAMES).forEach(function(k){ if (k !== v && tabOk(k) && !T.some(function(t){ return t.id === k; }) && !(pane === 'A' && k === 'estimates' && tabOk('estbuilder'))) opts.push(e.jsx('option', { value: k, children: NAMES[k] }, '_n' + k)); });
    if (v && !T.some(function(t){ return t.id === v; })) opts.unshift(e.jsx('option', { value: v, disabled: !tabOk(v), children: NAMES[v] || v }, '_cur'));
    return e.jsx('select', { className: 'gc-sv-sel', 'data-gc-sv-tab': pane, title: 'Tab on this side', value: v || '', onChange: function(ev){ pick(pane, ev.target.value); }, children: opts });
  }
  function itemSel(pane, v, it){
    var kind = KIND[v]; if (!kind) return null;
    var L0 = recsOf(kind).slice().sort(function(x, y){ return recLabel(kind, x).localeCompare(recLabel(kind, y)); }).slice(0, 500);
    var ph = kind === 'job' ? '📂 Open a job…' : kind === 'est' ? '📂 Open an estimate…' : '📂 Open a lead…';
    return e.jsx('select', { className: 'gc-sv-sel', 'data-gc-sv-item': pane, title: 'Open one record on this side', value: it && it.k === kind ? it.id : '',
      onChange: function(ev){ openIn(pane, kind, ev.target.value); },
      children: [e.jsx('option', { value: '', children: ph }, '_')].concat(L0.map(function(r){ return e.jsx('option', { value: s(r.id), children: recLabel(kind, r) }, s(r.id)); })) });
  }
  function bar(pane, v, it){
    return e.jsxs('div', { className: 'gc-sv-bar', 'data-gc-sv-bar': pane, children: [
      e.jsx('span', { children: pane === 'A' ? 'Left' : 'Right' }, 'l'), tabSel(pane, v), itemSel(pane, v, it),
      e.jsx('button', { type: 'button', className: 'gc-sv-btn', 'data-gc-sv-newtab': pane, title: 'Open this side in a new browser tab',
        onClick: function(){ openNewTab(v, it ? it.k : '', it ? it.id : ''); }, children: '↗ Open in new tab' }, 'n')] });
  }
  var down = function(ev){
    var row = rowRef.current, dv = ev.currentTarget; if (!row) return;
    ev.preventDefault(); try { dv.setPointerCapture(ev.pointerId); } catch (x) {}
    dv.classList.add('drag');
    var a = row.querySelector(':scope > .gc-sv-a'), r = rt;
    var mv = function(e2){ var b = row.getBoundingClientRect(); r = Math.min(0.8, Math.max(0.2, (e2.clientX - b.left) / Math.max(1, b.width))); if (a) a.style.flex = '0 0 calc(' + (r * 100).toFixed(2) + '% - 6px)'; };
    var up = function(){ dv.removeEventListener('pointermove', mv); dv.removeEventListener('pointerup', up); dv.removeEventListener('pointercancel', up); dv.classList.remove('drag'); sRt(r); };
    dv.addEventListener('pointermove', mv); dv.addEventListener('pointerup', up); dv.addEventListener('pointercancel', up);
  };
  var keyDiv = function(ev){ if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') { ev.preventDefault(); sRt(Math.min(0.8, Math.max(0.2, rt + (ev.key === 'ArrowLeft' ? -0.05 : 0.05)))); } };
  return e.jsxs('div', { id: 'gc-sv-root', className: 'on', children: [
    e.jsxs('div', { className: 'gc-sv-top', 'data-gc-sv-top': '1', children: [
      e.jsx('b', { children: '⧉ Split screen' }, 't'),
      e.jsx('button', { type: 'button', className: 'gc-sv-btn', 'data-gc-sv-swap': '1', title: 'Swap the two sides', onClick: swap, children: '⇄ Swap' }, 's'),
      e.jsx('button', { type: 'button', className: 'gc-sv-btn', 'data-gc-sv-close': '1', title: 'Back to one screen', onClick: close, children: '✕ Close split' }, 'c')] }, 'top'),
    e.jsxs('div', { className: 'gc-sv-row on', ref: rowRef, children: [
      e.jsxs('div', { className: 'gc-sv-a', 'data-gc-sv-pane': 'A', style: { flex: '0 0 calc(' + (rt * 100).toFixed(2) + '% - 6px)' }, children: [
        bar('A', s(mA.P), itA), e.jsx(R.Fragment, { children: e.jsx('div', { className: 'gc-sv-body', children: mainEl }) }, 'c')] }, 'a'),
      e.jsx('div', { className: 'gc-sv-div', 'data-gc-sv-divider': '1', role: 'separator', 'aria-orientation': 'vertical', tabIndex: 0, title: 'Drag to resize', onPointerDown: down, onKeyDown: keyDiv }, 'div'),
      e.jsx(L.Ctx.Provider, { value: 'B', children: e.jsxs('div', { className: 'gc-sv-b', 'data-gc-sv-pane': 'B', children: [
        bar('B', bv, itB), e.jsx('div', { className: 'gc-sv-body', children: bEl }, 'c')] }) }, 'b')] }, 'row')] });
}
Root.displayName = 'GcSplitRoot';
L.Root = Root;

/* set a pane's tab (and clear what it had open, as a fresh tap on a tab does) */
function pick(pane, v){
  v = s(v); if (!v) return;
  if (!allowed(v)) { refuse(v); return; }
  if (pane === 'A') { var m = L.main; if (!m) return; asMain(); try { m.Pe(null); m.Ae(null); } catch (x) {} if (typeof W._setView === 'function') W._setView(v); else m.D(v); return; }
  v = bView(v); if (!allowed(v)) { refuse(v); return; }
  if (!CTL) return; CTL.sBi(null); CTL.sBee(null); CTL.sBv(v);
}
/* open one record on a side */
function openIn(pane, kind, id){
  id = s(id); if (!id) return false;
  var v = kind === 'job' ? 'projects' : kind === 'est' ? 'estimates' : 'leads';
  if (!allowed(v)) { refuse(v); return false; }
  var r = findRec(kind, id); if (!r && kind !== 'job') return false;
  if (pane === 'A') {
    var m = L.main; if (!m) return false; asMain();
    if (kind === 'lead') { if (typeof W._gcOpenLead === 'function') W._gcOpenLead(id); return true; }
    if (kind === 'est' && r && typeof W._gcOpenEstimateObj === 'function') { W._gcOpenEstimateObj(r); return true; }   /* the app's own way (the tab, the record, edit mode) */
    if (s(m.P) !== v) { if (typeof W._setView === 'function') W._setView(v); else m.D(v); }
    m.Pe(r || { id: id }); m.Ae(kind === 'est' ? 'edit' : null); return true;
  }
  if (!CTL) return false;
  if (kind === 'lead') { CTL.sBi(null); CTL.sBee(null); CTL.sBv('leads'); L.last = 'B'; later(function(){ try { if (typeof W._gcOpenLead === 'function') { L.last = 'B'; L.enter('B'); W._gcOpenLead(id); } } finally { L.enter('main'); } }, 60); return true; }
  CTL.sBv(v); CTL.sBi(r || { id: id }); CTL.sBee(kind === 'est' ? 'edit' : null); return true;
}
function swap(){
  var m = L.main; if (!m || !CTL) return;
  var a = { P: s(m.P), be: m.be || null, ee: m.ee || null }, b = { P: CTL.bv, be: CTL.bi, ee: CTL.bee };
  if (a.P === 'estbuilder') { var be0 = builderEst(), r0 = be0 ? findRec('est', be0) : null; a = r0 ? { P: 'estimates', be: r0, ee: 'edit' } : { P: 'estimates', be: null, ee: null }; }
  if (!allowed(b.P) || !allowed(a.P)) return;
  asMain();
  if (b.P === 'estimates' && b.be && b.ee === 'edit' && typeof W._gcOpenEstimateObj === 'function') W._gcOpenEstimateObj(b.be);
  else { if (typeof W._setView === 'function') W._setView(b.P); else m.D(b.P); m.Pe(b.be); m.Ae(b.ee); }
  CTL.sBv(a.P); CTL.sBi(a.be); CTL.sBee(a.ee);
}
function asMain(){ L.last = 'main'; L.enter('main'); }
function wideNow(){
  /* the narrowest of the window, the page and the screen (a phone showing the "desktop site" still has a phone's screen) */
  var w = W.innerWidth || 0;
  try { var c = D.documentElement && D.documentElement.clientWidth; if (c && c < w) w = c; } catch (e) {}
  try { var sw = W.screen && W.screen.width; if (sw && sw < w) w = sw; } catch (e) {}
  return w >= MINW;
}
function firstOther(v){ var t = tabs().map(function(x){ return x.id; }); var pref = v === 'projects' ? ['estimates', 'leads', 'schedule'] : ['projects', 'estimates', 'leads']; for (var i = 0; i < pref.length; i++) if (tabOk(pref[i]) && pref[i] !== v) return pref[i]; return t.filter(function(x){ return x !== v; })[0] || t[0] || ''; }
function open(){
  if (!CTL || !L.reg) return false;
  if (!wideNow()) { note('Split screen needs a wider screen.'); return false; }
  var p = prefs(), m = L.main || {};
  /* the last two picks, if this person may still open them */
  if (p.a && tabOk(p.a.v)) {
    asMain();
    if (s(m.P) !== p.a.v) { if (typeof W._setView === 'function') W._setView(p.a.v); }
    if (p.a.k && p.a.id && findRec(p.a.k, p.a.id)) openIn('A', p.a.k, p.a.id);
  }
  var bvx = p.b && tabOk(bView(p.b.v)) ? bView(p.b.v) : bView(firstOther(p.a && tabOk(p.a.v) ? p.a.v : s(m.P)));
  CTL.sBv(bvx); CTL.sBi(null); CTL.sBee(null);
  if (p.b && p.b.v === bvx && p.b.k && p.b.id) { var r = findRec(p.b.k, p.b.id); if (r && p.b.k !== 'lead') { CTL.sBi(r); CTL.sBee(p.b.k === 'est' ? 'edit' : null); } }
  if (typeof p.r === 'number' && p.r >= 0.2 && p.r <= 0.8) CTL.sRt(p.r);
  CTL.sOn(true);
  return true;
}
function close(){ if (!CTL) return; CTL.sOn(false); L.on = false; asMain(); }
function note(t){ try { var n = D.createElement('div'); n.setAttribute('data-gc-keep', '1'); n.setAttribute('data-gc-sv-note', '1'); n.textContent = t;
  n.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#1f2937;color:#fff;padding:10px 18px;border-radius:8px;font:13px Inter,Arial,sans-serif;z-index:100300;max-width:90vw;text-align:center';
  D.body.appendChild(n); later(function(){ try { n.remove(); } catch (e) {} }, 3500); } catch (e) {} }

/* ══ ↗ in the job / estimate headers (React) and the lead drawer (DOM) ══ */
var BTN_STYLE = { border: '1px solid #d1d5db', background: '#fff', color: '#1f2937', borderRadius: 6, padding: '3px 10px', fontSize: 10, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' };
function tabBtn(e, kind, rec){
  try {
    if (!e || !rec || !rec.id) return null;
    var v = kind === 'job' ? 'projects' : kind === 'est' ? 'estimates' : 'leads';
    return e.jsx('button', { type: 'button', 'data-gc-sv-newtab': kind, title: 'Open this ' + (kind === 'job' ? 'job' : kind === 'est' ? 'estimate' : 'lead') + ' in a new browser tab',
      style: Object.assign({}, BTN_STYLE, kind === 'est' ? { marginLeft: 8, marginBottom: 10, fontSize: 11, padding: '4px 10px' } : {}),
      onClick: function(ev){ try { ev.stopPropagation(); } catch (x) {} openNewTab(v, kind, rec.id); }, children: '↗ Open in new tab' }, 'gc-sv-newtab');
  } catch (x) { return null; }
}
/* the Estimates builder's bar (a page screen, not React): ↗ for the estimate open in it */
function estBarBtn(bar, rec){
  try {
    if (!bar) return;
    var id = s(rec && rec.id) || builderEst(), b = bar.querySelector('[data-gc-sv-newtab="est"]');
    if (!id) { if (b) b.remove(); return; }
    if (b) { if (b.getAttribute('data-id') !== id) b.setAttribute('data-id', id); return; }   /* the same button: a click is never lost to a redraw */
    css();
    b = D.createElement('button'); b.type = 'button'; b.className = 'gc-sv-btn gc-sv-eb'; b.setAttribute('data-gc-sv-newtab', 'est'); b.setAttribute('data-id', id);
    b.title = 'Open this estimate in a new browser tab'; b.textContent = '↗ Open in new tab';
    b.addEventListener('click', function(ev){ ev.stopPropagation(); ev.preventDefault(); openNewTab('estimates', 'est', b.getAttribute('data-id')); });
    bar.appendChild(b);
  } catch (x) {}
}
function leadBtn(d, l){
  try {
    if (!d || !l || !l.id || d.querySelector('.gc-sv-lt')) return;
    var w = D.createElement('div'); w.className = 'gc-sv-lt'; css();
    w.innerHTML = '<button type="button" class="gc-sv-btn" data-gc-sv-newtab="lead" data-id="' + esc(l.id) + '" title="Open this lead in a new browser tab">↗ Open in new tab</button>';
    w.firstChild.addEventListener('click', function(ev){ ev.stopPropagation(); ev.preventDefault(); openNewTab('leads', 'lead', l.id); });
    d.insertBefore(w, d.firstChild);
  } catch (x) {}
}

/* ══ 💎 menu: ⧉ Split screen · ↗ Open in new tab ══ */
var ITEM_CSS = 'display:flex;align-items:center;gap:10px;padding:10px;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600;color:#1f2937;border-bottom:1px solid #f1f5f9;';
function hubBox(){
  var box = D.createElement('div'); box.id = 'gc-sv-hub';
  var wide = wideNow(), isOn = !!(CTL && CTL.on && L.on);
  var items = [];
  if (!wide) items.push({ id: 'gc-sv-hub-split', ic: '⧉', l: 'Split screen needs a wider screen', off: true });
  else items.push({ id: 'gc-sv-hub-split', ic: '⧉', l: isOn ? 'Close split screen' : 'Split screen', run: function(){ if (isOn) close(); else open(); } });
  items.push({ id: 'gc-sv-hub-newtab', ic: '↗', l: 'Open in new tab', run: function(){ var c = currentUrlArgs(); openNewTab(c.v, c.k, c.id); } });
  items.forEach(function(it){
    var el = D.createElement('div'); el.id = it.id; el.className = 'gc-hub-item'; el.setAttribute('data-label', it.l);
    el.style.cssText = ITEM_CSS + (it.off ? 'cursor:default;color:#6b7280;font-weight:500;' : '');
    if (it.off) el.setAttribute('aria-disabled', 'true');
    el.innerHTML = '<span class="gc-hub-icon" style="font-size:18px">' + it.ic + '</span><span>' + esc(it.l) + '</span>';
    el.addEventListener('click', function(ev){
      if (it.off) { ev.stopPropagation(); return; }
      try { if (typeof W._gcCloseHub === 'function') W._gcCloseHub(); } catch (e) {}
      try { it.run(); } catch (e) { warn(e); }
    });
    box.appendChild(el);
  });
  return box;
}
function place(panel){
  try {
    if (!panel || !panel.isConnected) return;
    var old = panel.querySelector('#gc-sv-hub'); if (old) old.remove();
    var box = hubBox();
    var after = panel.querySelector('#gc-dm-shortcuts');
    if (after && after.parentNode === panel) { panel.insertBefore(box, after.nextSibling); return; }
    var first = null; for (var c = panel.firstChild; c; c = c.nextSibling) { if (c.classList && c.classList.contains('gc-hub-sec')) { first = c; break; } }
    if (first) panel.insertBefore(box, first); else panel.appendChild(box);
  } catch (e) { warn(e); }
}
D.addEventListener('gc-hub-open', function(ev){
  var p = ev && ev.detail && ev.detail.panel; if (!p) p = D.querySelector('.gc-hub-panel');
  place(p); later(function(){ if (!(p && p.querySelector('#gc-sv-hub'))) place(p); }, 0);
  later(function(){ if (p && p.isConnected) { var b = p.querySelector('#gc-sv-hub'), d = p.querySelector('#gc-dm-shortcuts'); if (!b || (d && b.previousSibling !== d)) place(p); } }, 320);
});

/* ══ one sync tab ════════════════════════════════════════════════════════════════════════════════════════ */
var LK = 'gc_sync_leader_v1';
var LOCKS = !!(W.navigator && navigator.locks && typeof navigator.locks.request === 'function' && typeof navigator.locks.query === 'function');
var TS = { id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), leader: false, since: 0, gestAt: 0, log: [],
  held: { reads: 0, writes: 0 }, heldSince: 0, claims: 0, catchups: 0, alive: { ids: {}, at: 0, busy: false } };
if (LOCKS) { try { navigator.locks.request('gc-tab-' + TS.id, function(){ return new Promise(function(){}); }); } catch (e) { LOCKS = false; } }
/* where Web Locks are missing (an http:// address), the sync tab answers a ping on a BroadcastChannel — asked only when needed */
var BC = null; try { if (typeof BroadcastChannel === 'function') BC = new BroadcastChannel('gc-sync-tabs-v1'); } catch (e) { BC = null; }
var LIVE = LOCKS || !!BC;
if (BC) BC.onmessage = function(m){
  var d = m && m.data || {}; if (!d || d.from === TS.id) return;
  if (d.t === 'ping' && d.to === TS.id) { try { BC.postMessage({ t: 'pong', from: TS.id, to: d.from }); } catch (e) {} }
  else if (d.t === 'pong' && d.to === TS.id) { var A = TS.alive; A.ids = {}; A.ids[d.from] = 1; A.at = Date.now(); A.busy = false; }
};
function readL(){ try { return JSON.parse(localStorage.getItem(LK) || 'null'); } catch (e) { return null; } }
/* the sync tab stamps the record as it syncs (its own reads, no timer); a record older than STALE is checked once:
   is that tab still open (Web Locks, or a ping on the BroadcastChannel) — if not, this tab takes over */
var STALE = 90000;
function stale(r){ return !r || Date.now() - (+r.at || 0) > STALE; }
function stamp(){ try { var r = readL(); if (r && r.id === TS.id && Date.now() - (+r.at || 0) > 5000) localStorage.setItem(LK, JSON.stringify({ id: TS.id, at: Date.now(), why: s(r.why) })); } catch (e) {} }
function refreshAlive(){
  var A = TS.alive; if (!LIVE || A.busy || Date.now() - A.at < 10000) return;
  A.busy = true;
  if (!LOCKS) {
    var r0 = readL(); if (!r0 || !r0.id || r0.id === TS.id) { A.busy = false; return; }
    try { BC.postMessage({ t: 'ping', from: TS.id, to: r0.id }); } catch (e) { A.busy = false; return; }
    later(function(){ if (!A.busy) return; A.busy = false; A.ids = {}; A.at = Date.now(); var r = readL(); if (r && r.id === r0.id && stale(r)) claim('the sync tab did not answer'); }, 5000);
    return;
  }
  navigator.locks.query().then(function(q){
    var ids = {}; arr(q && q.held).forEach(function(l){ var m = /^gc-tab-(.+)$/.exec(s(l && l.name)); if (m) ids[m[1]] = 1; });
    A.ids = ids; A.at = Date.now(); A.busy = false;
    var r = readL(); if (r && r.id && r.id !== TS.id && !ids[r.id] && stale(r)) claim('the sync tab was closed');
  }, function(){ A.busy = false; });
}
function claim(why){
  var r = readL(), was = TS.leader;
  if (!r || r.id !== TS.id || Date.now() - (+r.at || 0) > 60000) { try { localStorage.setItem(LK, JSON.stringify({ id: TS.id, at: Date.now(), why: s(why).slice(0, 40) })); } catch (e) {} }
  TS.leader = true; if (!was) { TS.since = Date.now(); TS.claims++; TS.log.push([new Date().toISOString().slice(11, 19), s(why)]); if (TS.log.length > 8) TS.log.shift(); }
  /* caught up once with what this tab held back while another tab synced (an event, not a timer) */
  if (!was && TS.held.reads + TS.held.writes > 0) {
    TS.held = { reads: 0, writes: 0 }; TS.catchups++;
    try { var f = W._gcPullChanged || W._gcPullNow; if (typeof f === 'function') Promise.resolve(f()).catch(function(){}); } catch (e) {}
    try { if (W._gcSyncQ && typeof W._gcSyncQ.flush === 'function') Promise.resolve(W._gcSyncQ.flush()).catch(function(){}); } catch (e) {}
  }
}
function follower(){
  if (!LIVE) return false;
  var r = readL();
  if (!r || !r.id) { claim('no sync tab'); return false; }
  if (r.id === TS.id) { TS.leader = true; return false; }
  if (stale(r)) refreshAlive();
  if (TS.leader) { TS.leader = false; TS.heldSince = Date.now(); TS.log.push([new Date().toISOString().slice(11, 19), 'follows ' + r.id]); if (TS.log.length > 8) TS.log.shift(); }
  return true;
}
function used(ev){ if (ev && ev.isTrusted === false) return; TS.gestAt = Date.now(); if (!TS.leader || (readL() || {}).id !== TS.id) claim('used'); }
['pointerdown', 'keydown', 'touchstart'].forEach(function(t){ try { W.addEventListener(t, used, true); } catch (e) {} });
W.addEventListener('focus', function(){ claim('focus'); });
D.addEventListener('visibilitychange', function(){ try { if (!D.hidden && D.hasFocus && D.hasFocus()) claim('shown'); } catch (e) {} });
W.addEventListener('pagehide', function(){ try { var r = readL(); if (r && r.id === TS.id) localStorage.removeItem(LK); } catch (e) {} });
(function boot(){
  var r = readL();
  var focused = false; try { focused = !!(D.hasFocus && D.hasFocus()); } catch (e) {}
  if (!LIVE || !r || !r.id || r.id === TS.id || focused) claim('opened'); else refreshAlive();
})();
/* a tap / key in THIS tab in the last minute: the save the person just made here goes up even if they switched tabs at once.
   (Not the app's "manual save" flags: background repairs set those too, and a held push leaves them set.) */
function personHere(){ return Date.now() - TS.gestAt < 60000; }
function readPass(){ return personHere(); }   /* never stricter than writePass: an upload's read-before-write is never held while the upload goes */
function writePass(u, init){
  if (personHere()) return true;
  try { var b = init && init.body; if (typeof b === 'string' && /"key"\s*:\s*"_probe/.test(b)) return true; } catch (e) {}
  if (/[?&]key=eq\._probe/.test(u)) return true;
  return false;
}
function held(kind){ TS.held[kind]++; if (!TS.heldSince) TS.heldSince = Date.now(); return Promise.resolve(new Response(null, { status: 503, statusText: 'paused (another tab of the CRM syncs)' })); }
(function wrapFetch(){
  var F0 = W.fetch; if (typeof F0 !== 'function' || F0.__gcSv) return;
  var f = function(input, init){
    try {
      var u = typeof input === 'string' ? input : (input && input.url) || String(input || '');
      if (/\/rest\/v1\/gc_kv(\?|$)/.test(u)) {
        var m = String((init && init.method) || (input && typeof input === 'object' && input.method) || 'GET').toUpperCase();
        var rd = m === 'GET' || m === 'HEAD';
        if (follower()) {
          if (rd && !readPass()) return held('reads');
          if (!rd && !writePass(u, init)) return held('writes');
        }
        else stamp();
      }
    } catch (e) {}
    return F0.apply(this, arguments);
  };
  f.__gcSv = true; f.__orig = F0;
  W.fetch = f;
})();
W._gcTabSync = {
  id: function(){ return TS.id; }, isLeader: function(){ return !follower(); }, claim: function(){ claim('asked'); return TS.id; },
  state: function(){ var r = readL(); return { id: TS.id, leader: !follower(), leaderId: r && r.id || '', locks: LOCKS, live: LIVE, held: Object.assign({}, TS.held), claims: TS.claims, catchups: TS.catchups, gestAt: TS.gestAt, log: TS.log.slice() }; }
};

W._gcSplit = {
  open: open, close: close, swap: swap, pick: pick, openIn: openIn, url: url, openNewTab: openNewTab, tabBtn: tabBtn, leadBtn: leadBtn, estBarBtn: estBarBtn,
  isOn: function(){ return !!L.on; }, wide: wideNow, tabs: function(){ return tabs().map(function(t){ return t.id; }); },
  state: function(){ var m = L.main || {}; return { on: !!(CTL && CTL.on), live: !!L.on, a: { v: s(m.P), item: itemOf(m) }, b: CTL ? { v: CTL.bv, item: itemOf({ P: CTL.bv, be: CTL.bi, ee: CTL.bee }) } : null, ratio: CTL ? CTL.rt : 0.5, prefs: prefs() }; }
};
try { console.log('[GC] ⧉ Split screen (💎), ↗ Open in new tab, one sync tab (patch SPLITVIEW) — _gcSplit.state(), _gcTabSync.state()'); } catch (e) {}
})();
</script>
