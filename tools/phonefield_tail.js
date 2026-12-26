/* __GC_PATCH_PHONEFIELD__ (owner 12/12) — the 💎 menu on the phone / in Field view shows only the field things:
   • big tiles, each one an action the app already has, gated the way that action is gated (by role — never by a name):
     📤 Upload files to a job · 📸 Photo to a job · 📄 Job docs / plans · 📒 Daily log / voice log · 🧾 Snap a receipt · 🛠 Schedule work ·
     📅 New appointment · ☐ Punch item · 🧭 Directions to today's job · 📞 Call / text the customer (opens the phone's dialer / messages —
     nothing is ever sent by the app) · 📦 Materials request · 🦺 Safety / incident · 🆘 Report a problem;
   • a short list: 📅 My schedule · 💬 Messages · ☑ To-dos;
   • everything else (the desktop tools) under a collapsed "🖥 All desktop tools ▸" — the same 💎 panel the desk shows, unchanged;
   • ✏️ Pick my buttons: each person picks / orders their tiles (kept per person on this device, like the CRM's own tab choices);
     "Reset" goes back to the role's defaults.
   The desktop 💎 menu is not touched: this only answers the Field 💎 (html._fieldmode). No timer, no cloud call, no dialogs. */
(function(W, D){
'use strict';
if (W.__gcPhoneField) return; W.__gcPhoneField = 1;
function s(v){ return v == null ? '' : String(v); }
function low(v){ return s(v).trim().toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC] PHONEFIELD', e); } catch (x) {} }
function C(){ return W._crm || {}; }
function RA(){ return W._gcRA || null; }
function FLD(){ return W._gcField || null; }
function TL(){ return W._gcFieldTools || null; }
function PMF(){ return W._gcPmField || null; }
function proj(id){ return arr(C().projects).filter(function(p){ return p && s(p.id) === s(id); })[0] || null; }
function today(){ try { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) { return new Date().toISOString().slice(0, 10); } }
function fieldOn(){ return D.documentElement.classList.contains('_fieldmode'); }
function app(){ try { return s(RA() && RA().app()); } catch (e) { return ''; } }
function rk(){ try { return s(FLD() && FLD().state().rk); } catch (e) { return ''; } }
function myEmail(){ try { var A = W.__GC_AUTH__, e = A && A.email; return low(typeof e === 'function' ? e() : e); } catch (x) { return ''; } }
function myName(){ try { var p = PMF() && PMF().state(); if (p && p.me) return s(p.me); } catch (e) {} try { return s(FLD() && FLD().state().me); } catch (e) { return ''; } }
function raShown(id){ try { var r = RA(); return !!(r && typeof r.shown === 'function' && r.shown(id)); } catch (e) { return false; } }
function raRun(id, pid){ try { var r = RA(); return !!(r && r.run && r.run(id, pid)); } catch (e) { warn(e); return false; } }
function roleTools(){ try { return arr(FLD() && FLD().roleTools()); } catch (e) { return []; } }
function hasTool(id){ return roleTools().indexOf(id) >= 0; }
function tool(id, pid){ try { if (TL() && TL().run(id, pid)) return true; } catch (e) { warn(e); } toast('That is not on this phone yet.'); return false; }
function myJobs(){ var L = []; try { L = arr(FLD() && FLD().jobs()); } catch (e) {} if (!L.length) try { L = arr(PMF() && PMF().myJobs && PMF().myJobs()); } catch (e) {} return L.filter(function(p){ return p && !p.deleted; }); }
/* the PM-type Home (patch PMFIELD's dashboard): Construction / Insurance PM, the admin, a commission Mitigation / Environmental PM */
function pmHome(){
  var p = PMF(); if (!p) return false;
  try { if (p.state().off) return false; } catch (e) { return false; }
  var a = app(); if (a === 'pm' || a === 'admin' || a === 'ins') return true;
  if (a === 'mit' || a === 'env' || a === 'dual') { try { return p.state().payKind === 'commission'; } catch (e) { return false; } }
  return false;
}
/* an APM / superintendent: the jobs he runs (patch HOMEDUP — he adds to their schedule) */
function crewJobs(){ try { var H = W._gcHomeDup, m = H && H.me ? H.me() : null; return m ? arr(H.crewJobs(m.name, m.email)) : []; } catch (e) { return []; } }

/* ═════ the tiles ═════ */
var TILES = [
  { id: 'upload', ic: '📤', l: 'Upload files to a job', sub: 'Any file — pick the job', ok: function(){ return typeof W._gcFieldUpload === 'function'; }, run: function(){ W._gcFieldUpload(); } },
  { id: 'postother', ic: '＋', l: 'Post on another job', sub: 'A job that is not yours', ok: function(){ return !!(W._gcPostOther && W._gcPostOther.on()); }, run: function(){ W._gcPostOther.open(); } },   /* patch PMOWNWORK */
  { id: 'photo', ic: '📸', l: 'Photo to a job', sub: 'The camera — pick the job', ok: function(){ return raShown('camera'); }, run: function(){ raRun('camera'); } },
  { id: 'docs', ic: '📄', l: 'Job docs / plans', sub: 'Plans · papers · job info', ok: function(){ return hasTool('info') || hasTool('plans'); },
    run: function(){ pick('📄 Job docs / plans', function(p){ var n = 0; try { n = FLD().plansN ? +FLD().plansN(p.id) || 0 : 0; } catch (e) {} if (n && hasTool('plans')) tool('plans', p.id); else tool('info', p.id); }); } },
  { id: 'log', ic: '📒', l: 'Daily log / voice log', sub: 'What happened on the job today', ok: function(){ return (raShown('log') && !!W._gcFP) || hasTool('voice'); },
    run: function(){ pick('📒 Daily log', function(p){ logChoice(p); }); } },
  { id: 'receipt', ic: '🧾', l: 'Snap a receipt', sub: 'Expense + photo on a job', ok: function(){ return raShown('receipt'); }, run: function(){ raRun('receipt'); } },
  { id: 'work', ic: '🛠', l: 'Schedule work', sub: 'A crew or sub on a job', ok: function(){ return pmHome() || (crewJobs().length > 0 && !!(W._gcJobInfo && W._gcJobInfo.sched)); },
    run: function(){ if (pmHome()) { PMF().work(); return; } pick('🛠 Schedule work', function(p){ W._gcJobInfo.sched(p.id); }, crewJobs()); } },
  { id: 'appt', ic: '📅', l: 'New appointment', sub: 'Estimate · inspection · walkthrough', ok: pmHome, run: function(){ PMF().appt(); } },
  { id: 'punch', ic: '☐', l: 'Punch item', sub: 'Add to the job\'s punch list', ok: function(){ return hasTool('punch'); }, run: function(){ pick('☐ Punch item', function(p){ tool('punch', p.id); }); } },
  { id: 'nav', ic: '🧭', l: 'Directions to today\'s job', sub: 'Opens your maps app', ok: function(){ return hasTool('nav'); }, run: function(){ directions(); } },
  { id: 'call', ic: '📞', l: 'Call / text the customer', sub: 'Opens your phone — nothing is sent', ok: function(){ return hasTool('call'); }, run: function(){ pick('📞 Call / text the customer', callSheet); } },
  { id: 'mat', ic: '📦', l: 'Materials request', sub: 'Ask for materials on a job', ok: function(){ return hasTool('mat'); }, run: function(){ pick('📦 Materials request', function(p){ tool('mat', p.id); }); } },
  { id: 'safety', ic: '🦺', l: 'Safety / incident', sub: 'Report an incident or near miss', ok: function(){ return hasTool('safety'); }, run: function(){ pick('🦺 Safety / incident', function(p){ tool('safety', p.id); }); } },
  { id: 'problem', ic: '🆘', l: 'Report a problem', sub: 'Something is wrong / a question', ok: function(){ return !!(W._gcReportProb && W._gcReportProb.open); }, run: function(){ W._gcReportProb.open(); } }
];
var LIST = [
  { id: 'sched', ic: '📅', l: 'My schedule', ok: function(){ try { return !!(PMF() && PMF().open && !PMF().state().off); } catch (e) { return false; } }, run: function(){ PMF().open({ reset: true }); } },
  { id: 'msgs', ic: '💬', l: 'Messages', ok: function(){ return raShown('msgs'); }, run: function(){ raRun('msgs'); } },
  { id: 'todo', ic: '☑', l: 'To-dos', ok: function(){ return raShown('todo'); }, run: function(){ raRun('todo'); } },
  { id: 'mymail', ic: '📧', l: 'My email', ok: function(){ return !!(W._gcMyEmail && W._gcMyEmail.can()); }, run: function(){ W._gcMyEmail.open(); } }   /* patch MYEMAIL */
];
/* the role's defaults (then only what the person's role may use — each tile's own gate) */
var ALL = TILES.map(function(t){ return t.id; });
var DEF = {
  admin: ALL, pm: ALL, ins: ALL, mit: ALL, env: ALL, dual: ALL,
  crew: ['upload', 'photo', 'docs', 'log', 'receipt', 'work', 'punch', 'nav', 'call', 'mat', 'safety', 'problem'],
  clean: ['photo', 'upload', 'docs', 'log', 'receipt', 'nav', 'call', 'safety', 'problem'],
  est: ['upload', 'photo', 'docs', 'appt', 'nav', 'call', 'receipt', 'problem'],
  office: ['upload', 'photo', 'docs', 'receipt', 'appt', 'call', 'problem']
};
function tileOf(id){ return TILES.filter(function(t){ return t.id === id; })[0] || null; }
function allowed(t){ try { return !!t.ok(); } catch (e) { return false; } }
function prefKey(){ return 'gc_fieldmenu_' + (myEmail() || low(myName()) || 'me'); }
function readPref(){ try { var v = JSON.parse(localStorage.getItem(prefKey()) || 'null'); return v && Array.isArray(v.on) ? v : null; } catch (e) { return null; } }
function writePref(v){ try { if (v) localStorage.setItem(prefKey(), JSON.stringify(v)); else localStorage.removeItem(prefKey()); return true; } catch (e) { return false; } }
function defaults(){ var a = app(); return arr(DEF[a] || DEF.crew); }
function chosen(){ var p = readPref(), ids = p ? p.on : defaults(); return ids.map(tileOf).filter(function(t){ return t && allowed(t); }); }

/* ═════ the sheet ═════ */
var CSS_ID = 'gc-pf-css';
function css(){
  if (D.getElementById(CSS_ID)) return;
  var st = D.createElement('style'); st.id = CSS_ID;
  st.textContent = [
    '.gc-pf{position:fixed;left:0;right:0;bottom:var(--gc-pu-tabs,0px);top:calc(env(safe-area-inset-top,0px) + 36px);z-index:100095;background:#fff;color:#111827;border-radius:16px 16px 0 0;box-shadow:0 -8px 30px rgba(15,23,42,.18);display:flex;flex-direction:column;font-family:Inter,-apple-system,sans-serif}',
    '.gc-pf .hd{display:flex;align-items:center;gap:8px;padding:12px 14px 8px;border-bottom:1px solid #eef0f3}',
    '.gc-pf .hd b{font-size:17px;flex:1}',
    '.gc-pf .hd button{background:#f3f4f6;border:0;border-radius:10px;padding:8px 10px;font:700 13px Inter,sans-serif;color:#111827;cursor:pointer;min-height:36px}',
    '.gc-pf .bd{overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px 14px calc(18px + env(safe-area-inset-bottom,0px));flex:1}',
    '.gc-pf-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
    '.gc-pf-t{display:flex;flex-direction:column;align-items:flex-start;gap:4px;text-align:left;background:#f8fafc;border:1px solid #e5e7eb;border-radius:14px;padding:12px;min-height:92px;cursor:pointer;color:#111827;font-family:inherit}',
    '.gc-pf-t .tx{display:flex;flex-direction:column;gap:3px}.gc-pf-t .e{font-size:26px;line-height:1}.gc-pf-t .l{font-weight:800;font-size:14.5px;line-height:1.2}.gc-pf-t small{color:#6b7280;font-size:11.5px;line-height:1.25}',
    '.gc-pf-t[data-pf="upload"]{grid-column:1 / -1;min-height:64px;flex-direction:row;align-items:center;gap:12px;background:#eff6ff;border-color:#bfdbfe}',
    '.gc-pf-sec{margin:16px 2px 6px;font:800 11px Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#6b7280}',
    '.gc-pf-row{display:flex;align-items:center;gap:12px;width:100%;background:#fff;border:0;border-bottom:1px solid #f1f5f9;padding:13px 4px;font:600 15px Inter,sans-serif;color:#111827;text-align:left;cursor:pointer}',
    '.gc-pf-row .e{font-size:20px;width:26px;text-align:center}.gc-pf-row .go{margin-left:auto;color:#9ca3af}',
    '.gc-pf-desk{margin-top:14px;border:1px solid #e5e7eb;border-radius:12px;background:#f9fafb}',
    '.gc-pf-desk>button{display:flex;align-items:center;gap:10px;width:100%;background:none;border:0;padding:13px 12px;font:700 14px Inter,sans-serif;color:#374151;cursor:pointer;text-align:left}',
    '.gc-pf-host .gc-hub-panel{position:static!important;inset:auto!important;max-height:none!important;width:auto!important;max-width:none!important;box-shadow:none!important;border:0!important;border-top:1px solid #e5e7eb!important;border-radius:0 0 12px 12px!important;margin:0!important;transform:none!important;animation:none!important}',
    '.gc-pf-empty{color:#6b7280;font-size:13px;padding:10px 2px}',
    '.gc-pf-ed .it{display:flex;align-items:center;gap:10px;padding:10px 4px;border-bottom:1px solid #f1f5f9;font:600 14.5px Inter,sans-serif}',
    '.gc-pf-ed .it .l{flex:1}.gc-pf-ed .it .tg{width:32px!important;height:32px!important;min-width:32px;border-radius:9px;border:2px solid #cbd5e1!important;background:#fff!important;color:transparent!important;font:900 16px Inter,sans-serif;padding:0}.gc-pf-ed .it .tg.on{background:#2563eb!important;border-color:#2563eb!important;color:#fff!important}',
    '.gc-pf-ed .it button{background:#f3f4f6;border:0;border-radius:8px;width:36px;height:36px;font-size:15px;cursor:pointer}',
    '.gc-pf-acts{display:flex;gap:8px;margin-top:14px}.gc-pf-acts button{flex:1;min-height:44px;border-radius:12px;border:0;font:800 14px Inter,sans-serif;cursor:pointer;background:#f3f4f6;color:#111827}.gc-pf-acts .pri{background:#2563eb;color:#fff}',
    '.gc-pf-pick button{display:block;width:100%;text-align:left;background:#fff;border:0;border-bottom:1px solid #f1f5f9;padding:12px 4px;cursor:pointer;font-family:inherit;color:#111827}',
    '.gc-pf-pick b{display:block;font-size:15px}.gc-pf-pick small{color:#6b7280;font-size:12px}.gc-pf-pick .today{color:#2563eb;font-weight:800;font-size:11px;text-transform:uppercase;letter-spacing:.05em}',
    '.gc-pf-call a{display:block;margin:8px 0;padding:14px;border-radius:12px;text-align:center;text-decoration:none;font:800 15px Inter,sans-serif}',
    '.gc-pf-call .c1{background:#16a34a;color:#fff}.gc-pf-call .c2{background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe}',
    '.gc-pf-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(var(--gc-pu-tabs,0px) + 16px);z-index:100099;background:#fff;color:#111827;border:1px solid #e5e7eb;box-shadow:0 6px 20px rgba(15,23,42,.18);padding:10px 14px;border-radius:12px;font:600 13px Inter,sans-serif;max-width:calc(100% - 32px)}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(st);
}
function toast(m){ try { css(); var t = D.createElement('div'); t.className = 'gc-pf-toast'; t.setAttribute('role', 'status'); t.textContent = m; D.body.appendChild(t); setTimeout(function(){ try { t.remove(); } catch (e) {} }, 3500); } catch (e) {} }
function el(){ return D.getElementById('gc-pf'); }
function closeDesk(){ try { if (D.querySelector('.gc-pf-host .gc-hub-panel') && typeof W._gcCloseHub === 'function') W._gcCloseHub(); } catch (e) {} }
function close(){ closeDesk(); var o = el(); if (o) o.remove(); var p = D.getElementById('gc-pf-sub'); if (p) p.remove(); }
function frame(id, title, body, hdBtns){
  css();
  var o = D.getElementById(id); if (o) o.remove();
  o = D.createElement('div'); o.id = id; o.className = 'gc-pf'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gcnav-ignore', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', title);
  if (id !== 'gc-pf') o.style.zIndex = '100097';
  o.innerHTML = '<div class="hd"><b>' + esc(title) + '</b>' + (hdBtns || '') + '<button type="button" data-pf-x aria-label="Close">✕</button></div><div class="bd">' + body + '</div>';
  D.body.appendChild(o);
  return o;
}
function tileHtml(t){ return '<button type="button" class="gc-pf-t" data-pf="' + t.id + '"><span class="e">' + t.ic + '</span><span class="tx"><span class="l">' + esc(t.l) + '</span>' + (t.sub ? '<small>' + esc(t.sub) + '</small>' : '') + '</span></button>'; }
function open(){
  close();
  var T = chosen(), L = LIST.filter(allowed);
  var h = (T.length ? '<div class="gc-pf-grid">' + T.map(tileHtml).join('') + '</div>' : '<div class="gc-pf-empty">No buttons picked — tap ✏️ Pick my buttons.</div>') +
    (L.length ? '<div class="gc-pf-sec">Quick</div>' + L.map(function(x){ return '<button type="button" class="gc-pf-row" data-pfl="' + x.id + '"><span class="e">' + x.ic + '</span>' + esc(x.l) + '<span class="go">›</span></button>'; }).join('') : '') +
    '<div class="gc-pf-desk"><button type="button" data-pf-desk aria-expanded="false"><span>🖥</span><span>All desktop tools</span><span class="go" style="margin-left:auto">▸</span></button><div class="gc-pf-host" hidden></div></div>';
  var o = frame('gc-pf', '💎 Menu', h, '<button type="button" data-pf-edit>✏️ Pick my buttons</button>');
  o.addEventListener('click', onSheet);
  return o;
}
function onSheet(e){
  var t = e.target; if (!t || !t.closest) return;
  if (t.closest('[data-pf-x]')) { close(); return; }
  if (t.closest('[data-pf-edit]')) { editor(); return; }
  var dk = t.closest('[data-pf-desk]'); if (dk) { desk(dk); return; }
  var b = t.closest('[data-pf]'); if (b) { var x = tileOf(b.getAttribute('data-pf')); if (x && allowed(x)) { close(); try { x.run(); } catch (er) { warn(er); toast('That did not open — try again.'); } } return; }
  var r = t.closest('[data-pfl]'); if (r) { var y = LIST.filter(function(q){ return q.id === r.getAttribute('data-pfl'); })[0]; if (y && allowed(y)) { close(); try { y.run(); } catch (er) { warn(er); } } }
}
/* 🖥 All desktop tools ▸ — the desk's own 💎 panel, opened in place (its items, rules and order are the desk's) */
function desk(btn){
  var host = el() && el().querySelector('.gc-pf-host'); if (!host) return;
  var open1 = btn.getAttribute('aria-expanded') === 'true';
  if (open1) { closeDesk(); host.hidden = true; host.innerHTML = ''; btn.setAttribute('aria-expanded', 'false'); btn.querySelector('.go').textContent = '▸'; return; }
  btn.setAttribute('aria-expanded', 'true'); btn.querySelector('.go').textContent = '▾'; host.hidden = false;
  setTimeout(function(){
    try {
      if (typeof W._gcToggleHub !== 'function') { host.innerHTML = '<div class="gc-pf-empty" style="padding:12px">The desktop tools are still loading — try again in a moment.</div>'; return; }
      if (D.querySelector('.gc-hub-panel') && W._gcCloseHub) W._gcCloseHub();
      W._gcToggleHub();
      var P = D.querySelectorAll('.gc-hub-panel'), pn = P[P.length - 1];
      if (pn) { host.appendChild(pn); pn.addEventListener('click', function(ev){ var x = ev.target; if (!x || !x.closest) return;
        if (x.closest('.gc-hub-x')) { setTimeout(function(){ host.hidden = true; host.innerHTML = ''; btn.setAttribute('aria-expanded', 'false'); btn.querySelector('.go').textContent = '▸'; }, 0); return; }
        if (x.closest('.gc-hub-item,[data-label],button')) setTimeout(close, 0); }); }
    } catch (e) { warn(e); }
  }, 0);
}
/* ✏️ Pick my buttons — on / off and the order; Reset = the role's defaults */
function editor(){
  closeDesk();
  var p = readPref(), on = (p ? p.on : defaults()).filter(function(id){ var t = tileOf(id); return t && allowed(t); });
  var rest = TILES.filter(function(t){ return allowed(t) && on.indexOf(t.id) < 0; }).map(function(t){ return t.id; });
  var order = on.concat(rest);
  function row(id){ var t = tileOf(id); return '<div class="it" data-id="' + id + '"><button type="button" class="tg' + (on.indexOf(id) >= 0 ? ' on' : '') + '" data-tg aria-pressed="' + (on.indexOf(id) >= 0) + '" aria-label="Show ' + esc(t.l) + '">✓</button><span class="e">' + t.ic + '</span><span class="l">' + esc(t.l) + '</span><button type="button" data-up aria-label="Move up">▲</button><button type="button" data-dn aria-label="Move down">▼</button></div>'; }
  var o = frame('gc-pf-sub', '✏️ Pick my buttons', '<div class="gc-pf-empty" style="padding-top:0">Tick the buttons you want on your 💎 menu and put them in your order. Only the buttons your role can use are listed.</div><div class="gc-pf-ed">' + order.map(row).join('') + '</div>' +
    '<div class="gc-pf-acts"><button type="button" data-pf-reset>Reset to my role\'s</button><button type="button" class="pri" data-pf-save>Save</button></div>');
  o.addEventListener('click', function(e){
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest('[data-pf-x]')) { o.remove(); return; }
    var it = t.closest('.it');
    var tg = t.closest('[data-tg]'); if (tg) { var onN = !tg.classList.contains('on'); tg.classList.toggle('on', onN); tg.setAttribute('aria-pressed', String(onN)); return; }
    if (it && t.closest('[data-up]')) { var pv = it.previousElementSibling; if (pv) it.parentNode.insertBefore(it, pv); return; }
    if (it && t.closest('[data-dn]')) { var nx = it.nextElementSibling; if (nx) it.parentNode.insertBefore(nx, it); return; }
    if (t.closest('[data-pf-reset]')) { writePref(null); o.remove(); open(); toast('Back to your role\'s buttons.'); return; }
    if (t.closest('[data-pf-save]')) {
      var ids = Array.prototype.filter.call(o.querySelectorAll('.it'), function(x){ return x.querySelector('[data-tg]').classList.contains('on'); }).map(function(x){ return x.getAttribute('data-id'); });
      var okW = writePref({ v: 1, on: ids, at: new Date().toISOString() }); o.remove(); open(); toast(okW ? 'Saved — your 💎 buttons.' : 'Not saved on this phone (its storage is full).'); return;
    }
  });
  return o;
}
/* the job: the role's own jobs (Pick a Job's list); one job → no question */
function todayJobs(L){
  var t = today(), ids = {};
  try { arr(PMF() && PMF().mine ? PMF().mine(t, t, false) : []).forEach(function(id){ ids[s(id)] = 1; }); } catch (e) {}
  var S = arr(C().schedule).filter(function(x){ return x && !x.deleted && !x.archived && (ids[s(x.id)] || false) && s(x.date).slice(0, 10) <= t && s(x.endDate || x.date).slice(0, 10) >= t; });
  var pids = {}; S.forEach(function(x){ var p = s(x.pid || x.projectId || x.jobId); if (p) pids[p] = 1; });
  return L.filter(function(p){ return pids[s(p.id)]; });
}
function pick(what, cb, list){
  var L = arr(list || myJobs());
  if (!L.length) { toast(W._gcDataLoaded && !W._gcDataLoaded() ? '⏳ Loading jobs — try again in a moment.' : 'No open job for you.'); return; }
  if (L.length === 1) { cb(L[0]); return; }
  var T = todayJobs(L), tid = {}; T.forEach(function(p){ tid[s(p.id)] = 1; });
  var O = T.concat(L.filter(function(p){ return !tid[s(p.id)]; }));
  var o = frame('gc-pf-sub', what + ' — which job?', '<div class="gc-pf-pick">' + O.slice(0, 80).map(function(p){ return '<button type="button" data-pj="' + esc(p.id) + '">' + (tid[s(p.id)] ? '<span class="today">Today</span>' : '') + '<b>' + esc(p.name || p.address) + '</b><small>' + esc([p.address, p.client].filter(Boolean).join(' · ')) + '</small></button>'; }).join('') + '</div>');
  o.addEventListener('click', function(e){ var t = e.target; if (!t || !t.closest) return; if (t.closest('[data-pf-x]')) { o.remove(); return; } var b = t.closest('[data-pj]'); if (!b) return; var p = proj(b.getAttribute('data-pj')) || O.filter(function(q){ return s(q.id) === b.getAttribute('data-pj'); })[0]; o.remove(); if (p) { try { cb(p); } catch (er) { warn(er); } } });
}
function logChoice(p){
  var lg = raShown('log') && !!W._gcFP, vc = hasTool('voice');
  if (lg && !vc) { raRun('log', p.id); return; }
  if (vc && !lg) { tool('voice', p.id); return; }
  var o = frame('gc-pf-sub', '📒 ' + s(p.name), '<div class="gc-pf-pick"><button type="button" data-lg="log"><b>📒 Daily log</b><small>Type what happened today</small></button><button type="button" data-lg="voice"><b>🎤 Voice log</b><small>Say it — it is written down for you</small></button></div>');
  o.addEventListener('click', function(e){ var t = e.target; if (!t || !t.closest) return; if (t.closest('[data-pf-x]')) { o.remove(); return; } var b = t.closest('[data-lg]'); if (!b) return; o.remove(); if (b.getAttribute('data-lg') === 'log') raRun('log', p.id); else tool('voice', p.id); });
}
function addrOf(p){ return s(p && (p.address || p.jobAddress)); }
function directions(){
  var L = myJobs(), T = todayJobs(L);
  var go = function(p){ var a = addrOf(p); if (!a) { toast('No address on ' + s(p.name) + ' yet.'); return; } try { W.open('https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(a), '_blank'); } catch (e) { warn(e); } };
  if (T.length === 1) { go(T[0]); return; }
  pick('🧭 Directions', go, L);
}
function digits(v){ return s(v).replace(/[^\d+]/g, ''); }
function phoneOf(p){
  var ph = s(p.clientPhone || p.phone || p.customerPhone); if (ph) return ph;
  var cs = arr(C().customers), cid = s(p.customerId || p.custId), cn = low(p.client || p.customer);
  var c = cs.filter(function(x){ return x && cid && s(x.id) === cid; })[0] || cs.filter(function(x){ return x && cn && (low(x.name) === cn || low(x.company) === cn); })[0];
  return c ? s(c.phone || c.cell || c.mobile) : '';
}
/* 📞 Call / text: links the person taps — the phone's own dialer / messages app opens; the CRM sends nothing */
function callSheet(p){
  var ph = phoneOf(p), d = digits(ph);
  var body = d ? '<a class="c1" href="tel:' + esc(d) + '" data-pf-tel>📞 Call ' + esc(ph) + '</a><a class="c2" href="sms:' + esc(d) + '" data-pf-sms>💬 Text ' + esc(ph) + '</a>' : '<div class="gc-pf-empty">No phone number on this job\'s customer yet.</div>';
  body += hasTool('call') ? '<div class="gc-pf-pick"><button type="button" data-pf-cp><b>👤 Customer profile</b><small>' + esc(s(p.client || p.customer) || 'The customer\'s record') + '</small></button></div>' : '';
  var o = frame('gc-pf-sub', '📞 ' + s(p.client || p.name), '<div class="gc-pf-call">' + body + '</div><div class="gc-pf-empty">Opens your phone\'s dialer or messages — nothing is sent until you send it.</div>');
  o.addEventListener('click', function(e){ var t = e.target; if (!t || !t.closest) return; if (t.closest('[data-pf-x]')) { o.remove(); return; } if (t.closest('[data-pf-cp]')) { o.remove(); tool('call', p.id); return; } if (t.closest('a[href^="tel:"],a[href^="sms:"]')) setTimeout(function(){ try { o.remove(); } catch (x) {} }, 300); });
}

/* the Field 💎: this menu (the desk's 💎 / toolbar 💎 are not touched) */
function opener(t){ return !!(t && t.closest && t.closest('#_gcFieldHubBtn')); }
W.addEventListener('click', function(e){
  try {
    if (!fieldOn() || !opener(e.target)) return;
    e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    if (el()) close(); else open();
  } catch (x) { warn(x); }
}, true);
D.addEventListener('keydown', function(e){ if (e.key === 'Escape' && el()) close(); }, true);
/* a bottom-bar tab goes where it says: the menu closes */
D.addEventListener('click', function(e){ try { if (el() && e.target && e.target.closest && e.target.closest('#gc-fh-tabs [data-t]')) close(); } catch (x) {} }, true);

W._gcPhoneField = { open: open, close: close, editor: editor, tiles: function(){ return chosen().map(function(t){ return t.id; }); }, allowed: function(){ return TILES.filter(allowed).map(function(t){ return t.id; }); },
  list: function(){ return LIST.filter(allowed).map(function(x){ return x.id; }); }, defaults: defaults, prefKey: prefKey };
try { console.log('[GC] 📱 PHONEFIELD: the Field 💎 menu — field tiles, ✏️ Pick my buttons, 🖥 All desktop tools ▸ (_gcPhoneField)'); } catch (e) {}
})(window, document);
