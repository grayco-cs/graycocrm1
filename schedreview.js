/* schedreview.js — patch SCHEDREVIEW (owner 12/13: the scheduling review decisions). Loaded by index.html (tools/patch_SCHEDREVIEW.py).
     · 🌦 Forecast on the Schedule page (decision 3): the 7-day forecast for the areas of the jobs on the schedule (server: sched-review.js
       op weather → Open-Meteo, free, no key, cached 3 h on the server). Asked ONCE when a person opens the Schedule (again only on ↻ or when
       they come back to it after an hour) — no timer ever calls the cloud. Rain / storm / snow / wind days are shown on the OUTDOOR work of
       that day (Schedule list chips + the card), each with "🌧 Suggest weather day": it opens the existing 🌧 Weather day preview for that job
       and day — a person reviews it and presses Save. Nothing moves by itself.
     · 🌧 Weather-day note (decision 4): after a 🌧 Weather day is saved, ONE short note for the affected subs + customers is put on the PM's
       Approvals (server builds it from the CRM's records — each sub only their own work, customers no sub names / prices). Never sent
       without approval; customer copies wait while data-entry mode is on (until January 4, 2027).
     · 📅 Sub schedules (decision 2): a sub's pick / change waits for the PM — ✅ Approve · 📅 Move (approve on other days) · ✖ Decline right on
       the entry (the same as the Approvals card). Pending picks are not on the schedule.
     · 👤 The schedule view each person picked last (decision 8): Home (Mine / Company / a person), the Dashboard card, the PM phone
       schedule (Mine / All) reopen on that person's last choice (this browser; per signed-in person; first time: My schedule).
   Console: _gcSchedReview.state(), .weather(true), .view */
(function(){
'use strict';
if (window._gcSchedReview) return;
var W = window, D = document, FN = '/.netlify/functions/sched-review', PA = '/.netlify/functions/portal-access';
var RI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function crm(){ return W._crm || {}; }
function proj(pid){ return arr(crm().projects).filter(function(p){ return String(p.id) === String(pid); })[0] || null; }
function d10(v){ var t = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : ''; }
function p2(n){ return (n < 10 ? '0' : '') + n; }
function isoOf(x){ return x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()); }
function today(){ return isoOf(new Date()); }
function addCal(d, n){ var x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return isoOf(x); }
function md(d){ if (!d10(d)) return s(d); var x = new Date(d + 'T12:00:00'); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x.getDay()] + ' ' + (x.getMonth() + 1) + '/' + x.getDate(); }
function F(){ return typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch; }
function post(url, body){
  var p; try { p = F().call(W, url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' }); } catch (e) { p = Promise.reject(e); }
  return Promise.resolve(p).then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { error: t.slice(0, 200) }; } j.__status = r.status; j.__ok = r.ok && j.ok !== false; return j; }); },
    function(){ return { __ok: false, error: 'No internet — try again.' }; });
}
function toast(msg, bad){
  try { var t = D.createElement('div'); t.className = 'gc-sr-toast'; t.setAttribute('role', 'status'); t.setAttribute('data-gc-keep', ''); t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(120px + env(safe-area-inset-bottom,0px));z-index:2147483200;background:' + (bad ? '#B42318' : '#1D5E2C') + ';color:#fff;padding:12px 16px;border-radius:10px;font:600 14px Inter,-apple-system,sans-serif;max-width:90vw;box-shadow:0 8px 24px rgba(0,0,0,.2)';
    D.body.appendChild(t); ST.call(W, function(){ t.remove(); }, 6000); } catch (e) {}
}
function SP(){ return W._gcSchedPlus || null; }
function canUse(){ try { return !!(SP() && SP().canUse()); } catch (e) { return false; } }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }

/* ═════ 👤 the remembered view (decision 8) ═════ */
var VK = 'gc_schedview_v1';
var view = {
  ready: function(){ return !!myEmail(); },
  all: function(){ try { var v = JSON.parse(localStorage.getItem(VK) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } },
  get: function(surface, dflt){ var e = myEmail(); if (!e) return dflt; var m = view.all()[e]; var v = m && m[surface]; return typeof v === 'string' && v ? v : dflt; },
  set: function(surface, v){ var e = myEmail(); if (!e || typeof v !== 'string') return; try { var a = view.all(); a[e] = a[e] && typeof a[e] === 'object' ? a[e] : {}; a[e][surface] = v.slice(0, 120); localStorage.setItem(VK, JSON.stringify(a)); } catch (x) {} }
};
/* a remembered value as an object property: read lazily (the signed-in person is known later than the page loads), saved on every change */
function remembered(surface, dflt, ok){
  var o = { _v: null };
  Object.defineProperty(o, 'v', { enumerable: true, get: function(){
    if (o._v != null) return o._v;
    var g = view.get(surface, dflt); if (ok && !ok(g)) g = dflt;
    if (view.ready()) o._v = g; return g;
  }, set: function(x){ o._v = x; view.set(surface, s(x) || dflt); } });
  return o;
}

/* ═════ 🌦 the forecast (decision 3) ═════ */
var WX = { data: null, at: 0, busy: null, err: '', onPage: false };
function llOf(p){
  if (!p) return null;
  var g = p.geo || p.location || {}, la = +(p.lat != null ? p.lat : p.latitude != null ? p.latitude : g.lat), lo = +(p.lng != null ? p.lng : p.lon != null ? p.lon : p.longitude != null ? p.longitude : (g.lng != null ? g.lng : g.lon));
  return isFinite(la) && isFinite(lo) && la && lo ? { lat: la, lon: lo } : null;
}
function key4(ll){ return (Math.round(ll.lat * 4) / 4).toFixed(2) + ',' + (Math.round(ll.lon * 4) / 4).toFixed(2); }
function live(r){ return !!r && r.deleted !== true && r.archived !== true && r._deleted !== true && r.draft !== true && r.tentative !== true && r.scope !== 'tentative' && r.scope !== 'personal'; }
function endOf(r){ var a = d10(r.date), b = d10(r.endDateSch || r.endDate || r.end); return b && b > a ? b : a; }
function weekRows(){
  var t = today(), last = addCal(t, 6);
  return arr(crm().schedule).filter(function(r){ var a = d10(r.date); return live(r) && a && a <= last && endOf(r) >= t && (r.pid || r.projectId || r.jobId); });
}
function points(){
  var by = {}, out = [];
  weekRows().forEach(function(r){ var ll = llOf(proj(r.pid || r.projectId || r.jobId)); if (!ll) return; var k = key4(ll); if (!by[k]) { by[k] = 1; out.push(ll); } });
  return out.slice(0, 8);
}
function weather(force){
  if (WX.busy) return WX.busy;
  WX.busy = post(FN, { op: 'weather', points: points(), force: force === true }).then(function(j){
    WX.busy = null; WX.at = Date.now();
    if (!j.__ok || !j.points) { WX.err = j.error || 'The forecast is not available right now.'; return WX; }
    WX.data = j; WX.err = j.ok ? '' : (j.error || ''); return WX;
  });
  return WX.busy;
}
function dayFor(pid, day){
  if (!WX.data) return null;
  var ll = llOf(proj(pid)), pts = arr(WX.data.points), pt = null;
  if (ll) { var k = key4(ll); pt = pts.filter(function(p){ return p.key === k; })[0]; }
  if (!pt) pt = pts.filter(function(p){ return p.office; })[0] || pts[0];
  return pt ? arr(pt.days).filter(function(x){ return x.day === day; })[0] || null : null;
}
function outdoor(r){ try { return !!(SP() && SP().outdoor(s(r.title))); } catch (e) { return false; } }
function hits(){
  var out = [];
  weekRows().forEach(function(r){
    if (!outdoor(r)) return;
    var pid = String(r.pid || r.projectId || r.jobId), a = d10(r.date), b = endOf(r), t = today();
    for (var d = a < t ? t : a, g = 0; d <= b && g < 7; d = addCal(d, 1), g++) { var w = dayFor(pid, d); if (w && w.bad) out.push({ r: r, pid: pid, day: d, w: w }); }
  });
  return out.sort(function(x, y){ return x.day < y.day ? -1 : x.day > y.day ? 1 : 0; });
}
function css(){
  if (D.getElementById('gc-sr-css')) return;
  var st = D.createElement('style'); st.id = 'gc-sr-css';
  st.textContent = '#gc-wx-card{margin:6px 0 10px;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;font:13px/1.45 Inter,-apple-system,Arial,sans-serif;color:#1f2937;box-sizing:border-box;max-width:100%}' +
    '#gc-wx-card .hd{display:flex;gap:8px;align-items:center;flex-wrap:wrap}#gc-wx-card .hd b{font-size:14px}#gc-wx-card .mut{color:#64748b;font-size:12px}' +
    '#gc-wx-card button{font:600 12px Inter,Arial,sans-serif;border-radius:7px;padding:5px 10px;cursor:pointer;border:1px solid #cbd5e1;background:#fff;color:#334155}#gc-wx-card button.go{background:#15803d;border-color:#15803d;color:#fff}' +
    '#gc-wx-card .strip{display:flex;gap:6px;overflow-x:auto;margin:8px 0 4px;padding-bottom:2px}#gc-wx-card .d{flex:0 0 auto;min-width:76px;border:1px solid #e2e8f0;border-radius:8px;padding:5px 7px;text-align:center;background:#f8fafc}' +
    '#gc-wx-card .d.bad{background:#fff7ed;border-color:#fdba74}#gc-wx-card .d .n{font-weight:700;font-size:12px}#gc-wx-card .d .w{font-size:12px}#gc-wx-card .d .t{font-size:11px;color:#475569}' +
    '#gc-wx-card .hit{display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-top:1px solid #eef2f7;padding:6px 0}#gc-wx-card .hit .tx{flex:1 1 240px;min-width:0}' +
    '.gc-wx-chip{display:inline-block;background:#fff7ed;border:1px solid #fdba74;color:#9a3412;border-radius:999px;padding:0 7px;font:600 11px Inter,Arial,sans-serif;margin:2px 4px 0 0;white-space:nowrap}' +
    '.gc-sr-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}.gc-sr-acts button{font:600 13px Inter,Arial,sans-serif;border-radius:8px;padding:7px 12px;cursor:pointer;border:1px solid #cbd5e1;background:#fff;color:#334155}' +
    '.gc-sr-acts button.go{background:#15803d;border-color:#15803d;color:#fff}.gc-sr-acts button.no{border-color:#fca5a5;color:#991b1b}.gc-sr-form{margin-top:6px;display:flex;flex-direction:column;gap:6px}' +
    '.gc-sr-form input,.gc-sr-form textarea{font:14px Inter,Arial,sans-serif;border:1px solid #cbd5e1;border-radius:6px;padding:6px 8px;max-width:100%;box-sizing:border-box}.gc-sr-pend{color:#92400e;font-weight:600}' +
    '@media (max-width:600px){#gc-wx-card{padding:8px 10px}#gc-wx-card .d{min-width:68px}}';
  D.head.appendChild(st);
}
function schedH1(){ return [].slice.call(D.querySelectorAll('h1')).filter(function(h){ return /^Schedule\b/.test(s(h.textContent)); })[0] || null; }
function cardHtml(){
  var h = '<div class="hd"><b>🌦 Forecast — next 7 days</b><span class="mut">' + (WX.data ? esc(WX.data.source || '') + (WX.at ? ' · checked ' + esc(new Date(WX.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })) : '') : WX.busy ? 'loading…' : '') + '</span><span style="flex:1"></span><button type="button" data-wx-refresh title="Check the forecast again">↻</button></div>';
  if (!WX.data || !arr(WX.data.points).some(function(p){ return arr(p.days).length; })) return h + '<div class="mut" data-wx-none>' + esc(WX.err || (WX.busy ? 'Loading the forecast…' : 'No forecast yet.')) + '</div>';
  var pts = arr(WX.data.points).filter(function(p){ return arr(p.days).length; }), main = pts[0];
  h += '<div class="strip" data-wx-strip>' + arr(main.days).map(function(d){ return '<div class="d' + (d.bad ? ' bad' : '') + '" data-wx-day="' + esc(d.day) + '" data-wx-kind="' + esc(d.kind) + '"><div class="n">' + esc(md(d.day)) + '</div><div class="w">' + esc(d.label) + '</div><div class="t">' + (isFinite(d.hi) ? esc(d.hi) + '° / ' + esc(d.lo) + '°' : '') + (d.rainPct ? ' · ' + esc(d.rainPct) + '%' : '') + (d.gust >= 25 ? ' · gusts ' + esc(d.gust) : '') + '</div></div>'; }).join('') + '</div>';
  h += '<div class="mut">' + (main.office ? 'Memphis area (no map point on the jobs this week)' : pts.length > 1 ? 'Shown: the first job area · ' + pts.length + ' areas checked for the work below' : 'The area of this week’s jobs') + '</div>';
  var H = hits(), seen = {};
  if (!H.length) h += '<div class="mut" data-wx-ok style="margin-top:6px">✓ No rain, storm, snow or high wind on this week’s outdoor work.</div>';
  else {
    h += '<div style="margin-top:8px"><b>Outdoor work on bad-weather days</b> <span class="mut">— a suggestion only; nothing moves until you save a weather day.</span></div>';
    H.forEach(function(x){
      var k = x.pid + '|' + x.day, p = proj(x.pid) || {};
      h += '<div class="hit" data-wx-hit="' + esc(s(x.r.id)) + '"><span class="gc-wx-chip">' + esc(x.w.label) + (x.w.rainPct ? ' ' + esc(x.w.rainPct) + '%' : '') + '</span><span class="tx"><b>' + esc(md(x.day)) + '</b> · ' + esc(s(p.name)) + ' — ' + esc(s(x.r.title)) + '</span>' +
        (!seen[k] && canUse() ? '<button type="button" class="go" data-wx-suggest="' + esc(x.pid) + '" data-day="' + esc(x.day) + '">🌧 Suggest weather day</button>' : '') + '</div>';
      seen[k] = 1;
    });
  }
  return h;
}
function paintCard(force){
  var h1 = schedH1(), card = D.getElementById('gc-wx-card');
  if (!h1 || !myEmail()) { if (card) card.remove(); WX.onPage = false; return; }
  css();
  if (!WX.onPage) { WX.onPage = true; if (!WX.data || Date.now() - WX.at > 3600e3) weather(false).then(function(){ paintCard(true); }); }   /* asked when the Schedule is opened — never on a timer */
  if (!card) { card = D.createElement('div'); card.id = 'gc-wx-card'; card.setAttribute('data-gc-keep', '1');
    card.addEventListener('click', function(e){
      var b = e.target.closest ? e.target.closest('button') : null; if (!b) return;
      if (b.hasAttribute('data-wx-refresh')) { b.disabled = true; weather(true).then(function(){ paintCard(true); }); paintCard(true); return; }
      if (b.hasAttribute('data-wx-suggest')) { suggest(b.getAttribute('data-wx-suggest'), b.getAttribute('data-day')); }
    });
  }
  var after = D.getElementById('gc-sp-drive') || D.getElementById('gc-sp-bar') || h1;
  if (card.previousElementSibling !== after) after.parentNode.insertBefore(card, after.nextSibling);
  var html = cardHtml(); if (force || card.__h !== html) { card.innerHTML = html; card.__h = html; }
  paintChips();
}
function suggest(pid, day){
  if (!canUse()) { toast('Only an admin, the office or a PM saves a weather day.', true); return; }
  try { SP().openWeather(pid, day); toast('🌧 Weather day preview for ' + md(day) + ' — check the entries and press Save. Nothing moved yet.'); } catch (e) { toast('The weather day screen is not ready — try again.', true); }
}
/* the Schedule list's rows: a chip on outdoor work on a bad-weather day (date + title + job, like SCHEDPLUS) */
function paintChips(){
  if (!WX.data) return;
  var main = D.querySelector('main') || D.getElementById('root'); if (!main) return;
  var tb = [].slice.call(main.querySelectorAll('table')).filter(function(t){ var hs = [].slice.call(t.querySelectorAll('th')).map(function(x){ return s(x.textContent).toUpperCase(); }); return hs.indexOf('DATE') >= 0 && hs.indexOf('TITLE') >= 0; })[0];
  if (!tb) return;
  var hs = [].slice.call(tb.querySelectorAll('th')).map(function(x){ return s(x.textContent).toUpperCase(); }), iD = hs.indexOf('DATE'), iT = hs.indexOf('TITLE');
  var H = hits(), by = {}; H.forEach(function(x){ (by[x.day] = by[x.day] || []).push(x); });
  [].slice.call(tb.querySelectorAll('tr')).forEach(function(tr){
    var tds = tr.querySelectorAll('td'); if (tds.length <= Math.max(iD, iT)) return;
    var dt = new Date(s(tds[iD].textContent) + ' 12:00'), day = isNaN(dt) ? '' : isoOf(dt), have = tds[iT].querySelector('.gc-wx-chip');
    var tt = low(tds[iT].textContent), x = day && (by[day] || []).filter(function(h){ return low(h.r.title) && tt.indexOf(low(h.r.title)) === 0; })[0];
    if (!x) { if (have) have.remove(); return; }
    var txt = x.w.label + (x.w.rainPct ? ' ' + x.w.rainPct + '%' : '');
    if (!have) { have = D.createElement('span'); have.className = 'gc-wx-chip gc-sp-chip'; have.style.background = '#fff7ed'; tds[iT].appendChild(have); }
    if (have.textContent !== txt) { have.textContent = txt; have.title = 'Forecast for this outdoor work — Schedule → 🌦 Forecast → Suggest weather day'; }
  });
}

/* ═════ 🌧 the weather-day note (decision 4) — SCHEDPLUS fires gc:weatherday after a save ═════ */
W.addEventListener('gc:weatherday', function(ev){
  var d = ev && ev.detail; if (!d || !d10(d.day) || !arr(d.jobs).length) return;
  post(FN, { op: 'wxnote', day: d.day, jobs: arr(d.jobs).map(function(J){ return { pid: s(J.pid), moves: arr(J.moves).map(function(m){ return { id: s(m.id), t: s(m.t), a: s(m.a), a2: s(m.a2), b: s(m.b), b2: s(m.b2) }; }) }; }) }).then(function(j){
    if (!j.__ok) { toast('⚠ The note to subs / customers could not be prepared: ' + (j.error || 'try again'), true); return; }
    if (!j.card) { toast('🌧 Weather day saved — ' + (j.why || 'no sub or customer to tell.')); return; }
    var nS = arr(j.notes).filter(function(n){ return n.to === 'sub'; }).length, nC = arr(j.notes).length - nS;
    toast('📝 A short note to ' + [nS ? nS + ' sub' + (nS === 1 ? '' : 's') : '', nC ? nC + ' customer' + (nC === 1 ? '' : 's') : ''].filter(Boolean).join(' + ') + ' is on Approvals — nothing is sent until the PM approves it.');
  });
});

/* ═════ 📅 Sub schedules (decision 2): ✅ Approve · 📅 Move · ✖ Decline on a waiting entry ═════ */
function entries(){ try { return arr(W._gcSubSched && W._gcSubSched.state().entries); } catch (e) { return []; } }
function enhance(sheet){
  var E = entries(); if (!E.length) return;
  [].forEach.call(sheet.querySelectorAll('[data-ss]'), function(card){
    var e = E.filter(function(x){ return x.id === card.getAttribute('data-ss'); })[0]; if (!e || !e.waiting) return;
    if (card.querySelector('[data-sr-acts]')) return;
    var st = card.querySelector('[data-ss-state]'), P = e.prop;
    if (st) { st.setAttribute('data-ss-state', 'pending'); st.className = 'gc-sr-pend'; st.textContent = P && P.cancel ? '⏳ Asks to cancel — waits for your approval' : P ? '⏳ Asks to move → ' + md(P.start) + (P.end && P.end !== P.start ? ' – ' + md(P.end) : '') + ' — waits for your approval' : '⏳ Pending — not on the schedule until you approve'; }
    var cta = card.querySelector('.gcsub-cta'); if (!cta) return;
    var box = D.createElement('div'); box.className = 'gc-sr-acts'; box.setAttribute('data-sr-acts', e.id);
    box.innerHTML = '<button type="button" class="go" data-sr="approve">✅ Approve' + (P && P.cancel ? ' cancel' : '') + '</button>' + (P && P.cancel ? '' : '<button type="button" data-sr="move">📅 Move</button>') + '<button type="button" class="no" data-sr="decline">✖ Decline</button>' + '<button type="button" data-ss-act="msgs">💬 Messages</button>';
    cta.replaceWith(box);
  });
}
function srAct(b){
  var box = b.closest('[data-sr-acts]'), id = box && box.getAttribute('data-sr-acts'), e = entries().filter(function(x){ return x.id === id; })[0]; if (!e) return;
  var a = b.getAttribute('data-sr'), card = box.closest('[data-ss]'), form = card.querySelector('.gc-sr-form');
  if (a === 'move' || a === 'decline') {
    if (form) form.remove(); form = D.createElement('div'); form.className = 'gc-sr-form';
    var P = e.prop && !e.prop.cancel ? e.prop : e;
    form.innerHTML = a === 'move' ? '<label>First day <input type="date" data-sr-start value="' + esc(P.start) + '" min="' + esc(today()) + '"></label><label>Last day <input type="date" data-sr-end value="' + esc(P.end || P.start) + '" min="' + esc(today()) + '"></label><div class="gc-sr-acts"><button type="button" class="go" data-sr="send-move">✅ Approve on these days</button></div>'
      : '<textarea rows="3" data-sr-note placeholder="A short note for ' + esc(e.subName) + ' (it goes to their portal thread)"></textarea><div class="gc-sr-acts"><button type="button" class="no" data-sr="send-decline">✖ Decline and tell the sub</button></div>';
    box.parentNode.insertBefore(form, box.nextSibling); return;
  }
  var body = { action: 's-sched', op: a === 'send-decline' ? 'decline' : 'approve', id: id };
  if (a === 'send-move') { body.start = s((card.querySelector('[data-sr-start]') || {}).value); body.end = s((card.querySelector('[data-sr-end]') || {}).value); if (!d10(body.start)) return toast('Pick the first day.', true); }
  if (a === 'send-decline') { body.note = s((card.querySelector('[data-sr-note]') || {}).value); if (body.note.length < 3) return toast('Type a short note for the sub.', true); }
  b.disabled = true;
  post(PA, body).then(function(j){
    b.disabled = false;
    if (!j.__ok) return toast(j.error || 'Not saved', true);
    toast(body.op === 'decline' ? '✖ Declined — ' + e.subName + ' sees your note in their portal' : '✅ Approved — on the company schedule; ' + e.subName + ' is told in their portal');
    try { W._gcSubSched.refresh(); } catch (x) {}
  });
}
D.addEventListener('click', function(e){ var b = e.target && e.target.closest ? e.target.closest('[data-sr]') : null; if (b && b.closest('#gcss-sheet')) srAct(b); });
var MO = null;
function watchSheet(){
  var sh = D.getElementById('gcss-sheet'); if (!sh) return;
  if (sh.__srWatched) return; sh.__srWatched = true;
  var body = sh.querySelector('.gcsub-body') || sh;
  enhance(sh);
  try { MO = new MutationObserver(function(){ enhance(sh); }); MO.observe(body, { childList: true }); } catch (e) {}
}

/* the page only: the Schedule card, the chips, the sheet (no cloud call here) */
function tick(){ if (D.hidden) return; try { paintCard(false); } catch (e) {} try { watchSheet(); } catch (e) {} }
RI.call(W, tick, 1500);

W._gcSchedView = view;
W._gcSchedReview = { view: view, remembered: remembered, weather: weather, hits: hits, dayFor: dayFor, points: points, suggest: suggest, enhance: enhance,
  state: function(){ return { wx: WX.data ? arr(WX.data.points).length : 0, at: WX.at, err: WX.err, hits: WX.data ? hits().length : 0 }; } };
try { console.log('[GC] patch SCHEDREVIEW: forecast, weather-day note, sub picks wait for the PM, remembered schedule view — _gcSchedReview.state()'); } catch (e) {}
})();
