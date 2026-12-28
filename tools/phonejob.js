/* __GC_PATCH_PHONEJOB__ — on a phone, in the phone app, a job always opens the simple phone job screen.   (patch PHONEJOB, tools/patch_PHONEJOB.py)
   Owner 12/19 ("This looks like the app but it also looks like desktop version in the app… The app is simple"): some taps on the phone
   (the 📌 Follow-up To-Do card's Open, To-Do rows, links that call the CRM's _navToJob / _openJobDetail, a Jobs view that remembered the
   last job) put the DESKTOP job page (← All Projects, Generate Proposal, Edit Project, the money tiles, the tab strip) inside the phone
   app. Now, at phone width in the phone app (html._fieldmode, 700 px wide or less):
     • window._navToJob(pid) and window._openJobDetail(job) open the phone job screen (window._gcJobDashboard) instead;
     • if the desktop job page still shows up on its own (a view that remembered a job), it is closed (its own ← All Projects) and the
       phone job screen opens for that job;
     • the phone job screen gets one clearly labeled link at the bottom, "🖥 Open the full job page", which opens the desktop job page on
       purpose (nothing bounces it back while the person is on it).
   The desktop (wider than 700 px, or not in the phone app) is unchanged: nothing here runs there. No buttons are added to or removed
   from the desktop job page. */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_PHONEJOB__) return; W.__GC_PATCH_PHONEJOB__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var RI = W.__GC_REAL_SETINTERVAL__ || W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function warn(e){ try { console.warn('[GC PHONEJOB]', e && e.message || e); } catch (x) {} }
var MAXW = 700;
function phoneApp(){ try { return D.documentElement.classList.contains('_fieldmode') && (W.innerWidth || 9999) <= MAXW; } catch (e) { return false; } }
function projects(){ try { return (W._crm && W._crm.projects) || []; } catch (e) { return []; } }
function proj(id){ id = s(id); if (!id) return null; var l = projects(); for (var i = 0; i < l.length; i++) if (l[i] && s(l[i].id) === id) return l[i]; return null; }
function byName(n){ n = s(n); if (!n) return null; var best = null, tie = false; projects().forEach(function(p){ if (!p || !p.id || s(p.name) !== n) return; if (best) tie = true; else best = p; }); return best && !tie ? best : null; }
function pidOf(a){ if (a == null) return ''; if (typeof a === 'object') return s(a.id); return s(a); }
function fieldUp(){ return !!(D.getElementById('_gcJobDash') || D.getElementById('_gcJobPick') || D.getElementById('_gcFieldHomeOv')); }
function curPid(){ var j = W._gcCurrentJob; return j && typeof j === 'object' ? s(j.id) : s(j); }
function dashFor(pid){ return !!D.getElementById('_gcJobDash') && (!pid || curPid() === s(pid)); }

/* the full page, asked for on purpose (🖥 Open the full job page) */
var FULL = { pid: '', at: 0, gone: 0 };
function fullFor(pid){ return !!FULL.pid && (!pid || FULL.pid === s(pid)); }

/* the phone job screen */
var IN = false, OPENS = 0;
function openDash(pid){
  if (typeof W._gcJobDashboard !== 'function') return false;
  IN = true; OPENS++;
  try { W._gcJobDashboard(pid); } catch (e) { warn(e); } finally { IN = false; }
  /* a caller that switches the view right after (…_setView('projects')) can take it down: put it back */
  [350, 1000].forEach(function(ms){ later(function(){ try { if (phoneApp() && !fullFor(pid) && !fieldUp() && proj(pid)) { IN = true; try { W._gcJobDashboard(pid); } finally { IN = false; } } } catch (e) { warn(e); } }, ms); });
  return true;
}
function wants(pid){ return !IN && !!pid && phoneApp() && !fullFor(pid) && !!proj(pid) && typeof W._gcJobDashboard === 'function'; }

/* window._openJobDetail (the CRM sets it again on every screen change) and window._navToJob: each function put there is wrapped */
function hook(name){
  function mk(fn){
    var w = function(arg){
      var pid = pidOf(arg);
      try { if (wants(pid) && !dashFor(pid)) { openDash(pid); return; } } catch (e) { warn(e); }
      return fn.apply(this, arguments);
    };
    w.__gcPJ = true; w.__gcPJraw = fn; return w;
  }
  var cur = typeof W[name] === 'function' ? mk(W[name]) : W[name];
  try {
    Object.defineProperty(W, name, { configurable: true, enumerable: true,
      get: function(){ return cur; },
      set: function(v){ cur = (typeof v === 'function' && !v.__gcPJ) ? mk(v) : v; } });
  } catch (e) { warn(e); }
}
hook('_openJobDetail');
hook('_navToJob');

/* the desktop job page on the screen in the phone app (nothing of the phone app over it): close it, open the phone job screen */
function deskJob(){
  var m = D.querySelector('#root main') || D.querySelector('main'); if (!m) return null;
  var bs = m.getElementsByTagName('button');
  for (var i = 0; i < bs.length && i < 120; i++) {
    var b = bs[i];
    if (!/^\s*\u2190\s*All Projects\s*$/.test(b.textContent || '') || !b.getClientRects().length) continue;
    var hd = b.nextElementSibling, h1 = (hd && hd.querySelector && hd.querySelector('h1')) || m.querySelector('h1');
    var name = h1 ? s(h1.textContent) : '', op = W._gcOpenProject, p = null;
    if (op && typeof op === 'object' && op.id && proj(op.id) && s(proj(op.id).name) === name) p = proj(op.id);
    if (!p) p = byName(name);
    if (!p) { var sp = ''; try { sp = sessionStorage.getItem('grayco_openpid') || ''; } catch (e) {} if (sp && proj(sp) && (!name || s(proj(sp).name) === name)) p = proj(sp); }
    return { back: b, p: p, name: name };
  }
  return null;
}
function net(){
  if (!phoneApp()) { FULL.pid = ''; return; }
  var j = deskJob();
  if (FULL.pid) {
    /* the person left the full page (another job, the list, another screen): back to normal */
    if (j && j.p && s(j.p.id) === FULL.pid) { FULL.gone = 0; return; }
    if (Date.now() - FULL.at < 3000) return;
    if (!FULL.gone) { FULL.gone = Date.now(); return; }
    if (Date.now() - FULL.gone < 1200) return;
    FULL.pid = ''; FULL.gone = 0;
  }
  if (!j || fieldUp()) return;
  try { j.back.click(); } catch (e) { warn(e); }
  if (j.p) openDash(j.p.id); else if (typeof W._gcJobPicker === 'function') { try { W._gcJobPicker(); } catch (e) { warn(e); } }
}
RI.call(W, function(){ try { if (!D.hidden) net(); } catch (e) { warn(e); } }, 400);

/* 🖥 Open the full job page — at the bottom of the phone job screen */
function openFull(pid){
  var p = proj(pid); if (!p) return;
  FULL = { pid: s(p.id), at: Date.now(), gone: 0 };
  try { var d = D.getElementById('_gcJobDash'); if (d) d.remove(); } catch (e) {}
  try { var h = D.getElementById('_gcJobPick'); if (h) h.remove(); } catch (e) {}
  try { var f = D.getElementById('_gcFieldHomeOv'); if (f) f.remove(); } catch (e) {}
  try { if (typeof W._navToJob === 'function') W._navToJob(p.id); else { if (W._setView) W._setView('projects'); if (W._openJobDetail) W._openJobDetail(p); } } catch (e) { warn(e); }
  /* patch FULLJOB: the list came first on a slow phone and the job never opened: asked again until it is there */
  var at = FULL.at, n = 0, stop = 0; D.addEventListener('pointerdown', function(){ stop = 1; }, { capture: true, once: true });
  (function again(){ later(function(){ var j = deskJob(); if (stop || FULL.at !== at || !FULL.pid || (j && j.p && s(j.p.id) === s(p.id)) || ++n > 8) return; FULL.gone = 0;
    try { if (W._openJobDetail) W._openJobDetail(proj(pid) || p); } catch (e) { warn(e); } again(); }, 700); })();
}
function addLink(){
  var ov = D.getElementById('_gcJobDash'); if (!ov || !phoneApp()) return;
  var pid = curPid(); if (!pid || !proj(pid)) return;
  var have = ov.querySelector('[data-pj-full]');
  if (have) { if (have.getAttribute('data-pj-full') !== pid) have.setAttribute('data-pj-full', pid); return; }
  /* the screen's scrolling body (the tallest scrolling child), else the screen itself */
  var host = null, best = 0;
  Array.prototype.forEach.call(ov.querySelectorAll('div'), function(e){ try { var cs = getComputedStyle(e); if (!/(auto|scroll)/.test(cs.overflowY)) return; var h = e.getBoundingClientRect().height; if (h > best) { best = h; host = e; } } catch (x) {} });
  host = host || ov;
  var w = D.createElement('div'); w.className = 'gc-pj-fullrow gc-fs-show';   /* gc-fs-show: the simple job screen's own "always on view" class (patch FIELDSIMPLE hides the rest) */ w.style.cssText = 'margin:18px 0 8px;padding:0 2px;text-align:center';
  w.innerHTML = '<button type="button" data-pj-full="' + pid.replace(/"/g, '&quot;') + '" style="display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:10px 16px;border-radius:12px;border:1px solid #cbd5e1;background:#fff;color:#1d4ed8;font:700 15px Inter,-apple-system,sans-serif;cursor:pointer">🖥 Open the full job page</button>' +
    '<div style="margin-top:6px;color:#64748b;font:12px Inter,-apple-system,sans-serif">The desktop page with every office button</div>';
  host.appendChild(w);
}
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-pj-full]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  openFull(b.getAttribute('data-pj-full'));
}, true);
/* the screen is drawn (and redrawn) by many hands: look for it after each draw */
(function wrapDash(){
  var f = W._gcJobDashboard;
  if (typeof f !== 'function') { later(wrapDash, 500); return; }
  if (f.__gcPJD) return;
  var w = function(){ var r = f.apply(this, arguments); [0, 300, 1200].forEach(function(ms){ later(function(){ try { addLink(); } catch (e) { warn(e); } }, ms); }); return r; };
  try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
  w.__gcPJD = true; W._gcJobDashboard = w;
})();
/* a new phone job screen, or one redrawn in place: the link comes back */
var WATCHED = null, LQ = false;
function linkSoon(){ if (LQ) return; LQ = true; later(function(){ LQ = false; try { addLink(); } catch (e) { warn(e); } }, 60); }
function watch(){
  var ov = D.getElementById('_gcJobDash'); if (!ov || ov === WATCHED || !phoneApp()) return;
  WATCHED = ov;
  try { new MutationObserver(function(){ if (ov.isConnected && !ov.querySelector('[data-pj-full]')) linkSoon(); }).observe(ov, { childList: true, subtree: true }); } catch (e) {}
  linkSoon();
}
try { new MutationObserver(function(){ if (D.getElementById('_gcJobDash')) watch(); }).observe(D.body, { childList: true }); } catch (e) {}

W._gcPhoneJob = { phoneApp: phoneApp, openFull: openFull, open: openDash, full: function(){ return FULL.pid; }, opens: function(){ return OPENS; } };
try { console.log('[GC] 📱 PHONEJOB: a job on the phone opens the phone job screen (🖥 Open the full job page for the desktop one)'); } catch (e) {}
})();
