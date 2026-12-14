/* drivetimes.js — patch DRIVETIMES (owner 12/14, Schedule list screenshot: every row had "🚗 Leave by …", even "Start — <job>" /
   "Finish — <job>" / "<job> — Project Start" markers and other people's rows; "what is straight line 1.4 x 35"). Loaded by index.html
   (tools/patch_DRIVETIMES.py); SCHEDPLUS's Schedule list chip and 🚗 Drive times card ask this file.
   The owner's rules:
     · Drive times show ONLY on the person's own schedule (Schedule page → 👤 My Schedule / 🔒 Personal Only). 🏢 Active Company,
       📋 Tentative, 👁 Everything and someone else's schedule show the jobs being run — no leave-by / drive chips at all.
     · The route = MY timed stops that day: meetings, site visits / stop-bys, inspections, appointments I attend. Never a route stop:
       job span markers (Start — / Finish — / Project Start / Project End / deadlines, the automatic bookends), all-day or multi-day items,
       FYI items, bid due dates, reminders, deliveries, sub work, tentative items, rows assigned to someone else.
     · First stop of the morning: from MY home address (My Profile → Edit My Info; staff-private — it is never shown, only "from home").
       No home address saved → "🏠 Add home address in My Profile" instead of a guess. After that, stop to stop in time order.
     · Road drive time (server: /.netlify/functions/drive-time → Google Routes API), each origin/destination pair asked once and cached
       (here per browser, and on the server); while the road service is not set up the answer is the ≈ estimate, labelled "≈ estimate".
     · "⚠ too tight" only when the previous route stop's end + the drive is after this stop's start.
   No timer of its own: a pair is asked for once, when the page first paints it (never again after an answer or a failure this visit).
   Console: _gcDriveTimes.state(), .route(day), .personal() */
(function(){
'use strict';
if (window._gcDriveTimes) return;
var W = window, D = document, FN = '/.netlify/functions/drive-time', LK = 'gc_drive_v1';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function d10(v){ var t = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : ''; }
function md(d){ if (!d10(d)) return s(d); var x = new Date(d + 'T12:00:00'); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x.getDay()] + ' ' + (x.getMonth() + 1) + '/' + x.getDate(); }
function SP(){ return W._gcSchedPlus || null; }
function crm(){ return W._crm || {}; }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return e && low(u.email) === e; })[0] || null; }
function myName(){ var u = meU(); if (u && s(u.name)) return s(u.name); try { return s(localStorage.getItem('grayco_user')); } catch (e) { return ''; } }
function tmin(t){ var P = SP(); if (P && P.tmin) return P.tmin(t); return null; }
function hm(m){ var P = SP(); if (P && P.hm) return P.hm(m); var h = Math.floor(m / 60), mi = m % 60; return (h % 12 || 12) + ':' + (mi < 10 ? '0' : '') + mi + (h >= 12 ? ' PM' : ' AM'); }

/* ═════ which view is on (the Schedule page's own tab strip: the bold tab) ═════ */
var TABS = [['mine', /^(Jobs, personal, assigned items|All jobs I'm PM on \+ assigned items)$/], ['personal', /^Only (my )?private items$/], ['company', /^Confirmed active jobs only$/],
  ['tentative', /^Jobs we are bidding/], ['all', /^All items including everyone/]];
function tabOf(b){ var t = s(b.getAttribute('title')); for (var i = 0; i < TABS.length; i++) if (TABS[i][1].test(t)) return TABS[i][0]; return ''; }
function activeTab(){
  var bs = [].slice.call(D.querySelectorAll('main button[title], #root button[title]')).filter(function(b){ return !!tabOf(b); });
  if (!bs.length) return '';
  var on = bs.filter(function(b){ var w = s(b.style && b.style.fontWeight); return w === '700' || w === 'bold'; })[0];
  if (!on) return '';
  var id = tabOf(on), txt = s(on.textContent);
  if ((id === 'mine' || id === 'personal') && /’s |'s /.test(txt.replace(/\(\d+\)\s*$/, ''))) return 'other';   /* an admin looking at someone else's schedule */
  return id;
}
function personal(){ var t = activeTab(); return t === 'mine' || t === 'personal'; }

/* ═════ the route: my timed stops of the day ═════ */
var SPAN_T = /^\s*(start|finish|end|begin|completion|complete)\s*[—–-]|[—–-]\s*(project\s+)?(start|end|finish|finish date|end date|start date|deadline|completion|substantial completion)\s*$|\bproject (start|end|finish|deadline)\b/i;
var SPAN_N = /^\s*(project end date|project start date|project deadline)\b|·\s*project deadline/i;
var BID_T = /\bbids?\s+(are\s+)?due\b|\bbid\s+(due|deadline|opening)\b|\bproposals?\s+due\b|\bdue date\b/i;
var STOP_T = /\b(meet(ing)?|site\s*visit|visit|stop[\s-]*by|walk[\s-]*(through|thru)?|inspect(ion)?|appointment|appt|estimate|measure|consult|pre[\s-]*bid|pre[\s-]*con|punch|check[\s-]*in|survey)\b/i;
var STOP_TYPES = { meeting: 1, inspection: 1, appointment: 1, personal: 1, site_visit: 1, visit: 1, estimate: 1 };
function whyNot(r){
  if (!r || r.deleted === true || r.archived === true || r._deleted === true || r.draft === true) return 'gone';
  if (r.scope === 'tentative' || r.tentative === true) return 'tentative';
  if (r._autoBookend || /^autokey$/i.test(s(r.source)) || r.auto === true) return 'marker';
  var t = s(r.title), ty = low(r.type);
  if (SPAN_T.test(t) || SPAN_N.test(s(r.notes))) return 'marker';
  if (ty === 'fyi' || r._gcFyi || r.fyi === true || /^fyi\b/i.test(t)) return 'fyi';
  if (ty === 'bid_due' || ty === 'biddue' || r.bidDue === true || r.kind === 'bid_due' || BID_T.test(t)) return 'bid';
  if (r.allDay === true || r.all_day === true) return 'allday';
  var a = d10(r.date), b = d10(r.endDateSch) || d10(r.endDate); if (b && b > a) return 'multiday';
  var st = tmin(r.time); if (st == null) return 'notime';
  var en = tmin(r.endTime); if (en != null && en - st >= 8 * 60) return 'allday';   /* 8:00–5:00 = a work day, not a stop */
  if (ty === 'reminder' || ty === 'delivery' || ty === 'sub_work') return 'type';
  if (!STOP_TYPES[ty] && !STOP_T.test(t)) return 'type';   /* "work" rows are the jobs being run, unless the title says it is a visit */
  return '';
}
function mine(r){
  var me = low(myName()), em = myEmail(); if (!me && !em) return false;
  function is(x){ x = x && typeof x === 'object' ? (x.email || x.name) : x; x = low(x); return !!x && (x === me || x === em); }
  if (s(r.assignee) || s(r.schedFor)) return is(r.assignee) || is(r.schedFor);
  var many = [].concat(Array.isArray(r.people) ? r.people : [], Array.isArray(r.crew) ? r.crew : [], Array.isArray(r.assignees) ? r.assignees : []);
  if (many.length) return many.some(is);
  return is(r.by) || is(r.createdBy);
}
function placeOf(r){
  var P = SP(); if (P && P.placeOf) { try { return P.placeOf(r); } catch (e) {} }
  return { addr: s(r.address), ll: null, pid: s(r.pid), job: '' };
}
function homeOf(){
  var u = meU(); if (!u) return null;
  var a = s(u.homeAddress) || s(u.address); if (!a) return null;
  var tail = [s(u.city), [s(u.state), s(u.zip)].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  if (tail && low(a).indexOf(low(s(u.city) || s(u.zip))) < 0) a += ', ' + tail;
  return { addr: a, ll: null, pid: '', job: '', home: true };
}
function gk(a){ return low(a).replace(/[^a-z0-9]+/g, ' ').trim(); }
/* a tiny one-way hash: the browser keeps answers under it (never the addresses) */
function hk(str){ var h1 = 0x811c9dc5, h2 = 0x01000193; for (var i = 0; i < str.length; i++) { var c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = Math.imul(h2 + c, 2246822519) >>> 0; } return h1.toString(36) + h2.toString(36); }
function pk(p){ return p.addr ? 'a:' + gk(p.addr) : p.ll ? 'l:' + (+p.ll.lat).toFixed(4) + ',' + (+p.ll.lng).toFixed(4) : ''; }
function legKey(o, d){ var a = pk(o), b = pk(d); return a && b ? hk(a + '|' + b) : ''; }

/* the answers: memory + this browser (localStorage, hashed keys) */
var C = { m: null, asked: {}, busy: false, road: null, err: '', lastAsk: '' };
function cache(){ if (C.m) return C.m; try { C.m = JSON.parse(localStorage.getItem(LK) || '{}') || {}; } catch (e) { C.m = {}; } return C.m; }
function fresh(x){ if (!x || !isFinite(+x.min)) return false; var age = Date.now() - (+x.at || 0); return age >= 0 && age < (x.src === 'road' ? 30 : 1) * 864e5; }
function keep(){ try { var m = cache(), ks = Object.keys(m); if (ks.length > 600) ks.sort(function(a, b){ return (m[a].at || 0) - (m[b].at || 0); }).slice(0, ks.length - 600).forEach(function(k){ delete m[k]; }); localStorage.setItem(LK, JSON.stringify(m)); } catch (e) {} }
function local(o, d){   /* ≈ from the map points already on this computer (until the server answers / when it cannot) */
  var P = SP(); if (!P || !P.driveMin || !o.ll || !d.ll) return null;
  var mi = P.miles(o.ll, d.ll) * 1.4; return { min: P.driveMin(o.ll, d.ll), mi: Math.round(mi * 10) / 10, src: 'estimate' };
}
function F(){ return typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch; }
function ask(legs){
  var m = cache(), want = legs.filter(function(x){ return x.k && !fresh(m[x.k]) && !C.asked[x.k]; });
  if (!want.length || C.busy || !myEmail()) return;
  want = want.slice(0, 12); want.forEach(function(x){ C.asked[x.k] = 1; });
  C.busy = true;
  var body = { legs: want.map(function(x){ return { id: x.k, o: { addr: x.o.addr, lat: x.o.ll && x.o.ll.lat, lng: x.o.ll && x.o.ll.lng }, d: { addr: x.d.addr, lat: x.d.ll && x.d.ll.lat, lng: x.d.ll && x.d.ll.lng } }; }) };
  var p; try { p = F().call(W, FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' }); } catch (e) { p = Promise.reject(e); }
  Promise.resolve(p).then(function(r){ return r.json(); }).then(function(j){
    C.busy = false;
    if (!j || j.ok === false) { C.err = s(j && j.error) || 'unavailable'; return; }
    C.road = j.road === true; C.err = '';
    arr(j.results).forEach(function(x){ if (x.id && isFinite(+x.min) && x.min !== null) m[x.id] = { min: +x.min, mi: x.mi == null ? null : +x.mi, src: x.src === 'road' ? 'road' : 'estimate', at: Date.now() }; });
    keep();
    try { if (SP() && SP().tick) SP().tick(); } catch (e) {}
  }, function(){ C.busy = false; C.err = 'offline'; });
}
function legOf(o, d){
  var k = legKey(o, d), m = cache(), x = k && fresh(m[k]) ? m[k] : null;
  return { k: k, o: o, d: d, v: x || local(o, d) };
}
/* a day → my route: [{ id, t, start, end, place, from, leg, drive, src, leaveBy, tight, gap, noHome, noAddr }] */
function route(day){
  var P = SP(); if (!P || !d10(day)) return [];
  var L = arr(crm().schedule).filter(function(r){ return d10(r.date) === day && !whyNot(r) && mine(r); }).map(function(r){
    var st = tmin(r.time), en = tmin(r.endTime); if (en == null || en <= st) en = st + 60;
    return { id: s(r.id), t: s(r.title), start: st, end: en, place: placeOf(r), r: r };
  }).sort(function(a, b){ return a.start - b.start; });
  var home = homeOf(), legs = [];
  L.forEach(function(x, i){
    var prev = L[i - 1], from = prev ? prev.place : home;
    x.from = prev ? prev.t : 'home';
    if (!prev && !home) { x.noHome = true; return; }
    if (!x.place.addr && !x.place.ll) { x.noAddr = true; return; }
    if (prev && !from.addr && !from.ll) { x.noAddr = true; return; }
    if (prev && ((from.pid && from.pid === x.place.pid && gk(from.addr) === gk(x.place.addr)) || (from.addr && gk(from.addr) === gk(x.place.addr)))) { x.drive = 0; x.src = 'same'; }
    else { var lg = legOf(from, x.place); legs.push(lg); if (lg.v) { x.drive = lg.v.min; x.mi = lg.v.mi; x.src = lg.v.src; } }
    if (x.drive != null) {
      x.leaveBy = x.start - x.drive;
      if (prev) { x.gap = x.start - prev.end; x.tight = prev.end + x.drive > x.start; }
    }
  });
  ask(legs);
  return L;
}
function chipText(x){
  if (x.noHome) return '🏠 Add home address in My Profile';
  if (x.drive == null) return '';
  var how = x.src === 'same' ? 'same place' : x.src === 'road' ? x.drive + ' min drive' : '≈ ' + x.drive + ' min (≈ estimate)';
  return '🚗 Leave by ' + hm(x.leaveBy) + ' · ' + how + (x.tight ? ' · ⚠ too tight' : '');
}
function tipOf(x){
  if (x.noHome) return 'Your first stop’s drive starts from your home address — add it in My Profile → Edit My Info (only you and the office see it).';
  var t = 'From ' + (x.from === 'home' ? 'home' : x.from) + (x.mi ? ' · ' + x.mi + ' mi' : '') + (x.src === 'road' ? ' · road drive time' : x.src === 'estimate' ? ' · ≈ estimate (road drive times not set up yet)' : '');
  if (x.tight) t += ' · ⚠ the previous stop ends ' + hm(x.start - x.gap) + ', + ' + x.drive + ' min drive is after ' + hm(x.start);
  return t;
}
var RT = { day: '', at: 0, list: null };
function routeCached(day){ if (RT.day === day && RT.list && Date.now() - RT.at < 1000) return RT.list; RT = { day: day, at: Date.now(), list: route(day) }; return RT.list; }
/* the Schedule list's row (SCHEDPLUS paintList): '' unless this is my view and the row is one of my route stops */
function listChip(r, day){
  try {
    if (!r || !personal()) return '';
    var x = routeCached(day).filter(function(y){ return y.id === s(r.id); })[0];
    var txt = x ? chipText(x) : ''; if (!txt) return '';
    return '<span class="gc-sp-lv' + (x.tight ? ' bad' : '') + (x.noHome ? ' gc-dt-nohome' : '') + '" data-sp-leave="' + esc(x.id) + '" data-dt-src="' + esc(x.noHome ? 'nohome' : x.src) + '" title="' + esc(tipOf(x)) + '">' + esc(txt) + '</span>';
  } catch (e) { return ''; }
}
function srcNote(L){
  var any = L.some(function(x){ return x.src === 'road'; }), est = L.some(function(x){ return x.src === 'estimate'; });
  if (est || C.road === false) return 'Road drive times are not set up yet — times marked “≈ estimate” are rough.';
  if (any) return 'Road drive times. From your home to the first stop, then stop to stop.';
  return 'From your home to the first stop, then stop to stop.';
}
function cardHtml(day){
  var L = route(day);
  var head = '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><b>🚗 My drive times</b><button type="button" data-sp-dd="-1">◀</button><input type="date" data-sp-dday value="' + esc(day) + '"><button type="button" data-sp-dd="1">▶</button><span class="mut" data-dt-note>' + esc(srcNote(L)) + '</span></div>';
  if (!L.length) return head + '<div class="mut" data-sp-drvnone>No meetings, visits, inspections or appointments of yours with a time on ' + esc(md(day)) + '.</div>';
  return head + '<div class="per" data-sp-person="me">' + L.map(function(x){
    var line = x.noHome ? '🏠 Add home address in My Profile' : x.noAddr ? '📍 No address on this entry yet' : x.drive == null ? '<span class="mut">working out the drive…</span>' :
      (x.src === 'same' ? 'same place' : x.src === 'road' ? x.drive + ' min drive' + (x.mi ? ' (' + x.mi + ' mi)' : '') : '≈ ' + x.drive + ' min drive' + (x.mi ? ' (≈ ' + x.mi + ' mi)' : '') + ' · ≈ estimate') +
      ' · <b>Leave by ' + esc(hm(x.leaveBy)) + '</b> <span class="mut">from ' + esc(x.from) + '</span>' + (x.tight ? ' <span class="gc-sp-tight" data-sp-tight>⚠ too tight — ' + esc(x.from) + ' ends ' + esc(hm(x.start - x.gap)) + ', + ' + x.drive + ' min drive</span>' : '');
    if (x.noHome || x.noAddr || x.drive == null) line = esc(line.replace(/<[^>]+>/g, ''));
    return '<div class="st" data-sp-stop="' + esc(x.id) + '">' + esc(hm(x.start)) + ' ' + esc(x.t) + (x.place.job ? ' — ' + esc(x.place.job) : '') + '<br><span>' + line + '</span></div>';
  }).join('') + '</div>';
}
function sig(day){ var L = route(day); return day + JSON.stringify(L.map(function(x){ return [x.id, x.start, x.drive, x.src, x.tight, !!x.noHome, !!x.noAddr]; })) + (C.road === false ? 'e' : ''); }

W._gcDriveTimes = { personal: personal, activeTab: activeTab, route: route, whyNot: whyNot, listChip: listChip, cardHtml: cardHtml, sig: sig, legKey: legKey,
  state: function(){ return { tab: activeTab(), personal: personal(), road: C.road, err: C.err, cached: Object.keys(cache()).length, asked: Object.keys(C.asked).length, busy: C.busy }; },
  _reset: function(){ C.m = null; C.asked = {}; C.road = null; C.err = ''; RT = { day: '', at: 0, list: null }; } };
try { console.log('[GC] 🚗 Drive times — My Schedule only, from home, road times (patch DRIVETIMES) — _gcDriveTimes.state()'); } catch (e) {}
})();
